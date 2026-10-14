import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { initSystemAppearance } from './lib/systemAppearance.js'

initSystemAppearance()

// DEV-ONLY design preview of the processing scene: #demo, #demo-text,
// #demo-slow, #demo-empty. Dead-code-eliminated from production builds.
let Root = App
if (import.meta.env.DEV && location.hash.startsWith('#demo')) {
  const ProcessingDemo = lazy(() =>
    import('./dev/ProcessingDemo.jsx').then(m => ({ default: m.ProcessingDemo }))
  )
  const mode = location.hash.replace('#demo', '').replace('-', '') || 'photo'
  Root = () => <Suspense fallback={null}><ProcessingDemo mode={mode} /></Suspense>
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
