import { FormDefinition, IntroStage, Language, ThemeMode } from '../types/form';
import { Scenario } from '../data/scenarios';

/**
 * The demo's session: the two switches (language, theme), the form the visitor chose, and the
 * made-up situation they are playing. Held above the routes so walking back keeps them, and so a
 * reload puts the visitor back on the screen they were on rather than restarting the demo.
 */
export interface DemoSession {
  stage: IntroStage;
  language: Language;
  theme: ThemeMode;
  form: FormDefinition;
  uploadedForm: FormDefinition | null;
  scenario: Scenario | null;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;
  toggleTheme: () => void;
  chooseBankForm: () => void;
  /** Read a PDF and make it the form the visitor came for. */
  useUploadedForm: (form: FormDefinition) => void;
  chooseScenario: (scenario: Scenario) => void;
  /** Back from the situations: keep the form, ask again what they came for. */
  backToFormChoice: () => void;
  /** From the form: a different kind of form, and then a situation again. */
  changeForm: () => void;
  startFilling: () => void;
}
