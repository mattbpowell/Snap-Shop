import { useEffect, useMemo, useState } from 'react'
import { CategorySection } from './CategorySection.jsx'
import { SwipeableListItem } from './SwipeableListItem.jsx'
import { groupByCategory, CATEGORIES } from '../utils/categories.js'
import { printList } from '../utils/printList.js'
import { PrintIcon } from './icons.jsx'
import { keepScreenAwake } from '../lib/platform.js'

export function InStoreMode({ list, onBack, onToggle, onClearChecked, onNewList }) {
  const [showCategoryBreakdown, setShowCategoryBreakdown] = useState(false)

  // ── Keep screen awake while shopping ──────────────────────────────────────
  // Delegated to platform.js: uses Capacitor's KeepAwake plugin on iOS/Android
  // and the Web Wake Lock API in the PWA. The web wake lock is released when
  // the tab loses visibility, so we re-acquire on visibilitychange. The native
  // KeepAwake plugin survives backgrounding — the visibility re-acquire is a
  // no-op cost there but harmless.
  useEffect(() => {
    let release = null
    let cancelled = false

    const acquire = async () => {
      const next = await keepScreenAwake()
      if (cancelled) {
        // Effect torn down before lock resolved — release immediately.
        next?.()
        return
      }
      // Replace any prior lock (idempotent on the native side, prevents
      // double-locks on the web side after a visibilitychange round-trip).
      if (release) { try { await release() } catch {} }
      release = next
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') acquire()
    }

    acquire()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (release) release().catch(() => {})
    }
  }, [])

  const items = list.items
  const total = items.length
  const doneCount = items.filter(i => i.checked).length
  const remaining = total - doneCount
  const progressPct = total > 0 ? Math.round((doneCount / total) * 100) : 0

  const handleToggle = (id) => {
    onToggle(id)
    if (navigator.vibrate) navigator.vibrate(40)
  }

  const handleClearChecked = () => {
    onClearChecked()
    if (navigator.vibrate) navigator.vibrate([40, 30, 40])
  }

  // Build category order: known categories first (in store layout order), then any extras
  const presentCategories = useMemo(() => {
    const seen = new Set(items.map(i => i.category))
    return [
      ...CATEGORIES.filter(c => seen.has(c)),
      ...Array.from(seen).filter(c => !CATEGORIES.includes(c)),
    ]
  }, [items])

  const groups = useMemo(
    () => groupByCategory(items, presentCategories),
    [items, presentCategories]
  )

  const categoryStats = useMemo(() => {
    return groups.map(g => ({
      name: g.name,
      total: g.items.length,
      done: g.items.filter(i => i.checked).length,
    }))
  }, [groups])

  return (
    <div className="flex flex-col bg-paper h-[100dvh] select-none">

      {/* Sticky progress header */}
      <button
        className="sticky top-0 z-10 w-full glass border-x-0 border-t-0 border-b border-ink-950/[0.06] px-5 text-left"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.9rem)',
          paddingBottom: '0.9rem',
        }}
        onClick={() => setShowCategoryBreakdown(v => !v)}
        aria-label="Toggle aisle breakdown"
      >
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">Shopping</div>
            <div className="display text-[26px] leading-tight font-extrabold text-ink-950">
              {remaining === 0 ? 'All done! 🎉' : <><span className="tabular-nums">{remaining}</span> to go</>}
            </div>
          </div>
          <span className="mb-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ink-50 text-xs font-semibold text-ink-500">
            By aisle
            <span className={'transition-transform ' + (showCategoryBreakdown ? 'rotate-180' : '')}>▾</span>
          </span>
        </div>

        <div className="mt-3 h-2 bg-ink-100 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-500 ease-out shadow-[0_0_12px_rgba(20,176,98,0.5)]"
            style={{ width: `${progressPct}%` }}
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          />
        </div>

        {showCategoryBreakdown && (
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 animate-fade-up">
            {categoryStats.map(({ name, total: catTotal, done: catDone }) => {
              const catRemaining = catTotal - catDone
              return (
                <div key={name} className="flex justify-between text-xs">
                  <span className="text-ink-600 truncate">{name}</span>
                  <span className={catRemaining === 0 ? 'text-brand-600 font-semibold' : 'text-ink-400'}>
                    {catRemaining === 0 ? '✓' : `${catRemaining} left`}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </button>

      {/* Scrollable grouped list */}
      <div className="flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 pb-32">
        {groups.map((g, gi) => (
          <CategorySection
            key={g.name}
            index={gi}
            name={g.name}
            items={g.items}
            mode="store"
            onToggle={handleToggle}
            RowComponent={SwipeableListItem}
          />
        ))}

        {items.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-ink-400">
            <span className="text-4xl mb-2">🛒</span>
            <p className="text-sm">No items — snap a list to get started.</p>
          </div>
        )}

        {remaining === 0 && total > 0 && (
          <div className="mt-3 p-6 rounded-3xl bg-ink-950 text-white text-center shadow-lift animate-pop-in">
            <div className="text-4xl mb-2">🛍️</div>
            <div className="display text-xl font-extrabold">Cart complete</div>
            <p className="mt-1 text-sm text-white/60">Every item checked. Nice run.</p>
            <button
              onClick={onNewList}
              className="btn mt-4 w-full py-3.5 rounded-2xl bg-white text-ink-950"
            >
              Snap a new list
            </button>
          </div>
        )}
      </div>

      {/* Bottom action bar */}
      <div className="fixed bottom-0 left-0 right-0 glass border-x-0 border-b-0 border-t border-ink-950/[0.06] px-4 pt-3 flex gap-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+14px)]">
        <button
          aria-label="Print list"
          title="Print list"
          onClick={() => printList(list)}
          disabled={items.length === 0}
          className="flex-none w-[52px] min-h-[52px] rounded-2xl bg-white border border-ink-950/[0.06] text-ink-600 flex items-center justify-center active:scale-95 disabled:opacity-40 transition"
        >
          <PrintIcon size={20} />
        </button>
        {doneCount > 0 && (
          <button
            className="btn flex-1 min-h-[52px] rounded-2xl bg-white border border-ink-950/[0.06] text-ink-700 text-[15px]"
            onClick={handleClearChecked}
          >
            Clear {doneCount} checked
          </button>
        )}
        <button
          className="btn-primary flex-1 min-h-[52px] rounded-2xl text-[15px]"
          onClick={onBack}
        >
          Edit list
        </button>
      </div>
    </div>
  )
}
