import { useEffect, useRef, useState } from 'react'
import { CheckIcon, FlagIcon, SparkleFilledIcon, XIcon } from './icons.jsx'
import { SuggestionsPanel } from './SuggestionsPanel.jsx'

// Legacy auto-note from older builds ("Double-check — tap ✨ for options").
// It's redundant inside this section (the buttons say it), so hide it.
export function isAutoFlagNote(note) {
  return typeof note === 'string' && /^double-check/i.test(note.trim())
}

/**
 * "Double-check" section above the categorized list. Each flagged entry has
 * three explicit actions:
 *   ✓ Keep     — it's right; unflag it and file it under its aisle
 *   ✦ Options  — ask the on-device model for specific picks (inline panel)
 *   ✕          — remove it
 * Tapping the name edits it. "Keep all" accepts everything at once.
 *
 * Props:
 *   items         — flagged items
 *   onResolve     — (id, name) => void   unflag (optionally renamed)
 *   onDismiss     — (id) => void         delete
 *   onAcceptAll   — () => void
 *   onSuggest, onAddItems, onReplaceItems, onNestItems — SuggestionsPanel wiring
 */
export function FlaggedItemsSection({
  items,
  onResolve,
  onDismiss,
  onAcceptAll,
  onSuggest,
  onAddItems,
  onReplaceItems,
  onNestItems,
}) {
  if (!items?.length) return null
  return (
    <section className="mb-4 rounded-3xl border border-amber-200/80 bg-gradient-to-b from-amber-50 to-white p-4 shadow-soft animate-fade-up">
      <header className="mb-3 flex items-center gap-2.5">
        <span
          className="flex-none w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center"
          aria-hidden="true"
        >
          <FlagIcon size={15} strokeWidth={2.2} />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="display text-[15px] font-bold text-amber-950">
            Double-check {items.length === 1 ? '1 item' : `${items.length} items`}
          </h3>
          <p className="text-xs text-amber-800/75">Keep it, refine it, or remove it.</p>
        </div>
        {onAcceptAll && items.length > 1 && (
          <button
            type="button"
            onClick={onAcceptAll}
            className="flex-none inline-flex items-center gap-1 h-8 px-3 rounded-full bg-ink-950 text-white text-xs font-semibold active:scale-95 transition"
          >
            <CheckIcon size={13} strokeWidth={2.6} />
            Keep all
          </button>
        )}
      </header>
      <div className="space-y-2">
        {items.map(item => (
          <FlaggedItemCard
            key={item.id}
            item={item}
            onResolve={(name) => onResolve?.(item.id, name)}
            onDismiss={onDismiss ? () => onDismiss(item.id) : undefined}
            onSuggest={onSuggest}
            onAddItems={onAddItems}
            onReplaceItems={onReplaceItems ? (chosen) => onReplaceItems(item.id, chosen) : undefined}
            onNestItems={onNestItems ? (chosen, parentName) => onNestItems(item.id, chosen, parentName) : undefined}
          />
        ))}
      </div>
    </section>
  )
}

function FlaggedItemCard({ item, onResolve, onDismiss, onSuggest, onAddItems, onReplaceItems, onNestItems }) {
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState(item.name)
  const [showOptions, setShowOptions] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => { setEditValue(item.name) }, [item.name])
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  const save = () => {
    const trimmed = editValue.trim()
    if (!trimmed) return
    onResolve(trimmed)
    setIsEditing(false)
  }

  const note = isAutoFlagNote(item.note) ? null : item.note
  const showOriginal = item.original && item.original.toLowerCase() !== item.name.toLowerCase()
  const canSuggest = typeof onSuggest === 'function'

  return (
    <div className="rounded-2xl bg-white border border-amber-200/70 overflow-hidden">
      <div className="px-3.5 pt-3 pb-2.5">
        {isEditing ? (
          <input
            ref={inputRef}
            value={editValue}
            onChange={e => setEditValue(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') save()
              if (e.key === 'Escape') { setEditValue(item.name); setIsEditing(false) }
            }}
            onBlur={save}
            autoCapitalize="words"
            className="input-base py-2"
            aria-label="Item name"
          />
        ) : (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="block w-full min-w-0 text-left"
            aria-label={`Edit ${item.name}`}
          >
            <span className="block text-[15px] font-semibold text-ink-950 truncate">
              {item.name}
              {item.quantity && <span className="ml-1.5 text-sm text-ink-400 font-normal">{item.quantity}</span>}
            </span>
            {(note || showOriginal) && (
              <span className="block text-xs text-ink-400 truncate mt-0.5">
                {note}
                {note && showOriginal ? ' · ' : ''}
                {showOriginal && <>written “{item.original}”</>}
              </span>
            )}
          </button>
        )}

        {!isEditing && (
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onResolve(item.name)}
              aria-label={`Keep ${item.name}`}
              className="h-8 px-2.5 inline-flex items-center gap-1 rounded-full bg-brand-50 text-brand-700 text-xs font-semibold active:scale-90 transition"
            >
              <CheckIcon size={13} strokeWidth={2.6} />
              Keep
            </button>
            {canSuggest && (
              <button
                type="button"
                onClick={() => setShowOptions(s => !s)}
                aria-expanded={showOptions}
                aria-label={`Options for ${item.name}`}
                className={
                  'h-8 px-2.5 inline-flex items-center gap-1 rounded-full text-xs font-semibold active:scale-90 transition ' +
                  (showOptions ? 'bg-ai animate-shimmer text-white shadow-glow' : 'bg-ai-violet/[0.08] text-ai-violet')
                }
              >
                <SparkleFilledIcon size={12} />
                Options
              </button>
            )}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label={`Remove ${item.name}`}
                className="ml-auto w-8 h-8 flex items-center justify-center rounded-full text-ink-300 active:text-red-500 active:bg-red-50 transition"
              >
                <XIcon size={15} />
              </button>
            )}
          </div>
        )}
      </div>

      {showOptions && canSuggest && (
        <div className="border-t border-amber-100">
          <SuggestionsPanel
            itemName={item.name}
            itemNote={note}
            onSuggest={onSuggest}
            onAddItems={chosen => { onAddItems?.(chosen); onResolve(item.name) }}
            onReplaceItems={chosen => onReplaceItems?.(chosen)}
            onNestItems={onNestItems ? (chosen, parentName) => { onNestItems(chosen, parentName); onResolve(item.name) } : undefined}
            onClose={() => setShowOptions(false)}
          />
        </div>
      )}
    </div>
  )
}
