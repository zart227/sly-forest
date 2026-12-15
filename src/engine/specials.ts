import { finishGame, resolveQuartets } from './quartets';
import type {
  Animal,
  ApplyResult,
  Card,
  GameEvent,
  GameState,
  HistoryEvent,
  PlaySpecialAction,
  RuleErrorCode,
  SlapAction,
  FishOfferAction,
  FishRevealAction,
} from './types';

function fail(code: RuleErrorCode): ApplyResult {
  return { ok: false, error: { code } };
}

function withHistory(state: GameState, event: HistoryEvent): GameState {
  return { ...state, history: [...state.history, event] };
}

function replaceHand(state: GameState, playerId: string, hand: readonly Card[]): GameState {
  return {
    ...state,
    players: state.players.map((player) => (player.id === playerId ? { ...player, hand } : player)),
  };
}

function advance(state: GameState): GameState {
  return {
    ...state,
    currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
    turnNumber: state.turnNumber + 1,
  };
}

function pileCards(state: GameState): readonly Card[] {
  return state.pile.flatMap((play) => play.cards);
}

function givePile(state: GameState, takerId: string): GameState {
  const cards = pileCards(state);
  return {
    ...state,
    pile: [],
    claim: null,
    pendingEmptyPlayerId: null,
    pendingSpecial: null,
    players: state.players.map((player) =>
      player.id === takerId ? { ...player, hand: [...player.hand, ...cards] } : player,
    ),
  };
}

function setTurnAfterReveal(state: GameState, actorId: string): GameState {
  const actorIndex = state.players.findIndex((player) => player.id === actorId);
  if (actorIndex < 0) {
    throw new Error(`Next player ${actorId} is not in the game.`);
  }
  const currentPlayerIndex =
    state.rules.nextTurnAfterReveal === 'next' ? (actorIndex + 1) % state.players.length : actorIndex;
  return { ...state, currentPlayerIndex, turnNumber: state.turnNumber + 1 };
}

function outcomeEvents(before: GameState, after: GameState): GameEvent[] {
  const events: GameEvent[] = after.history.slice(before.history.length).flatMap((event) =>
    event.type === 'quartet'
      ? [{ type: 'QuadDiscarded' as const, playerId: event.playerId, animal: event.animal }]
      : [],
  );
  if (before.phase !== 'finished' && after.phase === 'finished' && after.winnerId && after.loserId) {
    events.push({ type: 'PlayerFinished', playerId: after.winnerId });
    events.push({ type: 'GameEnded', winnerId: after.winnerId, loserId: after.loserId });
  }
  return events;
}

function handLength(state: GameState, playerId: string): number {
  return state.players.find((player) => player.id === playerId)?.hand.length ?? 0;
}

export function cardMatches(card: Card, claim: Animal): boolean {
  if (card.kind === 'animal') {
    return card.animal === claim;
  }
  return card.special === 'chameleon';
}

export function unclaimedSpecial(cards: readonly Card[]): RuleErrorCode | null {
  if (cards.some((card) => card.kind === 'special' && card.special !== 'chameleon')) {
    return 'specialNotInClaim';
  }
  return null;
}

function opponentsWithCards(state: GameState, playerId: string): readonly string[] {
  const start = state.players.findIndex((player) => player.id === playerId);
  const ids: string[] = [];
  for (let step = 1; step < state.players.length; step += 1) {
    const player = state.players[(start + step) % state.players.length];
    if (player && player.hand.length > 0) {
      ids.push(player.id);
    }
  }
  return ids;
}

function otherClaimable(hand: readonly Card[], cardId: string): boolean {
  return hand.some(
    (card) => card.id !== cardId && (card.kind === 'animal' || card.special === 'chameleon'),
  );
}

function playedEvent(playerId: string, special: 'dormouse' | 'raven', cardId: string): GameEvent {
  return { type: 'SpecialPlayed', playerId, special, cardId };
}

