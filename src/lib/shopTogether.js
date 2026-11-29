/**
 * Shop together — session controller.
 *
 * Roles: the HOST starts a trip with their list; a GUEST nearby finds it,
 * asks to join, and the host approves. While connected, each phone sends its
 * whole list (src/lib/listSync.js toWire) after every change and merges
 * what it receives, so checks show up on both phones within a fraction of a
 * second. Drift out of range and each phone keeps working; when the radios
 * find each other again the guest re-joins automatically (the host
 * remembers who it approved) and the lists merge.
 *
 * Transport: native Multipeer Connectivity on iOS (ShopTogetherPlugin);
 * a BroadcastChannel stand-in on web so two browser tabs can play two
 * phones during development. An iCloud relay can later be added as a second
 * transport — the message format doesn't change.
 */
import { storageKey } from './devProfile.js'
import { registerPlugin } from '@capacitor/core'
import { isNative, getPlatform } from './platform.js'
import { getMe } from './identity.js'
import { listSignature } from './listSync.js'

const SESSION_KEY = storageKey('sas.together.v1')

// ── Transports ───────────────────────────────────────────────────────────

function nativeTransport() {
  const Plugin = registerPlugin('ShopTogether')
  return {
    start: (opts) => Plugin.start(opts),
    invite: (key, context) => Plugin.invite({ key, context }),
    respond: (key, accept) => Plugin.respond({ key, accept }),
    send: (data) => Plugin.send({ data }),
    stop: () => Plugin.stop(),
    on: (event, cb) => {
      const p = Plugin.addListener(event, cb)
      return () => p.then(h => h.remove()).catch(() => {})
    },
  }
}

/** Dev stand-in: tabs of the same browser act as nearby phones. */
function webTransport() {
  const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('snapshop-together') : null
  const me = `t${Math.random().toString(36).slice(2, 8)}`
  const listeners = {}
  const emit = (ev, data) => (listeners[ev] || []).forEach(cb => cb(data))
  let opts = null
  let advertTimer = null
  const seen = new Map() // key → lastSeen
  const connected = new Set()
  const post = (msg) => ch?.postMessage({ ...msg, from: me, name: opts?.displayName || 'Browser' })

  ch?.addEventListener('message', ({ data: m }) => {
    if (!opts || m.from === me) return
    if (m.kind === 'advert' && opts.browse) {
      if (!seen.has(m.from)) emit('peerFound', { key: m.from, name: m.name, info: m.info })
      seen.set(m.from, Date.now())
    } else if (m.to !== me) {
      return
    } else if (m.kind === 'invite') {
      emit('invitation', { key: m.from, name: m.name, context: m.context })
    } else if (m.kind === 'respond') {
      if (m.accept) {
        connected.add(m.from)
        emit('peerState', { key: m.from, name: m.name, state: 'connected' })
      } else {
        emit('peerState', { key: m.from, name: m.name, state: 'notConnected' })
      }
    } else if (m.kind === 'data' && connected.has(m.from)) {
      emit('message', { key: m.from, name: m.name, data: m.data })
    } else if (m.kind === 'bye') {
      connected.delete(m.from)
      emit('peerState', { key: m.from, name: m.name, state: 'notConnected' })
    }
  })

  const lostTimer = setInterval(() => {
    for (const [k, t] of seen) {
      if (Date.now() - t > 3000) { seen.delete(k); emit('peerLost', { key: k }) }
    }
  }, 1000)
  window.addEventListener('beforeunload', () => connected.forEach(to => post({ kind: 'bye', to })))

  return {
    start: async (o) => {
      opts = o
      clearInterval(advertTimer)
      if (o.advertise) {
        post({ kind: 'advert', info: o.info })
        advertTimer = setInterval(() => post({ kind: 'advert', info: o.info }), 1000)
      }
    },
    invite: async (key, context) => post({ kind: 'invite', to: key, context }),
    respond: async (key, accept) => {
      post({ kind: 'respond', to: key, accept })
      if (accept) {
        connected.add(key)
        emit('peerState', { key, name: '', state: 'connected' })
      }
    },
    send: async (data) => connected.forEach(to => post({ kind: 'data', to, data })),
    stop: async () => {
      connected.forEach(to => post({ kind: 'bye', to }))
      connected.clear()
      clearInterval(advertTimer)
      opts = null
      seen.clear()
    },
    on: (ev, cb) => {
      ;(listeners[ev] ||= []).push(cb)
      return () => { listeners[ev] = listeners[ev].filter(x => x !== cb) }
    },
    _dispose: () => clearInterval(lostTimer),
  }
}

