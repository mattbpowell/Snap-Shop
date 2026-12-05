import { useCallback, useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'
import { CategorySection } from './CategorySection.jsx'
import { CATEGORIES, groupByCategory } from '../utils/categories.js'
import { CartIcon, HomeIcon, PlusIcon, PrintIcon, TrashIcon } from './icons.jsx'
import { dockCtaStyle } from './BottomNav.jsx'
import { useDockCollapsed } from '../hooks/useDockCollapsed.js'
import { useClaude } from '../hooks/useClaude.js'
import { printList } from '../utils/printList.js'
import { FlaggedItemsSection, isAutoFlagNote } from './FlaggedItemsSection.jsx'
import { SnapCoverageCard } from './SnapCoverage.jsx'
import { listSources } from '../hooks/useList.js'
import { AppendSummary } from './AppendSummary.jsx'
import { categorizeItem } from '../utils/categorizer.js'

export function ReviewScreen({ list, onRename, onDelete, onAddItem, onStart, onDiscard, onCoverageStatus, onHome, onAddSnap, appendResult, onDismissAppendResult }) {
  const { suggestExpansions } = useClaude()
  const dockCollapsed = useDockCollapsed()
  const [newCategory, setNewCategory] = useState('')
  const [draggedItem, setDraggedItem] = useState(null)
  const [overCategory, setOverCategory] = useState(null)

  // Stable identity so SuggestionsPanel's effect doesn't re-fire on every parent render.
  const handleSuggest = useCallback(
    (itemName) => suggestExpansions(itemName),
    [suggestExpansions]
  )
  const handleAddItems = useCallback(
    (items) => items.forEach(s => onAddItem(s.category, s.name)),
    [onAddItem]
  )
  const handleReplaceItems = useCallback(
    (id, items) => {
      onDelete(id)
      items.forEach(s => onAddItem(s.category, s.name))
    },
    [onDelete, onAddItem]
  )
  // Nest: keep the parent ("Tacos"), add each ingredient with a "for Tacos" note
  // so the relationship is visible on every row in Review and Store mode.
  const handleNestItems = useCallback(
    (_parentId, items, parentName) => {
      const tag = `for ${parentName}`
      items.forEach(s =>
        onAddItem(s.category, s.name, { note: tag })
      )
    },
    [onAddItem]
  )

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } })
  )

  // Flagged items get a dedicated "double-check" section above the categorized list
  // and are excluded from the per-category groups to avoid duplicate display.
  const flaggedItems = list.items.filter(i => i.flagged)
  const cleanItems = list.items.filter(i => !i.flagged)

  const presentCategories = new Set(cleanItems.map(i => i.category))
  const displayOrder = [
    ...CATEGORIES.filter(c => presentCategories.has(c)),
    ...Array.from(presentCategories).filter(c => !CATEGORIES.includes(c)),
  ]
  const groups = groupByCategory(cleanItems, displayOrder)
  const missingCategories = CATEGORIES.filter(c => !presentCategories.has(c))

  // Unflag (optionally renamed). Keep real notes like "for Tacos"; drop only
  // the auto "double-check" note.
  const resolveItem = (item, name) => {
    onRename(item.id, {
      name: name ?? item.name,
      flagged: false,
      note: isAutoFlagNote(item.note) ? null : item.note,
    })
  }
  const handleResolveFlagged = (id, correctedName) => {
    const item = list.items.find(i => i.id === id)
    if (item) resolveItem(item, correctedName)
  }
  const handleAcceptAll = () => flaggedItems.forEach(i => resolveItem(i))

  // While dragging, show all categories (including empty ones) as drop targets
  const emptyDropZones = draggedItem
    ? CATEGORIES.filter(c => !presentCategories.has(c)).map(c => ({ name: c, items: [] }))
    : []

  const handleDragStart = ({ active }) => {
    setDraggedItem(list.items.find(i => i.id === active.id) ?? null)
  }

  const handleDragOver = ({ over }) => {
    setOverCategory(over?.id ?? null)
  }

  const handleDragEnd = ({ active, over }) => {
    setDraggedItem(null)
    setOverCategory(null)
    if (!over) return
    const item = list.items.find(i => i.id === active.id)
    if (item && item.category !== over.id) {
      onRename(active.id, { category: over.id })
    }
  }

  const addNewCategoryItem = () => {
    if (!newCategory) return
    onAddItem(newCategory, 'New item')
    setNewCategory('')
  }

  return (
    <div
      className="max-w-xl mx-auto px-4"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.5rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 13rem)',
      }}
    >
      <header className="mb-6 flex items-start justify-between gap-3 animate-fade-up">
        <div className="min-w-0">
          <h2 className="display text-[34px] leading-none font-extrabold text-ink-950">Your list</h2>
          <p className="mt-2 text-sm text-ink-400">
            <span className="font-semibold text-ink-700">{list.items.length} items</span>
            {flaggedItems.length > 0 && (
              <> · <span className="font-semibold text-amber-600">{flaggedItems.length} to check</span></>
            )}
            {' '}· tap to edit, hold to move
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              aria-label="Home"
              className="w-10 h-10 rounded-full bg-white border border-ink-950/[0.06] shadow-soft flex items-center justify-center text-ink-600 active:scale-90 transition"
            >
              <HomeIcon size={18} strokeWidth={1.9} />
            </button>
          )}
          <button
            type="button"
            onClick={() => printList(list)}
            disabled={list.items.length === 0}
            aria-label="Print list"
            className="w-10 h-10 rounded-full bg-white border border-ink-950/[0.06] shadow-soft flex items-center justify-center text-ink-600 active:scale-90 disabled:opacity-40 transition"
          >
            <PrintIcon size={17} />
          </button>
          <button
            type="button"
            onClick={onDiscard}
            aria-label="Discard list"
            className="w-10 h-10 rounded-full bg-white border border-ink-950/[0.06] shadow-soft flex items-center justify-center text-ink-600 active:scale-90 active:text-red-600 transition"
          >
            <TrashIcon size={17} />
          </button>
        </div>
      </header>

      {appendResult && (
        <AppendSummary result={appendResult} onDismiss={onDismissAppendResult} />
      )}

      {onAddSnap && (
        <button
          type="button"
          onClick={onAddSnap}
          className="w-full mb-4 flex items-center justify-center gap-2 h-12 rounded-2xl border border-dashed border-ink-950/20 bg-white/60 text-[15px] font-semibold text-ink-700 active:scale-[0.99] transition"
        >
          <span aria-hidden className="text-lg leading-none">＋</span>
          Add another snap
        </button>
      )}

      {listSources(list).length > 0 && onCoverageStatus && (
        <SnapCoverageCard
          sources={listSources(list)}
          onAddLine={(text) => onAddItem(categorizeItem(text), text)}
          onStatus={onCoverageStatus}
        />
      )}

      <FlaggedItemsSection
        items={flaggedItems}
        onResolve={handleResolveFlagged}
        onDismiss={onDelete}
        onAcceptAll={handleAcceptAll}
        onSuggest={handleSuggest}
        onAddItems={handleAddItems}
        onReplaceItems={handleReplaceItems}
        onNestItems={handleNestItems}
      />

      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        {groups.map((g, gi) => (
          <CategorySection
            key={g.name}
            index={gi}
            name={g.name}
            items={g.items}
            mode="review"
            isDropTarget={overCategory === g.name && draggedItem?.category !== g.name}
            onRename={(id, next) => onRename(id, { name: next })}
            onSetQuantity={(id, quantity) => onRename(id, { quantity })}
            onDelete={onDelete}
            onAddItem={(name) => onAddItem(g.name, name)}
            onSuggest={handleSuggest}
            onAddItems={handleAddItems}
            onReplaceItems={handleReplaceItems}
            onNestItems={handleNestItems}
          />
        ))}

        {emptyDropZones.map(g => (
          <CategorySection
            key={g.name}
            name={g.name}
            items={[]}
            mode="review"
            isDropTarget={overCategory === g.name}
          />
        ))}

        <DragOverlay dropAnimation={null}>
          {draggedItem ? (
            <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white ring-2 ring-ink-950 shadow-lift text-[15px] text-ink-950 font-semibold rotate-[-2deg]">
              {draggedItem.name}
              {draggedItem.quantity && (
                <span className="text-sm text-ink-400 font-normal">{draggedItem.quantity}</span>
              )}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {missingCategories.length > 0 && (
        <div className="mt-4 p-2.5 card flex gap-2 items-center">
          <select
            value={newCategory}
            onChange={e => setNewCategory(e.target.value)}
            className="input-base py-2"
          >
            <option value="">Add a category…</option>
            {missingCategories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={addNewCategoryItem}
            disabled={!newCategory}
            className="btn-primary px-4 py-2.5 rounded-xl text-sm"
          >
            <PlusIcon size={14} />
            Add
          </button>
        </div>
      )}

      <div
        className="fixed left-0 right-0 z-40 pr-5 pt-6 pointer-events-none bg-gradient-to-t from-paper from-55% via-paper/90 to-transparent"
        style={dockCtaStyle(dockCollapsed)}
      >
        <div className="max-w-xl mx-auto pointer-events-auto">
          <button
            type="button"
            onClick={onStart}
            disabled={list.items.length === 0}
            className="btn-primary w-full py-4 rounded-2xl text-[16px]"
          >
            <CartIcon size={19} strokeWidth={2} />
            Shop
          </button>
        </div>
      </div>
    </div>
  )
}
