import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from './providers/ThemeProvider'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { recoverFromChunkError } from './lib/chunkLoad'
import './index.css'
import App from './App.tsx'

// A hashed chunk can disappear right after a deploy (stale tab / SW shell).
// Reload once to pick up the fresh build instead of showing an error screen.
window.addEventListener('vite:preloadError', (event) => {
  if (recoverFromChunkError()) event.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary label="แอป">
        <App />
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Service worker registration failed', err)
    })
  })
}
