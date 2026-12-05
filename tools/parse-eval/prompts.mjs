// Pull the instruction template literals out of onDeviceLLM.js (resolving
// ${CONST} interpolations) so the eval uses the app's exact prompts.
import fs from 'fs'
const src = fs.readFileSync(new URL('../../src/lib/onDeviceLLM.js', import.meta.url), 'utf8')
const consts = {}
for (const m of src.matchAll(/const (\w+) = `([\s\S]*?)`/g)) consts[m[1]] = m[2]
const resolve = s => s.replace(/\$\{(\w+)\}/g, (_, k) => resolve(consts[k] ?? ''))
fs.writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(Object.keys(consts).map(k => [k, resolve(consts[k])]))))
