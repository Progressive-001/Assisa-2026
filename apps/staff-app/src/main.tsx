import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@assisa/design-system/tokens.css'
import './styles/index.css'
import App from './app/App.tsx'
import { initSmoothScroll } from './lib/smoothScroll'

initSmoothScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
