import { storageKey } from '../lib/devProfile.js'
import { useCallback, useEffect, useState } from 'react'
import { genId } from '../utils/parseResponse.js'
import { normalizeCategory } from '../utils/categories.js'
import { toTitleCase } from '../utils/titleCase.js'
import { extractQuantity } from '../utils/quantity.js'
import { getMe } from '../lib/identity.js'
import { mergeLists } from '../lib/listSync.js'
import { planMerge } from '../utils/mergeSnap.js'

// Every change is stamped with when + which phone made it, so Shop together
// can merge two phones' lists item by item (see src/lib/listSync.js).
const stamp = (item) => ({ ...item, updatedAt: Date.now(), updatedBy: getMe().id })
const tombstone = (id) => ({ id, at: Date.now() })

/**
 * A list can hold several snaps: `sources: [{ id, image, lines, addedAt }]`.
 * Lists saved before that had a single `source` — read it as snap 1.
 */
export function listSources(list) {
  if (Array.isArray(list?.sources)) return list.sources
  return list?.source?.lines?.length ? [{ id: 's1', ...list.source }] : []
}
function withSources(list) {
  if (!list || Array.isArray(list.sources) || !list.source) return list
  const { source, ...rest } = list
  return { ...rest, sources: listSources(list) }
}

// Every name that enters the list goes through Title Case — scans, typed
// lists, ✨ suggestions, manual edits, and lists restored from storage.
const withCleanName = (item) => {
  // Pull a written amount out of the name ("2 lbs ground beef") into the
  // quantity field, unless the item already has one.
  const { name, quantity } = item.quantity
    ? { name: item.name, quantity: item.quantity }
    : extractQuantity(item.name)
  return { ...item, name: toTitleCase(name), quantity: quantity ?? null }
}

const ACTIVE_KEY = storageKey('sas.activeList.v1')
const HISTORY_KEY = storageKey('sas.history.v1')
const HISTORY_LIMIT = 5
// A replaced list goes to Recent. Deduped by id: React may run a state
// updater twice in dev, and this is called from inside setList updaters.
const pushHistory = (h, prev) =>
  [{ id: prev.id, date: prev.createdAt || Date.now(), count: prev.items.length }, ...h.filter(e => e.id !== prev.id)].slice(0, HISTORY_LIMIT)

