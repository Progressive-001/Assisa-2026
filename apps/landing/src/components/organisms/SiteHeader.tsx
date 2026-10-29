import BrandLogo from '../molecules/BrandLogo'

export default function SiteHeader() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="nav">
        <div className="nav-in">
          <BrandLogo href="#top" label="Assista home" />
          <nav className="nav-links" aria-label="Main">
            <a href="#problem">Problem</a>
            <a href="#how">How it works</a>
            <a href="#access">Accessibility</a>
            <a href="#trust">Trust &amp; safety</a>
            <a href="#pilot">Pilot</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="nav-right">
            <a className="btn btn-ghost" href="#how">How it works</a>
            <a className="btn btn-white" href="#pilot-contact">Book a pilot session</a>
          </div>
        </div>
      </header>
    </>
  )
}
