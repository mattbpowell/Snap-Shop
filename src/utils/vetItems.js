/**
 * Check the model's items against the text actually on the snap.
 *
 * The on-device model sees the photo AND the OCR text. It's good at reading
 * messy handwriting, but it also (a) copies OCR misreadings verbatim
 * ("Cooming Spray"), (b) turns printed planner labels into items ("Smiles",
 * "Reactivity" from a sideways CREATIVITY tab), (c) invents items
 * ("Cosmetics" from a "COS+CO" heading), and (d) pads names ("Cumin Spice").
 * Vision OCR is the ground truth for WHAT is written, so every item is traced
 * back to an OCR line:
 *
 *   supported      — its words are on a real line (exactly or a close
 *                    misreading) → keep
 *   decoration     — it only matches planner/template text or a store
 *                    heading → drop
 *   unsupported    — no line has it. If it shares a word with a line nothing
 *                    else used ("Tomato Sauce" vs "TOCO SAUCE"), use the
 *                    snap's reading of that line ("Taco Sauce"). Otherwise
 *                    it's kept (flagged) only while there's unreadable text
 *                    it could be a reading of; when OCR read the whole snap,
 *                    it's an invention → drop.
 *
 * Two items from the same line where one is a raw OCR copy ("Hit Pomfier")
 * and the other a real reading ("Air Purifier") → the copy goes. Finally,
 * clear misspellings are fixed ("Comin" → Cumin). Lines no item covers are
 * picked up afterwards by recoverItems().
 *
 * Ingredients the model generated for a written dish (parents set) aren't
 * supposed to be on the photo and pass through.
 */
import { filterOcrLines, isDecorativeWord } from './ocrFilter.js'
import { LEXICON, correctWord, editDistance, isProductish, isStoreHeading, suggestProduct } from './productCleanup.js'
import { lineVocab, wordMatches, words } from './coverage.js'
import { extractQuantity } from './quantity.js'
import { toTitleCase } from './titleCase.js'

// Words the model adds that aren't written ("Cumin Spice", "Fresh Coriander").
const PADDING = new Set(['fresh', 'spice', 'spices', 'organic'])

// Words that end a product name — used to split two products OCR ran
// together across columns ("Graza olive oil onion powder").
const PRODUCT_ENDS = new Set([
  'oil', 'powder', 'sauce', 'spray', 'juice', 'milk', 'cheese', 'bread', 'chips',
  'butter', 'cream', 'beans', 'rice', 'pasta', 'soup', 'paste', 'seasoning', 'mix',
  'water', 'flakes', 'seeds', 'syrup', 'vinegar', 'dressing', 'shells', 'tortillas',
  'beef', 'chicken', 'pork', 'sausage', 'eggs', 'yogurt', 'cereal', 'crackers',
  'cookies', 'towels', 'paper', 'soap', 'detergent', 'wipes', 'bags', 'foil', 'wrap',
])

const norm = (s) => words(s).join(' ')

// A close misreading: same first letter, within 40% edits ("pomfier" ≈ "purifier").
function looseMatches(w, vocab) {
  if (w.length < 4) return false
  for (const v of vocab) {
    if (v.length < 4 || v[0] !== w[0]) continue
    if (editDistance(w, v) <= Math.floor(0.4 * Math.max(w.length, v.length))) return true
  }
  return false
}

/**
 * How an item's words sit on one line. Words under 4 letters are weak —
 * OCR mangles them most ("Hit" for "Air") — and only count when there's
 * nothing longer to go on.
 */
function matchOnLine(itemWords, line) {
  const matched = []
  const tokens = new Set()
  const pairs = [] // item word → the line word it was read from
  let exactCount = 0
  for (const w of itemWords) {
    const exact = wordMatches(w, line.vocab)
    if (exact) exactCount++
    if (exact || looseMatches(w, line.vocab)) {
      matched.push(w)
      let closest = null
      for (const t of line.tokens) {
        if (t === w || wordMatches(w, new Set([t])) || looseMatches(w, new Set([t]))) {
          tokens.add(t)
          if (!closest || editDistance(w, t) < editDistance(w, closest)) closest = t
        }
      }
      if (closest) pairs.push({ w, t: closest })
    }
  }
  const strong = itemWords.filter(w => w.length >= 4)
  const need = strong.length ? strong : itemWords
  return {
    supported: need.length > 0 && need.every(w => matched.includes(w)),
    overlap: matched.filter(w => w.length >= 4).length,
    exact: exactCount,
    tokens,
    pairs,
  }
}

