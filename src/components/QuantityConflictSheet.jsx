import { createPortal } from 'react-dom'
import { useSuppressDock } from '../lib/nativeDock.js'

/**
 * Two snaps gave the same item different amounts — ask, don't guess.
 * Each row: keep the amount already on the list, use the new snap's, or
 * add them together (only offered when the units match).
 *
 * conflicts: [{ id, name, existing, incoming, combined|null }]
 * onResolve(id, quantity) — quantity null = keep what's on the list
 */
export function QuantityConflictSheet({ conflicts, onResolve, onClose }) {
  useSuppressDock()
  return createPortal(
    <>
      <div className="fixed inset-0 z-[60] bg-ink-950/40 animate-fade-up" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Different amounts on your snaps"
        className="fixed bottom-0 left-0 right-0 z-[61] bg-white rounded-t-[28px] shadow-lift px-5 pt-3 animate-fade-up max-h-[85dvh] overflow-y-auto"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
      >
        <div className="w-10 h-1 bg-ink-200 rounded-full mx-auto mb-3" aria-hidden />
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Two snaps, two amounts</div>
        <h2 className="display text-xl font-extrabold text-ink-950">
          {conflicts.length === 1 ? 'Which amount do you want?' : `Pick amounts for ${conflicts.length} items`}
        </h2>

        <ul className="mt-4 space-y-3">
          {conflicts.map(c => (
            <li key={c.id} className="rounded-2xl border border-ink-950/[0.08] p-3.5 animate-fade-up">
              <div className="text-[15px] font-semibold text-ink-950">{c.name}</div>
              <div className="text-xs text-ink-400 mt-0.5">
                On your list: <span className="font-semibold text-ink-600">{c.existing}</span>
                {' · '}New snap: <span className="font-semibold text-ink-600">{c.incoming}</span>
              </div>
              <div className={'mt-3 grid gap-2 ' + (c.combined ? 'grid-cols-3' : 'grid-cols-2')}>
                <Choice label="Keep" value={c.existing} onClick={() => onResolve(c.id, null)} />
                <Choice label="Use new" value={c.incoming} onClick={() => onResolve(c.id, c.incoming)} />
                {c.combined && <Choice label="Add both" value={c.combined} primary onClick={() => onResolve(c.id, c.combined)} />}
              </div>
            </li>
          ))}
        </ul>

        <button type="button" onClick={onClose} className="btn-ghost w-full mt-3 py-3 rounded-2xl text-[15px]">
          Decide later (keep what’s on the list)
        </button>
      </div>
    </>,
    document.body
  )
}

function Choice({ label, value, onClick, primary }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'h-14 rounded-2xl flex flex-col items-center justify-center active:scale-95 transition ' +
        (primary ? 'bg-ink-950 text-white' : 'bg-ink-50 text-ink-800')
      }
    >
      <span className={'text-[11px] font-semibold ' + (primary ? 'text-white/70' : 'text-ink-400')}>{label}</span>
      <span className="text-[15px] font-bold tabular-nums">{value}</span>
    </button>
  )
}
