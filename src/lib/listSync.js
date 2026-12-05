/**
 * Shop-together list sync — pure merge logic, transport-agnostic.
 *
 * Each phone sends its WHOLE list state (small: a few KB) after every
 * change; the receiver merges it. State-based sync is robust to dropped or
 * reordered messages and to reconnects: whatever arrives last, both phones
 * converge on the same list. The same doc can later ride over iCloud.
 *
 * Merge rules (per item, last-writer-wins):
 *   • every item carries updatedAt (ms) + updatedBy (device id)
 *   • newer updatedAt wins; ties break on updatedBy so both phones agree
 *   • deletions are tombstones { id, at }; a tombstone beats any version of
 *     the item older than it (so a re-added/edited item after deletion wins)
 *   • order: keep the local order, append items new to us in remote order
 *   • list-level `split` setting: newer `at` wins
 */

const MAX_TOMBSTONES = 500

function newer(a, b) {
  const ta = a?.updatedAt || 0
  const tb = b?.updatedAt || 0
  if (ta !== tb) return ta > tb
  return String(a?.updatedBy || '') > String(b?.updatedBy || '')
}

/** What travels between phones: the list minus local-only bulk (the snap photos). */
export function toWire(list) {
  if (!list) return null
  const { source, sources, ...rest } = list
  return rest
}

export function mergeLists(local, remote) {
  if (!remote) return local
  if (!local) return remote

  const tomb = new Map()
  for (const t of [...(local.tombstones || []), ...(remote.tombstones || [])]) {
    if (t?.id) tomb.set(t.id, Math.max(tomb.get(t.id) || 0, t.at || 0))
  }

  const byId = new Map()
  const order = []
  for (const it of local.items || []) {
    byId.set(it.id, it)
    order.push(it.id)
  }
  for (const it of remote.items || []) {
    const cur = byId.get(it.id)
    if (!cur) {
      byId.set(it.id, it)
      order.push(it.id)
    } else if (newer(it, cur)) {
      byId.set(it.id, it)
    }
  }

  const items = order
    .map(id => byId.get(id))
    .filter(it => !(tomb.has(it.id) && tomb.get(it.id) >= (it.updatedAt || 0)))

  const split = (remote.split?.at || 0) > (local.split?.at || 0) ? remote.split : local.split

  return {
    ...local,
    items,
    tombstones: [...tomb.entries()]
      .sort((a, b) => a[1] - b[1])
      .slice(-MAX_TOMBSTONES)
      .map(([id, at]) => ({ id, at })),
    ...(split ? { split } : {}),
  }
}

/** Cheap change signature — used to avoid echoing a state we just received. */
export function listSignature(list) {
  if (!list) return ''
  const items = (list.items || []).map(i => `${i.id}:${i.updatedAt || 0}:${i.updatedBy || ''}`).join('|')
  const tombs = (list.tombstones || []).map(t => `${t.id}:${t.at}`).join('|')
  return `${list.id}#${items}#${tombs}#${list.split?.at || 0}`
}

/**
 * Split mode: in every section, the first half of the items (as listed)
 * belongs to whoever took "top", the rest to "bottom". Computed from list
 * order, not check state, so assignments don't shuffle as you shop.
 * Returns Map<itemId, 'top' | 'bottom'>.
 */
export function splitAssignments(items, categoryOrder) {
  const out = new Map()
  const groups = new Map()
  for (const it of items || []) {
    const key = it.category || 'Other'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(it)
  }
  const keys = [
    ...categoryOrder.filter(c => groups.has(c)),
    ...[...groups.keys()].filter(c => !categoryOrder.includes(c)),
  ]
  for (const key of keys) {
    const g = groups.get(key)
    const topCount = Math.ceil(g.length / 2)
    g.forEach((it, i) => out.set(it.id, i < topCount ? 'top' : 'bottom'))
  }
  return out
}
