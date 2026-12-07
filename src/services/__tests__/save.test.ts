import { createGame } from '../../engine';
import { parseMatch, sameMatch, serializeMatch } from '../save';

describe('save serialization', () => {
  it('round-trips a playing match', () => {
    const state = createGame({
      seed: 42,
      players: [
        { id: 'p0', name: 'You' },
        { id: 'p1', name: 'Bot', isBot: true, botLevel: 'easy' },
      ],
    });
    const match = {
      setup: {
        mode: 'bots' as const,
        playerCount: 2,
        botLevel: 'easy' as const,
        names: ['You', 'Bot'],
        specialCardsEnabled: false,
      },
      state,
    };
    const restored = parseMatch(serializeMatch(match));
    expect(restored).not.toBeNull();
    if (!restored) {
      return;
    }
    expect(sameMatch(match, restored)).toBe(true);
  });
});
