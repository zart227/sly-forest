import { buildShuffledDeck, deal } from './deck';
import { resolveQuartets } from './quartets';
import { resolveRules } from './rules';
import { createRng } from './rng';
import type { CreateGameInput, GameState, Player } from './types';

export function createGame(input: CreateGameInput): GameState {
  const rules = resolveRules(input.rules);
  const playerCount = input.players.length;
  if (playerCount < rules.minPlayers || playerCount > rules.maxPlayers) {
    throw new Error(`Player count must be between ${rules.minPlayers} and ${rules.maxPlayers}.`);
  }
  if (rules.minCardsPerMove < 1 || rules.maxCardsPerMove < rules.minCardsPerMove) {
    throw new Error('Invalid cards-per-turn range.');
  }
  const uniqueIds = new Set(input.players.map((player) => player.id));
  if (uniqueIds.size !== input.players.length) {
    throw new Error('Player ids must be unique.');
  }

  const rng = createRng(input.seed);
  const deck = buildShuffledDeck(rules, rng);
  const hands = deal(deck, playerCount);

  const players: Player[] = input.players.map((player, index) => ({
    id: player.id,
    name: player.name,
    isBot: player.isBot ?? false,
    ...(player.botLevel ? { botLevel: player.botLevel } : {}),
    hand: hands[index] ?? [],
  }));

  const state: GameState = {
    rules,
    seed: input.seed >>> 0,
    rngState: rng.getState(),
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
    cardsInPlay: deck.length,
    history: [{ type: 'deal', leftover: 0 }],
  };

  return resolveQuartets(state);
}
