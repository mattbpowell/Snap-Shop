/**
 * Quantities with units: "2 lb", "3 ea", "16 oz", "1 dozen".
 *
 * Stored on an item as a display string (`quantity: "2 lb"`) so every
 * existing surface (rows, print, store mode) keeps working.
 */

// Display order in the picker; first row is the everyday set.
export const UNITS = ['ea', 'lb', 'oz', 'pkg', 'can', 'bag', 'box', 'bunch', 'dozen', 'head', 'bottle', 'jar', 'gal', 'qt', 'L', 'g', 'kg']
export const COMMON_UNITS = UNITS.slice(0, 8)

// Units where half-steps make sense in the stepper.
const FRACTIONAL = new Set(['lb', 'oz', 'gal', 'qt', 'L', 'kg', 'g'])

const UNIT_ALIASES = {
  ea: 'ea', each: 'ea', ct: 'ea', count: 'ea', pc: 'ea', pcs: 'ea', piece: 'ea', pieces: 'ea',
  // Size words the model writes as an amount ("1 Medium") — a count.
  small: 'ea', medium: 'ea', large: 'ea', whole: 'ea',
  head: 'head', heads: 'head', clove: 'ea', cloves: 'ea', stalk: 'ea', stalks: 'ea',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', '#': 'lb',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  pkg: 'pkg', pkgs: 'pkg', pk: 'pkg', pack: 'pkg', packs: 'pkg', package: 'pkg', packages: 'pkg',
  can: 'can', cans: 'can',
  bag: 'bag', bags: 'bag',
  box: 'box', boxes: 'box',
  bunch: 'bunch', bunches: 'bunch',
  dozen: 'dozen', doz: 'dozen', dz: 'dozen',
  bottle: 'bottle', bottles: 'bottle', btl: 'bottle',
  jar: 'jar', jars: 'jar',
  gal: 'gal', gallon: 'gal', gallons: 'gal',
  qt: 'qt', quart: 'qt', quarts: 'qt',
  l: 'L', liter: 'L', liters: 'L', litre: 'L', litres: 'L',
  g: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg',
}

// "5 Spice Powder", "15 Bean Soup", "4 Cheese Pizza" — numbers that are part
// of a product name, not a count.
const NAME_NUMBER_WORDS = new Set([
  'spice', 'bean', 'grain', 'cheese', 'layer', 'minute', 'up', 'hour', 'day',
  'way', 'alarm', 'star', 'seasons', 'in', 'pepper', 'blade', 'pack',
])

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }

function toNumber(raw) {
  if (raw == null) return null
  const s = String(raw).trim()
  if (FRACTIONS[s] != null) return FRACTIONS[s]
  const mixed = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/)
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]]
  const frac = s.match(/^(\d+)\/(\d+)$/)
  if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2])
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function formatAmount(n) {
  if (n == null || !Number.isFinite(n)) return ''
  const whole = Math.floor(n)
  const rest = Math.round((n - whole) * 100) / 100
  const glyph = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[rest]
  if (glyph) return whole ? `${whole}${glyph}` : glyph
  return String(Math.round(n * 100) / 100)
}

export function formatQuantity(amount, unit) {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) return null
  return `${formatAmount(amount)} ${unit || 'ea'}`
}

