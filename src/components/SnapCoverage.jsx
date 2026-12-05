import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { filterOcrLines } from '../utils/ocrFilter.js'
import { useSuppressDock } from '../lib/nativeDock.js'
import { CheckIcon, PlusIcon, XIcon } from './icons.jsx'

/**
 * "From your snap" — proof that everything on the photo is accounted for.
 * Each OCR line is used (on the list), skipped (not on the list — Add or
 * Dismiss), dismissed, added, or noise (decoration the filter ignored).
 */

// Text to add for a line: what the noise filter keeps (weekday words stripped).
function lineToItemText(line) {
  return filterOcrLines([line])[0]?.text || line.text
}

// 'noise' (decoration) and 'heading' (store names) are "ignored";
// 'skipped' and 'partial' need the user's call.
const IGNORED = new Set(['noise', 'heading'])
const NEEDS_ACTION = new Set(['skipped', 'partial'])

function summarize(lines) {
  const real = lines.filter(l => !IGNORED.has(l.status))
  const onList = real.filter(l => l.status === 'used' || l.status === 'added').length
  const dismissed = real.filter(l => l.status === 'dismissed').length
  const skipped = real.filter(l => NEEDS_ACTION.has(l.status))
  return { total: real.length, onList, dismissed, skipped, noise: lines.filter(l => IGNORED.has(l.status)) }
}