function bestLine(itemWords, lines) {
  let best = null
  for (const line of lines) {
    const m = matchOnLine(itemWords, line)
    const better = !best
      || (m.supported && !best.supported)
      || (m.supported === best.supported && (m.overlap > best.overlap || (m.overlap === best.overlap && m.exact > best.exact)))
    if (better) {
      best = { ...m, line }
    }
  }
  return best
}

/** Two products run together ("Graza Olive Oil Onion Powder") → two names. */
export function splitRunOn(name) {
  const ws = String(name || '').trim().split(/\s+/)
  if (ws.length < 4) return [name]
  const lc = ws.map(w => w.toLowerCase())
  for (let k = 2; k <= ws.length - 2; k++) {
    const left = lc.slice(0, k)
    const right = lc.slice(k)
    if (!PRODUCT_ENDS.has(left[left.length - 1]) || !PRODUCT_ENDS.has(right[right.length - 1])) continue
    if (!right.every(w => LEXICON.has(w))) continue
    return [ws.slice(0, k).join(' '), ws.slice(k).join(' ')]
  }
  return [name]
}

// Fix a clearly misspelled word ("comin" → cumin): close, unambiguous
// lexicon words only, so a real but unknown word is left alone.
function fixSpelling(name) {
  return String(name || '').split(/\s+/).map(w => {
    const lw = w.toLowerCase().replace(/[^a-z]/g, '')
    if (lw.length < 4 || LEXICON.has(lw)) return w
    const c = correctWord(lw)
    if (!c || editDistance(lw, c) > (lw.length >= 7 ? 2 : 1)) return w
    return toTitleCase(c)
  }).join(' ')
}

/**
 * Where the model's word is a looser fit for what's written than the snap's
 * own spelling fix, use the fix: "TOCO" → Taco (1 letter), not Tocino (2).
 */
function preferSnapSpelling(name, pairs = []) {
  let out = String(name || '')
  for (const { w, t } of pairs) {
    if (w === t) continue
    const fix = LEXICON.has(t) ? t : correctWord(t)
    if (!fix || fix === w || editDistance(t, fix) >= editDistance(t, w)) continue
    out = out.split(/\s+/).map(x => (x.toLowerCase() === w ? toTitleCase(fix) : x)).join(' ')
  }
  return out
}

// Could this unreadable line be a garbled spelling of the item? Every real
// word on the line (3+ letters) has to sit within half its length of some
// word of the item: "xmilq" ↔ Milk yes, "hit pomfier" ↔ Tomato Powder no
// ("hit" is nothing like either word).
const resembles = (item, line) => {
  const itemWords = words(item)
  const lineWords = words(line).filter(w => w.length >= 3)
  return lineWords.length > 0 && lineWords.every(lw =>
    itemWords.some(iw => editDistance(lw, iw) <= Math.ceil(Math.max(lw.length, iw.length) / 2)))
}

// The snap's own reading of a line, and how big a guess it was.
function readLine(text) {
  const { name: raw, quantity } = extractQuantity(text)
  const { text: suggestion } = suggestProduct(raw)
  const from = words(raw)
  const to = words(suggestion)
  const maxEdit = from.length === to.length ? Math.max(0, ...from.map((w, i) => editDistance(w, to[i]))) : 99
  return { name: suggestion, quantity, maxEdit }
}

/**
 * @param parsed    model items after refineParsedItems: [{ name, parents?, ... }]
 * @param ocrLines  raw Vision lines [{ text, ... }]
 * @returns { items: [{ ...item, name, flag: null | 'not-on-snap' | 'snap-reading' | 'unknown-word', from? }],
 *            dropped: [{ name, reason }] }
 */
