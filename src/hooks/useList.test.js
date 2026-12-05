import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listSources } from './useList.js'
import { toWire } from '../lib/listSync.js'

test('old single-snap lists read as snap 1', () => {
  const old = { id: 'L', items: [], source: { image: 'data:x', lines: [{ id: 'l0', text: 'milk' }] } }
  assert.deepEqual(listSources(old), [{ id: 's1', image: 'data:x', lines: [{ id: 'l0', text: 'milk' }] }])
  assert.deepEqual(listSources({ id: 'L', items: [] }), [])
  assert.equal(listSources({ sources: [{ id: 'a', lines: [] }, { id: 'b', lines: [] }] }).length, 2)
})

test('snap photos never travel to the other phone', () => {
  const wire = toWire({ id: 'L', items: [], sources: [{ id: 's1', image: 'data:big' }], source: { image: 'data:big' } })
  assert.equal('sources' in wire, false)
  assert.equal('source' in wire, false)
})
