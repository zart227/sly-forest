import {
  applyAction,
  createGame,
  createRng,
  randomLegalAction,
  type GameState,
} from '../../engine';
import type { Setup } from '../../store/types';
import { parseMatch, sameMatch, serializeMatch, type SavedMatch } from '../save';

function buildMatch(options: {
  seed: number;
  players: number;
  mode: 'bots' | 'pass';
  specialCardsEnabled: boolean;
  moves: number;
}): SavedMatch {
  const names = Array.from({ length: options.players }, (_, index) => `Player ${index}`);
  const setup: Setup = {
    mode: options.mode,
    playerCount: options.players,
    botLevel: 'medium',
    names,
    specialCardsEnabled: options.specialCardsEnabled,
  };
  let state: GameState = createGame({
    seed: options.seed,
    players: names.map((name, index) => ({
      id: `p${index}`,
      name,
      ...(options.mode === 'bots' && index > 0
        ? { isBot: true, botLevel: 'medium' as const }
        : {}),
    })),
    rules: { specialCardsEnabled: options.specialCardsEnabled },
  });
  const rng = createRng(options.seed);
  for (let move = 0; move < options.moves && state.phase === 'playing'; move += 1) {
    const result = applyAction(state, randomLegalAction(state, rng));
    if (!result.ok) {
      throw new Error(`Illegal random action: ${result.error.code}`);
    }
    state = result.state;
  }
  return { setup, state };
}

describe('save serialization', () => {
  it('round-trips a playing match', () => {
    const match = buildMatch({ seed: 42, players: 2, mode: 'bots', specialCardsEnabled: false, moves: 0 });
    const restored = parseMatch(serializeMatch(match));
    expect(restored).not.toBeNull();
    if (!restored) {
      return;
    }
    expect(sameMatch(match, restored)).toBe(true);
  });

  it('round-trips a match after several moves', () => {
    const match = buildMatch({ seed: 7, players: 4, mode: 'bots', specialCardsEnabled: false, moves: 12 });
    expect(match.state.history.length).toBeGreaterThan(0);
    const restored = parseMatch(serializeMatch(match));
    expect(restored).toEqual(match);
    expect(sameMatch(match, restored ?? match)).toBe(true);
  });

  it('round-trips a pass-and-play match with special cards', () => {
    const match = buildMatch({ seed: 11, players: 6, mode: 'pass', specialCardsEnabled: true, moves: 9 });
    const restored = parseMatch(serializeMatch(match));
    expect(restored).toEqual(match);
  });

  it('tells different matches apart', () => {
    const first = buildMatch({ seed: 3, players: 3, mode: 'bots', specialCardsEnabled: false, moves: 4 });
    const second = buildMatch({ seed: 3, players: 3, mode: 'bots', specialCardsEnabled: false, moves: 5 });
    expect(sameMatch(first, second)).toBe(false);
  });

  it('rejects broken saves', () => {
    expect(parseMatch('not json')).toBeNull();
    expect(parseMatch('null')).toBeNull();
    expect(parseMatch('{}')).toBeNull();
    expect(parseMatch(JSON.stringify({ setup: { mode: 'solo' }, state: { phase: 'playing' } }))).toBeNull();
    expect(parseMatch(JSON.stringify({ setup: { mode: 'bots' }, state: { phase: 'paused' } }))).toBeNull();
    expect(
      parseMatch(
        JSON.stringify({
          setup: { mode: 'bots', playerCount: 2 },
          state: { phase: 'playing', players: [] },
        }),
      ),
    ).not.toBeNull();
    expect(
      parseMatch(
        JSON.stringify({
          setup: { mode: 'bots', playerCount: 'two' },
          state: { phase: 'playing', players: [] },
        }),
      ),
    ).toBeNull();
  });
});
