// @vitest-environment jsdom
// Her cursor: the typing cursor (a capital "I") while she writes into a text box, the arrow at every
// other time. The "Assisa pilot" tag is on screen in both.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { cursorTagSpot } from '../../lib/cursorTag';
import { AssisaCursor } from '../AssisaCursor';

afterEach(cleanup);

const draw = (props: { isWriting: boolean; tick?: boolean }) => {
  const viewport = { width: 1440, height: 900 };
  const position = { x: 600, y: 400 };
  const shape = props.isWriting && !props.tick ? 'beam' : 'arrow';
  render(
    <AssisaCursor
      position={position}
      visible
      reducedMotion={false}
      clickNonce={0}
      isWriting={props.isWriting}
      centerInSmallBox={Boolean(props.tick)}
      tag={cursorTagSpot({ tip: position, tick: Boolean(props.tick), shape, viewport })}
    />
  );
};

describe('her cursor', () => {
  it('is the arrow while she moves or waits', () => {
    draw({ isWriting: false });
    expect(screen.queryByTestId('assisa-cursor-arrow')).not.toBeNull();
    expect(screen.queryByTestId('assisa-cursor-beam')).toBeNull();
    expect(screen.getByTestId('assisa-cursor-tag').textContent).toBe('Assisa pilot');
  });

  it('is the typing cursor while she writes into a text box', () => {
    draw({ isWriting: true });
    expect(screen.queryByTestId('assisa-cursor-beam')).not.toBeNull();
    expect(screen.queryByTestId('assisa-cursor-arrow')).toBeNull();
    expect(screen.getByTestId('assisa-cursor-tag').textContent).toBe('Assisa pilot');
  });

  it('is still the arrow when she ticks a box', () => {
    draw({ isWriting: true, tick: true });
    expect(screen.queryByTestId('assisa-cursor-arrow')).not.toBeNull();
    expect(screen.queryByTestId('assisa-cursor-beam')).toBeNull();
  });
});
