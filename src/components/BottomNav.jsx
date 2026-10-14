/**
 * Floating glass tab bar — List | Snap | Shop.
 * The center Snap is a camera shutter: one tap opens the camera.
 * Sits above the iOS home indicator; screens keep their CTA clear of it
 * via DOCK_CLEARANCE.
 */
import { ApertureIcon, CartIcon } from './icons.jsx'

// Distance from the bottom of the viewport that page CTAs should sit above.
export const DOCK_CLEARANCE = 'calc(env(safe-area-inset-bottom, 0px) + 104px)'

export function BottomNav({ screen, list, onNavigate }) {
  const hasList = Boolean(list?.items?.length)

  return (
    <nav
      className="fixed z-50 left-4 right-4 mx-auto max-w-md"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)' }}
      aria-label="Main navigation"
    >
      <div className="glass shadow-dock rounded-[30px] h-[68px] grid grid-cols-3 items-center px-2">
        <Tab
          label="List"
          active={screen === 'review'}
          disabled={!hasList}
          onClick={() => onNavigate('review')}
          icon={<ListGlyph />}
        />

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            aria-label="Snap a list"
            className="group -translate-y-4 flex flex-col items-center focus:outline-none"
          >
            {/* Shutter: outer ring + inner disc */}
            <span className="relative w-[66px] h-[66px] rounded-full bg-white shadow-lift ring-[3px] ring-ink-950 flex items-center justify-center">
              <span
                className={
                  'w-[52px] h-[52px] rounded-full flex items-center justify-center text-white transition-transform duration-150 group-active:scale-[0.86] ' +
                  (screen === 'upload' ? 'bg-brand-500' : 'bg-ink-950')
                }
              >
                <ApertureIcon size={24} strokeWidth={1.8} />
              </span>
            </span>
            <span className="mt-1 text-[11px] font-semibold text-ink-950">Snap</span>
          </button>
        </div>

        <Tab
          label="Shop"
          active={screen === 'store'}
          disabled={!hasList}
          onClick={() => onNavigate('store')}
          icon={<CartIcon size={24} strokeWidth={2} />}
        />
      </div>
    </nav>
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
