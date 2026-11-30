import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BANK_FORM_DEFINITION } from '../data/bankForm';
import { Scenario } from '../data/scenarios';
import { FormDefinition, IntroStage, Language, ThemeMode } from '../types/form';
import { DemoSessionContext } from './demoSessionContext';
import { DemoSession } from './demoSessionTypes';

const STAGE_KEY = 'assisa_demo_stage_v1';
const STAGES: IntroStage[] = ['welcome', 'form', 'scenario', 'filling'];

function loadStage(): IntroStage {
  if (typeof window === 'undefined') return 'welcome';
  try {
    const saved = window.localStorage.getItem(STAGE_KEY);
    return STAGES.includes(saved as IntroStage) ? (saved as IntroStage) : 'welcome';
  } catch {
    return 'welcome';
  }
}

export function DemoSessionProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState<IntroStage>(loadStage);
  const [language, setLanguage] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    const paramTheme = new URLSearchParams(window.location.search).get('theme');
    if (paramTheme === 'dark' || paramTheme === 'light') return paramTheme;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [form, setForm] = useState<FormDefinition>(BANK_FORM_DEFINITION);
  const [uploadedForm, setUploadedForm] = useState<FormDefinition | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);

  // The theme is on the document root, so every screen (and the form) shares one set of tokens.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Follow the system dark-mode setting, as the form itself does.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const remember = useCallback((next: IntroStage) => {
    setStage(next);
    try {
      window.localStorage.setItem(STAGE_KEY, next);
    } catch {
      // storage restricted: the demo still works, it just forgets on reload
    }
  }, []);

  const toggleLanguage = useCallback(() => setLanguage((l) => (l === 'en' ? 'pcm' : 'en')), []);
  const toggleTheme = useCallback(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), []);

  const chooseBankForm = useCallback(() => {
    setForm(BANK_FORM_DEFINITION);
    setScenario(null);
    remember('scenario');
  }, [remember]);

  const useUploadedForm = useCallback(
    (uploaded: FormDefinition) => {
      setUploadedForm(uploaded);
      setForm(uploaded);
      setScenario(null);
      remember('scenario');
    },
    [remember]
  );

  const chooseScenario = useCallback(
    (picked: Scenario) => {
      setScenario(picked);
      remember('filling');
      navigate('/try');
    },
    [remember, navigate]
  );

  const backToFormChoice = useCallback(() => {
    setScenario(null);
    remember('form');
    navigate('/try/form');
  }, [remember, navigate]);

  const changeForm = useCallback(() => {
    setScenario(null);
    remember('form');
    navigate('/try/form');
  }, [remember, navigate]);

  const startFilling = useCallback(() => remember('filling'), [remember]);

  const value = useMemo<DemoSession>(
    () => ({
      stage,
      language,
      theme,
      form,
      uploadedForm,
      scenario,
      setLanguage,
      toggleLanguage,
      toggleTheme,
      chooseBankForm,
      useUploadedForm,
      chooseScenario,
      backToFormChoice,
      changeForm,
      startFilling,
    }),
    [
      stage,
      language,
      theme,
      form,
      uploadedForm,
      scenario,
      toggleLanguage,
      toggleTheme,
      chooseBankForm,
      useUploadedForm,
      chooseScenario,
      backToFormChoice,
      changeForm,
      startFilling,
    ]
  );

  return <DemoSessionContext.Provider value={value}>{children}</DemoSessionContext.Provider>;
}
