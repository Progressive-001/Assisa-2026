import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { askServerMode, type StandaloneMode } from './lib/standaloneMode';
import { TryPage } from './pages/TryPage';

// The app's own address: the root of its own deployment (docs/DEPLOY_VERCEL.md), and /form-first
// when it is mounted inside the kiosk that hands a form over to it
// (apps/staff-app/vite-plugin-form-first.ts). The build's asset paths are relative (base './'), so
// they work at both; the router needs the same prefix, or /form-first/try would be a route this app
// has never heard of. Read from where this script itself was loaded: .../form-first/assets/index-x.js
// is mounted at /form-first, .../assets/index-x.js at the root.
const BASE = import.meta.env.BASE_URL.startsWith('/')
  ? import.meta.env.BASE_URL
  : new URL(import.meta.url).pathname.replace(/\/assets\/[^/]*$/, '');

/** This page on its own: listening in the cloud only where the server says it is not in Bank Privacy Mode (see
 *  lib/standaloneMode.ts). Until the server has answered nothing is drawn: no microphone opens on a guess. */
function StandaloneTry() {
  const [mode, setMode] = useState<StandaloneMode>();
  useEffect(() => {
    let live = true;
    void askServerMode().then((found) => live && setMode(found));
    return () => {
      live = false;
    };
  }, []);
  if (!mode) return null;
  return <TryPage listen={mode.listen} privacyMode={mode.bank} />;
}

export function App() {
  useEffect(() => {
    // Remove staff-copy records written by older builds; the staff console and persistence are gone.
    try {
      window.localStorage.removeItem('assisa_staff_submissions_v1');
    } catch {
      // Storage may be disabled; the app does not depend on it.
    }
  }, []);

  return (
    <BrowserRouter basename={BASE === '/' ? undefined : BASE.replace(/\/$/, '')}>
      <Routes>
        <Route path="/try" element={<StandaloneTry />} />
        <Route path="/" element={<Navigate to="/try" replace />} />
        <Route path="*" element={<Navigate to="/try" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
