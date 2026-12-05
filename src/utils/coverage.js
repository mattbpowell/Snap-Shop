/**
 * "Did everything on my snap make it onto the list?"
 *
 * Vision OCR gives every line of text on the photo. We match each line,
 * WORD BY WORD, against the final list:
 *   used     — every meaningful word is accounted for by a list item
 *   partial  — some words are on the list, some aren't ("OJ olive oil" when
 *              only Olive Oil made it): the leftover becomes a suggestion
 *   skipped  — nothing on the line made it onto the list
 *   heading  — a store name written as a heading ("COSTCO")
 *   noise    — template / decorative text (planner titles, margin tabs)
 * Skipped and partial lines carry `suggestion`: the leftover text cleaned up
 * (shorthand expanded, misspellings corrected toward grocery words) so the
 * user can add it in one tap — or edit it first.
 *
 * The reverse check, findUnsupportedItems(), flags list items that don't
 * appear anywhere in the text on the snap (possible model inventions).
 */
import { filterOcrLines } from './ocrFilter.js'
import { extractQuantity } from './quantity.js'
import { correctWord, editDistance, expandAbbreviations, isProductish, isStoreHeading, refineParsedItems, suggestProduct } from './productCleanup.js'

const STOP = new Set(['and', 'the', 'for', 'of', 'a', 'an', 'to', 'w', 'with', 'or', 'x', 'more', 'some', 'get', 'need', 'buy'])

function normalize(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function words(s) {
  return normalize(s)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w))
}

export function wordMatches(w, vocab) {
  if (vocab.has(w)) return true
  const budget = w.length >= 4 ? Math.max(1, Math.floor(w.length / 3)) : 0
  if (!budget) return false
  for (const v of vocab) {
    if (Math.abs(v.length - w.length) > budget || v[0] !== w[0]) continue
    if (editDistance(w, v) <= budget) return true
    if ((v.startsWith(w) || w.startsWith(v)) && Math.min(v.length, w.length) >= 4) return true
  }
  return false
}

function itemVocab(items) {
  return new Set(items.flatMap(i => {
    const ws = [...words(i.name), ...words(i.original)]
    return [...ws, words(i.name).join(''), words(i.original).join('')].filter(Boolean)
  }))
}

/** Which tokens of a line are accounted for by the vocab. */
function matchTokens(tokens, vocab) {
  const hit = tokens.map(t => {
    if (wordMatches(t, vocab)) return true
    // Shorthand on the photo ("oj") counts if its expansion is on the list.
    const { text, expanded } = expandAbbreviations(t)
    return expanded && words(text).every(w => wordMatches(w, vocab))
  })
  // On a line where something already matched, a leftover word that's a
  // mangled copy of a list word (OCR dropped/added a letter at the start:
  // "liceo" ≈ "sliced") belongs to that item, not a new one.
  if (hit.some(Boolean)) {
    tokens.forEach((t, i) => {
      if (hit[i] || t.length < 5) return
      for (const v of vocab) {
        if (Math.abs(v.length - t.length) <= 2 && editDistance(t, v) <= 2) { hit[i] = true; break }
      }
    })
  }
  for (let i = 0; i < tokens.length - 1; i++) {
    // Only join two words that are BOTH unmatched on their own — otherwise
    // "oj" + "olive" → "ojolive" ≈ "olive" would falsely swallow the OJ.
    if (!hit[i] && !hit[i + 1] && wordMatches(tokens[i] + tokens[i + 1], vocab)) hit[i] = hit[i + 1] = true
  }
  return hit
}

/**
 * @param ocrLines raw VisionOCR lines [{ text, confidence, x, y, width, height }]
 *                 (normalized 0–1, origin bottom-left)
 * @param items    final list items [{ name, original }]
 */
