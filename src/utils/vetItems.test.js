import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { vetModelItems, splitRunOn } from './vetItems.js'
import { refineParsedItems, isProductish } from './productCleanup.js'
import { buildCoverage, recoverItems } from './coverage.js'
import { joinRowFragments, joinSplitWords } from './ocrRows.js'

const fixture = (name) => JSON.parse(fs.readFileSync(new URL(`./__fixtures__/${name}.json`, import.meta.url), 'utf8'))

// The whole photo path after the model: vet, then recover skipped lines.
function finalList({ ocrLines, modelItems }) {
  const rows = joinSplitWords(joinRowFragments(ocrLines), isProductish)
  const { items, dropped } = vetModelItems(refineParsedItems(modelItems), rows)
  const recovered = recoverItems(buildCoverage(rows, items.map(i => ({ name: i.name, original: i.from || i.name }))))
  return {
    names: [...items.map(i => i.name), ...recovered.map(r => r.name)].map(n => n.toLowerCase()).sort(),
    asked: [...items.filter(i => i.flag).map(i => i.name), ...recovered.filter(r => !r.sure).map(r => r.name)],
    dropped: Object.fromEntries(dropped.map(d => [d.name, d.reason])),
  }
}

test('fridge whiteboard (iOS read): planner words, inventions and OCR copies are gone', () => {
  const r = finalList(fixture('fridge-ios'))
  assert.deepEqual(r.names, [
    'air purifier', 'cooking spray', 'cumin', 'graza olive oil', 'naan',
    'onion powder', 'pickles', 'taco sauce', 'tomander', 'wipes',
  ])
  // Only the word nobody can read is a question.
  assert.deepEqual(r.asked, ['Tomander'])
  for (const w of ['Smiles', 'Believe', 'Trust', 'Love', 'Reactivity']) assert.equal(r.dropped[w], 'decoration')
  assert.equal(r.dropped.Cosmetics, 'not on snap')
  assert.equal(r.dropped['Hit Pomfier'], 'duplicate of Air Purifier')
})

test('fridge whiteboard (Mac read): padding stripped, invention dropped, split item rejoined', () => {
  const r = finalList(fixture('fridge-mac'))
  assert.ok(r.names.includes('cumin') && !r.names.includes('cumin spice'))
  assert.ok(r.names.includes('coriander') && !r.names.includes('fresh coriander'))
  assert.ok(r.names.includes('cooking spray'), 'cooning + Spro → Cooking Spray')
  assert.ok(r.names.includes('naan') && r.names.includes('wipes') && r.names.includes('air purifier'))
  assert.ok(!r.names.includes('garlic powder'), 'not on the board')
  assert.ok(!r.names.includes('cookies'))
  assert.ok(r.asked.length <= 2, `asked: ${r.asked}`)
})

test('an item the OCR can’t place is kept (flagged) while unreadable text that looks like it remains', () => {
  const lines = ['eggs', 'bread', 'butter', 'xmilq'].map(text => ({ text, x: 0, y: 0, width: 0, height: 0 }))
  const { items } = vetModelItems([{ name: 'Eggs' }, { name: 'Bread' }, { name: 'Butter' }, { name: 'Milk' }], lines)
  assert.equal(items.find(i => i.name === 'Milk')?.flag, 'not-on-snap')
})

test('…and dropped when every line is already accounted for', () => {
  const lines = ['eggs', 'bread', 'butter'].map(text => ({ text, x: 0, y: 0, width: 0, height: 0 }))
  const { items, dropped } = vetModelItems([{ name: 'Eggs' }, { name: 'Bread' }, { name: 'Butter' }, { name: 'Milk' }], lines)
  assert.deepEqual(items.map(i => i.name), ['Eggs', 'Bread', 'Butter'])
  assert.equal(dropped[0].name, 'Milk')
})

test('generated dish ingredients are not checked against the snap', () => {
  const lines = ['tacos', 'milk', 'eggs'].map(text => ({ text, x: 0, y: 0, width: 0, height: 0 }))
  const { items } = vetModelItems([{ name: 'Tacos' }, { name: 'Ground Beef', parents: ['Tacos'] }, { name: 'Milk' }, { name: 'Eggs' }], lines)
  assert.ok(items.some(i => i.name === 'Ground Beef' && i.parents[0] === 'Tacos' && !i.flag))
})

test('with no readable text the model’s list is untouched', () => {
  const { items } = vetModelItems([{ name: 'Milk' }], [])
  assert.deepEqual(items.map(i => i.name), ['Milk'])
})

test('splitRunOn splits two products OCR ran together, nothing else', () => {
  assert.deepEqual(splitRunOn('Graza Olive Oil Onion Powder'), ['Graza Olive Oil', 'Onion Powder'])
  assert.deepEqual(splitRunOn('Sweet Potato Fries'), ['Sweet Potato Fries'])
  assert.deepEqual(splitRunOn('Extra Virgin Olive Oil'), ['Extra Virgin Olive Oil'])
})

const at = (texts) => texts.map(text => ({ text, x: 0, y: 0, width: 0, height: 0 }))

test('unreadable text that looks nothing like the item is no excuse to keep it', () => {
  const { items, dropped } = vetModelItems(
    [{ name: 'Pickles' }, { name: 'Wipes' }, { name: 'Naan' }, { name: 'Cosmetics' }],
    at(['Pickles', 'Wipes', 'Naan', 'hit pomfier'])
  )
  assert.ok(!items.some(i => i.name === 'Cosmetics'))
  assert.equal(dropped.find(d => d.name === 'Cosmetics')?.reason, 'not on snap')
})

test('the snap’s closer spelling beats a looser model reading', () => {
  const { items } = vetModelItems([{ name: 'Tocino Sauce' }, { name: 'Air Purifier' }], at(['TOCO SAUCE', 'hit pomfier', 'Naan']))
  assert.deepEqual(items.map(i => i.name), ['Taco Sauce', 'Air Purifier'])
})

test('an invented item is not saved by an unrelated unreadable line (Tomato Powder vs "hit pomfier")', () => {
  const lines = ['Comin', 'Noan', 'Pickles', 'Wipes', 'hit pomfier'].map(text => ({ text, x: 0, y: 0, width: 0, height: 0 }))
  const { items, dropped } = vetModelItems(
    [{ name: 'Cumin' }, { name: 'Naan' }, { name: 'Pickles' }, { name: 'Wipes' }, { name: 'Tomato Powder' }], lines)
  assert.ok(!items.some(i => i.name === 'Tomato Powder'))
  assert.equal(dropped.find(d => d.name === 'Tomato Powder')?.reason, 'not on snap')
})
