/**
 * Grocery-aware Title Case for list item names.
 *
 *   "liquid aminos"        → "Liquid Aminos"
 *   "MILK"                 → "Milk"            (all-caps OCR isn't trusted)
 *   "ap flour"             → "AP Flour"        (known acronym)
 *   "mac & cheese"         → "Mac & Cheese"
 *   "cream of mushroom"    → "Cream of Mushroom"
 *   "half-and-half"        → "Half-and-Half"
 *   "tabby's decaf"        → "Tabby's Decaf"
 *   "McCormick taco mix"   → "McCormick Taco Mix" (deliberate mixed case kept)
 *   "2% milk", "7UP"       → "2% Milk", "7UP"
 */

const SMALL_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into',
  'n', 'nor', 'of', 'on', 'or', 'per', 'the', 'to', 'with', 'w/', 'vs',
])

const ACRONYMS = new Set([
  'ap', 'bbq', 'blt', 'pb', 'pbj', 'oj', 'gf', 'df', 'ipa', 'xl', 'xxl',
  'usa', 'tv', 'diy', 'msg', 'uht', 'evoo', 'usb', 'aa', 'aaa', 'led', 'spf',
])

function fixCore(core, { forceCap, trustCaps }) {
  const lower = core.toLowerCase()
  if (ACRONYMS.has(lower)) return lower.toUpperCase()
  // Starts with a digit (2%, 12oz, 7UP): leave it exactly as written.
  if (/^\d/.test(core)) return core
  // Deliberate mixed case like "McCormick", "iPhone" — keep when the input
  // isn't all-caps shouting (OCR of a whiteboard often is).
  if (trustCaps && /[A-Z]/.test(core.slice(1)) && /[a-z]/.test(core)) return core
  if (!forceCap && SMALL_WORDS.has(lower)) return lower
  // O'Brien / D'Angelo style: single letter before an apostrophe.
  const apos = lower.match(/^([a-z])['’]([a-z])(.*)$/)
  if (apos) return apos[1].toUpperCase() + "'" + apos[2].toUpperCase() + apos[3]
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

function fixToken(token, opts) {
  // Peel leading/trailing punctuation: (organic) "fresh" etc.
  const m = token.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9%]*)$/)
  if (!m || !m[2]) return token
  const [, pre, core, post] = m
  // Hyphenated words: capitalize each part, except small inner words.
  const parts = core.split('-')
  const fixed = parts.map((p, i) =>
    p ? fixCore(p, { ...opts, forceCap: i === 0 ? opts.forceCap : false }) : p
  )
  // A non-edge hyphenated word still capitalizes its first part.
  if (parts.length > 1 && fixed[0] && !SMALL_WORDS.has(parts[0].toLowerCase())) {
    fixed[0] = fixCore(parts[0], { ...opts, forceCap: true })
  }
  if (parts.length > 1) {
    const last = parts.length - 1
    fixed[last] = fixCore(parts[last], { ...opts, forceCap: true })
  }
  return pre + fixed.join('-') + post
}

export function toTitleCase(name) {
  if (typeof name !== 'string') return name
  const s = name.trim().replace(/\s+/g, ' ')
  if (!s) return s
  // If there are no lowercase letters at all, the caps are shouting (OCR),
  // not deliberate — don't preserve them.
  const trustCaps = /[a-z]/.test(s)
  const words = s.split(' ')
  return words
    .map((w, i) => fixToken(w, { forceCap: i === 0 || i === words.length - 1, trustCaps }))
    .join(' ')
}
