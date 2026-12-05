/**
 * Rejoin table rows that Vision OCR split apart.
 *
 * A typed list with an amount column ("oranges ······ x6") comes back from
 * Vision as SEPARATE observations — every name first, then every amount —
 * so nothing ties "×6" to oranges. This step attaches each amount-only
 * fragment to the item name on the same row:
 *   • same row  = vertical centers within ~0.6 of the taller line's height
 *   • the name sits to the LEFT of the amount (it ends before the amount
 *     starts), and the nearest such name wins
 * That's general table layout, not tuned to any one photo.
 *
 * Output lines keep Vision's shape ({ text, confidence, x, y, width, height },
 * normalized 0–1, origin bottom-left) with merged boxes, in the original
 * order of the name lines. A bare count ("3") is written as "×3" so later
 * parsing can't mistake it for part of the name. Amount fragments with no
 * name on their row are left in place.
 */
import { parseAmountOnly } from './quantity.js'
import { filterOcrLines } from './ocrFilter.js'

const centerY = (l) => l.y + l.height / 2

export function joinRowFragments(lines) {
  if (!Array.isArray(lines) || lines.length < 2) return lines || []
  const items = lines.map((l, i) => ({ ...l, _i: i, _amount: parseAmountOnly(l.text) }))
  const amounts = items.filter(l => l._amount)
  const names = items.filter(l => !l._amount)
  const attached = new Map() // name index → [amount lines]
  const used = new Set()

  for (const a of amounts) {
    let best = null
    let bestGap = Infinity
    for (const n of names) {
      const rowTolerance = 0.6 * Math.max(n.height, a.height)
      if (Math.abs(centerY(n) - centerY(a)) > rowTolerance) continue
      const gap = a.x - (n.x + n.width)
      if (gap < -0.01) continue // amount must be to the right of the name
      if (gap < bestGap) { best = n; bestGap = gap }
    }
    if (best) {
      if (!attached.has(best._i)) attached.set(best._i, [])
      attached.get(best._i).push(a)
      used.add(a._i)
    }
  }

  const out = []
  for (const l of items) {
    if (used.has(l._i)) continue
    const extra = attached.get(l._i)
    if (!extra) {
      const { _i, _amount, ...line } = l
      out.push(line)
      continue
    }
    const parts = [l, ...extra.sort((p, q) => p.x - q.x)]
    const minX = Math.min(...parts.map(p => p.x))
    const minY = Math.min(...parts.map(p => p.y))
    const maxX = Math.max(...parts.map(p => p.x + p.width))
    const maxY = Math.max(...parts.map(p => p.y + p.height))
    const amountText = extra
      .map(a => (/^\(?\s*\d{1,2}\s*\)?$/.test(a.text.trim()) ? `×${a.text.replace(/[()\s]/g, '')}` : a.text.trim()))
      .join(' ')
    out.push({
      text: `${l.text.trim()} ${amountText}`,
      confidence: Math.min(...parts.map(p => Number(p.confidence ?? 1))),
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    })
  }
  return out
}

/**
 * Rejoin one handwritten item that Vision split into two pieces on the same
 * row ("cooning" + "Spro" → "cooning Spro"). Only touching pieces (gap under
 * half a line height) and only when one piece means nothing on its own —
 * two real items written close together stay separate.
 */
export function joinSplitWords(lines, isWordish) {
  if (!Array.isArray(lines) || lines.length < 2) return lines || []
  const out = lines.map(l => ({ ...l }))
  const gone = new Set()
  for (let i = 0; i < out.length; i++) {
    if (gone.has(i)) continue
    for (let j = 0; j < out.length; j++) {
      if (i === j || gone.has(j)) continue
      const a = out[i], b = out[j]
      const h = Math.max(a.height, b.height)
      if (Math.abs(centerY(a) - centerY(b)) > 0.6 * h) continue
      const gap = b.x - (a.x + a.width)
      if (gap < -0.01 || gap > 0.5 * h) continue
      if (parseAmountOnly(b.text) || parseAmountOnly(a.text)) continue
      // Planner tabs / template text never join a real line.
      if (!filterOcrLines([a]).length || !filterOcrLines([b]).length) continue
      if (isWordish(a.text) && isWordish(b.text)) continue
      const minY = Math.min(a.y, b.y)
      out[i] = {
        ...a,
        text: `${a.text.trim()} ${b.text.trim()}`,
        confidence: Math.min(Number(a.confidence ?? 1), Number(b.confidence ?? 1)),
        y: minY,
        width: b.x + b.width - a.x,
        height: Math.max(a.y + a.height, b.y + b.height) - minY,
      }
      gone.add(j)
    }
  }
  return out.filter((_, i) => !gone.has(i))
}
