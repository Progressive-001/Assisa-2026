import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StaffPage } from './pages/StaffPage';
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

export function App() {
  return (
    <BrowserRouter basename={BASE === '/' ? undefined : BASE.replace(/\/$/, '')}>
      <Routes>
        <Route path="/try" element={<TryPage />} />
        <Route path="/staff" element={<StaffPage />} />
        <Route path="/" element={<Navigate to="/try" replace />} />
        <Route path="*" element={<Navigate to="/try" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
