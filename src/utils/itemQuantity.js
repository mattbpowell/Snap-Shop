/**
 * Decide an item's quantity from a snap.
 *
 * Sources, strongest first:
 *   1. the amount written on the item's own row of the snap (OCR text —
 *      rows rejoined by joinRowFragments, so a typed amount column counts)
 *   2. the model's `quantity` field (it sees the photo, so it can recover an
 *      amount OCR dropped) — only when the source has amounts at all
 *      (`trustModel`), because on a list with no numbers it invents them
 *   (3. an amount inside the item name — handled later by useList)
 *
 * A pack size ("6-Pack") is part of the product: it goes on the NAME and the
 * count stays the quantity ("Sparkling Water 6-Pack" · 2 ea).
 * When 1 and 2 disagree, `conflict` says so and the item gets flagged.
 */
import { extractQuantity, parseAmountOnly, parseQuantityString } from './quantity.js'
import { lineForItem } from './coverage.js'

function fromModel(raw) {
  const t = String(raw || '').trim()
  if (!t) return null
  const only = parseAmountOnly(t)
  if (only) return only
  const viaName = extractQuantity(`item ${t}`)
  return viaName.quantity ? { quantity: viaName.quantity } : null
}

const same = (a, b) => {
  const pa = parseQuantityString(a)
  const pb = parseQuantityString(b)
  return pa.amount === pb.amount && pa.unit === pb.unit
}

/**
 * Does the source contain any written amount at all? The model's quantity
 * field is only trusted when it does — on a list with no numbers the model
 * will happily invent "2" and "1" (seen in evaluation).
 */
export function sourceHasAmounts(ocrLines) {
  return (ocrLines || []).some(l => {
    const t = String(l?.text ?? l ?? '')
    // Real amounts only — a stray digit ("2% Milk", "Nov 13", "7UP") isn't evidence.
    return Boolean(extractQuantity(t).quantity || parseAmountOnly(t))
  })
}

export function resolveQuantity({ name, parents = [], modelQuantity }, ocrLines, { trustModel = true } = {}) {
  // Ingredients generated for a dish aren't on the snap and have no amount.
  if (parents.length) return { name, quantity: null, conflict: null }

  let row = null
  let pack = null
  const line = lineForItem({ name }, ocrLines)
  if (line) {
    const r = extractQuantity(line)
    row = r.quantity
    pack = r.name.match(/\b(\d+-Pack)\b/i)?.[1] || null
  }

  const model = trustModel ? fromModel(modelQuantity) : null
  if (model?.pack && !pack) pack = model.pack

  const quantity = row || model?.quantity || null
  const conflict = row && model?.quantity && !same(row, model.quantity)
    ? { snap: row, ai: model.quantity }
    : null
  const withPack = pack && !/\bpack\b/i.test(name) ? `${name} ${pack}` : name
  return { name: withPack, quantity, conflict }
}