export function SnapCoverageCard({ sources, onAddLine, onStatus }) {
  const [showPhoto, setShowPhoto] = useState(false)
  const [showNoise, setShowNoise] = useState(false)
  // Several snaps on one list: a switcher picks which one this card shows
  // (newest first selected).
  const [index, setIndex] = useState(sources.length - 1)
  // A snap was just added → show it.
  useEffect(() => { setIndex(sources.length - 1) }, [sources.length])
  const current = Math.min(index, sources.length - 1)
  const source = sources[current]
  const lines = source?.lines || []
  if (!lines.length) return null
  const { total, onList, dismissed, skipped, noise } = summarize(lines)
  const accounted = onList + dismissed
  const allGood = skipped.length === 0

  // `text` = the user's edited version; falls back to what OCR read.
  const add = (line, text) => {
    const name = (text ?? lineToItemText(line)).trim()
    if (!name) return
    onAddLine(name)
    onStatus(line.id, 'added')
  }

  return (
    <section className="mb-4 card p-4 animate-fade-up">
      <header className="flex items-center gap-2.5">
        <span
          className={
            'flex-none w-8 h-8 rounded-xl flex items-center justify-center ' +
            (allGood ? 'bg-brand-500 text-white' : 'bg-ink-950 text-white')
          }
          aria-hidden
        >
          {allGood ? <CheckIcon size={16} strokeWidth={2.6} /> : <SnapGlyph />}
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="display text-[15px] font-bold text-ink-950">
            {sources.length > 1 ? `From your snaps` : 'From your snap'}
          </h3>
          <p className="text-xs text-ink-400">
            {allGood
              ? `All ${total} line${total === 1 ? '' : 's'} accounted for`
              : `${accounted} of ${total} lines accounted for · ${skipped.length} not on your list`}
          </p>
        </div>
        {source.image && (
          <button
            type="button"
            onClick={() => setShowPhoto(true)}
            className="flex-none h-8 px-3 rounded-full bg-ink-50 text-ink-700 text-xs font-semibold active:scale-95 transition"
          >
            View on photo
          </button>
        )}
      </header>

      {sources.length > 1 && (
        <div className="mt-3 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Snaps">
          {sources.map((src, i) => (
            <button
              key={src.id}
              type="button"
              role="tab"
              aria-selected={i === current}
              onClick={() => setIndex(i)}
              className={
                'flex-none h-8 px-3 rounded-full text-xs font-semibold transition active:scale-95 ' +
                (i === current ? 'bg-ink-950 text-white' : 'bg-ink-50 text-ink-500')
              }
            >
              Snap {i + 1}
            </button>
          ))}
        </div>
      )}

      {/* Accounted-for meter */}
      <div className="mt-3 h-1.5 rounded-full bg-ink-100 overflow-hidden" aria-hidden>
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-500"
          style={{ width: `${total ? (accounted / total) * 100 : 100}%` }}
        />
      </div>

      {skipped.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {skipped.map(line => (
            <EditableLineRow
              key={line.id}
              line={line}
              tone="skipped"
              addLabel="Add"
              onAdd={text => add(line, text)}
              onDismiss={() => onStatus(line.id, 'dismissed')}
            />
          ))}
        </ul>
      )}

      {noise.length > 0 && (
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setShowNoise(v => !v)}
            className="text-xs text-ink-400 text-left"
          >
            Ignored ({noise.length}):{' '}
            <span className="text-ink-500">
              {noise.slice(0, 4).map(l => l.text + (l.status === 'heading' ? ' (store)' : '')).join(' · ')}
              {noise.length > 4 ? ' …' : ''}
            </span>
            <span className="ml-1 font-semibold text-ink-600">{showNoise ? 'Hide' : 'Review'}</span>
          </button>
          {showNoise && (
            <ul className="mt-2 space-y-1.5">
              {noise.map(line => (
                <EditableLineRow
                  key={line.id}
                  line={line}
                  tone="noise"
                  addLabel="Add anyway"
                  onAdd={text => add(line, text)}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Portal: animated ancestors (fade-up leaves a transform) would
          otherwise trap this position:fixed overlay inside the card. */}
      {showPhoto && createPortal(
        <SnapCoverageViewer
          source={source}
          onAdd={add}
          onStatus={onStatus}
          onClose={() => setShowPhoto(false)}
        />,
        document.body
      )}
    </section>
  )
}

const STATUS_STYLE = {
  used: { box: 'border-brand-400 bg-brand-400/15', label: 'On your list' },
  added: { box: 'border-brand-400 bg-brand-400/15', label: 'Added to your list' },
  skipped: { box: 'border-amber-400 bg-amber-400/30 animate-pulse', label: 'Not on your list' },
  partial: { box: 'border-amber-400 bg-amber-400/20 animate-pulse', label: 'Partly on your list' },
  heading: { box: 'border-ink-400/80 border-dashed bg-ink-950/5', label: 'Store name — ignored' },
  dismissed: { box: 'border-ink-500/70 border-dashed bg-ink-950/10', label: 'Dismissed' },
  noise: { box: 'border-ink-400/80 border-dashed bg-ink-950/5', label: 'Ignored as decoration' },
}

function SnapCoverageViewer({ source, onAdd, onStatus, onClose }) {
  useSuppressDock()
  const [selectedId, setSelectedId] = useState(null)
  const [drafts, setDrafts] = useState({})
  const draftFor = (line) => drafts[line.id] ?? (line.suggestion || lineToItemText(line))
  const lines = source.lines
  const selected = lines.find(l => l.id === selectedId)
  const { total, onList, dismissed, skipped } = summarize(lines)

  return (
    <div className="fixed inset-0 z-[70] bg-ink-950 text-white flex flex-col animate-fade-up" role="dialog" aria-modal="true" aria-label="Your snap">
      <div
        className="flex items-center justify-between px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
      >
        <div>
          <div className="display text-lg font-bold">Your snap</div>
          <div className="text-xs text-white/55">{onList + dismissed} of {total} accounted for · tap a box</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center active:scale-90 transition">
          <XIcon size={18} />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        {/* Wrapper sized to the image so % boxes line up exactly. */}
        <div className="relative max-w-full max-h-full">
          <img src={source.image} alt="Your snap" className="block max-w-full max-h-[calc(100dvh-15rem)] rounded-xl" />
          {lines.map(line => {
            const st = STATUS_STYLE[line.status] || STATUS_STYLE.noise
            return (
              <button
                key={line.id}
                type="button"
                onClick={() => setSelectedId(line.id)}
                aria-label={`${line.text}: ${st.label}`}
                className={
                  'absolute rounded-md border-2 transition ' + st.box +
                  (line.id === selectedId ? ' ring-2 ring-white' : '')
                }
                style={{
                  left: `${(line.x - 0.006) * 100}%`,
                  top: `${(1 - line.y - line.height - 0.006) * 100}%`,
                  width: `${(line.width + 0.012) * 100}%`,
                  height: `${(line.height + 0.012) * 100}%`,
                }}
              />
            )
          })}
        </div>
      </div>

      <div
        className="px-4"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
      >
        {selected ? (
          <div className="glass-dark rounded-3xl p-4 animate-fade-up">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
              {(STATUS_STYLE[selected.status] || STATUS_STYLE.noise).label}
            </div>
            {['skipped', 'partial', 'noise', 'heading', 'dismissed'].includes(selected.status) ? (
              <input
                key={selected.id}
                value={draftFor(selected)}
                onChange={e => setDrafts(d => ({ ...d, [selected.id]: e.target.value }))}
                autoCapitalize="words"
                aria-label="Item name to add"
                className="mt-1.5 w-full rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-[17px] font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
              />
            ) : (
              <div className="mt-0.5 text-[17px] font-semibold">“{selected.text}”</div>
            )}
            {(['skipped', 'partial', 'noise', 'heading', 'dismissed'].includes(selected.status)) && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => onAdd(selected, draftFor(selected))}
                  className="btn flex-1 py-3 rounded-2xl bg-white text-ink-950 text-[15px]"
                >
                  <PlusIcon size={16} strokeWidth={2.4} />
                  Add to list
                </button>
                {(selected.status === 'skipped' || selected.status === 'partial') && (
                  <button
                    type="button"
                    onClick={() => onStatus(selected.id, 'dismissed')}
                    className="btn px-5 py-3 rounded-2xl bg-white/10 text-white text-[15px]"
                  >
                    Not needed
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-white/70">
            <Legend className="border-brand-400 bg-brand-400/15" label="On your list" />
            <Legend className="border-amber-400 bg-amber-400/30" label={`Not on list (${skipped.length})`} />
            <Legend className="border-ink-300 border-dashed" label="Ignored" />
          </div>
        )}
      </div>
    </div>
  )
}

/** A skipped / ignored line, editable before it's added. */
function EditableLineRow({ line, tone, addLabel, onAdd, onDismiss }) {
  const [text, setText] = useState(() => line.suggestion || lineToItemText(line))
  const skipped = tone === 'skipped'
  const submit = () => text.trim() && onAdd(text)
  // Show where the suggestion came from when it isn't just the line as read.
  const context = line.status === 'partial'
    ? `left over from “${line.text}”`
    : (line.suggestion && line.suggestion.toLowerCase() !== line.text.toLowerCase() ? `written “${line.text}”` : null)
  return (
    <li
      className={
        'pl-1.5 pr-1.5 py-1.5 rounded-2xl ' +
        (skipped ? 'bg-amber-50 border border-amber-200/70' : 'bg-ink-50')
      }
    >
      {(context || line.guessed) && (
        <div className="px-2 pt-0.5 text-[11px] text-ink-400 truncate">
          {line.guessed && <span className="mr-1 font-semibold text-amber-700">Best guess ·</span>}
          {context}
        </div>
      )}
      <div className="flex items-center gap-2">
      <input
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.currentTarget.blur(); submit() } }}
        autoCapitalize="words"
        enterKeyHint="done"
        aria-label={`Edit before adding: ${line.text}`}
        className={
          'flex-1 min-w-0 rounded-xl bg-transparent px-2 py-1.5 text-[16px] focus:outline-none focus:bg-white focus:ring-2 transition ' +
          (skipped ? 'text-ink-900 focus:ring-amber-300' : 'text-ink-500 focus:ring-ink-200')
        }
      />
      <button
        type="button"
        onClick={submit}
        disabled={!text.trim()}
        className={
          'flex-none h-8 px-2.5 inline-flex items-center gap-1 rounded-full text-xs font-semibold active:scale-90 disabled:opacity-40 transition ' +
          (skipped ? 'bg-ink-950 text-white' : 'bg-white border border-ink-950/10 text-ink-700')
        }
      >
        <PlusIcon size={13} strokeWidth={2.4} />
        {addLabel}
      </button>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={`Not needed: ${line.text}`}
          className="flex-none w-8 h-8 flex items-center justify-center rounded-full text-ink-300 active:text-ink-600 transition"
        >
          <XIcon size={15} />
        </button>
      )}
      </div>
    </li>
  )
}

function Legend({ className, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={'w-3.5 h-3 rounded-[3px] border-2 ' + className} />
      {label}
    </span>
  )
}

function SnapGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M8 10h8M8 14h5" />
    </svg>
  )
}
