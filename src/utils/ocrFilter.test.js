import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterOcrLines } from './ocrFilter.js'

const keep = (t) => filterOcrLines([{ text: t }])[0]?.text ?? null

test('amounts survive the noise filter', () => {
  assert.equal(keep('eggs 12 ct'), 'eggs 12 ct')
  assert.equal(keep('oranges ×6'), 'oranges ×6')
  assert.equal(keep('milk 1Gal'), 'milk 1Gal')
  assert.equal(keep('Wed: 2 lb chicken'), '2 lb chicken')
})

test('calendar words and decoration are still removed', () => {
  assert.equal(keep('Tacos Tuesday'), 'Tacos')
  assert.equal(keep('Nov 13'), null)
  assert.equal(keep('Tuesday'), null)
  assert.equal(keep('HAPPINESS'), null)
  assert.equal(keep('DAILY PLANNER'), null)
})

test('a mangled planner tab is still decoration; groceries never are', async () => {
  const { isDecorativeWord } = await import('./ocrFilter.js')
  assert.equal(isDecorativeWord('(REATIVITY'), true)
  assert.equal(isDecorativeWord('SMILES'), true)
  assert.equal(isDecorativeWord('Lime'), false)
  assert.equal(isDecorativeWord('Cookies'), false)
})

test('a clipped store heading is a heading', async () => {
  const { isStoreHeading } = await import('./productCleanup.js')
  assert.equal(isStoreHeading('COS'), true)
  assert.equal(isStoreHeading('COS+C'), true)
  assert.equal(isStoreHeading('ham'), false)
  assert.equal(isStoreHeading('oil'), false)
})
