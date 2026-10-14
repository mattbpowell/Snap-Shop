import { useEffect, useRef, useState } from 'react'
import { categoryStyle } from '../utils/categoryStyle.js'
import { toTitleCase } from '../utils/titleCase.js'
import { useSuppressDock } from '../lib/nativeDock.js'

/**
 * Full-screen "the AI is working" moment.
 *
 * The photo (or typed note) sits in a polaroid wrapped in a rotating
 * Apple-Intelligence-style spectrum glow, with a scan beam sweeping across
 * it and sparkles twinkling on top. Below, a live list fills in as the
 * on-device model streams items: finished items pop in with a blur-to-sharp
 * spring, and the one being written types out with a caret.
 *
 * Paths that don't stream (OCR fallback) still get the full scene plus
 * skeleton rows and rotating hints, so it never looks frozen.
 */

const HINTS_PHOTO = [
  'Finding the handwriting…',
  'Ignoring the doodles and magnets…',
  'Spotting dishes and meals…',
  'Sorting everything by aisle…',
  'Flagging anything that looks tricky…',
]
const HINTS_TEXT = [
  'Reading your note…',
  'Spotting dishes and meals…',
  'Picking out ingredients…',
  'Sorting everything by aisle…',
]

// Fixed sparkle positions (percent of the photo) + stagger.
const SPARKLES = [
  { top: 14, left: 18, size: 14, delay: 0 },
  { top: 30, left: 78, size: 10, delay: 0.6 },
  { top: 58, left: 12, size: 11, delay: 1.2 },
  { top: 72, left: 70, size: 16, delay: 0.3 },
  { top: 44, left: 46, size: 9, delay: 1.7 },
  { top: 86, left: 34, size: 12, delay: 0.9 },
]

