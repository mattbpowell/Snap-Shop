import { createPortal } from 'react-dom'
import { useSuppressDock } from '../lib/nativeDock.js'

/**
 * Building a list from Home while one is already in progress: ask whether
 * this snap joins it or replaces it.
 *
 * onChoose('append' | 'new'); onClose = back out, nothing happens.
 */
export function ListTargetSheet({ list, onChoose, onClose }) {
  useSuppressDock()
  const count = list.items.length
  const checked = list.items.filter(i => i.checked).length
  return createPortal(
    <>
      <div className="fixed inset-0 z-[60] bg-ink-950/40 animate-fade-up" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="You have a list in progress"
        className="fixed bottom-0 left-0 right-0 z-[61] bg-white rounded-t-[28px] shadow-lift px-5 pt-3 animate-fade-up"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
      >
        <div className="w-10 h-1 bg-ink-200 rounded-full mx-auto mb-3" aria-hidden />
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">List in progress</div>
        <h2 className="display text-xl font-extrabold text-ink-950">Add this to your current list?</h2>
        <p className="mt-1 text-sm text-ink-500">
          {count} {count === 1 ? 'item' : 'items'}{checked ? ` · ${checked} checked` : ''}
        </p>

        <button
          type="button"
          onClick={() => onChoose('append')}
          className="mt-4 w-full p-3.5 rounded-2xl bg-ink-950 text-white text-left active:scale-[0.99] transition"
        >
          <span className="block text-[15px] font-semibold">Add to my list</span>
          <span className="block text-xs text-white/60">New items join it, no doubles</span>
        </button>
        <button
          type="button"
          onClick={() => onChoose('new')}
          className="mt-2 w-full p-3.5 rounded-2xl bg-ink-50 text-ink-950 text-left active:scale-[0.99] transition"
        >
          <span className="block text-[15px] font-semibold">Start a new list</span>
          <span className="block text-xs text-ink-400">Replaces the current one</span>
        </button>
        <button type="button" onClick={onClose} className="btn-ghost w-full mt-2 py-3 rounded-2xl text-[15px]">
          Cancel
        </button>
      </div>
    </>,
    document.body
  )
}
