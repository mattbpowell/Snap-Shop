import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractQuantity, parseAmountOnly } from './quantity.js'

const ex = (t) => extractQuantity(t)

test('amounts written beside an item', () => {
  assert.deepEqual(ex('oranges ×6'), { name: 'oranges', quantity: '6 ea' })
  assert.deepEqual(ex('oranges x6'), { name: 'oranges', quantity: '6 ea' })
  assert.deepEqual(ex('2x milk'), { name: 'milk', quantity: '2 ea' })
  assert.deepEqual(ex('milk 1 Gal'), { name: 'milk', quantity: '1 gal' })
  assert.deepEqual(ex('eggs 12 ct'), { name: 'eggs', quantity: '12 ea' })
  assert.deepEqual(ex('eggs (2)'), { name: 'eggs', quantity: '2 ea' })
  assert.deepEqual(ex('2 lbs ground beef'), { name: 'ground beef', quantity: '2 lb' })
  assert.deepEqual(ex('Onion - 1 Medium'), { name: 'Onion', quantity: '1 ea' })
})

test('pack size goes on the name, count is the quantity', () => {
  assert.deepEqual(ex('sparkling water 2 6-pack'), { name: 'sparkling water 6-Pack', quantity: '2 ea' })
  assert.deepEqual(ex('2x 6-packs coke'), { name: 'coke 6-Pack', quantity: '2 ea' })
  assert.deepEqual(ex('6-pack beer'), { name: 'beer 6-Pack', quantity: null })
  assert.deepEqual(ex('beer 12pk'), { name: 'beer 12-Pack', quantity: null })
  assert.deepEqual(ex('3 packs batteries'), { name: 'batteries', quantity: '3 pkg' })
})

test('numbers that are part of a product name are left alone', () => {
  for (const t of ['7UP', 'V8 juice', '2% milk', '80/20 ground beef', '5 spice powder', '15 bean soup', 'A1 sauce']) {
    assert.deepEqual(ex(t), { name: t, quantity: null }, t)
  }
})

test('amount-only cells from a typed table', () => {
  assert.deepEqual(parseAmountOnly('×6'), { quantity: '6 ea' })
  assert.deepEqual(parseAmountOnly('x4'), { quantity: '4 ea' })
  assert.deepEqual(parseAmountOnly('1Gal'), { quantity: '1 gal' })
  assert.deepEqual(parseAmountOnly('12 ct'), { quantity: '12 ea' })
  assert.deepEqual(parseAmountOnly('2 6-pack'), { quantity: '2 ea', pack: '6-Pack' })
  assert.deepEqual(parseAmountOnly('3'), { quantity: '3 ea' })
  for (const t of ['milk', '7UP', 'V8', '2%', 'Coke']) assert.equal(parseAmountOnly(t), null, t)
})
