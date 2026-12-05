import { useState } from 'react'
import { CheckIcon, XIcon } from './icons.jsx'

/**
 * After "Add another snap": what was added and what was already on the
 * list (merged, not duplicated) — so nothing disappears silently.
 * result: { added: string[], duplicates: [{ id, name, incomingName }] }
 */
export function AppendSummary({ result, onDismiss }) {
  const [open, setOpen] = useState(false)
  const added = result.added || []
  const dups = result.duplicates || []
  return (
    <section className="mb-4 card p-4 animate-pop-in" aria-live="polite">
      <div className="flex items-center gap-2.5">
        <span className="flex-none w-8 h-8 rounded-xl bg-brand-500 text-white flex items-center justify-center" aria-hidden>
          <CheckIcon size={16} strokeWidth={2.6} />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="display text-[15px] font-bold text-ink-950">Snap added</h3>
          <p className="text-xs text-ink-400">
            {added.length} new item{added.length === 1 ? '' : 's'}
            {dups.length > 0 && <> · {dups.length} already on your list</>}
          </p>
        </div>
        {(added.length > 0 || dups.length > 0) && (
          <button type="button" onClick={() => setOpen(o => !o)} className="flex-none h-8 px-3 rounded-full bg-ink-50 text-ink-700 text-xs font-semibold active:scale-95 transition">
            {open ? 'Hide' : 'Details'}
          </button>
        )}
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="flex-none w-8 h-8 flex items-center justify-center rounded-full text-ink-300 active:text-ink-600">
          <XIcon size={15} />
        </button>
      </div>
      {open && (
        <div className="mt-3 space-y-2.5 text-sm animate-fade-up">
          {added.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">Added</div>
              <div className="text-ink-800">{added.join(' · ')}</div>
            </div>
          )}
          {dups.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">Already on your list — merged</div>
              <ul className="text-ink-800">
                {dups.map(d => (
                  <li key={`${d.id}-${d.incomingName}`}>
                    {d.name}
                    {d.incomingName.toLowerCase() !== d.name.toLowerCase() && (
                      <span className="text-ink-400"> (new snap: “{d.incomingName}”)</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
