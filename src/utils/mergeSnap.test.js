import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planMerge, sameProduct, itemKey } from './mergeSnap.js'

const it = (id, name, extra = {}) => ({ id, name, quantity: null, note: null, checked: false, ...extra })

test('same product across spelling, plural, case and canonical names', () => {
  for (const [a, b] of [['Tomatoes', 'tomatos'], ['Eggs', 'egg'], ['Toothpicks', 'Tooth Picks'], ['Orange Juice', 'OJ'], ['Paper Towels', 'paper towel'], ['Berries', 'berry']]) {
    assert.ok(sameProduct(a, b), `${a} ~ ${b}`)
  }
})

test('different products stay different', () => {
  for (const [a, b] of [['Coke 6-Pack', 'Coke 12-Pack'], ['2% Milk', '1% Milk'], ['Corn', 'Corn Dogs'], ['Hot Dogs', 'Corn Dogs'], ['Milk', 'Silk'], ['Rice', 'Ice']]) {
    assert.ok(!sameProduct(a, b), `${a} ≠ ${b}`)
  }
  assert.equal(itemKey('Glass'), 'glass')
})

test('duplicates are not added; existing item keeps its state', () => {
  const existing = [it('a', 'Milk', { checked: true }), it('b', 'Eggs')]
  const plan = planMerge(existing, [it('x', 'milk'), it('y', 'Bread'), it('z', 'egg')])
  assert.deepEqual(plan.additions.map(i => i.name), ['Bread'])
  assert.deepEqual(plan.duplicates.map(d => d.name), ['Milk', 'Eggs'])
  assert.equal(plan.patches.size, 0)
})

test('quantity: fill a gap silently, ask on a real disagreement', () => {
  const existing = [it('a', 'Milk', { quantity: '1 gal' }), it('b', 'Apples'), it('c', 'Oranges', { quantity: '6 ea' })]
  const plan = planMerge(existing, [it('x', 'Milk', { quantity: '2 gal' }), it('y', 'Apples', { quantity: '4 ea' }), it('z', 'Oranges', { quantity: '6 ea' })])
  assert.deepEqual(plan.patches.get('b'), { quantity: '4 ea' })
  assert.deepEqual(plan.conflicts, [{ id: 'a', name: 'Milk', existing: '1 gal', incoming: '2 gal', combined: '3 gal' }])
  assert.equal(plan.patches.has('c'), false)
})

test('different units can’t be added together', () => {
  const plan = planMerge([it('a', 'Milk', { quantity: '1 gal' })], [it('x', 'Milk', { quantity: '2 L' })])
  assert.equal(plan.conflicts[0].combined, null)
})

test('dish links combine; repeats inside the new snap collapse', () => {
  const plan = planMerge([it('a', 'Onion', { note: 'for Tacos' })], [it('x', 'Onions', { note: 'for Chili' }), it('y', 'Garlic'), it('z', 'garlic')])
  assert.deepEqual(plan.patches.get('a'), { note: 'for Tacos, Chili' })
  assert.deepEqual(plan.additions.map(i => i.name), ['Garlic'])
})
