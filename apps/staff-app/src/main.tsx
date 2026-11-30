import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@assisa/design-system/tokens.css'
/* The paper's own type (styles/kiosk/paper.css): a bank's form is set in a different family from the
   staff console, and its answers are written by hand. Latin subsets only — a Nigerian bank form is
   not set in Cyrillic or Vietnamese, and every extra slice is a download on a kiosk's connection. */
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-700.css'
import '@fontsource/ibm-plex-sans-condensed/latin-400.css'
import '@fontsource/ibm-plex-sans-condensed/latin-600.css'
import '@fontsource/ibm-plex-sans-condensed/latin-700.css'
import '@fontsource/caveat/latin-600.css'
import './styles/index.css'
import App from './app/App.tsx'
import { initSmoothScroll } from './lib/smoothScroll'

initSmoothScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
