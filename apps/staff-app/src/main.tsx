import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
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
