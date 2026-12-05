#!/usr/bin/env node
// End-to-end parse eval on the Mac: Vision OCR → row join → on-device
// model → the app's own post-processing. Mirrors useClaude.parseList's
// native image path. Requires macOS 27 + Apple Intelligence.
//   node tools/parse-eval/run.mjs <image>     (run outside the Bash sandbox:
//   Vision needs the Neural Engine)
import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import LEXICON from '../../src/data/groceryLexicon.js'
import { joinRowFragments, joinSplitWords } from '../../src/utils/ocrRows.js'
import { isProductish, refineParsedItems } from '../../src/utils/productCleanup.js'
import { resolveQuantity, sourceHasAmounts } from '../../src/utils/itemQuantity.js'
import { buildCoverage, recoverItems } from '../../src/utils/coverage.js'
import { filterOcrLines } from '../../src/utils/ocrFilter.js'
import { vetModelItems } from '../../src/utils/vetItems.js'
import { toTitleCase } from '../../src/utils/titleCase.js'

const here = path.dirname(new URL(import.meta.url).pathname)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'parse-eval-'))
const image = path.resolve(process.argv[2])
const env = { ...process.env, DEVELOPER_DIR: '/Applications/Xcode.app/Contents/Developer' }

// @Generable types straight from the plugin, so the eval can't drift.
const plugin = fs.readFileSync(path.join(here, '../../ios/App/App/Plugins/AppleLLM/AppleLLMPlugin.swift'), 'utf8')
fs.writeFileSync(path.join(tmp, 'types.swift'), plugin.split('#if canImport(FoundationModels)')[1].split('// MARK: - Streaming progress')[0])
// Top-level code must live in main.swift when compiling several files.
fs.copyFileSync(path.join(here, 'model.swift'), path.join(tmp, 'main.swift'))
const swiftc = (out, files) => execFileSync('xcrun', ['swiftc', '-O', '-o', path.join(tmp, out), ...files], { env, stdio: 'inherit' })
swiftc('ocr', [path.join(here, 'ocr.swift')])
swiftc('model', [path.join(tmp, 'types.swift'), path.join(tmp, 'main.swift')])
fs.writeFileSync(path.join(tmp, 'lexicon.json'), JSON.stringify(LEXICON))
execFileSync('node', [path.join(here, 'prompts.mjs'), path.join(tmp, 'prompts.json')])

const ocr = JSON.parse(execFileSync(path.join(tmp, 'ocr'), [image, '--lexicon', path.join(tmp, 'lexicon.json')], { env }))
const rows = joinSplitWords(joinRowFragments(ocr), isProductish)
console.log(`OCR: ${ocr.length} pieces → ${rows.length} rows`)
rows.forEach(r => console.log('   ', r.text))
// Same hints as the app: template/decoration lines filtered out.
fs.writeFileSync(path.join(tmp, 'rows.json'), JSON.stringify(filterOcrLines(rows).map(r => r.text)))

const raw = JSON.parse(execFileSync(path.join(tmp, 'model'), [image, path.join(tmp, 'prompts.json'), path.join(tmp, 'rows.json')], { env, stdio: ['ignore', 'pipe', 'inherit'] }))
const { items: vetted, dropped } = vetModelItems(
  refineParsedItems(raw.map(i => ({ name: i.name, quantity: i.quantity, parents: i.forDishes || [], section: i.section, needsClarification: i.needsClarification }))),
  rows
)
console.log('\nMODEL SAID:', raw.map(i => i.name).join(' · '))
for (const d of dropped) console.log(`   dropped ${d.name} (${d.reason})`)
const items = vetted.map(p => {
  const q = resolveQuantity({ name: p.name, parents: p.parents, modelQuantity: p.quantity }, rows, { trustModel: sourceHasAmounts(rows) })
  return { name: q.name, original: p.from || p.name, quantity: q.quantity, conflict: q.conflict, ai: p.quantity, flag: p.flag, ask: p.needsClarification }
})
const coverage = buildCoverage(rows, items)
const recovered = recoverItems(coverage)
console.log('\nFINAL LIST')
for (const i of items) console.log(`   ${toTitleCase(i.name).padEnd(28)} ${String(i.quantity || '—').padEnd(9)} (AI said: ${i.ai || '—'})${i.conflict ? '  ⚠ conflict' : ''}${i.flag ? `  ⚠ ${i.flag}` : ''}${i.ask ? '  ? needs clarification' : ''}`)
for (const r of recovered) console.log(`   ${toTitleCase(r.name).padEnd(28)} ${String(r.quantity || '—').padEnd(9)} (recovered from "${r.from}")${r.sure ? '' : '  ⚠ check spelling'}`)
const recoveredNames = new Set(recovered.map(r => r.from))
const open = coverage.filter(c => (c.status === 'skipped' || c.status === 'partial') && !recoveredNames.has(c.text))
if (open.length) console.log('\nNOT ON LIST:', open.map(c => `${c.text} → ${c.suggestion}`).join(' · '))