/** "2 lb" → { amount: 2, unit: 'lb' }; tolerant of legacy free text. */
export function parseQuantityString(q) {
  if (!q) return { amount: null, unit: 'ea' }
  const m = String(q).trim().match(/^([\d.\/½¼¾⅓⅔]+)\s*([a-zA-Z#]+)?\.?$/)
  if (!m) return { amount: null, unit: 'ea' }
  const unit = m[2] ? UNIT_ALIASES[m[2].toLowerCase()] : 'ea'
  return { amount: toNumber(m[1]), unit: unit || 'ea' }
}

export function stepFor(unit) {
  return FRACTIONAL.has(unit) ? 0.5 : 1
}

// [count] [×] N-pack — "2 6-pack", "2x 6-packs", "6-pack", "12pk", "6 pack"
const PACK_RE = /(?:^|\s)(?:(\d{1,2})\s*[x×]?\s+)?(\d{1,2})\s*-?\s*(?:pack|pk|pck)s?\.?(?=\s|$)/i

const NUM = '(\\d+\\s*[½¼¾⅓⅔]|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|[½¼¾⅓⅔])'
const UNIT_WORD = '([a-zA-Z]+|#)'

/**
 * Pull a written quantity out of an item name.
 *   "2 lbs ground beef" → { name: "ground beef", quantity: "2 lb" }
 *   "ground beef 2lb"   → { name: "ground beef", quantity: "2 lb" }
 *   "eggs x2" / "2x eggs" / "eggs (2)" → quantity "2 ea"
 *   "3 apples"          → { name: "apples", quantity: "3 ea" }
 *   "2% milk", "7UP", "80/20 beef", "5 spice powder" → unchanged
 */
export function extractQuantity(rawName) {
  const name = String(rawName || '').trim()
  if (!name) return { name, quantity: null }
  let m

  // Pack sizes are part of the PRODUCT, the count is the quantity:
  //   "sparkling water 2 6-pack" → "sparkling water 6-Pack" · 2 ea
  //   "6-pack beer" / "beer 12pk" → "beer 6-Pack" / "beer 12-Pack" (no count)
  // A plural with no count ("3 packs") is a count of packages — left to the
  // unit rules below (pkg).
  if ((m = name.match(PACK_RE))) {
    const count = m[1] ? Number(m[1]) : null
    const plural = /s\.?$/i.test(m[0].trim())
    if (count || !plural) {
      const rest = `${name.slice(0, m.index)} ${name.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim()
      const inner = count ? { name: rest, quantity: null } : extractQuantity(rest)
      return {
        name: `${inner.name} ${Number(m[2])}-Pack`.trim(),
        quantity: count ? formatQuantity(count, 'ea') : inner.quantity,
      }
    }
  }

  // "x2", "2x", "×2" at either end
  if ((m = name.match(/^(?:[x×]\s*(\d+)|(\d+)\s*[x×])\s+(.+)$/i))) {
    return { name: m[3].trim(), quantity: formatQuantity(Number(m[1] || m[2]), 'ea') }
  }
  if ((m = name.match(/^(.+?)\s+(?:[x×]\s*(\d+)|(\d+)\s*[x×])$/i))) {
    return { name: m[1].trim(), quantity: formatQuantity(Number(m[2] || m[3]), 'ea') }
  }
  // "eggs (2)" / "eggs (2 lb)"
  if ((m = name.match(new RegExp(`^(.+?)\\s*\\(\\s*${NUM}\\s*${UNIT_WORD}?\\s*\\)$`)))) {
    const unit = m[3] ? UNIT_ALIASES[m[3].toLowerCase()] : 'ea'
    if (unit) return { name: m[1].trim(), quantity: formatQuantity(toNumber(m[2]), unit) }
  }
  // Leading number + unit: "2 lb ground beef", "2lbs beef", "1/2 gal milk"
  if ((m = name.match(new RegExp(`^${NUM}\\s*${UNIT_WORD}\\.?\\s+(?:of\\s+)?(.+)$`)))) {
    const unit = UNIT_ALIASES[m[2].toLowerCase()]
    // "3 large eggs": the size is part of the product, keep it in the name.
    const keepSize = /^(small|medium|large|whole)$/i.test(m[2])
    if (unit) return { name: (keepSize ? `${m[2]} ${m[3]}` : m[3]).trim(), quantity: formatQuantity(toNumber(m[1]), unit) }
  }
  // Trailing number + unit: "ground beef 2 lb", "ground beef - 2lbs"
  if ((m = name.match(new RegExp(`^(.+?)\\s*[-–,:]?\\s+${NUM}\\s*${UNIT_WORD}\\.?$`)))) {
    const unit = UNIT_ALIASES[m[3].toLowerCase()]
    if (unit) return { name: m[1].trim(), quantity: formatQuantity(toNumber(m[2]), unit) }
  }
  // Bare leading count: "3 apples" (small whole numbers, not a name-number)
  if ((m = name.match(/^(\d{1,2})\s+([a-zA-Z].*)$/))) {
    const first = m[2].split(/\s+/)[0].toLowerCase()
    const n = Number(m[1])
    if (n > 0 && !NAME_NUMBER_WORDS.has(first)) {
      return { name: m[2].trim(), quantity: formatQuantity(n, 'ea') }
    }
  }
  return { name, quantity: null }
}

/**
 * Is this text ONLY an amount (a separate cell in a typed table, or a count
 * written beside an item)? Returns { quantity, pack } or null.
 *   "×6" / "x6" / "6x"  → { quantity: "6 ea" }
 *   "1Gal" / "1 Gal"    → { quantity: "1 gal" }
 *   "12 ct"             → { quantity: "12 ea" }
 *   "2 6-pack"          → { quantity: "2 ea", pack: "6-Pack" }
 *   "3" / "(3)"         → { quantity: "3 ea" }
 *   "milk", "7UP", "V8" → null
 */
export function parseAmountOnly(text) {
  const t = String(text || '').trim().replace(/^[-–:(\s]+|[)\s.]+$/g, '')
  if (!t) return null
  if (/^\d{1,2}$/.test(t) && Number(t) > 0) return { quantity: formatQuantity(Number(t), 'ea') }
  // Parse it as if it followed an item; it's amount-only if nothing but the
  // placeholder (or the placeholder + a pack size) is left over.
  const { name, quantity } = extractQuantity(`item ${t}`)
  const pack = name.match(/^item (\d+-Pack)$/i)
  if (name.toLowerCase() === 'item' && quantity) return { quantity }
  if (pack) return { quantity, pack: pack[1] }
  return null
}
