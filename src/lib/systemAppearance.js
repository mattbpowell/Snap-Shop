/**
 * Mirrors iOS "Reduce Transparency" onto <html data-reduce-transparency>,
 * so glass surfaces (.glass / .glass-dark) turn solid when the user asks
 * for less transparency system-wide. Native: SystemAppearance plugin (live
 * updates). Web: the prefers-reduced-transparency media query.
 */
import { registerPlugin } from '@capacitor/core'
import { isNative } from './platform.js'

const SystemAppearance = registerPlugin('SystemAppearance')

function apply(reduce) {
  document.documentElement.dataset.reduceTransparency = reduce ? 'true' : 'false'
}

export async function initSystemAppearance() {
  if (isNative()) {
    try {
      const { reduceTransparency } = await SystemAppearance.get()
      apply(reduceTransparency)
      SystemAppearance.addListener('change', d => apply(Boolean(d?.reduceTransparency)))
      return
    } catch (e) {
      console.log('[systemAppearance] native unavailable:', e?.message || e)
    }
  }
  const mq = window.matchMedia?.('(prefers-reduced-transparency: reduce)')
  if (mq) {
    apply(mq.matches)
    mq.addEventListener?.('change', e => apply(e.matches))
  }
}
