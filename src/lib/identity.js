/**
 * This phone's identity for Shop together: a stable random device id plus
 * the shopper's first name (asked once, shown to the other phone).
 */
import { storageKey } from './devProfile.js'
import { genId } from '../utils/parseResponse.js'

const KEY = storageKey('sas.me.v1')

function load() {
  try {
    const me = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (me?.id) return me
  } catch {}
  const me = { id: `d-${genId()}`, name: '' }
  try { localStorage.setItem(KEY, JSON.stringify(me)) } catch {}
  return me
}

let me = load()

export function getMe() {
  return me
}

export function setMyName(name) {
  me = { ...me, name: String(name || '').trim().slice(0, 24) }
  try { localStorage.setItem(KEY, JSON.stringify(me)) } catch {}
  return me
}

/** Stable color per person, from their device id. */
const COLORS = ['#8B5CF6', '#EC4899', '#0EA5E9', '#F59E0B', '#10B981', '#EF4444']
export function colorFor(deviceId) {
  let h = 0
  for (const ch of String(deviceId || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}
