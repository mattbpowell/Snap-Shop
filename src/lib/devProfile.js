/**
 * DEV-ONLY: `?profile=b` gives a browser tab its own storage, so two tabs
 * can play two phones when testing Shop together. No-op in production.
 */
const profile = import.meta.env?.DEV
  ? new URLSearchParams(globalThis.location?.search || '').get('profile')
  : null

export function storageKey(key) {
  return profile ? `${key}.${profile}` : key
}
