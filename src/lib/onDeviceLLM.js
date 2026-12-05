/**
 * On-device LLM via the AppleLLM Capacitor plugin (Apple Foundation Models,
 * iOS 26+) using GUIDED GENERATION (@Generable).
 *
 * The Swift plugin fills typed Swift structs via constrained decoding, so the
 * model output is structurally guaranteed — we get back clean arrays/objects
 * across the Capacitor bridge with no loose-JSON parsing, no format repair,
 * and no schema drift. Instructions here focus purely on SEMANTICS (what to
 * include, drop, fix); the structure is enforced by the type system on the
 * Swift side.
 *
 * Plugin surface (ios/App/App/Plugins/AppleLLM/AppleLLMPlugin.swift):
 *   isAvailable()                        → { available, reason }
 *   parseGroceryList({ instructions, prompt }) → { items: [{ name, section, forDishes }] }
 *   suggestItems({ instructions, prompt })     → { suggestions: [string] }
 */

import { registerPlugin } from '@capacitor/core'
import { isNative, getPlatform } from './platform.js'

const AppleLLM = registerPlugin('AppleLLM')

const PARSE_TIMEOUT_MS = 120000
const READINESS_TIMEOUT_MS = 3000

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    }),
  ])
}

// KILL-SWITCH for direct image input to Foundation Models.
//
// History: iOS 27 betas 1–4 SIGKILLed the app inside Attachment(cgImage)
// construction (apple-feedback-fm-image-sigkill.md). Re-enabled 2026-10-14
// for iOS 27.0 release because the native side now has a cross-launch crash
// guard (AppleLLMPlugin.swift, above parseImage): it cycles attachment
// strategies (imageURL → sRGB CGImage → raw CGImage), records any that kill
// the process, and reports supportsImage=false once all have failed on the
// current OS build — so a user can never get stuck in a crash loop, and
// every iOS update gets an automatic retest. Set false only to force the
// OCR path for comparison.
const IMAGE_INPUT_ENABLED = true

export async function checkAppleIntelligence() {
  if (!isNative() || getPlatform() !== 'ios') {
    return { ok: false, reason: 'not native iOS', supportsImage: false }
  }
  try {
    const { available, reason, supportsImage, imageStrategy, imageStrategiesFailed } = await withTimeout(
      AppleLLM.isAvailable(),
      READINESS_TIMEOUT_MS,
      'isAvailable'
    )
    console.log('[AppleLLM] availability:', { available, reason, supportsImage, imageStrategy, imageStrategiesFailed })
    return {
      ok: !!available,
      reason: reason || (available ? 'available' : 'unknown'),
      // iOS 27+: the model accepts the photo directly (no OCR step).
      supportsImage: !!supportsImage && IMAGE_INPUT_ENABLED,
    }
  } catch (e) {
    return { ok: false, reason: `isAvailable threw: ${e?.message || e}`, supportsImage: false }
  }
}


// Shared guardrail for every parsing path: corrections must stay on-topic.
// The small model sometimes "fixes" messy handwriting into a real English
// word that makes no sense on a shopping list ("Italian" → "Halitosis").
const STAY_ON_TOPIC = `STAY ON TOPIC: this is a shopping list. Every entry you output must be something a person buys in a grocery, household, or drugstore aisle. When a word is misspelled or hard to read, choose the most common store product whose spelling is closest to the written letters AND that fits the rest of the list. A reading that produces a non-product (a medical condition, body part, emotion, or abstract idea) is a misreading — pick the grocery reading instead. If no grocery reading fits, keep the text as written and set needsClarification=true.`

// Quantities: keep what was written, never invent. The app splits a leading
// amount ("2 lb Ground Beef") into its own quantity field.
const KEEP_QUANTITIES = `QUANTITIES: if an amount or size is written next to an item, put it at the START of that item's name exactly as written. Never invent or guess an amount that is not written.`

const IMAGE_INSTRUCTIONS = `You turn a photo of a handwritten shopping list or meal plan (whiteboard, paper, or screenshot) into a clean shopping list.

You receive two inputs: the PHOTO, and the TEXT an OCR engine detected on it, as numbered lines. The OCR text tells you what is written. The photo shows the layout, which marks are printed template or decoration, and lets you correct OCR misreadings of handwriting.

Account for every OCR line. Each one is either:
- one or more shopping items → output them;
- printed stationery or template text (planner titles, colored margin tabs, dates, slogans) → skip;
- a store name or heading the person wrote above a group of items → skip;
- a caption, note, or doodle label that is not itself something to buy → skip;
- an unreadable fragment → skip.

OCR often merges two items written side by side or in different columns into one line, and often splits one item across two lines. Use the photo to split merged items into separate entries and to join split ones.

OCR misreads handwriting. Correct each item to the real store product whose spelling is closest to the written letters and that makes sense on a shopping list. Keep the person's wording; never swap in a different product.

Expand shopping shorthand and abbreviations into the full product name. A "+" or "&" joining two different products means two separate items; expand any abbreviated words in them.

Output each item once, in Title Case, with its correct store section. Do not invent items that are not written. When an amount is written beside an item (in the same row or line), copy it into that item's quantity.

forDishes stays empty for every item unless the person wrote the name of a cooked dish or meal; only then output the dish name as its own entry (forDishes empty) and add 4 to 8 ingredients for it with forDishes set to that written dish name.

Every item must be something sold in a grocery, household, or drugstore aisle; a reading that is not a product is a misreading.

Set needsClarification=true when the shopper should double-check an entry: a guess at hard-to-read handwriting, personal shorthand, or a product with meaningfully different variants. Otherwise false.`

