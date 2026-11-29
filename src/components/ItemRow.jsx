import { useEffect, useRef, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { CheckIcon, FlagIcon, GripIcon, SparkleFilledIcon, XIcon } from './icons.jsx'
import { SuggestionsPanel } from './SuggestionsPanel.jsx'
import { isAutoFlagNote } from './FlaggedItemsSection.jsx'
import { QuantitySheet } from './QuantitySheet.jsx'

export function ItemRow({
  item,
  onToggle,
  onRename,
  onDelete,
  mode,
  onSuggest,
  onAddItems,
  onReplaceItems,
  onNestItems,
  onSetQuantity,
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [showQty, setShowQty] = useState(false)
  const [draft, setDraft] = useState(item.name)
  const [showSuggest, setShowSuggest] = useState(false)
  const inputRef = useRef(null)

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.id,
    data: { item },
    disabled: mode !== 'review',
  })

  useEffect(() => { setDraft(item.name) }, [item.name])
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  const commit = () => {
    const next = draft.trim()
    if (next && next !== item.name) onRename?.(next)
    else setDraft(item.name)
    setIsEditing(false)
  }

  if (mode === 'review') {
    // Suggestions route through Apple Foundation Models on native iOS,
    // through the cloud (Anthropic) or Ollama on web. The hook decides
    // which to call at runtime; the button is always shown.
    const canSuggest = typeof onSuggest === 'function' && !isEditing
    return (
      <div className="border-b border-ink-950/[0.05] last:border-b-0">
        <div
          ref={setNodeRef}
          className={
            'group flex items-center gap-2 pl-3 pr-2.5 py-3 transition-opacity ' +
            (isDragging ? 'opacity-40' : 'opacity-100')
          }
        >
          {/* Drag handle */}
          <button
            type="button"
            aria-label="Drag to recategorize"
            className="flex-none w-6 h-6 flex items-center justify-center text-ink-200 active:text-ink-500 cursor-grab active:cursor-grabbing touch-none"
            {...listeners}
            {...attributes}
          >
            <GripIcon size={16} />
          </button>

          <div className="flex-1 min-w-0">
            {isEditing ? (
              <input
                ref={inputRef}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={e => {
                  if (e.key === 'Enter') commit()
                  if (e.key === 'Escape') { setDraft(item.name); setIsEditing(false) }
                }}
                className="input-base py-1.5"
              />
            ) : (
              <button type="button" onClick={() => setIsEditing(true)} className="text-left w-full">
                <div className="text-[15px] font-medium text-ink-950 truncate flex items-center gap-1.5">
                  {item.flagged && <FlagIcon size={13} className="text-amber-600 flex-none" />}
                  <span className="truncate">{item.name}</span>
                </div>
                {item.note && !isAutoFlagNote(item.note) && (
                  <div className="mt-0.5 text-xs text-ink-400 truncate">{item.note}</div>
                )}
              </button>
            )}
          </div>

          {onSetQuantity && !isEditing && (
            <button
              type="button"
              onClick={() => setShowQty(true)}
              aria-label={item.quantity ? `Quantity ${item.quantity}, change` : `Add quantity for ${item.name}`}
              className={
                'flex-none h-8 px-2.5 rounded-full text-xs font-semibold tabular-nums transition active:scale-90 ' +
                (item.quantity ? 'bg-ink-950 text-white' : 'text-ink-300 border border-dashed border-ink-200')
              }
            >
              {item.quantity || '+ qty'}
            </button>
          )}

          {canSuggest && (
            <button
              type="button"
              onClick={() => setShowSuggest(s => !s)}
              aria-label={`Suggest specific items for ${item.name}`}
              aria-expanded={showSuggest}
              title="Suggest more specific items"
              className={
                'flex-none h-8 px-2.5 inline-flex items-center gap-1 rounded-full text-xs font-semibold transition active:scale-90 ' +
                (showSuggest
                  ? 'bg-ai animate-shimmer text-white shadow-glow'
                  : 'text-ai-violet bg-ai-violet/[0.08]')
              }
            >
              <SparkleFilledIcon size={13} />
              <span className="hidden sm:inline">Specify</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${item.name}`}
            className="flex-none w-8 h-8 flex items-center justify-center rounded-full text-ink-300 active:text-red-500 active:bg-red-50 transition"
          >
            <XIcon size={16} />
          </button>
        </div>

        {showQty && (
          <QuantitySheet
            itemName={item.name}
            quantity={item.quantity}
            onSave={q => onSetQuantity?.(q)}
            onClose={() => setShowQty(false)}
          />
        )}

        {showSuggest && canSuggest && (
          <SuggestionsPanel
            itemName={item.name}
            itemNote={item.note}
            onSuggest={onSuggest}
            onAddItems={items => onAddItems?.(items)}
            onReplaceItems={items => onReplaceItems?.(item.id, items)}
            onNestItems={onNestItems ? (items, parentName) => onNestItems(item.id, items, parentName) : undefined}
            onClose={() => setShowSuggest(false)}
          />
        )}
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={item.checked}
      className={
        'w-full flex items-center gap-3.5 px-4 min-h-[62px] border-b border-ink-950/[0.05] last:border-b-0 text-left transition-colors ' +
        (item.checked ? 'bg-paper/60' : 'bg-white active:bg-ink-50')
      }
    >
      <span
        key={item.checked ? 'on' : 'off'}
        className={
          'flex-none w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-150 ' +
          (item.checked
            ? 'bg-brand-500 text-white animate-check-pop shadow-[0_4px_12px_-2px_rgba(20,176,98,0.6)]'
            : 'bg-white border-2 border-ink-200 text-transparent')
        }
      >
        <CheckIcon size={15} strokeWidth={2.5} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5">
          {item.flagged && !item.checked && (
            <FlagIcon size={13} className="text-amber-600 flex-none" />
          )}
          <span className={'block text-[15px] font-medium truncate transition-colors ' + (item.checked ? 'line-through decoration-2 decoration-ink-300 text-ink-300' : 'text-ink-950')}>
            {item.name}
          </span>
          {item.quantity && (
            <span className={'text-sm font-normal ' + (item.checked ? 'text-ink-200 line-through' : 'text-ink-400')}>
              {item.quantity}
            </span>
          )}
        </span>
        {item.note && !isAutoFlagNote(item.note) && (
          <span className={'block mt-0.5 text-xs truncate ' + (item.checked ? 'text-ink-200' : 'text-ink-400')}>
            {item.note}
          </span>
        )}
      </span>
    </button>
  )
}
