import { playersFromSetup } from '@/store/playersFromSetup';
import type { Setup } from '@/store/types';

function setup(overrides: Partial<Setup> = {}): Setup {
  return {
    mode: 'bots',
    playerCount: 3,
    botLevel: 'medium',
    names: ['Ada', 'Bot 1', 'Bot 2'],
    specialCardsEnabled: false,
    ...overrides,
  };
}

describe('playersFromSetup', () => {
  it('gives each bot its own level and leaves the human without one', () => {
    const players = playersFromSetup(setup({ botLevels: ['easy', 'hard'] }));
    expect(players.map((player) => player.botLevel ?? null)).toEqual([null, 'easy', 'hard']);
    expect(players[0]).toMatchObject({ id: 'p0', name: 'Ada', isBot: false });
  });

  it('falls back to the shared level when a bot has no own level', () => {
    const players = playersFromSetup(setup());
    expect(players[1]?.botLevel).toBe('medium');
    expect(players[2]?.botLevel).toBe('medium');
  });

  it('keeps every seat human when the phone is passed', () => {
    const players = playersFromSetup(
      setup({ mode: 'pass', names: ['Ada', ' ', 'Bea'], botLevels: ['hard', 'hard'] }),
    );
    expect(players.every((player) => !player.isBot && player.botLevel === undefined)).toBe(true);
    expect(players[1]?.name).toBe('P2');
  });
});
