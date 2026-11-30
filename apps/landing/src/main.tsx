import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@assisa/design-system/tokens.css'
import './styles/index.css'
import App from './app/App.tsx'
import { preloadPage } from './app/pages'
import { initSmoothScroll } from './lib/smoothScroll'

// In-page links glide too, landing below the sticky header (scroll-padding-top in anchor-offsets.css).
initSmoothScroll()

// The page's own code is fetched before anything is drawn, so the skeleton in index.html stays until
// the whole page can replace it in one step (and a first visit to "/company#roadmap" finds its part
// already there). If that download fails, the page is drawn anyway and deals with it (App's PageGuard).
void preloadPage(window.location.pathname).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
