import { storageKey } from '../lib/devProfile.js'
import { useCallback, useEffect, useState } from 'react'
import { genId } from '../utils/parseResponse.js'
import { normalizeCategory } from '../utils/categories.js'
import { toTitleCase } from '../utils/titleCase.js'
import { extractQuantity } from '../utils/quantity.js'
import { getMe } from '../lib/identity.js'
import { mergeLists } from '../lib/listSync.js'

// Every change is stamped with when + which phone made it, so Shop together
// can merge two phones' lists item by item (see src/lib/listSync.js).
const stamp = (item) => ({ ...item, updatedAt: Date.now(), updatedBy: getMe().id })
const tombstone = (id) => ({ id, at: Date.now() })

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

function loadActive() {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.items)) {
      return { ...parsed, items: parsed.items.map(withCleanName) }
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
        // Storage full (the snap photo is the big part) — keep the list and
        // its coverage lines, drop just the image.
        try {
          const slim = list.source?.image
            ? { ...list, source: { ...list.source, image: null } }
            : list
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
      ...(source?.lines?.length ? { source } : {})
    }
    setList(newList)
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
      if (prev && prev.items.length) {
        const entry = {
          id: prev.id,
          date: prev.createdAt || Date.now(),
          count: prev.items.length
        }
        setHistory(h => [entry, ...h].slice(0, HISTORY_LIMIT))
      }
      return null
    })
  }, [])

  const discardList = useCallback(() => setList(null), [])

  // Mark a snap line 'added' / 'dismissed' (or back to 'skipped').
  const setCoverageStatus = useCallback((lineId, status) => {
    setList(prev => {
      if (!prev?.source?.lines) return prev
      return {
        ...prev,
        source: {
          ...prev.source,
          lines: prev.source.lines.map(l => (l.id === lineId ? { ...l, status } : l))
        }
      }
    })
  }, [])

  // ── Shop together ────────────────────────────────────────────────────
  // Merge the other phone's copy of the SAME list (item-level LWW).
  const mergeRemote = useCallback((remote) => {
    setList(prev => {
      if (!prev || prev.id !== remote?.id) return prev
      const merged = mergeLists(prev, remote)
      // Keep our local-only snap photo/coverage.
      return prev.source ? { ...merged, source: prev.source } : merged
    })
  }, [])

  // Joining someone's trip: their list becomes this phone's list (ours, if
  // different and non-empty, goes to history first).
  const adoptList = useCallback((remote) => {
    setList(prev => {
      if (prev && prev.id === remote.id) return mergeLists(prev, remote)
      if (prev && prev.items.length) {
        setHistory(h => [{ id: prev.id, date: prev.createdAt || Date.now(), count: prev.items.length }, ...h].slice(0, HISTORY_LIMIT))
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
    setCoverageStatus
  }
}
