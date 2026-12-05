import { useEffect, useState } from 'react'
import { UploadScreen } from './components/UploadScreen.jsx'
import { ReviewScreen } from './components/ReviewScreen.jsx'
import { InStoreMode } from './components/InStoreMode.jsx'
import { BottomNav } from './components/BottomNav.jsx'
import { useList } from './hooks/useList.js'
import { useShopTogether } from './hooks/useShopTogether.js'
import { ShopTogetherSheet, JoinRequestPrompt } from './components/ShopTogetherSheet.jsx'
import { QuantityConflictSheet } from './components/QuantityConflictSheet.jsx'

export default function App() {
  const {
    list,
    history,
    startList,
    updateItem,
    deleteItem,
    addItem,
    toggleChecked,
    clearChecked,
    archiveAndReset,
    discardList,
    setCoverageStatus,
    appendSnap,
    mergeRemote,
    adoptList,
    setSplit
  } = useList()

  const [screen, setScreen] = useState('upload')
  // Bumped every time the Scan tab is tapped — UploadScreen watches this and
  // opens the camera/photo picker when it changes. Lets the bottom-bar Scan
  // button act as a one-tap capture entry point.
  const [scanTrigger, setScanTrigger] = useState(0)

  // "Add another snap": the capture screen runs in append mode and the new
  // snap's items merge into the current list instead of replacing it.
  const [appendMode, setAppendMode] = useState(false)
  // Last merge, for the summary card + the amount-clash prompt.
  const [appendResult, setAppendResult] = useState(null)
  const [pendingConflicts, setPendingConflicts] = useState([])
  // Declared before `overlays` below, which references it while rendering.
  // (updateItem comes from useList above.)
  const resolveConflict = (id, quantity) => {
    if (quantity) updateItem(id, { quantity })
    setPendingConflicts(c => c.filter(x => x.id !== id))
  }


  // Shop together: null | 'menu' | 'join' (sheet open on the join flow)
  const [togetherSheet, setTogetherSheet] = useState(null)
  const together = useShopTogether({
    list,
    mergeRemote,
    adoptList,
    onJoined: () => {
      setTogetherSheet(null)
      setScreen('store')
    },
  })
  const openTogether = (mode = 'menu') => {
    setTogetherSheet(mode)
    if (mode === 'join' && together.status === 'idle') together.browse()
  }
  const overlays = (
    <>
      {togetherSheet && (
        <ShopTogetherSheet
          together={together}
          list={list}
          startMode={togetherSheet}
          onSetSplit={setSplit}
          onClose={() => setTogetherSheet(null)}
        />
      )}
      {together.request && (
        <JoinRequestPrompt request={together.request} onAllow={together.accept} onDecline={together.decline} />
      )}
      {pendingConflicts.length > 0 && screen === 'review' && (
        <QuantityConflictSheet
          conflicts={pendingConflicts}
          onResolve={resolveConflict}
          onClose={() => setPendingConflicts([])}
        />
      )}
    </>
  )

  useEffect(() => {
    if (screen === 'upload' && list && list.items.length) return
    if (!list && screen !== 'upload') setScreen('upload')
  }, [list, screen])

  // target: 'append' | 'new', chosen on the capture screen ("Add another
  // snap", or the Home prompt when a list is in progress).
  const handleListReady = (items, source, target = appendMode ? 'append' : 'new') => {
    if (target === 'append' && list) {
      const plan = appendSnap(items, source)
      setAppendMode(false)
      if (plan) {
        setAppendResult({ added: plan.additions.map(i => i.name), duplicates: plan.duplicates })
        setPendingConflicts(plan.conflicts)
      }
    } else {
      startList(items, source)
      setAppendResult(null)
    }
    setScreen('review')
  }
  const handleAddSnap = () => {
    setAppendMode(true)
    setScreen('upload')
  }
  const handleCancelAppend = () => {
    setAppendMode(false)
    setScreen('review')
  }

  const handleStart = () => setScreen('store')
  // Home is always one tap away (list editor + shopping headers).
  const handleHome = () => {
    setAppendMode(false)
    setScreen('upload')
  }
  const handleBack = () => setScreen('review')
  const handleNewList = () => {
    archiveAndReset()
    setScreen('upload')
  }
  const handleDiscard = () => {
    discardList()
    setScreen('upload')
  }
  const handleResume = () => {
    if (list?.items?.some(i => i.checked)) setScreen('store')
    else setScreen('review')
  }

  const handleNavigate = (target) => {
    if (target === 'upload') {
      // Scan tab is "capture", not just "go to upload" — always navigate to
      // upload and bump the trigger so UploadScreen opens the camera.
      setScreen('upload')
      setScanTrigger(t => t + 1)
    }
    else if (target === 'review' && list?.items?.length) setScreen('review')
    else if (target === 'store' && list?.items?.length) setScreen('store')
  }

  // InStoreMode is full-screen with its own controls — hide BottomNav there
  const showBottomNav = screen !== 'store'

  if (screen === 'upload' || !list) {
    return (
      <>
        <UploadScreen
          onListReady={handleListReady}
          existingList={list}
          onResume={handleResume}
          history={history}
          scanTrigger={scanTrigger}
          onJoinTrip={() => openTogether('join')}
          appendTo={appendMode ? list : null}
          onCancelAppend={handleCancelAppend}
        />
        <BottomNav screen="upload" list={list} onNavigate={handleNavigate} />
        {overlays}
      </>
    )
  }

  if (screen === 'review') {
    return (
      <>
        <ReviewScreen
          list={list}
          onRename={updateItem}
          onDelete={deleteItem}
          onAddItem={addItem}
          onStart={handleStart}
          onDiscard={handleDiscard}
          onCoverageStatus={setCoverageStatus}
          onHome={handleHome}
          onAddSnap={handleAddSnap}
          appendResult={appendResult}
          onDismissAppendResult={() => setAppendResult(null)}
        />
        <BottomNav screen="review" list={list} onNavigate={handleNavigate} />
        {overlays}
      </>
    )
  }

  return (
    <>
      <InStoreMode
        list={list}
        onBack={handleBack}
        onToggle={toggleChecked}
        onClearChecked={clearChecked}
        onNewList={handleNewList}
        together={together}
        onOpenTogether={() => openTogether('menu')}
        onHome={handleHome}
      />
      {overlays}
    </>
  )
}
