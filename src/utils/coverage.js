/**
 * "Did everything on my snap make it onto the list?"
 *
 * Vision OCR gives every line of text on the photo with its position. We
 * match each line against the final list and classify it:
 *   used     — at least half its meaningful words appear on the list
 *   skipped  — real-looking text that did NOT make it onto the list
 *   noise    — template / decorative text the noise filter dropped
 *              (planner tabs, "PLANNER", weekday-only lines)
 * The user can Add or Dismiss skipped lines, so nothing silently vanishes.
 *
 * Matching is fuzzy at the word level (edit distance), because handwriting
 * readers disagree on spelling: OCR "pickel chips" ≈ item "Pickle Chips".
 */
import { filterOcrLines } from './ocrFilter.js'

const STOP = new Set(['and', 'the', 'for', 'of', 'a', 'an', 'to', 'w', 'with', 'or', 'x'])

function words(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w))
}

function editDistance(a, b) {
  if (a === b) return 0
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

function wordMatches(w, vocab) {
  if (vocab.has(w)) return true
  // Plurals / small handwriting slips: allow ~1 edit per 4 letters.
  const budget = w.length >= 4 ? Math.max(1, Math.floor(w.length / 4)) : 0
  if (!budget) return false
  for (const v of vocab) {
    if (Math.abs(v.length - w.length) > budget) continue
    if (editDistance(w, v) <= budget) return true
    if (v.startsWith(w) || w.startsWith(v)) {
      if (Math.min(v.length, w.length) >= 4) return true
    }
  }
  return false
}

/**
 * @param ocrLines  raw VisionOCR lines [{ text, confidence, x, y, width, height }]
 *                  (normalized 0–1, origin bottom-left)
 * @param items     final list items [{ name, original }]
 * @returns [{ id, text, x, y, width, height, status: 'used'|'skipped'|'noise' }]
 */
export function buildCoverage(ocrLines, items) {
  if (!Array.isArray(ocrLines) || !ocrLines.length) return []
  const vocab = new Set(items.flatMap(i => {
    const ws = [...words(i.name), ...words(i.original)]
    // Also the joined form so "Tooth picks" ↔ "Toothpicks" both match.
    return [...ws, words(i.name).join(''), words(i.original).join('')].filter(Boolean)
  }))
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
      // What the noise filter keeps of this line (calendar words stripped).
      const kept = filterOcrLines([line])[0]
      if (!kept) return { ...base, status: 'noise' }
      const ws = words(kept.text)
      if (!ws.length) return { ...base, status: 'noise' }
      // A word counts if it matches, or if it joined with its neighbour
      // matches ("tooth" + "picks" → "toothpicks").
      const hit = ws.map(w => wordMatches(w, vocab))
      for (let i = 0; i < ws.length - 1; i++) {
        if (!(hit[i] && hit[i + 1]) && wordMatches(ws[i] + ws[i + 1], vocab)) {
          hit[i] = hit[i + 1] = true
        }
      }
      const hits = hit.filter(Boolean).length
      return { ...base, status: hits / ws.length >= 0.5 ? 'used' : 'skipped' }
    })
}

export function coverageSummary(lines = []) {
  const active = lines.filter(l => l.status !== 'noise')
  const used = active.filter(l => l.status === 'used' || l.status === 'added').length
  const skipped = active.filter(l => l.status === 'skipped').length
  return { total: active.length, used, skipped, noise: lines.length - active.length }
}