/**
 * iOS 27+ only: hand the photo to the on-device model directly (no OCR).
 * Returns [{ name, section, parents }] — `parents` lists the dish(es) an
 * ingredient was generated for (empty for literal items and dish headers),
 * so a photographed meal plan behaves exactly like a typed one. Throws if
 * the plugin rejects (e.g. iOS < 27).
 */
export async function parseImageOnDevice(imageBase64, onProgress, ocrTexts = []) {
  // Hybrid input: the photo PLUS the text Vision OCR read from it. The OCR
  // text anchors WHAT is written (so the small model doesn't drop items);
  // the photo shows layout / decoration and corrects OCR misreadings.
  const lines = (ocrTexts || []).map(t => String(t).trim()).filter(Boolean)
  const prompt =
    'Read this photo of a shopping list or meal plan and produce the full shopping list.' +
    (lines.length
      ? `\n\nText detected on the photo by OCR (${lines.length} lines; may contain misreadings and template/decoration text):\n` +
        lines.map((t, i) => `${i + 1}. ${t}`).join('\n')
      : '')
  const { items } = await withProgress(onProgress, () => withTimeout(
    AppleLLM.parseImage({ imageBase64, instructions: IMAGE_INSTRUCTIONS, prompt }),
    PARSE_TIMEOUT_MS,
    'AppleLLM.parseImage'
  ))
  return sanitizeParents((Array.isArray(items) ? items : []).map(normalizeItem).filter(Boolean))
}

/**
 * Subscribe to the plugin's streaming `parseProgress` events for the
 * duration of `run()`. Each event is { items: [{name, section?, forDishes?}],
 * typing: string } — `items` are finished entries, `typing` is the one the
 * model is still writing. Listener is always removed afterward.
 */
async function withProgress(onProgress, run) {
  if (typeof onProgress !== 'function') return run()
  let handle = null
  try {
    handle = await AppleLLM.addListener('parseProgress', (data) => {
      try {
        onProgress({
          items: Array.isArray(data?.items) ? data.items : [],
          typing: typeof data?.typing === 'string' ? data.typing : '',
        })
      } catch {}
    })
  } catch {}
  try {
    return await run()
  } finally {
    try { await handle?.remove() } catch {}
  }
}

/**
 * Drop "for <Dish>" links that point at a dish that isn't really there.
 * A parent is kept only if the model ALSO output that dish as its own
 * header entry, or (typed path) the dish name appears in what the user
 * typed. Stops the small model from tagging everything "for Tacos" when no
 * tacos exist.
 */
export function sanitizeParents(items, sourceText = '') {
  const key = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const headers = new Set(items.filter(i => !i.parents?.length).map(i => key(i.name)))
  const source = key(sourceText)
  return items.map(item => {
    if (!item.parents?.length) return item
    const parents = item.parents.filter(d => {
      const k = key(d)
      return k && (headers.has(k) || (source && ` ${source} `.includes(` ${k} `)))
    })
    if (parents.length !== item.parents.length) {
      console.log(`[onDeviceLLM] dropped bogus dish link(s) on "${item.name}":`, item.parents.filter(d => !parents.includes(d)))
    }
    return { ...item, parents }
  })
}

// Normalize one raw plugin item into our shape. `section` is already one of
// our category strings (the Swift enum maps to them exactly); `forDishes` is
// a guaranteed array; `needsClarification` marks entries the shopper should
// double-check (ambiguous handwriting, personal shorthand, variant choices).
function normalizeItem(raw) {
  const name = typeof raw?.name === 'string' ? raw.name.trim() : ''
  if (!name) return null
  const section = typeof raw?.section === 'string' ? raw.section : 'Other'
  const parents = Array.isArray(raw?.forDishes)
    ? raw.forDishes.map(d => String(d).trim()).filter(Boolean)
    : []
  const quantity = typeof raw?.quantity === 'string' ? raw.quantity.trim() : ''
  return { name, section, parents, quantity, needsClarification: Boolean(raw?.needsClarification) }
}

// ── OCR cleanup ───────────────────────────────────────────────────────────

