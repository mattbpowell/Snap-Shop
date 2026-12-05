/**
 * Deterministic cleanup for product names — the things a small on-device
 * model does unreliably, done in code so they always happen:
 *
 *   expandAbbreviations("OJ")            → "Orange Juice"
 *   splitCombined("Shampoo + Cond")      → ["Shampoo", "Conditioner"]
 *   suggestProduct("Aursado")            → { text: "Avocado", corrected: true }
 *
 * Spelling correction (suggestProduct) is ONLY used on raw OCR leftovers
 * that become editable suggestions — never silently on the model's names.
 */
import LEXICON_LIST from '../data/groceryLexicon.js'

export const LEXICON = new Set(LEXICON_LIST.map(w => w.toLowerCase()))

// Store names written as headings above a group of items.
export const STORE_WORDS = new Set(['costco', 'target', 'walmart', 'kroger', 'safeway', 'aldi', 'publix', 'wegmans', 'heb', 'trader', 'joes', 'sams', 'club', 'whole', 'foods', 'sprouts', 'meijer', 'albertsons', 'winco', 'fred', 'meyer', 'walgreens', 'cvs', 'amazon'])

// Shopping shorthand → full product words (whole-word, case-insensitive).
const ABBREVIATIONS = {
  oj: 'Orange Juice',
  pb: 'Peanut Butter',
  pbj: 'Peanut Butter and Jelly',
  tp: 'Toilet Paper',
  pt: 'Paper Towels',
  evoo: 'Extra Virgin Olive Oil',
  cond: 'Conditioner', condi: 'Conditioner', condish: 'Conditioner',
  shamp: 'Shampoo',
  veg: 'Vegetables', veggies: 'Vegetables',
  choc: 'Chocolate',
  bkfst: 'Breakfast',
  chx: 'Chicken', chkn: 'Chicken',
  grnd: 'Ground',
  bf: 'Beef',
  tom: 'Tomatoes', toms: 'Tomatoes',
  pots: 'Potatoes',
  oz: 'oz', // keep units untouched
}

// Leading words that are instructions to the shopper, not part of the
// product ("More Ramen", "Get Milk", "Need Eggs").
const FILLER_PREFIX = /^(?:(?:more|some|get|need|buy|grab|pick\s+up|another)\s+)+/i

/** "More Ramon" → "Ramon" (never strips the whole name). */
export function stripFiller(name) {
  const s = String(name || '').trim()
  const out = s.replace(FILLER_PREFIX, '').trim()
  return out || s
}

function cap(w) {
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : w
}

/** Replace whole-word shorthand. Returns { text, expanded }. */
export function expandAbbreviations(text) {
  let expanded = false
  const out = String(text || '').replace(/[A-Za-z]+\.?/g, tok => {
    const key = tok.replace(/\.$/, '').toLowerCase()
    const full = ABBREVIATIONS[key]
    if (full && full !== key) {
      expanded = true
      return full
    }
    return tok
  })
  return { text: out, expanded }
}

export const isProductish = (part) => {
  const ws = part.toLowerCase().split(/[^a-z]+/).filter(Boolean)
  return ws.length > 0 && ws.some(w => LEXICON.has(w) || ABBREVIATIONS[w] || correctWord(w))
}

/**
 * "A + B" / "A & B" where both sides are products → ["A", "B"].
 * Leaves real compound names alone ("Mac & Cheese": "mac" isn't a product).
 */
export function splitCombined(name) {
  const parts = String(name || '').split(/\s*(?:\+|&|\band\b)\s*/i).map(s => s.trim()).filter(Boolean)
  if (parts.length < 2) return [name]
  return parts.every(isProductish) ? parts : [name]
}

/** Optimal-string-alignment distance (adjacent transpositions cost 1). */
export function editDistance(a, b) {
  const m = a.length, n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[m][n]
}

function budget(len) {
  if (len >= 7) return 3
  if (len >= 5) return 2
  if (len >= 4) return 1
  return 0
}

/** Closest lexicon word (same first letter, within budget, unique best).
 *  A tie between singular/plural forms ("pickle"/"pickles") isn't real
 *  ambiguity: pick the plural when the input ends in "s", else the singular. */