function burnPassed(state: GameState, playerId: string, card: Card, rest: readonly Card[]): ApplyResult {
  let next = replaceHand(state, playerId, rest);
  next = { ...next, burned: [...next.burned, card] };
  next = withHistory(next, { type: 'special', playerId, special: 'raven' });
  const played = playedEvent(playerId, 'raven', card.id);
  if (rest.length === 0) {
    const finished = finishGame(next, playerId);
    return { ok: true, state: finished, events: [played, ...outcomeEvents(next, finished)] };
  }
  return { ok: true, state: advance(next), events: [played] };
}

export function applyPlaySpecial(state: GameState, action: PlaySpecialAction): ApplyResult {
  if (state.pendingEmptyPlayerId) {
    return fail('mustResolveEmptyHand');
  }
  const player = state.players.find((candidate) => candidate.id === action.playerId);
  if (!player) {
    return fail('unknownPlayer');
  }
  const card = player.hand.find((item) => item.id === action.cardId);
  if (!card) {
    return fail('cardsNotInHand');
  }
  if (card.kind !== 'special' || card.special === 'chameleon') {
    return fail('specialWrongCard');
  }
  const rest = player.hand.filter((item) => item.id !== card.id);
  if (card.special === 'dormouse') {
    let next = replaceHand(state, player.id, rest);
    next = {
      ...next,
      burned: [...next.burned, card],
      pendingSpecial: { kind: 'slap', playerId: player.id, slapped: [] },
    };
    next = withHistory(next, { type: 'special', playerId: player.id, special: 'dormouse' });
    return { ok: true, state: next, events: [playedEvent(player.id, 'dormouse', card.id)] };
  }

  const waitingFor = opponentsWithCards(state, player.id);
  const ready = state.claim !== null && waitingFor.length > 0;
  if (!ready) {
    if (otherClaimable(player.hand, card.id)) {
      return fail(state.claim === null ? 'noActiveClaim' : 'noFishTarget');
    }
    return burnPassed(state, player.id, card, rest);
  }
  const claim = state.claim;
  if (claim === null) {
    return fail('noActiveClaim');
  }
  let next = replaceHand(state, player.id, rest);
  next = {
    ...next,
    burned: [...next.burned, card],
    pendingSpecial: { kind: 'fish', playerId: player.id, claim, waitingFor, offers: [] },
  };
  next = withHistory(next, { type: 'special', playerId: player.id, special: 'raven' });
  return { ok: true, state: next, events: [playedEvent(player.id, 'raven', card.id)] };
}

export function applySlap(state: GameState, action: SlapAction): ApplyResult {
  const pending = state.pendingSpecial;
  if (pending?.kind !== 'slap') {
    return fail('outOfTurn');
  }
  if (!state.players.some((player) => player.id === action.playerId)) {
    return fail('unknownPlayer');
  }
  if (pending.slapped.includes(action.playerId)) {
    return fail('alreadySlapped');
  }
  const slapped = [...pending.slapped, action.playerId];
  if (slapped.length < state.players.length) {
    return {
      ok: true,
      state: { ...state, pendingSpecial: { ...pending, slapped } },
      events: [],
    };
  }

  const takerId = slapped[slapped.length - 1];
  if (!takerId) {
    return fail('unknownPlayer');
  }
  const count = pileCards(state).length;
  if (count === 0) {
    let next = withHistory(
      { ...state, pendingSpecial: null },
      { type: 'slap', playerId: pending.playerId, takerId: null, count: 0 },
    );
    if (handLength(next, pending.playerId) === 0) {
      const finished = finishGame(next, pending.playerId);
      return { ok: true, state: finished, events: outcomeEvents(next, finished) };
    }
    return { ok: true, state: advance(next), events: [] };
  }

  let next = givePile(state, takerId);
  next = withHistory(next, { type: 'slap', playerId: pending.playerId, takerId, count });
  const taken: GameEvent = { type: 'PileTaken', playerId: takerId, count, burned: false };
  if (handLength(next, pending.playerId) === 0 && takerId !== pending.playerId) {
    const finished = finishGame(next, pending.playerId);
    return { ok: true, state: finished, events: [taken, ...outcomeEvents(next, finished)] };
  }
  const resolved = resolveQuartets(next);
  const events = [taken, ...outcomeEvents(next, resolved)];
  if (resolved.phase === 'finished') {
    return { ok: true, state: resolved, events };
  }
  return { ok: true, state: setTurnAfterReveal(resolved, takerId), events };
}

