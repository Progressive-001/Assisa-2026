import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@assisa/design-system/tokens.css'
// The hand the answers are written in, on the kiosk's paper. Self-hosted with the app (no third
// party, nothing to block on), and only the one weight, because it is only ever used to write.
import '@fontsource/caveat/600.css'
import './styles/index.css'
import App from './app/App.tsx'
import { initSmoothScroll } from './lib/smoothScroll'

initSmoothScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
