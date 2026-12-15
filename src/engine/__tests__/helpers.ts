import {
  applyAction,
  DEFAULT_RULES,
  type Animal,
  type ApplyResult,
  type Card,
  type GameState,
  type RulesConfig,
  type SpecialKind,
} from '../index';

type StatePatch = Partial<Omit<GameState, 'rules'>> & {
  rules?: Partial<RulesConfig>;
};

export function animal(id: string, name: Animal): Card {
  return { id, kind: 'animal', animal: name };
}

export function special(id: string, name: SpecialKind): Card {
  return { id, kind: 'special', special: name };
}

export function makeState(hands: Record<string, readonly Card[]>, patch: StatePatch = {}): GameState {
  const { rules: rulePatch, ...rest } = patch;
  const players = Object.entries(hands).map(([id, hand]) => ({
    id,
    name: id,
    isBot: false as const,
    hand,
  }));
  const cardsInPlay = players.reduce((sum, player) => sum + player.hand.length, 0);
  return {
    rules: { ...DEFAULT_RULES, ...rulePatch },
    seed: 1,
    rngState: 1,
    players,
    currentPlayerIndex: 0,
    pile: [],
    claim: null,
    discards: [],
    burned: [],
    phase: 'playing',
    winnerId: null,
    loserId: null,
    pendingEmptyPlayerId: null,
    pendingSpecial: null,
    lastChallenge: null,
    turnNumber: 1,
    cardsInPlay,
    history: [{ type: 'deal', leftover: 0 }],
    ...rest,
  };
}

export function mustState(result: ApplyResult): GameState {
  if (!result.ok) {
    throw new Error(result.error.code);
  }
  return result.state;
}

export function handOf(state: GameState, playerId: string): readonly Card[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    throw new Error(`Missing player ${playerId}`);
  }
  return player.hand;
}

export function play(state: GameState, playerId: string, claim: Animal, cardIds: readonly string[]): GameState {
  return mustState(applyAction(state, { type: 'play', playerId, claim, cardIds }));
}