export function SnapProcessing({ preview, text, status, progress, done, finalCount }) {
  useSuppressDock()
  const items = progress?.items || []
  const typing = progress?.typing || ''
  const hasStream = items.length > 0 || typing.length > 0
  const headerKeys = new Set(
    items.filter(i => !i.forDishes?.length).map(i => String(i.name).toLowerCase().trim())
  )
  const hints = preview ? HINTS_PHOTO : HINTS_TEXT

  const [hintIdx, setHintIdx] = useState(0)
  useEffect(() => {
    if (done) return
    const t = setInterval(() => setHintIdx(i => i + 1), 2400)
    return () => clearInterval(t)
  }, [done])

  const listRef = useRef(null)
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [items.length, typing])

  const headline = done
    ? `Found ${finalCount} item${finalCount === 1 ? '' : 's'}`
    : (status || (preview ? 'Reading your snap…' : 'Building your list…'))
  const sub = done ? 'Sorted by aisle and ready to shop' : hints[hintIdx % hints.length]
  const shrink = hasStream || done

  return (
    <div
      className="fixed inset-0 z-[70] bg-ink-950 text-white flex flex-col overflow-hidden animate-fade-up"
      role="status"
      aria-live="polite"
      aria-label={headline}
    >
      {/* Drifting spectrum blobs behind everything */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-50">
        <div className="absolute -top-[20%] -left-[25%] w-[80vw] h-[80vw] rounded-full bg-ai-violet blur-[90px] opacity-50 animate-drift" />
        <div className="absolute top-[30%] -right-[30%] w-[75vw] h-[75vw] rounded-full bg-ai-pink blur-[100px] opacity-35 animate-drift" style={{ animationDelay: '-5s' }} />
        <div className="absolute -bottom-[25%] left-[5%] w-[70vw] h-[70vw] rounded-full bg-ai-cyan blur-[100px] opacity-30 animate-drift" style={{ animationDelay: '-9s' }} />
      </div>

      <div
        className="relative flex flex-col flex-1 min-h-0"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)',
        }}
      >
        {/* Privacy chip */}
        <div className="flex justify-center">
          <span className="glass-dark inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-white/75">
            <LockGlyph />
            On-device · Apple Intelligence
          </span>
        </div>

        {/* The polaroid stage — shrinks once items start landing */}
        <div
          className="relative mx-auto mt-6 transition-all duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
          style={{
            width: shrink ? 'min(42vw, 170px)' : 'min(62vw, 250px)',
          }}
        >
          {/* Spectrum glow (green burst when done) */}
          <div aria-hidden className="absolute -inset-4 rounded-[32px] overflow-hidden blur-2xl">
            {done ? (
              <div className="absolute inset-0 bg-brand-400/70" />
            ) : (
              <div className="absolute -inset-1/2 bg-ai-conic animate-spin-slow" />
            )}
          </div>

          <div className="relative bg-white p-2 pb-9 rounded-[6px] shadow-polaroid animate-polaroid-in">
            <div className="relative overflow-hidden rounded-[3px] aspect-[4/5] bg-ink-100">
              {preview ? (
                <img src={preview} alt="" className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 bg-[#FFFDF6] ruled px-3 pt-0 font-hand text-ink-800 text-[13px] overflow-hidden">
                  <p className="whitespace-pre-wrap break-words" style={{ lineHeight: '32px' }}>
                    {text}
                  </p>
                </div>
              )}

              {!done && (
                <>
                  {/* Scan beam */}
                  <div aria-hidden className="absolute left-0 right-0 h-1/4 animate-scan-beam">
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ai-violet/25 to-ai-cyan/40" />
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white shadow-[0_0_12px_3px_rgba(167,139,250,0.9)]" />
                  </div>
                  {/* Sparkles */}
                  {SPARKLES.map((s, i) => (
                    <SparkleGlyph
                      key={i}
                      className="absolute text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.9)] animate-twinkle"
                      style={{ top: `${s.top}%`, left: `${s.left}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
                    />
                  ))}
                </>
              )}

              {done && (
                <div className="absolute inset-0 flex items-center justify-center bg-ink-950/35">
                  <span className="absolute w-16 h-16 rounded-full border-2 border-brand-300 animate-success-ring" />
                  <span className="relative w-14 h-14 rounded-full bg-brand-500 flex items-center justify-center shadow-lg animate-check-pop">
                    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                  </span>
                </div>
              )}
            </div>
            <div className="absolute bottom-2 left-0 right-0 text-center font-hand text-[13px] text-ink-500">
              {done ? 'got it ✓' : preview ? 'my list' : 'my note'}
            </div>
          </div>
        </div>

        {/* Headline */}
        <div className="mt-7 px-6 text-center">
          <h2
            className={
              'display text-[26px] leading-tight font-bold ' +
              (done ? 'text-white' : 'text-shimmer animate-shimmer')
            }
          >
            {headline}
          </h2>
          <p key={sub} className="mt-1.5 text-sm text-white/55 animate-fade-up">
            {sub}
          </p>
        </div>

        {/* Live list */}
        <div className="mt-5 mx-4 flex-1 min-h-0 glass-dark rounded-3xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
              Live list
            </span>
            <span className="text-[13px] font-bold tabular-nums text-ai animate-shimmer">
              {done ? finalCount : items.length} found
            </span>
          </div>
          <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-2 pb-2">
            {items.map((item, i) => {
              const st = categoryStyle(item.section)
              // Only show "for X" once X itself is on the list (see sanitizeParents).
              const dishes = (Array.isArray(item.forDishes) ? item.forDishes : [])
                .filter(d => d && headerKeys.has(String(d).toLowerCase().trim()))
              return (
                // The name was just shown typing in this exact spot, so it
                // settles in place; only the dot + emoji pop to mark "done".
                <div
                  key={`${i}-${item.name}`}
                  className="flex items-center gap-3 px-2.5 py-2 rounded-2xl"
                >
                  <span
                    className="flex-none w-2 h-2 rounded-full animate-check-pop"
                    style={{ background: st.dot, boxShadow: `0 0 10px ${st.dot}` }}
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-medium text-white truncate">{toTitleCase(item.name)}</span>
                    {dishes.length > 0 && (
                      <span className="block text-[11px] text-white/45 truncate">for {dishes.join(', ')}</span>
                    )}
                  </span>
                  {item.section && (
                    <span className="flex-none text-sm opacity-80 animate-pop-in" aria-hidden>{st.emoji}</span>
                  )}
                </div>
              )
            })}

            {!done && typing && (
              <div className="flex items-center gap-3 px-2.5 py-2">
                <span className="flex-none w-2 h-2 rounded-full bg-white/30 animate-pulse" />
                <span className="text-[15px] font-medium text-white/80 truncate">
                  {typing}
                  <span className="inline-block align-middle ml-0.5 w-[2px] h-4 bg-white animate-caret" />
                </span>
              </div>
            )}

            {!done && !hasStream && (
              <div className="px-2.5 py-1 space-y-3.5 pt-2">
                {[62, 44, 74].map((w, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-white/20 animate-pulse" />
                    <span
                      className="h-3 rounded-full bg-white/10 animate-pulse"
                      style={{ width: `${w}%`, animationDelay: `${i * 0.2}s` }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function SparkleGlyph({ className = '', style }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden>
      <path d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0z" />
    </svg>
  )
}

function LockGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}
