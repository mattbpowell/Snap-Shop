import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeLists, listSignature, splitAssignments } from './listSync.js'

const it = (id, extra = {}) => ({ id, name: id, category: 'Produce', checked: false, updatedAt: 100, updatedBy: 'A', ...extra })
const L = (items, extra = {}) => ({ id: 'L1', items, tombstones: [], ...extra })

test('concurrent checks on different items converge', () => {
  const a = L([it('kale', { checked: true, updatedAt: 200 }), it('milk')])
  const b = L([it('kale'), it('milk', { checked: true, updatedAt: 201, updatedBy: 'B' })])
  assert.deepEqual(mergeLists(a, b).items.map(i => i.checked), [true, true])
  assert.equal(listSignature(mergeLists(a, b)), listSignature(mergeLists(b, a)))
})

test('deletes propagate; an edit after the delete wins', () => {
  const del = L([], { tombstones: [{ id: 'kale', at: 400 }] })
  assert.equal(mergeLists(L([it('kale', { updatedAt: 300 })]), del).items.length, 0)
  assert.equal(mergeLists(del, L([it('kale', { updatedAt: 500 })])).items.length, 1)
})

test('split mode: top / bottom half of each section', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map(id => it(id))
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map(id => splitAssignments(items, ['Produce']).get(id)), ['top', 'top', 'top', 'bottom', 'bottom'])
})
