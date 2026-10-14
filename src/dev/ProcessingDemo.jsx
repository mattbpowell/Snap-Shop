// DEV-ONLY: preview the processing scene with fake streaming.
// Open http://localhost:5174/#demo (photo) or #demo-text. Never bundled in
// production builds (gated on import.meta.env.DEV in main.jsx).
import { useEffect, useState } from 'react'
import { SnapProcessing } from '../components/SnapProcessing.jsx'

const SAMPLE = [
  { name: 'Liquid Aminos', section: 'Pantry & Dry Goods' },
  { name: 'Kale', section: 'Produce' },
  { name: 'Popsicles', section: 'Frozen' },
  { name: 'Pickle Chips', section: 'Snacks' },
  { name: 'Chai', section: 'Beverages' },
  { name: 'Toothpicks', section: 'Household' },
  { name: 'Corn Dogs', section: 'Frozen' },
  { name: 'Eggs', section: 'Dairy & Eggs' },
  { name: 'Milk', section: 'Dairy & Eggs' },
  { name: 'Tortillas', section: 'Bakery', forDishes: ['Tacos'] },
  { name: 'Ground Beef', section: 'Meat & Seafood', forDishes: ['Tacos'] },
]

const WHITEBOARD = 'data:image/svg+xml;utf8,' + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
  <rect width="400" height="500" fill="#f4f6f7"/>
  <g font-family="Noteworthy, Marker Felt, cursive" font-size="30" fill="#1d4ed8">
    <text x="40" y="70">Liquid aminos</text><text x="40" y="115">Kale</text>
    <text x="40" y="160">Popsicles</text><text x="40" y="205">Pickle chips</text>
    <text x="40" y="250">Chai</text><text x="40" y="295">Tooth picks</text>
    <text x="40" y="340">Corn dogs</text><text x="40" y="385">Eggs, Milk</text>
    <text x="40" y="440" fill="#dc2626">Tacos Tues!</text>
  </g>
</svg>`)

export function ProcessingDemo({ mode }) {
  const [progress, setProgress] = useState({ items: [], typing: '' })
  const [done, setDone] = useState(false)

  useEffect(() => {
    let i = 0
    let chars = 0
    const t = setInterval(() => {
      if (i >= SAMPLE.length) {
        clearInterval(t)
        setProgress({ items: SAMPLE, typing: '' })
        setTimeout(() => setDone(true), 400)
        return
      }
      const name = SAMPLE[i].name
      chars += 2
      if (chars >= name.length) {
        i += 1
        chars = 0
        setProgress({ items: SAMPLE.slice(0, i), typing: '' })
      } else {
        setProgress({ items: SAMPLE.slice(0, i), typing: name.slice(0, chars) })
      }
    }, mode === 'slow' ? 400 : 110)
    return () => clearInterval(t)
  }, [mode])

  const isText = mode === 'text'
  return (
    <SnapProcessing
      preview={isText ? null : WHITEBOARD}
      text={isText ? 'milk, eggs, bread\nTacos Tuesday\nspaghetti Wednesday' : ''}
      status={isText ? 'Building your list…' : 'Reading your snap…'}
      progress={mode === 'empty' ? { items: [], typing: '' } : progress}
      done={done && mode !== 'empty'}
      finalCount={SAMPLE.length}
    />
  )
}
