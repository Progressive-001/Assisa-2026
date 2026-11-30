import { createContext } from 'react';
import { DemoSession } from './demoSessionTypes';

/**
 * The demo's session, shared by its four screens. Kept in its own file so the provider's file
 * exports only a component (which is what fast refresh needs).
 */
export const DemoSessionContext = createContext<DemoSession | null>(null);
