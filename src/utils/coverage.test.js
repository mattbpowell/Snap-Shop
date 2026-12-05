import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCoverage, recoverItems, lineForItem } from './coverage.js'

const rows = ['oranges ×6', 'apples', 'milk 1 Gal', 'eggs 12 ct', 'sparkling water 2 6-pack', 'bananas 1 bunch']
  .map(text => ({ text, x: 0, y: 0, width: 0, height: 0 }))
const items = ['Oranges', 'Apples', 'Milk', 'Sparkling Water 6-Pack'].map(n => ({ name: n, original: n }))

test('a written amount never makes a line look partly missing', () => {
  const status = Object.fromEntries(buildCoverage(rows, items).map(c => [c.text, c.status]))
  assert.equal(status['oranges ×6'], 'used')
  assert.equal(status['milk 1 Gal'], 'used')
  assert.equal(status['sparkling water 2 6-pack'], 'used')
})

test('skipped product rows are recovered WITH their amount', () => {
  assert.deepEqual(recoverItems(buildCoverage(rows, items)), [
    { name: 'eggs', from: 'eggs 12 ct', guessed: false, sure: true, quantity: '12 ea' },
    { name: 'bananas', from: 'bananas 1 bunch', guessed: false, sure: true, quantity: '1 bunch' },
  ])
})

test('lineForItem finds the row an item came from', () => {
  assert.equal(lineForItem({ name: 'Oranges' }, rows), 'oranges ×6')
  assert.equal(lineForItem({ name: 'Ground Beef' }, rows), null)
})
