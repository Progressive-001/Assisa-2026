import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Inter, the design system's typeface (tokens.css names it; without the file a PC that lacks Inter falls back to its own font).
import '@fontsource-variable/inter'
import '@assisa/design-system/tokens.css'
import './styles/index.css'
import App from './app/App.tsx'
import CatchError from './ui/organisms/CatchError'
import AppWentWrong from './ui/screens/AppWentWrong'
import { initSmoothScroll } from './lib/smoothScroll'

initSmoothScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CatchError fallback={() => <AppWentWrong />}>
      <App />
    </CatchError>
  </StrictMode>,
)
