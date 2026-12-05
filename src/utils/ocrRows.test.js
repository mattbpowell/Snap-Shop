import { test } from 'node:test'
import assert from 'node:assert/strict'
import { joinRowFragments } from './ocrRows.js'

const L = (text, x, y, width, height = 0.05) => ({ text, confidence: 1, x, y, width, height })

test('typed table: amounts reattach to the name on the same row', () => {
  // Exact shape of Vision's output for a name | amount table (x4 was dropped by OCR)
  const lines = [
    L('oranges', 0.06, 0.83, 0.14), L('apples', 0.06, 0.70, 0.11), L('milk', 0.07, 0.58, 0.07),
    L('eggs', 0.06, 0.43, 0.08), L('sparkling water', 0.06, 0.30, 0.25), L('bananas', 0.06, 0.18, 0.14),
    L('×6', 0.75, 0.84, 0.04), L('1 Gal', 0.75, 0.58, 0.08), L('12 ct', 0.75, 0.45, 0.08),
    L('2 6-pack', 0.75, 0.30, 0.15), L('1 bunch', 0.75, 0.18, 0.13),
  ]
  assert.deepEqual(joinRowFragments(lines).map(l => l.text), [
    'oranges ×6', 'apples', 'milk 1 Gal', 'eggs 12 ct', 'sparkling water 2 6-pack', 'bananas 1 bunch',
  ])
})

test('merged box spans name and amount', () => {
  const [row] = joinRowFragments([L('oranges', 0.06, 0.83, 0.14), L('×6', 0.75, 0.84, 0.04)])
  assert.equal(row.x, 0.06)
  assert.ok(Math.abs(row.x + row.width - 0.79) < 1e-9)
})

test('bare count becomes ×N; amounts left of a name or on another row stay put', () => {
  assert.deepEqual(joinRowFragments([L('Eggs', 0.1, 0.6, 0.15), L('3', 0.4, 0.6, 0.03)]).map(l => l.text), ['Eggs ×3'])
  assert.deepEqual(joinRowFragments([L('Milk', 0.5, 0.6, 0.15), L('2', 0.1, 0.6, 0.03)]).map(l => l.text), ['Milk', '2'])
  assert.deepEqual(joinRowFragments([L('Milk', 0.1, 0.8, 0.15), L('2', 0.4, 0.3, 0.03)]).map(l => l.text), ['Milk', '2'])
})

test('lines that already contain their amount pass through', () => {
  assert.deepEqual(joinRowFragments([L('Kale', 0.1, 0.8, 0.2), L('Milk x2', 0.1, 0.7, 0.2)]).map(l => l.text), ['Kale', 'Milk x2'])
})

test('joinSplitWords rejoins a word Vision split on one row, not two items', async () => {
  const { joinSplitWords } = await import('./ocrRows.js')
  const { isProductish } = await import('./productCleanup.js')
  const split = [
    { text: 'cooning', x: 0.425, y: 0.627, width: 0.167, height: 0.049 },
    { text: 'Spro', x: 0.599, y: 0.639, width: 0.086, height: 0.033 },
    { text: 'Naan', x: 0.117, y: 0.629, width: 0.122, height: 0.037 },
    { text: 'milk', x: 0.1, y: 0.2, width: 0.1, height: 0.04 },
    { text: 'eggs', x: 0.205, y: 0.2, width: 0.1, height: 0.04 },
  ]
  assert.deepEqual(joinSplitWords(split, isProductish).map(l => l.text), ['cooning Spro', 'Naan', 'milk', 'eggs'])
})
