/**
 * Floating glass tab bar — List | Snap | Shop.
 *
 * Scrolling down tucks the bar away and the Snap shutter glides to the
 * bottom-left corner on its own, so long lists / long typing aren't covered.
 * Scrolling up brings the bar back and the shutter glides home. The shutter
 * is ONE element that moves between the two spots (a morph, not a swap).
 *
 * Screens position their CTA with dockCtaStyle(collapsed) so it drops down
 * beside the shutter when the bar is tucked away.
 */
import { useEffect, useState } from 'react'
import { ApertureIcon, CartIcon } from './icons.jsx'
import { useDockCollapsed, resetDock } from '../hooks/useDockCollapsed.js'
import { nativeDockEnabled, onDockTap, setDockState } from '../lib/nativeDock.js'

const SAFE = 'env(safe-area-inset-bottom, 0px)'
const SHUTTER = 62
const BAR_H = 68
const BAR_GAP = 10

// Distance from the bottom of the viewport that page CTAs sit above when
// the full bar is showing.
export const DOCK_CLEARANCE = `calc(${SAFE} + 104px)`

/** Style for a screen's floating CTA wrapper, tracking the dock state. */
export function dockCtaStyle(collapsed) {
  return {
    bottom: 0,
    paddingBottom: collapsed ? `calc(${SAFE} + ${BAR_GAP + 3}px)` : DOCK_CLEARANCE,
    paddingLeft: collapsed ? `${16 + SHUTTER + 12}px` : '20px',
    transition: 'padding 450ms cubic-bezier(0.2, 0.8, 0.2, 1)',
  }
}

export function BottomNav({ screen, list, onNavigate }) {
  const hasList = Boolean(list?.items?.length)
  const collapsed = useDockCollapsed()
  const [useNative, setUseNative] = useState(nativeDockEnabled())

  // New screen → start expanded.
  useEffect(() => { resetDock() }, [screen])

  // iOS: drive the native Liquid Glass bar instead of rendering the CSS one.
  useEffect(() => {
    const off = () => setUseNative(false)
    window.addEventListener('nativedock:disabled', off)
    return () => window.removeEventListener('nativedock:disabled', off)
  }, [])
  useEffect(() => {
    if (!useNative) return
    onDockTap(target => target && onNavigate(target))
  }, [useNative, onNavigate])
  useEffect(() => {
    if (!useNative) return
    setDockState({ visible: true, screen, hasList, collapsed })
  }, [useNative, screen, hasList, collapsed])
  // Unmounted (e.g. full-screen shopping mode) → hide the native bar.
  useEffect(() => () => setDockState({ visible: false }), [])

  if (useNative) return null

  const snapActive = screen === 'upload'

  return (
    <>
      {/* The bar */}
      <nav
        className={
          'fixed z-50 left-4 right-4 mx-auto max-w-md transition-all duration-[450ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] ' +
          (collapsed ? 'translate-y-[140%] opacity-0 pointer-events-none' : 'translate-y-0 opacity-100')
        }
        style={{ bottom: `calc(${SAFE} + ${BAR_GAP}px)` }}
        aria-label="Main navigation"
        aria-hidden={collapsed || undefined}
      >
        <div className="glass shadow-dock rounded-[30px] grid grid-cols-3 items-center px-2" style={{ height: BAR_H }}>
          <Tab
            label="List"
            active={screen === 'review'}
            disabled={!hasList}
            onClick={() => onNavigate('review')}
            icon={<ListGlyph />}
          />
          {/* Center slot: label + dot; the shutter itself floats above. */}
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            tabIndex={-1}
            aria-hidden
            className="flex flex-col items-center justify-end h-full pb-[9px] gap-0.5 focus:outline-none"
          >
            <span className={'text-[11px] font-semibold ' + (snapActive ? 'text-ink-950' : 'text-ink-400')}>Snap</span>
            <span className={'w-1 h-1 rounded-full ' + (snapActive ? 'bg-brand-500' : 'opacity-0')} />
          </button>
          <Tab
            label="Shop"
            active={screen === 'store'}
            disabled={!hasList}
            onClick={() => onNavigate('store')}
            icon={<CartIcon size={24} strokeWidth={2} />}
          />
        </div>
      </nav>

      {/* The shutter — glides between bar-center and bottom-left */}
      <button
        type="button"
        onClick={() => onNavigate('upload')}
        aria-label="Snap a list"
        className="group fixed z-[51] rounded-full bg-white ring-[5px] ring-paper shadow-lift flex items-center justify-center transition-all duration-[450ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-95"
        style={{
          width: SHUTTER,
          height: SHUTTER,
          left: collapsed ? '16px' : `calc(50% - ${SHUTTER / 2}px)`,
          bottom: collapsed
            ? `calc(${SAFE} + ${BAR_GAP}px)`
            : `calc(${SAFE} + ${BAR_GAP + 34}px)`,
        }}
      >
        {/* Rainbow ring (AI spectrum), slowly turning */}
        <span className="absolute inset-[3px] rounded-full bg-ai-conic animate-[spin-slow_8s_linear_infinite]" aria-hidden />
        <span className="absolute inset-[6.5px] rounded-full bg-white" aria-hidden />
        <span
          className={
            'relative w-[46px] h-[46px] rounded-full flex items-center justify-center text-white transition-transform duration-150 group-active:scale-[0.86] ' +
            (snapActive ? 'bg-brand-500' : 'bg-ink-950')
          }
        >
          <ApertureIcon size={22} strokeWidth={1.8} />
        </span>
      </button>
    </>
  )
}

function Tab({ label, active, disabled, onClick, icon }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onClick()}
      disabled={disabled}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className="flex flex-col items-center justify-center gap-0.5 h-full focus:outline-none disabled:opacity-30 active:scale-95 transition"
    >
      <span className={'w-6 h-6 flex items-center justify-center transition-colors ' + (active ? 'text-ink-950' : 'text-ink-400')}>
        {icon}
      </span>
      <span className={'text-[11px] font-semibold transition-colors ' + (active ? 'text-ink-950' : 'text-ink-400')}>
        {label}
      </span>
      <span className={'w-1 h-1 rounded-full transition-all ' + (active ? 'bg-brand-500 opacity-100' : 'opacity-0')} />
    </button>
  )
}

function ListGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2" />
      <circle cx="5" cy="18" r="1.2" />
    </svg>
  )
}