// ── Controller ───────────────────────────────────────────────────────────

const transport = isNative() && getPlatform() === 'ios' ? nativeTransport() : webTransport()

const initial = {
  status: 'idle',      // idle | hosting | browsing | waiting | connected | reconnecting
  role: null,          // 'host' | 'guest'
  partner: null,       // { deviceId, name, key }
  nearby: [],          // [{ key, name, deviceId, listName, count }]
  request: null,       // incoming join request (host) { key, name, deviceId }
  error: null,
}
let state = { ...initial }
const subs = new Set()
function set(patch) {
  state = { ...state, ...patch }
  subs.forEach(fn => fn())
}
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn) }
export function getState() { return state }

// Persisted so a relaunch / backgrounding can resume the same trip.
function loadSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') } catch { return null }
}
function saveSession(s) {
  try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY) } catch {}
}
let session = loadSession() // { role, listId, partnerId, partnerName, approved: [] }

let handlers = { onRemoteList: null, getHostInfo: null }
export function setHandlers(h) { handlers = { ...handlers, ...h } }

let lastSentSig = ''
let lastReceivedSig = ''
let hostInfo = null

function sendRaw(obj) {
  return transport.send(JSON.stringify(obj)).catch(e => console.log('[together] send failed', e?.message))
}

/** Send our list if it changed (and isn't just what we received). */
export function sendList(wireList) {
  if (state.status !== 'connected' || !wireList) return
  const sig = listSignature(wireList)
  if (sig === lastSentSig || sig === lastReceivedSig) return
  lastSentSig = sig
  sendRaw({ t: 'list', list: wireList })
}

function me() {
  const m = getMe()
  return { deviceId: m.id, name: m.name || 'Someone' }
}

// ── Transport events ─────────────────────────────────────────────────────

transport.on('peerFound', ({ key, name, info }) => {
  if (!info?.listId) return
  const entry = { key, name: info.hostName || name, deviceId: info.deviceId, listName: info.listName || 'Shopping list', count: Number(info.count) || 0 }
  set({ nearby: [...state.nearby.filter(n => n.deviceId !== entry.deviceId), entry] })
  // Coming back into range: rejoin the same host automatically.
  if (state.role === 'guest' && state.status === 'reconnecting' && entry.deviceId === session?.partnerId) {
    transport.invite(key, { ...me(), rejoin: true })
  }
})

transport.on('peerLost', ({ key }) => {
  set({ nearby: state.nearby.filter(n => n.key !== key) })
})

transport.on('invitation', ({ key, name, context }) => {
  const who = { key, name: context?.name || name, deviceId: context?.deviceId }
  // Someone we already let in (e.g. back in range) → no prompt.
  if (who.deviceId && session?.approved?.includes(who.deviceId)) {
    transport.respond(key, true)
    return
  }
  if (state.status === 'connected') {
    transport.respond(key, false) // one partner at a time
    return
  }
  set({ request: who })
})

transport.on('peerState', ({ key, state: s }) => {
  if (s === 'connected') {
    lastSentSig = ''
    lastReceivedSig = ''
    set({ status: 'connected', error: null, partner: { ...(state.partner || {}), key } })
    sendRaw({ t: 'hello', ...me() })
  } else if (s === 'notConnected' && (state.status === 'connected' || state.status === 'waiting')) {
    if (state.status === 'waiting') {
      set({ status: 'browsing', error: 'They didn’t let you in (or it timed out).' })
    } else {
      set({ status: 'reconnecting' })
    }
  }
})

