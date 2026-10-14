/**
 * Bridge to the native Liquid Glass tab bar (NativeDockPlugin.swift).
 *
 * On iOS the bar is real UIKit glass drawn above the web view, so it follows
 * the system Liquid Glass look (Clear / Tinted) and Reduce Transparency.
 * JS owns the state and pushes it; native renders and reports taps.
 *
 * Full-screen JS overlays (processing scene, bottom sheets) call
 * useSuppressDock() so the native bar doesn't float on top of them.
 */
import { useEffect } from 'react'
import { registerPlugin } from '@capacitor/core'
import { isNative, getPlatform } from './platform.js'

const NativeDock = registerPlugin('NativeDock')

let enabled = isNative() && getPlatform() === 'ios'
let base = { visible: false, screen: 'upload', hasList: false, collapsed: false }
let suppressCount = 0
let lastSent = ''
let tapHandler = null
let listening = false

export function nativeDockEnabled() {
  return enabled
}

function push() {
  if (!enabled) return
  const state = { ...base, visible: base.visible && suppressCount === 0 }
  const sig = JSON.stringify(state)
  if (sig === lastSent) return
  lastSent = sig
  NativeDock.configure(state).catch(e => {
    // e.g. iOS < 26 (no Liquid Glass) → fall back to the CSS bar.
    console.log('[nativeDock] unavailable, using web bar:', e?.message || e)
    enabled = false
    window.dispatchEvent(new Event('nativedock:disabled'))
  })
}

export function setDockState(partial) {
  base = { ...base, ...partial }
  push()
}

export function onDockTap(handler) {
  tapHandler = handler
  if (enabled && !listening) {
    listening = true
    NativeDock.addListener('tap', d => tapHandler?.(d?.target))
  }
}

/** Hide the native bar while `active` (overlays, sheets). */
export function useSuppressDock(active = true) {
  useEffect(() => {
    if (!active) return
    suppressCount += 1
    push()
    return () => {
      suppressCount -= 1
      push()
    }
  }, [active])
}