function returnOffers(state: GameState, offers: FishPendingOffers): GameState {
  let players = state.players;
  for (const offer of offers) {
    players = players.map((player) =>
      player.id === offer.playerId ? { ...player, hand: [...player.hand, offer.card] } : player,
    );
  }
  return { ...state, players };
}

type FishPendingOffers = Extract<GameState['pendingSpecial'], { kind: 'fish' }>['offers'];

export function applyFishOffer(state: GameState, action: FishOfferAction): ApplyResult {
  const pending = state.pendingSpecial;
  if (pending?.kind !== 'fish') {
    return fail('outOfTurn');
  }
  if (!pending.waitingFor.includes(action.playerId)) {
    return fail('outOfTurn');
  }
  const player = state.players.find((candidate) => candidate.id === action.playerId);
  if (!player) {
    return fail('unknownPlayer');
  }
  const card = player.hand.find((item) => item.id === action.cardId);
  if (!card) {
    return fail('cardsNotInHand');
  }
  const next = replaceHand(state, player.id, player.hand.filter((item) => item.id !== card.id));
  return {
    ok: true,
    state: {
      ...next,
      pendingSpecial: {
        ...pending,
        waitingFor: pending.waitingFor.filter((id) => id !== player.id),
        offers: [...pending.offers, { playerId: player.id, card }],
      },
    },
    events: [],
  };
}

export function applyFishReveal(state: GameState, action: FishRevealAction): ApplyResult {
  const pending = state.pendingSpecial;
  if (pending?.kind !== 'fish') {
    return fail('outOfTurn');
  }
  if (pending.waitingFor.length > 0 || action.playerId !== pending.playerId) {
    return fail('mustResolveSpecial');
  }
  const offer = pending.offers.find((item) => item.playerId === action.targetPlayerId);
  if (!offer) {
    return fail('invalidReveal');
  }
  const matched = cardMatches(offer.card, pending.claim);
  const takerId = matched ? pending.playerId : offer.playerId;
  const count = pileCards(state).length;
  let next = returnOffers({ ...state, pendingSpecial: null }, pending.offers);
  next = givePile(next, takerId);
  const revealed = {
    id: offer.card.id,
    ownerId: offer.playerId,
    kind: offer.card.kind,
    animal: offer.card.kind === 'animal' ? offer.card.animal : null,
    special: offer.card.kind === 'special' ? offer.card.special : null,
  };
  next = withHistory(next, {
    type: 'fish',
    playerId: pending.playerId,
    ownerId: offer.playerId,
    matched,
    pileTakerId: takerId,
  });
  next = {
    ...next,
    lastChallenge: {
      challengerId: pending.playerId,
      claim: pending.claim,
      matched,
      pileTakerId: takerId,
      revealed: [revealed],
    },
  };
  const base: GameEvent[] = [
    { type: 'CardRevealed', cardId: offer.card.id, ownerId: offer.playerId, matched },
    { type: 'PileTaken', playerId: takerId, count, burned: false },
  ];
  const resolved = resolveQuartets(next);
  const events = [...base, ...outcomeEvents(next, resolved)];
  if (resolved.phase === 'finished') {
    return { ok: true, state: resolved, events };
  }
  return { ok: true, state: setTurnAfterReveal(resolved, takerId), events };
}
