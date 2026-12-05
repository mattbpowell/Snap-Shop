import { useEffect, useRef, useState } from 'react'
import { useClaude } from '../hooks/useClaude.js'
import { usePWAInstallPrompt } from '../hooks/usePWAInstallPrompt.js'
import { isNative, takePhotoNative } from '../lib/platform.js'
import { IOSInstallBanner } from './IOSInstallBanner.jsx'
import { BlurRetakeSheet } from './BlurRetakeSheet.jsx'
import { SnapProcessing } from './SnapProcessing.jsx'
import { ListTargetSheet } from './ListTargetSheet.jsx'
import { dockCtaStyle } from './BottomNav.jsx'
import { useDockCollapsed } from '../hooks/useDockCollapsed.js'
import {
  UploadIcon,
  ChevronRightIcon,
  ClockIcon,
  SparkleFilledIcon,
  XIcon
} from './icons.jsx'

// How long the "Found N items ✓" moment holds before the list appears.
const DONE_HOLD_MS = 1100

export function UploadScreen({ onListReady, existingList, onResume, history, scanTrigger = 0, onJoinTrip, appendTo, onCancelAppend }) {
  const {
    loading,
    status,
    error,
    parseList,
    provider,
    ollamaModel,
    ollamaUrl,
    pingOllama,
    clearError,
  } = useClaude()
  const pwa = usePWAInstallPrompt()
  const dockCollapsed = useDockCollapsed()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [text, setText] = useState('')
  const [blurWarning, setBlurWarning] = useState(null)
  const [showBlurSheet, setShowBlurSheet] = useState(false)
  const [pendingItems, setPendingItems] = useState(null)
  const [pendingSource, setPendingSource] = useState(null)
  // Where the built items go: 'append' (merge into the current list) or
  // 'new'. Asked on Home when a list is already in progress.
  const [askTarget, setAskTarget] = useState(false)
  const [pendingTarget, setPendingTarget] = useState('new')
  const [pingState, setPingState] = useState({ status: 'idle', result: null })
  // Processing scene state: live streamed items + the "done" beat.
  const [progress, setProgress] = useState({ items: [], typing: '' })
  const [doneCount, setDoneCount] = useState(null)
  // True for the WHOLE run (parse + the "Found N" hold). Owned here rather
  // than derived from useClaude's `loading`, which flips false a tick before
  // we set doneCount — that gap unmounted the scene for a frame (flash of the
  // home screen, then the scene replayed its entrance).
  const [busy, setBusy] = useState(false)
  // Bumped on each new photo — re-keys the camera-flash overlay.
  const [flashKey, setFlashKey] = useState(0)

  const runPing = async () => {
    setPingState({ status: 'pending', result: null })
    try {
      const result = await pingOllama()
      setPingState({ status: 'done', result })
    } catch (e) {
      setPingState({
        status: 'done',
        result: { ok: false, kind: 'unknown', message: e?.message || 'Ping failed' }
      })
    }
  }

  // Auto-ping once on mount when Ollama is the active provider (web dev only).
  useEffect(() => {
    if (provider !== 'ollama' || isNative()) return
    runPing()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider])
  const cameraRef = useRef(null)
  const uploadRef = useRef(null)

  const handleFile = (f) => {
    if (!f) return
    setFile(f)
    if (preview) URL.revokeObjectURL(preview)
    setPreview(URL.createObjectURL(f))
    setFlashKey(k => k + 1)
    clearError()
    setBlurWarning(null)
  }

  // Native: Capacitor Camera sheet. Web/PWA: file input. Cancel is a no-op.
  const openNativePicker = async (source) => {
    try {
      const f = await takePhotoNative(source)
      if (f) handleFile(f)
    } catch (e) {
      if (e?.message && !/cancel/i.test(e.message)) {
        console.log('[UploadScreen] takePhotoNative error:', e.message)
      }
    }
  }

  const snap = () => (isNative() ? openNativePicker('camera') : cameraRef.current?.click())
  const uploadSnap = () => (isNative() ? openNativePicker('photos') : uploadRef.current?.click())

  // Tapping Snap in the bottom nav bumps scanTrigger → open the camera.
  useEffect(() => {
    if (scanTrigger === 0) return
    snap()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanTrigger])

  const clearFile = () => {
    if (preview) URL.revokeObjectURL(preview)
    setFile(null)
    setPreview(null)
  }

  const hasListInProgress = !appendTo && existingList?.items?.length > 0
  const requestBuild = () => {
    if (hasListInProgress) setAskTarget(true)
    else submit(appendTo ? 'append' : 'new')
  }
  const chooseTarget = (target) => {
    setAskTarget(false)
    submit(target)
  }

  const submit = async (target = 'new') => {
    if (!file && !text.trim()) return
    setBlurWarning(null)
    setShowBlurSheet(false)
    setPendingItems(null)
    setProgress({ items: [], typing: '' })
    setDoneCount(null)
    setBusy(true)
    try {
      const result = await parseList({ file, text, onProgress: setProgress })
      // Hold on the success beat so the user sees what the AI found.
      setDoneCount(result.items.length)
      await new Promise(r => setTimeout(r, DONE_HOLD_MS))
      setDoneCount(null)
      setBusy(false)
      if (result.blurWarning) {
        setBlurWarning(result.blurWarning)
        setPendingItems(result.items)
        setPendingSource(result.source || null)
        setPendingTarget(target)
        setShowBlurSheet(true)
        return
      }
      onListReady(result.items, result.source || null, target)
      pwa.triggerAfterSuccessfulScan()
    } catch {
      setDoneCount(null)
      setBusy(false)
    }
  }

  const proceedWithPending = () => {
    setShowBlurSheet(false)
    if (pendingItems) {
      onListReady(pendingItems, pendingSource, pendingTarget)
      pwa.triggerAfterSuccessfulScan()
    }
    setPendingItems(null)
    setBlurWarning(null)
  }

  const retakePhoto = () => {
    setShowBlurSheet(false)
    setPendingItems(null)
    setBlurWarning(null)
    clearFile()
    snap()
  }

  const processing = busy || loading
  const canSubmit = (file || text.trim()) && !processing

  return (
    <div
      className="max-w-xl mx-auto px-5"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 13rem)',
      }}
    >
      {/* Brand bar */}
      <header className="flex items-center gap-2.5 animate-fade-up">
        {/* Same Liquid Glass render as the home-screen app icon */}
        <img src="/app-icon.png" alt="" width="36" height="36" className="w-9 h-9 drop-shadow-[0_4px_10px_rgba(236,72,153,0.25)]" />
        <span className="display text-[17px] font-bold text-ink-950">Snap &amp; Shop</span>
      </header>

      {/* Hero */}
      <section className="mt-7 mb-6 animate-fade-up" style={{ animationDelay: '60ms' }}>
        {appendTo ? (
          <>
            <h1 className="display text-[40px] leading-[1.02] font-extrabold text-ink-950">
              Add another snap.
              <br />
              <span className="text-ai animate-shimmer">We’ll merge it in.</span>
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-500 max-w-[34ch]">
              New items join your list. Anything already on it stays put — no doubles.
            </p>
          </>
        ) : (
          <>
            <h1 className="display text-[40px] leading-[1.02] font-extrabold text-ink-950">
              Snap your list.
              <br />
              <span className="text-ai animate-shimmer">We’ll do the rest.</span>
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-500 max-w-[34ch]">
              Whiteboard, napkin, or screenshot — Apple Intelligence turns it into a
              sorted, tappable checklist. Right on your phone.
            </p>
          </>
        )}
      </section>

      {appendTo && (
        <div className="w-full mb-5 flex items-center gap-3 p-3.5 rounded-3xl bg-ink-950 text-white shadow-lift animate-fade-up">
          <span className="flex-none w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center text-lg" aria-hidden>＋</span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold">Adding to your list</span>
            <span className="block text-xs text-white/60">{appendTo.items.length} items already on it</span>
          </span>
          <button type="button" onClick={onCancelAppend} className="flex-none h-9 px-3.5 rounded-full bg-white/10 text-sm font-semibold active:scale-95 transition">
            Cancel
          </button>
        </div>
      )}

      {!appendTo && existingList && existingList.items.length > 0 && (
        <button
          type="button"
          onClick={onResume}
          className="group w-full mb-5 flex items-center gap-3 p-3.5 rounded-3xl bg-white border border-ink-950/[0.06] shadow-soft text-left active:scale-[0.99] transition animate-fade-up"
        >
          <span className="flex-none w-11 h-11 rounded-2xl bg-brand-50 flex items-center justify-center text-brand-700">
            <ClockIcon size={20} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-ink-950">Pick up where you left off</span>
            <span className="block text-xs text-ink-400">
              {existingList.items.length} items · {existingList.items.filter(i => i.checked).length} checked
            </span>
          </span>
          <ChevronRightIcon className="text-ink-400 transition group-hover:translate-x-0.5" size={18} />
        </button>
      )}

      {onJoinTrip && !appendTo && (
        <button
          type="button"
          onClick={onJoinTrip}
          className="w-full mb-5 flex items-center gap-3 px-3.5 py-3 rounded-3xl bg-white/70 border border-dashed border-ink-950/15 text-left active:scale-[0.99] transition"
        >
          <span className="flex-none w-10 h-10 rounded-2xl bg-ink-950 text-white flex items-center justify-center" aria-hidden>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.7-3.2 3.1-5 6-5s5.3 1.8 6 5" /><circle cx="17" cy="9" r="2.4" /><path d="M15.5 14.2c2.6-.4 4.9 1.1 5.5 4.3" /></svg>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-ink-950">Shopping with someone?</span>
            <span className="block text-xs text-ink-400">Join their trip — check-offs sync between your phones</span>
          </span>
        </button>
      )}

      <DevProviderBanner
        provider={provider}
        pingState={pingState}
        runPing={runPing}
        ollamaModel={ollamaModel}
        ollamaUrl={ollamaUrl}
      />

      {/* Viewfinder */}
      <div className="viewfinder relative card p-5 pt-6 animate-fade-up" style={{ animationDelay: '120ms' }}>
        <span className="vf-b" aria-hidden />
        {preview ? (
          <div className="flex flex-col items-center py-2">
            <div className="relative animate-polaroid-in">
              <div className="bg-white p-2 pb-8 rounded-[6px] shadow-polaroid border border-ink-950/5">
                <img src={preview} alt="Your snap" className="block w-[min(60vw,240px)] aspect-[4/5] object-cover rounded-[3px]" />
                <div className="absolute bottom-1.5 left-0 right-0 text-center font-hand text-[13px] text-ink-500">
                  my list
                </div>
              </div>
              <button
                type="button"
                onClick={clearFile}
                aria-label="Remove snap"
                className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-ink-950 text-white flex items-center justify-center shadow-lift active:scale-90 transition"
              >
                <XIcon size={16} strokeWidth={2.2} />
              </button>
            </div>
            <button type="button" onClick={snap} className="mt-4 text-sm font-semibold text-ink-500 active:text-ink-950">
              Retake
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center text-center pt-3 pb-5">
              {/* Focus reticle */}
              <span className="relative w-16 h-16 flex items-center justify-center mb-3" aria-hidden>
                <span className="absolute inset-0 rounded-2xl border-2 border-dashed border-ink-200 animate-focus-pulse" />
                <span className="w-2.5 h-2.5 rounded-full bg-brand-500 shadow-[0_0_0_6px_rgba(20,176,98,0.15)]" />
              </span>
              <h2 className="display text-lg font-bold text-ink-950">Point. Snap. Shop.</h2>
              <p className="mt-0.5 text-sm text-ink-400">
                Tap the shutter to snap a list — or bring one you already have.
              </p>
            </div>
            <button type="button" onClick={uploadSnap} className="btn-secondary w-full py-3.5 rounded-2xl text-[15px]">
              <UploadIcon size={18} />
              Upload a snap
            </button>
          </>
        )}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={e => handleFile(e.target.files?.[0])}
        />
        <input
          ref={uploadRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => handleFile(e.target.files?.[0])}
        />
      </div>

      <div className="my-6 flex items-center gap-3 text-ink-300">
        <div className="flex-1 h-px bg-ink-950/10" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em]">or type it out</span>
        <div className="flex-1 h-px bg-ink-950/10" />
      </div>

      {/* Notepad */}
      <div className="card overflow-hidden">
        <label htmlFor="list-input" className="flex items-center gap-1.5 px-4 pt-3.5 pb-1.5 text-xs font-medium text-ink-400 border-b border-ink-950/[0.06]">
          <SparkleFilledIcon size={12} className="text-ai-violet" />
          Name a meal and we’ll pick the ingredients
        </label>
        <textarea
          id="list-input"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={'milk, eggs, bread\nTacos Tuesday, spaghetti Wednesday'}
          rows={5}
          className="ruled block w-full resize-none bg-transparent px-4 py-0 text-[16px] text-ink-950 placeholder:text-ink-300 focus:outline-none"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start justify-between gap-2 animate-fade-up"
        >
          <span>{error}</span>
          <button type="button" onClick={clearError} aria-label="Dismiss" className="flex-none text-red-500 hover:text-red-700">
            <XIcon size={16} />
          </button>
        </div>
      )}

      {history && history.length > 0 && (
        <details className="mt-6 text-ink-400">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider flex items-center gap-2 select-none">
            <ClockIcon size={14} />
            Recent ({history.length})
          </summary>
          <ul className="mt-2 space-y-1.5 text-sm">
            {history.map(h => (
              <li key={h.id} className="flex justify-between px-3.5 py-2.5 rounded-2xl bg-white border border-ink-950/[0.05]">
                <span className="text-ink-700">{new Date(h.date).toLocaleDateString()}</span>
                <span className="text-ink-400">{h.count} items</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Build List CTA — appears once there's a snap or text, floating
          above the dock on a paper fade. */}
      {canSubmit && (
        <div
          className="fixed left-0 right-0 z-40 pr-5 pt-8 pointer-events-none bg-gradient-to-t from-paper from-55% via-paper/90 to-transparent animate-fade-up"
          style={dockCtaStyle(dockCollapsed)}
        >
          <div className="max-w-xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={requestBuild}
              className="btn w-full py-4 rounded-2xl text-[16px] text-white bg-ai animate-shimmer shadow-glow"
            >
              <SparkleFilledIcon size={18} />
              Build List
            </button>
          </div>
        </div>
      )}

      {/* Camera flash when a snap lands */}
      {flashKey > 0 && (
        <div key={flashKey} aria-hidden className="fixed inset-0 z-[80] bg-white pointer-events-none animate-flash" />
      )}

      {processing && (
        <SnapProcessing
          preview={file ? preview : null}
          text={file ? '' : text}
          status={status}
          progress={progress}
          done={doneCount !== null}
          finalCount={doneCount ?? 0}
        />
      )}

      {askTarget && existingList && (
        <ListTargetSheet list={existingList} onChoose={chooseTarget} onClose={() => setAskTarget(false)} />
      )}

      {showBlurSheet && (
        <BlurRetakeSheet variant="pre-api" onRetake={retakePhoto} onContinue={proceedWithPending} />
      )}

      {pwa.showIOSBanner && !showBlurSheet && (
        <IOSInstallBanner onDismiss={pwa.dismissIOSBanner} />
      )}
    </div>
  )
}

// Web-dev-only model status (Ollama / Anthropic). Never shown on native.
function DevProviderBanner({ provider, pingState, runPing, ollamaModel, ollamaUrl }) {
  if (isNative()) return null
  if (provider === 'anthropic') {
    return (
      <div className="mb-5 p-3 rounded-2xl bg-white border border-ink-950/[0.06] text-sm text-ink-500 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-brand-500 flex-none" />
        <span className="flex-1">Cloud model · <span className="font-mono text-xs">claude-sonnet-4-5</span></span>
      </div>
    )
  }
  if (provider !== 'ollama') return null
  const r = pingState.result
  const pending = pingState.status === 'pending'
  const ok = !pending && r?.ok
  const failed = !pending && r && !r.ok
  const modelMissing = ok && r.modelMissing
  const dot = pending ? 'bg-ink-300 animate-pulse'
    : ok && !modelMissing ? 'bg-brand-500'
    : modelMissing ? 'bg-amber-500'
    : failed ? 'bg-red-500' : 'bg-ink-300'
  return (
    <div className={'mb-5 rounded-2xl border text-sm ' + (failed ? 'bg-red-50 border-red-200 text-red-900' : 'bg-white border-ink-950/[0.06] text-ink-700')}>
      <div className="p-3 flex items-center gap-2">
        <span className={'w-2 h-2 rounded-full flex-none ' + dot} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium">Local model</span>
            <span className="font-mono text-xs text-ink-400 truncate">{ollamaModel}</span>
          </div>
          <div className="text-xs text-ink-400 truncate">{ollamaUrl}</div>
        </div>
        <button type="button" onClick={runPing} disabled={pending} className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-ink-50 disabled:opacity-50">
          {pending ? 'Testing…' : 'Test'}
        </button>
      </div>
      {failed && <div className="px-3 pb-3 -mt-1 text-xs">{r.message}{r.suggestion ? ` — ${r.suggestion}` : ''}</div>}
      {modelMissing && <div className="px-3 pb-3 -mt-1 text-xs">Pull it: <span className="font-mono">ollama pull {ollamaModel}</span></div>}
    </div>
  )
}
