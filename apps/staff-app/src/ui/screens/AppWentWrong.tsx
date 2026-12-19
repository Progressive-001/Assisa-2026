// The last resort, when the whole app fails. It needs no store and no language: plain English and a reload.
export default function AppWentWrong() {
  return (
    <div className="app-wrong" role="alert">
      <h1>Something went wrong.</h1>
      <button type="button" className="primary" onClick={() => window.location.reload()}>Reload</button>
    </div>
  )
}
