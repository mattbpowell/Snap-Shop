import { useKeyboardInset } from '../hooks/useKeyboardInset.js'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { COMMON_UNITS, UNITS, formatAmount, formatQuantity, parseQuantityString, stepFor } from '../utils/quantity.js'
import { useSuppressDock } from '../lib/nativeDock.js'
import { XIcon } from './icons.jsx'

/**
 * Bottom sheet for an item's quantity: amount (stepper or typed) + unit.
 * onSave(quantityString | null) — null clears it.
 */
export function QuantitySheet({ itemName, quantity, onSave, onClose }) {
  useSuppressDock()
  const keyboard = useKeyboardInset()
  const initial = parseQuantityString(quantity)
  const [amount, setAmount] = useState(initial.amount ?? 1)
  const [text, setText] = useState(formatAmount(initial.amount ?? 1))
  const [unit, setUnit] = useState(initial.unit || 'ea')
  const [showAll, setShowAll] = useState(!COMMON_UNITS.includes(initial.unit || 'ea'))
  const sheetRef = useRef(null)

  useEffect(() => { sheetRef.current?.focus() }, [])

  const setBoth = (n) => {
    const v = Math.max(0, Math.round(n * 100) / 100)
    setAmount(v)
    setText(formatAmount(v))
  }
  const step = stepFor(unit)

  const onType = (raw) => {
    setText(raw)
    const n = Number(String(raw).replace(',', '.'))
    if (Number.isFinite(n)) setAmount(n)
  }

  const save = () => {
    onSave(formatQuantity(amount, unit))
    onClose()
  }
  const clear = () => {
    onSave(null)
    onClose()
  }

  const units = showAll ? UNITS : COMMON_UNITS

  // Portal so animated ancestors (their transforms) can't trap the sheet.
  return createPortal(
    <>
      <div className="fixed inset-0 z-[60] bg-ink-950/40 animate-fade-up" onClick={onClose} aria-hidden />
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Quantity for ${itemName}`}
        className="fixed bottom-0 left-0 right-0 z-[61] bg-white rounded-t-[28px] shadow-lift px-5 pt-3 outline-none animate-fade-up"
        style={{
          bottom: keyboard,
          paddingBottom: keyboard ? '1rem' : 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)',
          transition: 'bottom 220ms ease-out',
        }}
      >
        <div className="w-10 h-1 bg-ink-200 rounded-full mx-auto mb-3" aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Quantity</div>
            <div className="display text-lg font-bold text-ink-950 truncate">{itemName}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-ink-50 text-ink-500 flex items-center justify-center active:scale-90 transition">
            <XIcon size={16} />
          </button>
        </div>

        {/* Amount stepper */}
        <div className="mt-4 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setBoth(amount - step)}
            disabled={amount - step <= 0}
            aria-label="Less"
            className="w-14 h-14 rounded-full bg-ink-50 text-ink-950 text-3xl font-light flex items-center justify-center active:scale-90 disabled:opacity-30 transition"
          >
            −
          </button>
          <div className="flex items-baseline gap-2">
            <input
              value={text}
              onChange={e => onType(e.target.value)}
              onBlur={() => setText(formatAmount(amount))}
              onFocus={e => e.target.select()}
              inputMode="decimal"
              aria-label="Amount"
              className="w-24 text-center display text-[44px] leading-none font-extrabold text-ink-950 bg-transparent focus:outline-none"
            />
            <span className="display text-xl font-bold text-ink-400">{unit}</span>
          </div>
          <button
            type="button"
            onClick={() => setBoth(amount + step)}
            aria-label="More"
            className="w-14 h-14 rounded-full bg-ink-950 text-white text-3xl font-light flex items-center justify-center active:scale-90 transition"
          >
            +
          </button>
        </div>

        {/* Units */}
        <div className="mt-5 grid grid-cols-4 gap-2">
          {units.map(u => (
            <button
              key={u}
              type="button"
              onClick={() => setUnit(u)}
              aria-pressed={unit === u}
              className={
                'h-11 rounded-2xl text-[15px] font-semibold transition active:scale-95 ' +
                (unit === u ? 'bg-ink-950 text-white shadow-lift' : 'bg-ink-50 text-ink-700')
              }
            >
              {u}
            </button>
          ))}
        </div>
        {!showAll && (
          <button type="button" onClick={() => setShowAll(true)} className="mt-2 w-full text-sm font-semibold text-ink-400 py-1.5">
            More units
          </button>
        )}

        <div className="mt-4 flex gap-2.5">
          {quantity && (
            <button type="button" onClick={clear} className="btn-secondary px-5 py-3.5 rounded-2xl text-[15px]">
              Clear
            </button>
          )}
          <button type="button" onClick={save} disabled={!(amount > 0)} className="btn-primary flex-1 py-3.5 rounded-2xl text-[15px]">
            Set {formatQuantity(amount, unit) || ''}
          </button>
        </div>
      </div>
    </>,
    document.body
  )
}