export function buildCoverage(ocrLines, items) {
  if (!Array.isArray(ocrLines) || !ocrLines.length) return []
  const vocab = itemVocab(items)
  return ocrLines
    .filter(l => String(l?.text || '').trim().length >= 2)
    .map((line, idx) => {
      const text = String(line.text).trim()
      const base = {
        id: `l${idx}`,
        text,
        x: Number(line.x) || 0,
        y: Number(line.y) || 0,
        width: Number(line.width) || 0,
        height: Number(line.height) || 0,
      }
      const kept = filterOcrLines([line])[0]
      if (!kept) return { ...base, status: 'noise' }
      if (isStoreHeading(kept.text)) return { ...base, status: 'heading' }
      // Match on the product part only — a written amount ("×6", "1 Gal")
      // is never a missing item. Keep the amount for recovery.
      const { name: namePart, quantity: lineQty } = extractQuantity(kept.text)
      const tokens = words(namePart)
      if (!tokens.length) return { ...base, status: 'noise' }
      const hit = matchTokens(tokens, vocab)
      if (hit.every(Boolean)) return { ...base, status: 'used' }

      // Leftover = the unmatched tokens. For a fully skipped line, suggest
      // from the whole line as written (the noise filter may have stripped
      // words like "mon" that are really part of an item).
      const partial = hit.some(Boolean)
      const leftover = partial ? tokens.filter((_, i) => !hit[i]).join(' ') : extractQuantity(text).name
      const { text: suggestion, corrected, phrase } = suggestProduct(leftover)
      if (!suggestion) return { ...base, status: partial ? 'used' : 'noise' }
      // The corrected spelling may already be on the list ("Aursado" →
      // Avocado): then the line IS accounted for.
      if (words(suggestion).every(w => wordMatches(w, vocab))) return { ...base, status: 'used' }
      // A short unrecognizable scrap on an otherwise-matched line ("liceo"
      // from "sliced ham") is OCR noise, not a missing item.
      if (partial && !corrected && !isProductish(suggestion)) return { ...base, status: 'used' }
      return {
        ...base,
        status: partial ? 'partial' : 'skipped',
        leftover,
        suggestion,
        guessed: corrected,
        ...(phrase ? { phrase: true } : {}),
        ...(lineQty && !partial ? { quantity: lineQty } : {}),
      }
    })
}

/**
 * Items whose words appear nowhere in the snap's text. Ingredients generated
 * for a written dish are exempt (they're not supposed to be on the photo).
 * Returns a Set of item indexes.
 */
/** Every word a line could stand for: as read, spelling-corrected, expanded. */
export function lineVocab(text, into = new Set()) {
  for (const w of words(text)) {
    into.add(w)
    const fixed = correctWord(w)
    if (fixed) into.add(fixed)
    const { text: exp, expanded } = expandAbbreviations(w)
    if (expanded) words(exp).forEach(x => into.add(x))
  }
  const joined = words(text).join('')
  if (joined) into.add(joined)
  return into
}

export function findUnsupportedItems(items, ocrLines) {
  const out = new Set()
  if (!Array.isArray(ocrLines) || ocrLines.length === 0) return out
  const ocrVocab = new Set()
  for (const l of ocrLines) lineVocab(l.text, ocrVocab)
  items.forEach((item, i) => {
    if (item.parents?.length) return
    const ws = words(item.name)
    if (ws.length && !ws.some(w => wordMatches(w, ocrVocab))) out.add(i)
  })
  return out
}

/**
 * Lines (or leftover pieces of lines) the model skipped that are clearly
 * products → items to add
 * automatically, so the user doesn't have to tap Add for each. Recovered
 * when the cleaned suggestion looks like a product (grocery word or
 * expanded shorthand) and is either an exact reading or a single-word
 * spelling guess. Multi-word guesses and unclear text stay in the unsure
 * list for the user. Returns [{ name, from, guessed }].
 */
export function recoverItems(lines) {
  const out = []
  for (const l of lines || []) {
    if (!l.suggestion || (l.status !== 'skipped' && l.status !== 'partial')) continue
    if (!isProductish(l.suggestion)) continue
    // Leftover pieces of a partly-used line only when they're exact
    // (e.g. expanded shorthand), never a spelling guess.
    if (l.status === 'partial' && l.guessed) continue
    if (l.guessed && !l.phrase && l.suggestion.trim().split(/\s+/).length > 1) continue
    // A one-letter fix to a known word ("Noan" → Naan) is sure enough not
    // to ask about.
    const from = words(l.leftover ?? l.text)
    const to = words(l.suggestion)
    const tolerance = l.phrase ? 2 : 1
    const sure = !l.guessed || (from.length === to.length && from.every((w, i) => editDistance(w, to[i]) <= tolerance))
    for (const part of refineParsedItems([{ name: l.suggestion }])) {
      out.push({ name: part.name, from: l.text, guessed: Boolean(l.guessed), sure, quantity: l.quantity || null })
    }
  }
  return out
}

/**
 * The snap line an item came from: the line whose words cover the most of
 * the item's name (≥ half). Used to read the amount written on that row.
 * Returns the raw line text, or null.
 */
export function lineForItem(item, ocrLines) {
  const itemWords = words(item?.name)
  if (!itemWords.length || !Array.isArray(ocrLines)) return null
  let best = null
  let bestScore = 0
  for (const line of ocrLines) {
    const vocab = new Set(words(extractQuantity(line.text).name))
    if (!vocab.size) continue
    const joined = [...vocab].join('')
    vocab.add(joined)
    const score = itemWords.filter(w => wordMatches(w, vocab)).length / itemWords.length
    if (score > bestScore) { best = line.text; bestScore = score }
  }
  return bestScore >= 0.5 ? best : null
}
