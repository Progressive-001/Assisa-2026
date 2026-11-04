import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@assista/design-system/tokens.css'
import './styles/index.css'
import './styles/site.css'
import './styles/pages.css'
import App from './app/App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
