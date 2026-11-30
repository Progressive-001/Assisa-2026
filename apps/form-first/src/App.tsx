import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DemoSessionProvider } from './lib/demoSession';
import { FormPage, ScenarioPage, WelcomePage } from './pages/IntroPages';
import { StaffPage } from './pages/StaffPage';
import { TryPage } from './pages/TryPage';

/**
 * The demo, in the order a visitor meets it:
 *
 *   /              welcome — good morning, who Assisa is, Start
 *   /try/form      what they came for: the bank's form, one they uploaded, or a new upload
 *   /try/scenario  which made-up situation to play (per kind of form)
 *   /try           the form itself, filling in
 *   /staff         the staff copy of a confirmed form
 *
 * A deep link straight to /try still works: with no situation chosen it starts on the welcome, so
 * the form is only ever reached after the two choices before it.
 */
export function App() {
  return (
    <BrowserRouter>
      <DemoSessionProvider>
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/try" element={<TryPage />} />
          <Route path="/try/form" element={<FormPage />} />
          <Route path="/try/scenario" element={<ScenarioPage />} />
          <Route path="/staff" element={<StaffPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </DemoSessionProvider>
    </BrowserRouter>
  );
}

export default App;