function loadActive() {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.items)) {
      return withSources({ ...parsed, items: parsed.items.map(withCleanName) })
    }
  } catch {}
  return null
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function useList() {
  const [list, setList] = useState(() => loadActive())
  const [history, setHistory] = useState(() => loadHistory())

  useEffect(() => {
    if (list) {
      try {
        localStorage.setItem(ACTIVE_KEY, JSON.stringify(list))
      } catch {
        // Storage full (the snap photos are the big part) — keep the list
        // and its coverage lines, drop just the images.
        try {
          const slim = { ...list, sources: listSources(list).map(src => ({ ...src, image: null })) }
          localStorage.setItem(ACTIVE_KEY, JSON.stringify(slim))
        } catch {}
      }
    } else {
      localStorage.removeItem(ACTIVE_KEY)
    }
  }, [list])

  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  }, [history])

  // `source` (optional): { image: dataURL|null, lines: [...] } — the snap
  // and its OCR coverage, for the "From your snap" check.
  const startList = useCallback((items, source = null) => {
    const safeItems = items.map(i => stamp(withCleanName({ ...i, checked: Boolean(i.checked) })))
    const newList = {
      id: genId(),
      createdAt: Date.now(),
      items: safeItems,
      sources: source?.lines?.length ? [{ id: 's1', ...source, addedAt: Date.now() }] : []
    }
    // Never drop a list silently: the one being replaced goes to Recent.
    setList(prev => {
      if (prev && prev.items.length && prev.id !== newList.id) setHistory(h => pushHistory(h, prev))
      return newList
    })
    return newList
  }, [])

  const updateItem = useCallback((id, patch) => {
    setList(prev => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.map(it => {
          if (it.id !== id) return it
          const next = { ...it, ...patch }
          return stamp(typeof patch?.name === 'string' ? withCleanName(next) : next)
        })
      }
    })
  }, [])

  const deleteItem = useCallback((id) => {
    setList(prev => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.filter(it => it.id !== id),
        tombstones: [...(prev.tombstones || []), tombstone(id)]
      }
    })
  }, [])

  const addItem = useCallback((category, name, extras = {}) => {
    const trimmed = (name || '').trim()
    if (!trimmed) return
    const item = {
      id: genId(),
      name: trimmed,
      original: typeof extras.original === 'string' ? extras.original : trimmed,
      category: normalizeCategory(category),
      quantity: extras.quantity ?? null,
      note: extras.note ?? null,
      flagged: Boolean(extras.flagged),
      checked: false
    }
    const clean = stamp(withCleanName(item))
    setList(prev => {
      if (!prev) return { id: genId(), createdAt: Date.now(), items: [clean] }
      return { ...prev, items: [...prev.items, clean] }
    })
  }, [])

  const toggleChecked = useCallback((id) => {
    setList(prev => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.map(it => {
          if (it.id !== id) return it
          const me = getMe()
          const checked = !it.checked
          return stamp({ ...it, checked, checkedBy: checked ? { id: me.id, name: me.name } : null })
        })
      }
    })
  }, [])

  const clearChecked = useCallback(() => {
    setList(prev => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.filter(it => !it.checked),
        tombstones: [...(prev.tombstones || []), ...prev.items.filter(it => it.checked).map(it => tombstone(it.id))]
      }
    })
  }, [])

  const archiveAndReset = useCallback(() => {
    setList(prev => {
      if (prev && prev.items.length) setHistory(h => pushHistory(h, prev))
      return null
    })
  }, [])

  const discardList = useCallback(() => setList(null), [])

  // Mark a snap line 'added' / 'dismissed' (or back to 'skipped').
  const setCoverageStatus = useCallback((lineId, status) => {
    setList(prev => {
      const sources = listSources(prev)
      if (!sources.length) return prev
      return {
        ...withSources(prev),
        sources: sources.map(src => ({
          ...src,
          lines: src.lines.map(l => (l.id === lineId ? { ...l, status } : l))
        }))
      }
    })
  }, [])

  // ── Add another snap to this list ──────────────────────────────────────
  // Merges without duplicates (src/utils/mergeSnap.js): duplicates keep the
  // existing item (id, check state, edits); a missing quantity or extra dish
  // link is filled in. Returns the plan — `conflicts` (both snaps give a
  // different amount) are for the caller to ask the user about.
  const appendSnap = useCallback((incoming, source = null) => {
    if (!list) return null
    const clean = incoming.map(i => stamp(withCleanName({ ...i, checked: false })))
    const plan = planMerge(list.items, clean)
    const snapId = genId()
    const newSource = source?.lines?.length
      ? { id: snapId, image: source.image, addedAt: Date.now(),
          lines: source.lines.map(l => ({ ...l, id: `${snapId}-${l.id}` })) }
      : null
    setList(prev => {
      if (!prev) return prev
      const items = prev.items.map(it => {
        const patch = plan.patches.get(it.id)
        return patch ? stamp({ ...it, ...patch }) : it
      })
      const base = withSources(prev)
      return {
        ...base,
        items: [...items, ...plan.additions],
        sources: [...listSources(base), ...(newSource ? [newSource] : [])]
      }
    })
    return plan
  }, [list])

  // ── Shop together ────────────────────────────────────────────────────
  // Merge the other phone's copy of the SAME list (item-level LWW).
  const mergeRemote = useCallback((remote) => {
    setList(prev => {
      if (!prev || prev.id !== remote?.id) return prev
      const merged = mergeLists(prev, remote)
      // Keep our local-only snap photos/coverage.
      const sources = listSources(prev)
      return sources.length ? { ...merged, sources } : merged
    })
  }, [])

  // Joining someone's trip: their list becomes this phone's list (ours, if
  // different and non-empty, goes to history first).
  const adoptList = useCallback((remote) => {
    setList(prev => {
      if (prev && prev.id === remote.id) return mergeLists(prev, remote)
      if (prev && prev.items.length) {
        setHistory(h => pushHistory(h, prev))
      }
      return remote
    })
  }, [])

  // Split mode: { on, top: deviceId, bottom: deviceId }.
  const setSplit = useCallback((split) => {
    setList(prev => (prev ? { ...prev, split: { ...split, at: Date.now() } } : prev))
  }, [])

  return {
    list,
    history,
    mergeRemote,
    adoptList,
    setSplit,
    startList,
    updateItem,
    deleteItem,
    addItem,
    toggleChecked,
    clearChecked,
    archiveAndReset,
    discardList,
    setCoverageStatus,
    appendSnap
  }
}
