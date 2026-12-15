import type { GameState } from './types';

export type BotView = {
  readonly selfId: string;
  readonly hand: GameState['players'][number]['hand'];
  readonly players: readonly { readonly id: string; readonly cardCount: number; readonly isSelf: boolean }[];
  readonly pileCount: number;
  readonly claim: GameState['claim'];
  readonly lastPlayCount: number;
  readonly lastPlayerId: string | null;
  readonly currentPlayerId: string;
  readonly history: GameState['history'];
  readonly discards: readonly { readonly playerId: string; readonly animal: GameState['discards'][number]['animal'] }[];
  readonly rules: Pick<
    GameState['rules'],
    'minCardsPerMove' | 'maxCardsPerMove' | 'revealMode' | 'allowBelieveOnLastCard' | 'specialCardsEnabled'
  >;
  readonly phase: GameState['phase'];
  readonly mustResolveEmptyHand: boolean;
  readonly response: null | 'slap' | 'fish-offer' | 'fish-reveal';
  /** Opponent ids whose face-down fishing card this player may open. */
  readonly fishTargets: readonly string[];
  /** Face-down ids the current player may point at. Ids do not encode the face. */
  readonly revealOptionIds: readonly string[];
  /** Cards this player personally put on the pile and therefore already knows. */
  readonly ownCardsInPile: GameState['players'][number]['hand'];
};

export function pileCards(state: GameState): GameState['players'][number]['hand'] {
  return state.pile.flatMap((play) => play.cards);
}

export function countCards(state: GameState): number {
  const inHands = state.players.reduce((sum, player) => sum + player.hand.length, 0);
  const inPile = state.pile.reduce((sum, play) => sum + play.cards.length, 0);
  const discarded = state.discards.reduce((sum, entry) => sum + entry.cards.length, 0);
  const offered = state.pendingSpecial?.kind === 'fish' ? state.pendingSpecial.offers.length : 0;
  return inHands + inPile + discarded + state.burned.length + offered;
}

export function currentPlayer(state: GameState): GameState['players'][number] {
  const player = state.players[state.currentPlayerIndex];
  if (!player) {
    throw new Error('Current player index is out of range.');
  }
  return player;
}

export function toBotView(state: GameState, playerId: string): BotView {
  const self = state.players.find((player) => player.id === playerId);
  if (!self) {
    throw new Error(`Unknown player ${playerId}.`);
  }
  const last = state.pile[state.pile.length - 1] ?? null;
  const pool = state.rules.revealMode === 'one' ? (last?.cards ?? []) : state.pile.flatMap((play) => play.cards);
  const pending = state.pendingSpecial;
  const response =
    pending?.kind === 'slap'
      ? pending.slapped.includes(playerId)
        ? null
        : 'slap'
      : pending?.kind === 'fish' && pending.waitingFor.includes(playerId)
        ? 'fish-offer'
        : pending?.kind === 'fish' && pending.waitingFor.length === 0 && pending.playerId === playerId
          ? 'fish-reveal'
          : null;
  const fishTargets =
    response === 'fish-reveal' && pending?.kind === 'fish' ? pending.offers.map((offer) => offer.playerId) : [];

  return {
    selfId: playerId,
    hand: self.hand,
    players: state.players.map((player) => ({
      id: player.id,
      cardCount: player.hand.length,
      isSelf: player.id === playerId,
    })),
    pileCount: pileCards(state).length,
    claim: state.claim,
    lastPlayCount: last?.cards.length ?? 0,
    lastPlayerId: last?.playerId ?? null,
    currentPlayerId: currentPlayer(state).id,
    history: state.history,
    discards: state.discards.map((entry) => ({ playerId: entry.playerId, animal: entry.animal })),
    rules: {
      minCardsPerMove: state.rules.minCardsPerMove,
      maxCardsPerMove: state.rules.maxCardsPerMove,
      revealMode: state.rules.revealMode,
      allowBelieveOnLastCard: state.rules.allowBelieveOnLastCard,
      specialCardsEnabled: state.rules.specialCardsEnabled,
    },
    phase: state.phase,
    mustResolveEmptyHand: state.pendingEmptyPlayerId !== null,
    response,
    fishTargets,
    revealOptionIds: pool.map((card) => card.id),
    ownCardsInPile: state.pile.flatMap((play) => (play.playerId === playerId ? [...play.cards] : [])),
  };
}