transport.on('message', ({ data }) => {
  let msg
  try { msg = JSON.parse(data) } catch { return }
  if (msg.t === 'hello') {
    const partner = { ...(state.partner || {}), deviceId: msg.deviceId, name: msg.name }
    set({ partner })
    session = {
      ...(session || {}),
      role: state.role,
      partnerId: msg.deviceId,
      partnerName: msg.name,
      approved: state.role === 'host' ? [...new Set([...(session?.approved || []), msg.deviceId])] : (session?.approved || []),
      listId: session?.listId || hostInfo?.listId,
    }
    saveSession(session)
    // Host sends the list first; guest answers with its merged copy.
    if (state.role === 'host' && handlers.getHostInfo) {
      const wire = handlers.getHostInfo()?.wireList
      if (wire) { lastSentSig = listSignature(wire); sendRaw({ t: 'list', list: wire }) }
    }
  } else if (msg.t === 'list' && msg.list) {
    lastReceivedSig = listSignature(msg.list)
    if (state.role === 'guest' && session) {
      session = { ...session, listId: msg.list.id }
      saveSession(session)
    }
    handlers.onRemoteList?.(msg.list, { role: state.role })
  } else if (msg.t === 'bye') {
    endLocal(`${state.partner?.name || 'Your partner'} ended the trip`)
  }
})

transport.on('error', ({ message }) => set({ error: message }))

// ── Actions ──────────────────────────────────────────────────────────────

/** Start a trip with the current list; nearby phones can ask to join. */
export async function host() {
  const info = handlers.getHostInfo?.()
  if (!info?.listId) { set({ error: 'Make a list first' }); return }
  hostInfo = info
  const m = me()
  session = { role: 'host', listId: info.listId, approved: session?.role === 'host' ? (session.approved || []) : [] }
  saveSession(session)
  set({ ...initial, status: 'hosting', role: 'host' })
  await transport.start({
    displayName: m.name,
    advertise: true,
    browse: false,
    info: { deviceId: m.deviceId, hostName: m.name, listId: info.listId, listName: info.listName, count: String(info.count) },
  })
}

/** Look for trips nearby. */
export async function browse() {
  session = { role: 'guest', approved: [] }
  saveSession(session)
  set({ ...initial, status: 'browsing', role: 'guest' })
  await transport.start({ displayName: me().name, advertise: false, browse: true, info: {} })
}

export async function join(key) {
  const host = state.nearby.find(n => n.key === key)
  set({ status: 'waiting', error: null, partner: host ? { name: host.name, deviceId: host.deviceId, key } : null })
  try {
    await transport.invite(key, me())
  } catch (e) {
    set({ status: 'browsing', error: e?.message || 'Couldn’t reach them' })
  }
}

export function accept() {
  const r = state.request
  if (!r) return
  set({ request: null, partner: { name: r.name, deviceId: r.deviceId, key: r.key } })
  transport.respond(r.key, true)
}

export function decline() {
  const r = state.request
  if (!r) return
  set({ request: null })
  transport.respond(r.key, false)
}

function endLocal(error = null) {
  transport.stop()
  session = null
  saveSession(null)
  hostInfo = null
  set({ ...initial, error })
}

export async function leave() {
  if (state.status === 'connected') await sendRaw({ t: 'bye' })
  endLocal()
}

/** Resume a trip after relaunch / returning to the foreground. */
export async function resume() {
  if (!session?.role) return
  if (session.role === 'host') {
    const info = handlers.getHostInfo?.()
    if (!info?.listId || info.listId !== session.listId) { endLocal(); return }
    hostInfo = info
    const m = me()
    set({ status: 'reconnecting', role: 'host', partner: session.partnerId ? { deviceId: session.partnerId, name: session.partnerName } : null })
    await transport.start({
      displayName: m.name, advertise: true, browse: false,
      info: { deviceId: m.deviceId, hostName: m.name, listId: info.listId, listName: info.listName, count: String(info.count) },
    })
  } else if (session.partnerId) {
    set({ status: 'reconnecting', role: 'guest', partner: { deviceId: session.partnerId, name: session.partnerName } })
    await transport.start({ displayName: me().name, advertise: false, browse: true, info: {} })
  }
}

export function hasSession() {
  return Boolean(session?.role)
}
