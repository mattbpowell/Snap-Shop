/**
 * Merge a second snap's items into an existing list — no duplicates.
 *
 * Two items are the SAME product when their cleaned names match:
 *   canonical name (OJ → Orange Juice) · lowercase · no punctuation ·
 *   each word singularized ("tomatoes" ~ "tomatos" ~ "tomato", "eggs" ~ "egg")
 *   · or one edit apart for longer names (handwriting slips).
 * Pack sizes stay distinct ("Coke 6-Pack" ≠ "Coke 12-Pack").
 *
 * For a duplicate the EXISTING item wins (keeps its id, check-off state and
 * edits, so Shop together keeps syncing). From the incoming copy we take:
 *   • a quantity, when the existing item has none
 *   • extra dish links ("for Tacos" + "for Chili" → "for Tacos, Chili")
 * When BOTH have different quantities we don't guess — it's returned as a
 * conflict for the user to decide (keep / use new / add together).
 */
import { normalizeItemName } from './canonicalNames.js'
import { editDistance } from './productCleanup.js'
import { formatQuantity, parseQuantityString } from './quantity.js'

function singular(w) {
  if (w.length <= 3 || /ss$/.test(w)) return w
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y'
  if (/(oes|ches|shes|xes)$/.test(w)) return w.slice(0, -2)
  if (/s$/.test(w)) return w.slice(0, -1)
  return w
}

export function itemKey(name) {
  return String(normalizeItemName(String(name || '')) || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9%]+/)
    .filter(Boolean)
    .map(singular)
    .join(' ')
}

export function sameProduct(a, b) {
  const ka = itemKey(a)
  const kb = itemKey(b)
  if (!ka || !kb) return false
  if (ka === kb) return true
  // Different numbers mean different products (6-Pack vs 12-Pack, 1% vs 2%).
  if ((ka.match(/\d+/g) || []).join() !== (kb.match(/\d+/g) || []).join()) return false
  const ca = ka.replace(/ /g, '')
  const cb = kb.replace(/ /g, '')
  if (ca === cb) return true // "tooth picks" ~ "toothpicks"
  return Math.min(ca.length, cb.length) >= 6 && editDistance(ca, cb) <= 1
}

/** "for Tacos, Chili" ↔ ['Tacos', 'Chili'] */
const dishesOf = (note) =>
  typeof note === 'string' && note.startsWith('for ')
    ? note.slice(4).split(',').map(s => s.trim()).filter(Boolean)
    : []

function sumQuantities(a, b) {
  const pa = parseQuantityString(a)
  const pb = parseQuantityString(b)
  if (pa.amount == null || pb.amount == null || pa.unit !== pb.unit) return null
  return formatQuantity(pa.amount + pb.amount, pa.unit)
}

function sameQuantity(a, b) {
  const pa = parseQuantityString(a)
  const pb = parseQuantityString(b)
  return pa.amount === pb.amount && pa.unit === pb.unit
}

/**
 * @returns {{
 *   additions: item[],                       // genuinely new items, in order
 *   patches: Map<existingId, partialItem>,   // quantity fill-ins, dish links
 *   duplicates: { id, name, incomingName }[],// what was merged (for the summary)
 *   conflicts: { id, name, existing, incoming, combined }[],
 * }}
 */
export function planMerge(existingItems, incomingItems) {
  const additions = []
  const patches = new Map()
  const duplicates = []
  const conflicts = []
  const pool = [...(existingItems || [])] // existing + additions so far

  for (const inc of incomingItems || []) {
    const match = pool.find(e => sameProduct(e.name, inc.name))
    if (!match) {
      additions.push(inc)
      pool.push(inc)
      continue
    }
    if (additions.includes(match)) continue // repeated inside the new snap itself

    duplicates.push({ id: match.id, name: match.name, incomingName: inc.name })
    const patch = { ...(patches.get(match.id) || {}) }

    // Dish links: union.
    const had = dishesOf(match.note)
    const extra = dishesOf(inc.note).filter(d => !had.some(h => h.toLowerCase() === d.toLowerCase()))
    if (extra.length && (had.length || !match.note)) patch.note = `for ${[...had, ...extra].join(', ')}`

    // Quantity: fill a gap silently; a real disagreement goes to the user.
    const eq = patch.quantity ?? match.quantity
    if (inc.quantity && !eq) {
      patch.quantity = inc.quantity
    } else if (inc.quantity && eq && !sameQuantity(eq, inc.quantity)) {
      if (!conflicts.some(c => c.id === match.id)) {
        conflicts.push({ id: match.id, name: match.name, existing: eq, incoming: inc.quantity, combined: sumQuantities(eq, inc.quantity) })
      }
    }
    if (Object.keys(patch).length) patches.set(match.id, patch)
  }
  return { additions, patches, duplicates, conflicts }
}
