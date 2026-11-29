import { useEffect, useState } from 'react'

/**
 * Height of the on-screen keyboard (px), from the visual viewport. Bottom
 * sheets add it to their `bottom` so the keyboard never covers them — the
 * WKWebView doesn't resize the layout viewport when the keyboard opens.
 */
export function useKeyboardInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop
      setInset(covered > 80 ? Math.round(covered) : 0)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return inset
}
