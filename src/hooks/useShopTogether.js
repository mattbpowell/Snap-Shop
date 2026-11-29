import { useEffect, useRef, useSyncExternalStore } from 'react'
import * as Together from '../lib/shopTogether.js'
import { toWire } from '../lib/listSync.js'
import { getMe } from '../lib/identity.js'

/**
 * Binds the Shop-together session to the app's list:
 *   • local list changes → sent to the partner
 *   • partner's list → merged (or adopted when a guest first joins)
 *   • trips resume after relaunch / returning to the foreground
 */
export function useShopTogether({ list, mergeRemote, adoptList, onJoined }) {
  const state = useSyncExternalStore(Together.subscribe, Together.getState)
  const listRef = useRef(list)
  listRef.current = list
  const cbRef = useRef({ mergeRemote, adoptList, onJoined })
  cbRef.current = { mergeRemote, adoptList, onJoined }

  useEffect(() => {
    Together.setHandlers({
      getHostInfo: () => {
        const l = listRef.current
        if (!l) return null
        const name = getMe().name
        return {
          listId: l.id,
          listName: name ? `${name}’s list` : 'Shopping list',
          count: l.items.length,
          wireList: toWire(l),
        }
      },
      onRemoteList: (remote, { role }) => {
        const l = listRef.current
        if (role === 'guest' && (!l || l.id !== remote.id)) {
          cbRef.current.adoptList(remote)
          cbRef.current.onJoined?.()
        } else {
          cbRef.current.mergeRemote(remote)
        }
      },
    })
  }, [])

  // Resume a trip in progress when the app opens.
  useEffect(() => { Together.resume() }, [])

  // Radios pause in the background; restart on return if we lost the link.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && Together.hasSession() && Together.getState().status !== 'connected') {
        Together.resume()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Every local change → partner (deduped against what we just received).
  useEffect(() => {
    if (state.status === 'connected' && list) Together.sendList(toWire(list))
  }, [list, state.status])

  return { ...state, ...Together }
}
