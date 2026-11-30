import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormChoiceScreen, WelcomeScreen } from '../components/IntroScreens';
import { ScenarioScreen } from '../components/ScenarioScreen';
import { scenariosFor } from '../data/scenarios';
import { useDemoSession } from '../lib/useDemoSession';
import { loadUploadedPdfForm } from '../lib/pdfFormLoader';

/**
 * `/` — the welcome: good morning, who Assisa is, and Start.
 *
 * Start leads to "what did you come for" (and, from the form, back again). A visitor who reloads
 * while already past the welcome is put back on the screen they were on.
 */
export function WelcomePage() {
  const session = useDemoSession();
  const navigate = useNavigate();

  // A reload on "/" when the demo is already under way: carry on where they were.
  if (session.stage === 'form') return <FormPage />;
  if (session.stage === 'scenario') return <ScenarioPage />;
  if (session.stage === 'filling') {
    navigate('/try', { replace: true });
    return null;
  }

  return (
    <WelcomeScreen
      language={session.language}
      theme={session.theme}
      onToggleLanguage={session.toggleLanguage}
      onToggleTheme={session.toggleTheme}
      onStart={() => navigate('/try/form')}
    />
  );
}

/** `/try/form` — what the visitor came for: the bank's form, one they uploaded, or a new upload. */
export function FormPage() {
  const session = useDemoSession();
  const navigate = useNavigate();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);

  const handleUpload = useCallback(
    async (file: File) => {
      setIsReading(true);
      setUploadError(null);
      try {
        const uploaded = await loadUploadedPdfForm(file);
        session.useUploadedForm(uploaded);
        navigate('/try/scenario');
      } catch {
        setUploadError('Could not read that PDF file. Please try another PDF.');
      } finally {
        setIsReading(false);
      }
    },
    [navigate, session]
  );

  return (
    <FormChoiceScreen
      language={session.language}
      theme={session.theme}
      onToggleLanguage={session.toggleLanguage}
      onToggleTheme={session.toggleTheme}
      uploadedName={session.uploadedForm?.title ?? null}
      onChooseBank={() => {
        session.chooseBankForm();
        navigate('/try/scenario');
      }}
      onChooseUploaded={() => {
        if (!session.uploadedForm) return;
        session.useUploadedForm(session.uploadedForm);
        navigate('/try/scenario');
      }}
      onUpload={handleUpload}
      uploadError={uploadError}
      isReading={isReading}
    />
  );
}

/** `/try/scenario` — which made-up customer to play, for the form just chosen. */
export function ScenarioPage() {
  const session = useDemoSession();
  const navigate = useNavigate();

  return (
    <ScenarioScreen
      scenarios={scenariosFor(session.form)}
      language={session.language}
      formName={session.form.title}
      onPick={(scenario) => session.chooseScenario(scenario)}
      onBack={() => {
        session.backToFormChoice();
        navigate('/try/form');
      }}
    />
  );
}