const OCR_INSTRUCTIONS = `You are cleaning up text recognized from a photo of a handwritten shopping list. The user message lists the recognized lines, numbered.

Process EVERY numbered line. Completeness matters most — do not skip, merge, or summarize lines. Aim to return roughly the same number of items as input lines.

For each line:
- If it could be something a person buys at a store (food, household, pharmacy, hardware, beverages), include it: fix obvious handwriting/OCR spelling errors, expand shorthand and abbreviations into the full product name, and assign the correct store section. If a line holds two products joined by "+" or "&", output them separately. Even if a line is short, unfamiliar, or only probably an item, KEEP it.
- Omit a line that is NOT a purchasable product: a single abstract word naming a feeling, virtue, or concept (decorative labels printed on planners), page headers, store names written as headings, bare calendar words, prices, advertisements, event announcements, and scribbles.
- NEVER transform a non-product line into a different product. Only correct spelling when the intended product is evident from the letters actually written. If a line might be a product but you cannot tell what, keep it close to as-written and set needsClarification=true.

Set needsClarification=true when the shopper should double-check an entry: personal shorthand (a possessive with a person's name — expand to the likely product but flag it), a product with meaningfully different variants, or a low-confidence reading. Set it false for clear, unambiguous items.

${STAY_ON_TOPIC}

${KEEP_QUANTITIES}`

/**
 * Clean an array of raw OCR strings into structured grocery items.
 * Returns [{ name, section, parents }] (parents always empty for OCR).
 */
export async function parseOcrLines(rawTexts) {
  const prompt =
    `Here are ${rawTexts.length} lines recognized from the photo:\n` +
    rawTexts.map((t, i) => `${i + 1}. ${t}`).join('\n')
  const { items } = await withTimeout(
    AppleLLM.cleanGroceryList({ instructions: OCR_INSTRUCTIONS, prompt }),
    PARSE_TIMEOUT_MS,
    'AppleLLM.cleanGroceryList'
  )
  return (Array.isArray(items) ? items : []).map(normalizeItem).filter(Boolean)
}

// ── Free-form typed text → list (with dish nesting) ─────────────────────────

const FREEFORM_INSTRUCTIONS = `The user typed a shopping note. Each comma- or newline-separated entry is either a literal shopping item or the name of a dish or meal the user wants to cook.

Produce the full shopping list:
- For each LITERAL item the user typed: output it cleaned (spelling fixed, shorthand and abbreviations expanded to the full product name), with forDishes EMPTY. Never attach a dish to an item the user typed directly. Two products joined by "+" or "&" are two items.
- For each DISH the user named: output the dish name itself as one item (forDishes empty, so it stays as a header), AND output 4 to 8 specific ingredients needed to make that dish, each with forDishes set to exactly that dish's name as the user wrote it.
- forDishes may ONLY contain dish names that appear in the user's note. If the note names no dishes, every forDishes is empty.
- If an ingredient is needed for MULTIPLE named dishes, output it once with every relevant dish in forDishes.

Each item must be a real, concrete, shoppable product. Assign every item its correct store section. Do not pad with items unrelated to what the user wrote.

${STAY_ON_TOPIC}

${KEEP_QUANTITIES}`

/**
 * Parse free-form typed text into structured items with optional dish nesting.
 * Returns [{ name, section, parents }] — `parents` lists the dish(es) an
 * ingredient belongs to (empty for literal items and dish headers).
 */
export async function parseFreeFormText(userText, onProgress) {
  const { items } = await withProgress(onProgress, () => withTimeout(
    AppleLLM.parseGroceryList({ instructions: FREEFORM_INSTRUCTIONS, prompt: userText }),
    PARSE_TIMEOUT_MS,
    'AppleLLM.parseGroceryList (text)'
  ))
  return sanitizeParents((Array.isArray(items) ? items : []).map(normalizeItem).filter(Boolean), userText)
}

// ── Specify (suggest more specific items) ───────────────────────────────────

const SUGGEST_INSTRUCTIONS = `You expand one shopping-list entry into 5–8 more specific items a shopper might pick up.

The user message is a JSON object: { "item": "<entry>", "hint": "<optional note>" }.

Classify the entry and respond accordingly:
- MEAL or DISH → the specific ingredients used to make it.
- GENERIC CATEGORY (e.g. "Fruit", "Cleaning Supplies") → distinct specific items in that category.
- ALREADY-SPECIFIC ITEM (e.g. "Corn Dogs", "Greek Yogurt") → brand names or product varieties of that exact item; all suggestions must be the SAME kind of thing.

Each suggestion must be a real, concrete, shoppable item — never a category or a prepared dish. Never echo the input back. If a hint is given, align suggestions to it.`

/**
 * Suggest 5–8 specific items for a list entry. Returns an array of strings.
 */
export async function suggestSpecificItems(itemName, hint = '') {
  const prompt = JSON.stringify({ item: itemName, hint })
  const { suggestions } = await withTimeout(
    AppleLLM.suggestItems({ instructions: SUGGEST_INSTRUCTIONS, prompt }),
    PARSE_TIMEOUT_MS,
    'AppleLLM.suggestItems'
  )
  const original = itemName.trim().toLowerCase()
  return (Array.isArray(suggestions) ? suggestions : [])
    .map(s => String(s).trim())
    .filter(Boolean)
    .filter(s => s.toLowerCase() !== original)
}
