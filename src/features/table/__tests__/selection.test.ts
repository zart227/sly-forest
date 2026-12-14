import { DEFAULT_RULES } from '@/engine';

import { toggleCardSelection } from '../selection';

describe('hand selection limit', () => {
  it('stops at the rules maximum instead of taking the whole hand', () => {
    const max = DEFAULT_RULES.maxCardsPerMove;
    let selected: readonly string[] = [];
    for (let index = 0; index < 12; index += 1) {
      selected = toggleCardSelection(selected, `c${index}`, max);
    }

    expect(max).toBe(5);
    expect(selected).toEqual(['c0', 'c1', 'c2', 'c3', 'c4']);
  });

  it('removes a selected card and allows another one after that', () => {
    const selected = toggleCardSelection(['a', 'b', 'c', 'd', 'e'], 'c', 5);
    expect(selected).toEqual(['a', 'b', 'd', 'e']);
    expect(toggleCardSelection(selected, 'f', 5)).toEqual(['a', 'b', 'd', 'e', 'f']);
  });

  it('does not grow the list when the limit is already reached', () => {
    expect(toggleCardSelection(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
  });
});
