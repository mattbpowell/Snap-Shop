import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveQuantity, sourceHasAmounts } from './itemQuantity.js'

const rows = ['oranges ×6', 'apples', 'milk 1 Gal', 'sparkling water 2 6-pack'].map(text => ({ text }))

test('the item’s own row on the snap wins', () => {
  assert.deepEqual(resolveQuantity({ name: 'Oranges' }, rows), { name: 'Oranges', quantity: '6 ea', conflict: null })
  assert.deepEqual(resolveQuantity({ name: 'Milk', modelQuantity: '1Gal' }, rows), { name: 'Milk', quantity: '1 gal', conflict: null })
})

test('model fills in an amount OCR dropped', () => {
  assert.deepEqual(resolveQuantity({ name: 'Apples', modelQuantity: 'x4' }, rows), { name: 'Apples', quantity: '4 ea', conflict: null })
})

test('pack size moves onto the name', () => {
  assert.deepEqual(resolveQuantity({ name: 'Sparkling Water' }, rows), { name: 'Sparkling Water 6-Pack', quantity: '2 ea', conflict: null })
})

test('snap and model disagree → snap wins, conflict reported', () => {
  const r = resolveQuantity({ name: 'Oranges', modelQuantity: '4' }, rows)
  assert.equal(r.quantity, '6 ea')
  assert.deepEqual(r.conflict, { snap: '6 ea', ai: '4 ea' })
})

test('dish ingredients and blank amounts get no quantity', () => {
  assert.equal(resolveQuantity({ name: 'Tortillas', parents: ['Tacos'], modelQuantity: '2' }, rows).quantity, null)
  assert.equal(resolveQuantity({ name: 'Bread', modelQuantity: '' }, rows).quantity, null)
})

test('model amounts are ignored when the snap has no amounts at all', () => {
  const noNumbers = ['liquid aminos', 'kale', 'eggs, milk'].map(text => ({ text }))
  assert.equal(sourceHasAmounts(noNumbers), false)
  assert.equal(sourceHasAmounts(rows), true)
  assert.equal(resolveQuantity({ name: 'Eggs', modelQuantity: '2' }, noNumbers, { trustModel: sourceHasAmounts(noNumbers) }).quantity, null)
  assert.equal(resolveQuantity({ name: 'Apples', modelQuantity: 'x4' }, rows, { trustModel: sourceHasAmounts(rows) }).quantity, '4 ea')
})

test('stray digits are not evidence of amounts', () => {
  assert.equal(sourceHasAmounts(['2% milk', 'Nov 13', '7UP', 'kale'].map(text => ({ text }))), false)
  assert.equal(sourceHasAmounts(['milk x2', 'kale'].map(text => ({ text }))), true)
})
