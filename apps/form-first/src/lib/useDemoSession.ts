import { useContext } from 'react';
import { DemoSessionContext } from './demoSessionContext';

/** The demo's session, from any screen inside the provider. */
export function useDemoSession() {
  const session = useContext(DemoSessionContext);
  if (!session) throw new Error('useDemoSession must be used inside <DemoSessionProvider>');
  return session;
}
