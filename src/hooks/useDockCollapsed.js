/**
 * Shared "dock collapsed" state: scrolling DOWN past the top tucks the tab
 * bar away (leaving just a left-aligned Snap shutter); scrolling UP or
 * returning near the top brings it back. One module-level store so the
 * BottomNav and each screen's floating CTA always agree.
 */
import { useSyncExternalStore } from 'react'

const TOP_ZONE = 80      // always expanded this close to the top
const DOWN_DELTA = 6     // px of downward scroll that collapses
const UP_DELTA = 12      // px of upward scroll that expands

let collapsed = false
let lastY = typeof window !== 'undefined' ? window.scrollY : 0
let attached = false
const listeners = new Set()

function set(next) {
  if (next === collapsed) return
  collapsed = next
  listeners.forEach(l => l())
}

function onScroll() {
  const y = window.scrollY
  const dy = y - lastY
  if (y < TOP_ZONE) set(false)
  else if (dy > DOWN_DELTA) set(true)
  else if (dy < -UP_DELTA) set(false)
  // Only advance the baseline on meaningful moves so slow scrolls accumulate.
  if (Math.abs(dy) > DOWN_DELTA || y < TOP_ZONE) lastY = y
}

function subscribe(listener) {
  listeners.add(listener)
  if (!attached) {
    window.addEventListener('scroll', onScroll, { passive: true })
    attached = true
  }
  return () => listeners.delete(listener)
}

export function useDockCollapsed() {
  return useSyncExternalStore(subscribe, () => collapsed, () => false)
}

/** Expand and re-baseline (e.g. after switching screens). */
export function resetDock() {
  lastY = window.scrollY
  set(false)
}
