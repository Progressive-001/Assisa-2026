// Batch C1, the pure parts: the digits of a masked box worked out by selection, the box the typing box
// is for (also while Assisa writes), and where the cursor's tag goes.
import { describe, expect, it } from 'vitest';
import { createInitialChoreographyState, inputBoxOf, submitCustomerInput } from '../choreography';
import { cursorTagPlacement } from '../cursorTag';
import { removeDigits, spliceDigits } from '../privateBox';
import { practiceForm, stepIndex } from './practiceForm';

describe('digits of a masked box are worked out by the box’s own selection', () => {
  it('puts digits where the caret is, replaces a selection, keeps 11, and drops what is not a digit', () => {
    expect(spliceDigits('1234', 4, 4, '56')).toEqual({ digits: '123456', caret: 6 });
    expect(spliceDigits('1234', 0, 0, '9')).toEqual({ digits: '91234', caret: 1 });
    expect(spliceDigits('1234', 1, 3, '9')).toEqual({ digits: '194', caret: 2 });
    expect(spliceDigits('1234', 0, 4, '77')).toEqual({ digits: '77', caret: 2 });
    expect(spliceDigits('1234', 2, 2, 'a b-5')).toEqual({ digits: '12534', caret: 3 });
    expect(spliceDigits('1234567890', 10, 10, '123').digits).toBe('12345678901');
    expect(spliceDigits('12345678901', 3, 3, '9').digits).toBe('12345678901');
  });

  it('deletes the selection, or one digit before or after the caret, never just the last', () => {
    expect(removeDigits('12345', 0, 5, 'deleteContentBackward')).toEqual({ digits: '', caret: 0 });
    expect(removeDigits('12345', 1, 3, 'deleteContentBackward')).toEqual({ digits: '145', caret: 1 });
    expect(removeDigits('12345', 3, 3, 'deleteContentBackward')).toEqual({ digits: '1245', caret: 2 });
    expect(removeDigits('12345', 0, 0, 'deleteContentBackward')).toEqual({ digits: '12345', caret: 0 });
    expect(removeDigits('12345', 2, 2, 'deleteContentForward')).toEqual({ digits: '1245', caret: 2 });
    expect(removeDigits('12345', 5, 5, 'deleteContentBackward')).toEqual({ digits: '1234', caret: 4 });
    expect(removeDigits('12345', 3, 3, 'deleteWordBackward')).toEqual({ digits: '45', caret: 0 });
  });
});

describe('the box the typing box is for', () => {
  // Every question before it is left as skipped, so the BVN is the next one asked.
  const at = (key: string) => ({
    ...createInitialChoreographyState(practiceForm),
    stepIndex: stepIndex(key),
    activeFieldId: practiceForm.steps[stepIndex(key)].primaryFieldId,
    skippedStepIds: practiceForm.steps.slice(0, stepIndex(key)).map((st) => st.id),
  });

  it('is the open box of the question; the BVN at the offer to carry on too', () => {
    expect(inputBoxOf(at('bvn'), practiceForm)?.id).toBe('bvn');
    expect(inputBoxOf({ ...at('bvn'), resumeOffer: true }, practiceForm)?.id).toBe('bvn');
    expect(inputBoxOf(at('phone'), practiceForm)?.id).toBe('phone');
  });

  it('while Assisa writes the answer before the BVN, it is already the BVN', () => {
    const asking = at('accountNumber');
    const performing = submitCustomerInput(asking, practiceForm, '0123456789');
    expect(performing.phase).toBe('performing');
    expect(inputBoxOf(performing, practiceForm)?.id).toBe('bvn');
    // Writing the BVN itself: the next question is not one.
    const writingBvn = submitCustomerInput(at('bvn'), practiceForm, '22481905317');
    expect(writingBvn.phase).toBe('performing');
    expect(inputBoxOf(writingBvn, practiceForm)?.id).not.toBe('bvn');
  });
});

describe('the Assisa tag stays off the form’s words', () => {
  it('a tick box: to the left of the pointer, where no option text is', () => {
    expect(cursorTagPlacement({ x: 600, y: 400 }, true)).toBe('left');
  });
  it('any other box: above the pointer', () => {
    expect(cursorTagPlacement({ x: 300, y: 400 }, false)).toBe('above');
  });
  it('near the top of the screen it goes below, and a tick near the left edge goes above', () => {
    expect(cursorTagPlacement({ x: 300, y: 60 }, false)).toBe('below');
    expect(cursorTagPlacement({ x: 80, y: 400 }, true)).toBe('above');
  });
});
