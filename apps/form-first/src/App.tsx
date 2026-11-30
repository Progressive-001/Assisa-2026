import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StaffPage } from './pages/StaffPage';
import { TryPage } from './pages/TryPage';

export function App() {
  return (
    <BrowserRouter>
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
