// @vitest-environment jsdom
// The standalone page: nothing is drawn (so no microphone can open) until the server has said whether it is in Bank
// Privacy Mode; in the mode, or if it cannot be asked, the screen is told to listen on the device, which here is typing
// only. The screen and the server are fakes.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../TryPage', () => ({
  TryPage: (props: { listen?: string; privacyMode?: boolean; understand?: unknown }) => (
    <p data-testid="screen">{`listen=${props.listen};privacy=${props.privacyMode};reader=${props.understand ? 'yes' : 'no'}`}</p>
  ),
}));

import App from '../../App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const status = (body: unknown, ok = true) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => body }) as unknown as Response));

beforeEach(() => window.history.pushState({}, '', '/try'));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the standalone page', () => {
  it('in Bank Privacy Mode, listens on the device only (typing here), and says the mode', async () => {
    status({ privacy: { bank: true } });
    render(<App />);
    expect(screen.queryByTestId('screen')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('screen').textContent).toBe('listen=on-device;privacy=true;reader=no'));
  });

  it('when the server cannot be asked, the same: nothing leaves on a guess', async () => {
    status({}, false);
    render(<App />);
    await waitFor(() => expect(screen.getByTestId('screen').textContent).toBe('listen=on-device;privacy=false;reader=no'));
  });

  it('on a server that says it is not in the mode, the public demo listens in the cloud', async () => {
    status({ privacy: { bank: false } });
    render(<App />);
    await waitFor(() => expect(screen.getByTestId('screen').textContent).toBe('listen=cloud;privacy=false;reader=no'));
  });
});