export function correctWord(word) {
  const w = word.toLowerCase()
  if (w.length < 4 || LEXICON.has(w) || !/^[a-z]+$/.test(w)) return null
  const max = budget(w.length)
  let bestD = Infinity
  let best = []
  for (const cand of LEXICON) {
    if (cand[0] !== w[0] || Math.abs(cand.length - w.length) > max) continue
    const dist = editDistance(w, cand)
    if (dist < bestD) { bestD = dist; best = [cand] }
    else if (dist === bestD) best.push(cand)
  }
  if (!best.length || bestD > max) return null
  if (best.length === 1) return best[0]
  const sameWord = (a, b) => a === b || a === b + 's' || b === a + 's' || a === b + 'es' || b === a + 'es'
  if (best.every(c => sameWord(c, best[0]))) {
    const plural = best.find(c => c.endsWith('s'))
    const singular = best.find(c => !c.endsWith('s'))
    return w.endsWith('s') ? (plural || best[0]) : (singular || best[0])
  }
  return null
}

/**
 * Best-guess product text for a raw OCR fragment: shorthand expanded,
 * misspelled words corrected toward grocery words, stray punctuation and
 * non-Latin junk removed. `corrected` = a spelling guess was made.
 */
// Common two-word products, to finish a reading whose second word OCR
// mangled past single-word correction ("Cooking Spro" → Cooking Spray).
const PHRASES = [
  'cooking spray', 'olive oil', 'vegetable oil', 'coconut oil', 'onion powder', 'garlic powder',
  'chili powder', 'baking soda', 'baking powder', 'taco sauce', 'soy sauce', 'hot sauce',
  'bbq sauce', 'pasta sauce', 'paper towels', 'toilet paper', 'peanut butter', 'cream cheese',
  'sour cream', 'ice cream', 'heavy cream', 'dish soap', 'hand soap', 'trash bags',
  'air freshener', 'air purifier', 'taco shells', 'ground beef', 'chicken breast', 'maple syrup',
  'orange juice', 'apple juice', 'sparkling water', 'tortilla chips', 'potato chips', 'cat litter',
  'dog food', 'cat food', 'laundry detergent', 'aluminum foil', 'plastic wrap', 'garam masala',
]

function matchPhrase(text) {
  const t = text.toLowerCase()
  const [first] = t.split(' ')
  let best = null
  for (const ph of PHRASES) {
    if (ph.split(' ')[0] !== first || t.split(' ').length !== 2) continue
    const d = editDistance(t, ph)
    if (d > 0 && d <= 2 && (!best || d < best.d)) best = { ph, d }
  }
  return best?.ph || null
}

export function suggestProduct(raw) {
  const cleaned = String(raw || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // hạm → ham
    .replace(/[^A-Za-z0-9%'\s+&/.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–:,./]+|[\s\-–:,!./]+$/g, '')
    .trim()
  let corrected = false
  const fixed = stripFiller(cleaned)
    .split(' ')
    .map(w => {
      if (ABBREVIATIONS[w.toLowerCase()]) return w
      const c = correctWord(w)
      if (c) { corrected = true; return cap(c) }
      return w
    })
    .join(' ')
  const phrase = matchPhrase(fixed)
  if (phrase) return { text: phrase.split(' ').map(cap).join(' '), corrected: true, phrase: true }
  const { text } = expandAbbreviations(fixed)
  return { text: text.trim(), corrected }
}

/** Is this fragment just a store name / heading ("COSTCO")? */
export function isStoreHeading(raw) {
  const ws = String(raw || '').toLowerCase().split(/[^a-z]+/).filter(Boolean)
  if (!ws.length) return false
  // OCR often breaks a heading with stray punctuation ("COS:CO").
  const joined = ws.join('')
  if (joined.length >= 4 && STORE_WORDS.has(correctStore(joined))) return true
  // A clipped heading ("COS" from "COS+CO"): the start of a longer store
  // name, when it isn't itself a word on the list.
  if (ws.length === 1 && joined.length === 3 && !LEXICON.has(joined) && !ABBREVIATIONS[joined]) {
    for (const s of STORE_WORDS) if (s.length >= 5 && s.startsWith(joined)) return true
  }
  return ws.every(w => STORE_WORDS.has(w) || STORE_WORDS.has(correctStore(w)))
}

function correctStore(w) {
  for (const s of STORE_WORDS) if (s.length >= 4 && editDistance(w, s) <= 2 && s[0] === w[0]) return s
  return w
}

/**
 * Post-process model items (any path): drop instruction words, split
 * "A + B" into two items, expand shorthand. Keeps all other fields.
 *   { name: "Shampoo + Cond" } → [{ name: "Shampoo" }, { name: "Conditioner" }]
 */
export function refineParsedItems(items) {
  return (items || []).flatMap(item => {
    const parts = splitCombined(stripFiller(item.name))
    return parts.map(part => ({ ...item, name: expandAbbreviations(stripFiller(part)).text.trim() }))
  }).filter(i => i.name)
}
