// The third round: the ways people agree to carry on, said in runs ("ok, carry on", "oya make we go").
import { describe, expect, it } from 'vitest';
import { isOfferYes } from '../choreography';

describe('agreeing words, in English and Pidgin, alone or in a run', () => {
  it('takes the offer', () => {
    for (const yes of [
      'ok, carry on',
      'ok continue',
      'okay sure',
      'alright go ahead',
      'yes please',
      'Yes, please!',
      'oya make we go',
      'ok na',
      'carry go',
      'ok',
      'oya',
      'make we go',
      'yes o',
    ]) {
      expect(isOfferYes(yes), yes).toBe(true);
    }
  });

  it('leaves an answer for the box alone', () => {
    for (const no of ['no', 'please', 'na', 'ok 8 june 1990', 'sure not', 'yes my name is Ada', 'continue with my sister', 'o', 'skip', '8 june 1990']) {
      expect(isOfferYes(no), no).toBe(false);
    }
  });
});
