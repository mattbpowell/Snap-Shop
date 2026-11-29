import { useCallback, useEffect, useState } from 'react'
import { genId } from '../utils/parseResponse.js'
import { normalizeCategory } from '../utils/categories.js'
import { toTitleCase } from '../utils/titleCase.js'
import { extractQuantity } from '../utils/quantity.js'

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

const ACTIVE_KEY = 'sas.activeList.v1'
const HISTORY_KEY = 'sas.history.v1'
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
    const safeItems = items.map(i => withCleanName({ ...i, checked: Boolean(i.checked) }))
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
          return typeof patch?.name === 'string' ? withCleanName(next) : next
        })
      }
    })
  }, [])

  const deleteItem = useCallback((id) => {
    setList(prev => {
      if (!prev) return prev
      return { ...prev, items: prev.items.filter(it => it.id !== id) }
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
    const clean = withCleanName(item)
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
        items: prev.items.map(it => (it.id === id ? { ...it, checked: !it.checked } : it))
      }
    })
  }, [])

  const clearChecked = useCallback(() => {
    setList(prev => {
      if (!prev) return prev
      return { ...prev, items: prev.items.filter(it => !it.checked) }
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

  return {
    list,
    history,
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
