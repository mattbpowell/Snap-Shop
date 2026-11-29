import { useKeyboardInset } from '../hooks/useKeyboardInset.js'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { getMe, setMyName, colorFor } from '../lib/identity.js'
import { useSuppressDock } from '../lib/nativeDock.js'
import { XIcon } from './icons.jsx'

/**
 * Shop together: start a trip, find & join one nearby, and (once connected)
 * split each section between the two of you.
 */
export function ShopTogetherSheet({ together, list, onSetSplit, onClose, startMode }) {
  useSuppressDock()
  const keyboard = useKeyboardInset()
  const [me, setMe] = useState(getMe())
  const [draftName, setDraftName] = useState(me.name)
  const needsName = !me.name

  const { status, role, partner, nearby, error } = together
  const inTrip = status === 'connected' || status === 'reconnecting'
  const split = list?.split?.on ? list.split : null
  const myHalf = split ? (split.top === me.id ? 'top' : split.bottom === me.id ? 'bottom' : null) : null

  const saveName = () => {
    if (!draftName.trim()) return
    setMe(setMyName(draftName))
    if (startMode === 'join' && status === 'idle') together.browse()
  }

  const chooseHalf = (half) => {
    if (!partner?.deviceId) return
    onSetSplit({
      on: true,
      top: half === 'top' ? me.id : partner.deviceId,
      bottom: half === 'bottom' ? me.id : partner.deviceId,
    })
  }

  return createPortal(
    <>
      <div className="fixed inset-0 z-[60] bg-ink-950/40 animate-fade-up" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shop together"
        className="fixed bottom-0 left-0 right-0 z-[61] bg-white rounded-t-[28px] shadow-lift px-5 pt-3 animate-fade-up max-h-[88dvh] overflow-y-auto"
        style={{
          bottom: keyboard,
          paddingBottom: keyboard ? '1rem' : 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)',
          transition: 'bottom 220ms ease-out',
        }}
      >
        <div className="w-10 h-1 bg-ink-200 rounded-full mx-auto mb-3" aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Shop together</div>
            <h2 className="display text-xl font-extrabold text-ink-950">
              {inTrip ? `Shopping with ${partner?.name || 'your partner'}` : 'Split the list, in real time'}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-ink-50 text-ink-500 flex items-center justify-center active:scale-90 transition">
            <XIcon size={16} />
          </button>
        </div>

        {needsName ? (
          <div className="mt-4">
            <label htmlFor="together-name" className="block text-sm text-ink-500 mb-2">
              Your first name — shown on the other phone.
            </label>
            <input
              id="together-name"
              value={draftName}
              onChange={e => setDraftName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveName()}
              autoCapitalize="words"
              autoFocus
              className="input-base"
              placeholder="First name"
            />
            <button type="button" onClick={saveName} disabled={!draftName.trim()} className="btn-primary w-full mt-3 py-3.5 rounded-2xl text-[15px]">
              Continue
            </button>
          </div>
        ) : inTrip ? (
          <ConnectedView
            together={together}
            me={me}
            split={split}
            myHalf={myHalf}
            onChooseHalf={chooseHalf}
            onSplitOff={() => onSetSplit({ on: false })}
          />
        ) : status === 'hosting' ? (
          <Waiting
            title="Waiting for someone to join"
            body="On their phone: open Snap & Shop, tap Shop together → Join a trip nearby."
            onCancel={together.leave}
          />
        ) : status === 'browsing' ? (
          <div className="mt-4">
            <Radar />
            <p className="mt-3 text-center text-sm text-ink-500">Looking for trips nearby…</p>
            {error && <p className="mt-2 text-center text-sm text-amber-700">{error}</p>}
            <ul className="mt-4 space-y-2">
              {nearby.map(n => (
                <li key={n.key}>
                  <button
                    type="button"
                    onClick={() => together.join(n.key)}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl border border-ink-950/[0.08] active:scale-[0.99] transition text-left"
                  >
                    <Avatar name={n.name} id={n.deviceId} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold text-ink-950 truncate">{n.listName}</span>
                      <span className="block text-xs text-ink-400">{n.count} items · nearby</span>
                    </span>
                    <span className="h-9 px-4 rounded-full bg-ink-950 text-white text-sm font-semibold flex items-center">Join</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={together.leave} className="btn-ghost w-full mt-3 py-3 rounded-2xl text-[15px]">Cancel</button>
          </div>
        ) : status === 'waiting' ? (
          <Waiting
            title={`Asking ${partner?.name || 'them'} to let you in…`}
            body="They’ll see a request on their phone."
            onCancel={together.leave}
          />
        ) : (
          <div className="mt-4">
            <p className="text-[15px] leading-relaxed text-ink-500">
              Stand next to each other, connect once, and every check-off shows up on both phones instantly —
              phone to phone, no signal needed.
            </p>
            {error && <p className="mt-3 text-sm text-amber-700">{error}</p>}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={together.host}
                disabled={!list?.items?.length}
                className="btn-primary w-full py-4 rounded-2xl text-[16px]"
              >
                Start a trip with this list
              </button>
              <button type="button" onClick={together.browse} className="btn-secondary w-full py-3.5 rounded-2xl text-[15px]">
                Join a trip nearby
              </button>
              {!list?.items?.length && (
                <p className="text-xs text-ink-400 text-center">Make a list first to start a trip — or join someone else’s.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </>,
    document.body
  )
}

function ConnectedView({ together, me, split, myHalf, onChooseHalf, onSplitOff }) {
  const { status, partner } = together
  const live = status === 'connected'
  return (
    <div className="mt-4">
      <div className="flex items-center gap-3 p-3 rounded-2xl bg-ink-50">
        <Avatar name={me.name} id={me.id} />
        <span className="text-ink-300">+</span>
        <Avatar name={partner?.name} id={partner?.deviceId} />
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-950">
            <span className={'w-2 h-2 rounded-full ' + (live ? 'bg-brand-500' : 'bg-amber-400 animate-pulse')} />
            {live ? 'Connected' : 'Out of range — reconnecting'}
          </span>
          <span className="block text-xs text-ink-400">
            {live ? 'Check-offs sync instantly.' : 'Keep shopping — it all syncs when you’re close again.'}
          </span>
        </span>
      </div>

      <div className="mt-5">
        <div className="text-sm font-semibold text-ink-950">Split each section</div>
        <p className="text-xs text-ink-400 mt-0.5">One of you starts at the top of every aisle, the other at the bottom. Meet in the middle.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {['top', 'bottom'].map(half => (
            <button
              key={half}
              type="button"
              onClick={() => onChooseHalf(half)}
              aria-pressed={myHalf === half}
              className={
                'h-14 rounded-2xl text-[15px] font-semibold transition active:scale-95 ' +
                (myHalf === half ? 'bg-ink-950 text-white shadow-lift' : 'bg-ink-50 text-ink-700')
              }
            >
              I take the {half} half
            </button>
          ))}
        </div>
        {split && (
          <button type="button" onClick={onSplitOff} className="mt-2 w-full text-sm font-semibold text-ink-400 py-1.5">
            Turn off split
          </button>
        )}
      </div>

      <button type="button" onClick={together.leave} className="btn-secondary w-full mt-5 py-3.5 rounded-2xl text-[15px] text-red-600">
        Leave trip
      </button>
    </div>
  )
}

function Waiting({ title, body, onCancel }) {
  return (
    <div className="mt-4 text-center">
      <Radar />
      <div className="mt-3 display text-lg font-bold text-ink-950">{title}</div>
      <p className="mt-1 text-sm text-ink-500">{body}</p>
      <button type="button" onClick={onCancel} className="btn-ghost w-full mt-4 py-3 rounded-2xl text-[15px]">Cancel</button>
    </div>
  )
}

function Radar() {
  return (
    <div className="relative mx-auto w-28 h-28" aria-hidden>
      <span className="absolute inset-0 rounded-full border-2 border-ai-violet/40 animate-success-ring" />
      <span className="absolute inset-0 rounded-full border-2 border-ai-pink/40 animate-success-ring" style={{ animationDelay: '0.45s', animationIterationCount: 'infinite' }} />
      <span className="absolute inset-0 rounded-full border-2 border-ai-cyan/40 animate-success-ring" style={{ animationIterationCount: 'infinite' }} />
      <span className="absolute inset-[34%] rounded-full bg-ink-950 shadow-lift" />
    </div>
  )
}

export function Avatar({ name, id, size = 36 }) {
  return (
    <span
      className="flex-none rounded-full text-white font-bold flex items-center justify-center"
      style={{ width: size, height: size, background: colorFor(id), fontSize: size * 0.42 }}
      aria-hidden
    >
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

/** Host-side prompt when someone asks to join. */
export function JoinRequestPrompt({ request, onAllow, onDecline }) {
  useSuppressDock()
  return createPortal(
    <div className="fixed inset-0 z-[90] bg-ink-950/50 flex items-end sm:items-center justify-center p-4 animate-fade-up">
      <div className="w-full max-w-sm bg-white rounded-[28px] shadow-lift p-5 text-center" role="alertdialog" aria-label={`${request.name} wants to shop with you`}>
        <div className="flex justify-center"><Avatar name={request.name} id={request.deviceId} size={56} /></div>
        <div className="mt-3 display text-xl font-extrabold text-ink-950">{request.name} wants to shop with you</div>
        <p className="mt-1 text-sm text-ink-500">They’ll see this list and can check things off.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onDecline} className="btn-secondary py-3.5 rounded-2xl text-[15px]">Not now</button>
          <button type="button" onClick={onAllow} className="btn-primary py-3.5 rounded-2xl text-[15px]">Allow</button>
        </div>
      </div>
    </div>,
    document.body
  )
}