export function vetModelItems(parsed, ocrLines) {
  const all = Array.isArray(ocrLines) ? ocrLines : []
  const keptRaw = filterOcrLines(all).filter(l => !isStoreHeading(l.text))
  const keptTexts = new Set(keptRaw.map(l => String(l.text).trim()))
  const toLine = (l, i) => ({ i, text: String(l.text).trim(), tokens: words(extractQuantity(l.text).name), vocab: lineVocab(extractQuantity(l.text).name) })
  const kept = keptRaw.map(toLine)
  const noise = all.filter(l => !keptTexts.has(String(l?.text || '').trim())).map(toLine)
  const keptVocab = new Set(kept.flatMap(l => [...l.vocab]))

  // Nothing readable to check against → leave the model's list alone.
  if (!kept.length) return { items: (parsed || []).map(p => ({ ...p, flag: null })), dropped: [] }

  const dropped = []
  const candidates = []
  for (const p of parsed || []) {
    // Self-references aren't dishes ("Pickles" for Pickles).
    const parents = (p.parents || []).filter(d => norm(d) !== norm(p.name))
    // Strip padding the snap doesn't have ("Cumin Spice" → Cumin).
    const nameWords = String(p.name).split(/\s+/)
    const unpadded = nameWords.filter(w => {
      const lw = w.toLowerCase()
      return !PADDING.has(lw) || keptVocab.has(lw)
    })
    const baseName = unpadded.length ? unpadded.join(' ') : p.name
    for (const name of splitRunOn(baseName)) candidates.push({ ...p, name, parents })
  }

  const supported = []
  const unsupported = []
  for (const item of candidates) {
    const ws = words(item.name).filter(w => !PADDING.has(w))
    if (!ws.length) { dropped.push({ name: item.name, reason: 'empty' }); continue }
    const hit = bestLine(ws, kept)
    // A generated ingredient isn't written on the snap — nothing to check.
    if (item.parents.length && !hit?.supported) { supported.push({ item, line: null, echo: false, tokens: new Set() }); continue }
    if (hit?.supported) {
      // A raw OCR copy: every word as read on the line, and not all real words.
      const echo = ws.every(w => hit.line.tokens.includes(w)) && ws.some(w => !LEXICON.has(w))
      supported.push({ item, line: hit.line, echo, tokens: hit.tokens, pairs: hit.pairs })
      continue
    }
    const decorative = (ws.length === 1 && isDecorativeWord(ws[0])) || bestLine(ws, noise)?.supported
    if (decorative) { dropped.push({ name: item.name, reason: 'decoration' }); continue }
    unsupported.push({ item, ws, partial: hit && hit.overlap > 0 ? hit.line : null })
  }

  // Same line, same words: the raw copy loses to a real reading.
  const keep = supported.filter(s => {
    if (!s.echo) return true
    const rival = supported.find(o => o !== s && o.line === s.line && !o.echo && [...o.tokens].some(t => s.tokens.has(t)))
    if (rival) dropped.push({ name: s.item.name, reason: `duplicate of ${rival.item.name}` })
    return !rival
  })

  const usedLines = new Set(keep.map(s => s.line).filter(Boolean))
  // `from` = the line it was read from, so coverage counts that line as used
  // even when the model's reading differs ("Air Purifier" ← "hit pomfier").
  // A copy with no real word in it that we can't fix ("Tomander") gets asked.
  const out = keep.map(s => {
    const name = fixSpelling(preferSnapSpelling(s.item.name, s.pairs))
    const unknown = s.echo && words(name).every(w => !LEXICON.has(w))
    return { ...s.item, name, flag: unknown ? 'unknown-word' : null, from: s.line?.text }
  })

  // Unsupported items that share a word with an unused line take the snap's
  // reading of that line.
  const leftovers = []
  for (const u of unsupported) {
    const line = u.partial && !usedLines.has(u.partial) ? u.partial : null
    const reading = line && readLine(line.text)
    if (!reading || !isProductish(reading.name)) { leftovers.push(u); continue }
    usedLines.add(line)
    out.push({
      ...u.item,
      name: toTitleCase(reading.name),
      quantity: u.item.quantity || reading.quantity || null,
      flag: reading.maxEdit >= 2 ? 'snap-reading' : null,
      from: line.text,
    })
  }

  // The rest: believable only while unreadable text remains that it could
  // be a reading of (it looks a little like it); otherwise the snap was read
  // in full and it's invented.
  const unreadable = kept.filter(l => !usedLines.has(l) && !isProductish(readLine(l.text).name))
  for (const u of leftovers) {
    const source = unreadable.find(l => resembles(u.item.name, l.text))
    if (source || kept.length < 3) {
      if (source) unreadable.splice(unreadable.indexOf(source), 1)
      out.push({ ...u.item, name: fixSpelling(u.item.name), flag: 'not-on-snap' })
    } else {
      dropped.push({ name: u.item.name, reason: 'not on snap' })
    }
  }
  // The same item twice (the model listed it twice, or a fix made two
  // names equal) → one entry.
  const seen = new Map()
  const items = []
  for (const it of out) {
    const key = norm(it.name)
    const prev = seen.get(key)
    if (prev) {
      if (!prev.quantity && it.quantity) prev.quantity = it.quantity
      if (!it.flag) prev.flag = null
      dropped.push({ name: it.name, reason: 'repeat' })
      continue
    }
    seen.set(key, it)
    items.push(it)
  }
  return { items, dropped }
}
