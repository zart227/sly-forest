import { applyAction, createGame, type Card, type GameState } from '@/engine';
import { toPrivateView } from '../redact';
import type { PrivateView, RoomRecord } from '../types';

/** Matches card ids serialized on PrivateView (`id` on hand cards, `cardId` on revealed). */
function viewJsonContainsWholeCardId(viewJson: string, cardId: string): boolean {
  const escaped = cardId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`"(?:id|cardId)":"${escaped}"`).test(viewJson);
}

function lobbyRoom(): RoomRecord {
  return {
    id: 'room-lobby',
    code: '000123',
    passwordHash: 'hash',
    status: 'lobby',
    hostUserId: 'ann',
    specialCards: false,
    failedAttempts: 0,
    lockedUntil: null,
    version: 1,
    sealed: null,
    createdAt: 0,
    finishedAt: null,
    botStepAt: null,
    seats: [
      {
        slot: 0,
        userId: 'ann',
        name: 'Ann',
        isBot: false,
        botLevel: null,
        presence: 'online',
        replaced: false,
        lastSeenAt: 0,
        reconnectUntil: null,
      },
      {
        slot: 1,
        userId: 'bob',
        name: 'Bo',
        isBot: false,
        botLevel: null,
        presence: 'online',
        replaced: false,
        lastSeenAt: 0,
        reconnectUntil: null,
      },
    ],
  };
}

function roomFor(state: ReturnType<typeof createGame>): RoomRecord {
  return {
    id: 'room-1',
    code: '000123',
    passwordHash: 'hash',
    status: 'playing',
    hostUserId: 'ann',
    specialCards: false,
    failedAttempts: 0,
    lockedUntil: null,
    version: 1,
    sealed: 'cipher',
    createdAt: 0,
    finishedAt: null,
    botStepAt: null,
    seats: state.players.map((player, slot) => ({
      slot,
      userId: slot === 0 ? 'ann' : null,
      name: player.name,
      isBot: player.isBot,
      botLevel: player.botLevel ?? null,
      presence: 'online' as const,
      replaced: false,
      lastSeenAt: 0,
      reconnectUntil: null,
    })),
  };
}

function playFirstAnimalFromSeatZero(state: GameState): GameState {
  const player = state.players[0];
  if (!player) {
    throw new Error('missing seat zero');
  }
  const card = player.hand.find(
    (candidate): candidate is Card & { kind: 'animal' } => candidate.kind === 'animal',
  );
  if (!card) {
    throw new Error('expected an animal card to play');
  }
  const result = applyAction(state, {
    type: 'play',
    playerId: player.id,
    claim: card.animal,
    cardIds: [card.id],
  });
  if (!result.ok) {
    throw new Error(result.error.code);
  }
  if (result.state.pile.length === 0) {
    throw new Error('expected cards on the pile');
  }
  return result.state;
}

function addOneToClaim(state: GameState): GameState {
  const player = state.players[state.currentPlayerIndex];
  const card = player?.hand.find(
    (candidate): candidate is Card & { kind: 'animal' } => candidate.kind === 'animal',
  );
  if (!player || !card) {
    throw new Error('expected a card to add');
  }
  const result = applyAction(state, { type: 'add', playerId: player.id, cardIds: [card.id] });
  if (!result.ok) {
    throw new Error(result.error.code);
  }
  return result.state;
}

function pileCardIds(state: GameState): readonly string[] {
  return state.pile.flatMap((play) => play.cards.map((pileCard) => pileCard.id));
}

function assertCardIdsAbsentFromView(view: PrivateView, cardIds: readonly string[]): void {
  const viewJson = JSON.stringify(view);
  const leaks = cardIds.filter((cardId) => viewJsonContainsWholeCardId(viewJson, cardId));
  expect(leaks).toEqual([]);
}

describe('toPrivateView', () => {
  it('returns one hand and hides the pile, the seed, and the other hand', () => {
    const state = createGame({
      seed: 8,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo', isBot: true, botLevel: 'easy' },
      ],
    });
    const view = toPrivateView(roomFor(state), state, 'ann');
    const own = state.players[0]?.hand ?? [];
    const other = state.players[1]?.hand ?? [];
    expect(view.yourHand).toEqual(own);
    expect(view.yourSlot).toBe(0);
    expect(view.youAreHost).toBe(true);
    expect(view.seats.map((seat) => seat.cardCount)).toEqual([own.length, other.length]);
    expect(view.lastPlayCount).toBe(0);
    expect(JSON.stringify(view)).not.toContain('"seed"');
    expect(JSON.stringify(view)).not.toContain('"rngState"');
    assertCardIdsAbsentFromView(
      view,
      other.map((card) => card.id),
    );
    assertCardIdsAbsentFromView(view, pileCardIds(state));
  });

  it('exposes no cards or pile details when state is null (lobby)', () => {
    const view = toPrivateView(lobbyRoom(), null, 'ann');
    expect(view.yourHand).toEqual([]);
    expect(view.seats.every((seat) => seat.cardCount === 0)).toBe(true);
    expect(view.currentSlot).toBeNull();
    expect(view.claim).toBeNull();
    expect(view.pileCount).toBe(0);
    expect(view.lastPlayCount).toBe(0);
  });

  it('hides face-down pile card ids from the serialized view', () => {
    const state = addOneToClaim(
      playFirstAnimalFromSeatZero(
        createGame({
          seed: 8,
          players: [
            { id: 's0', name: 'Ann' },
            { id: 's1', name: 'Bo', isBot: true, botLevel: 'easy' },
          ],
        }),
      ),
    );
    const pileIds = pileCardIds(state);
    expect(pileIds.length).toBeGreaterThan(0);
    const view = toPrivateView(roomFor(state), state, 'ann');
    const lastPlay = state.pile[state.pile.length - 1];
    expect(view.pileCount).toBe(pileIds.length);
    expect(view.lastPlayCount).toBe(lastPlay?.cards.length ?? 0);
    expect(view.lastPlayCount).toBeGreaterThan(0);
    expect(view.pileCount).toBeGreaterThan(view.lastPlayCount);
    assertCardIdsAbsentFromView(view, pileIds);
  });

  it('keeps opponent hand card ids out of the full serialized view', () => {
    const state = createGame({
      seed: 8,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo', isBot: true, botLevel: 'easy' },
      ],
    });
    const other = state.players[1]?.hand ?? [];
    const view = toPrivateView(roomFor(state), state, 'ann');
    assertCardIdsAbsentFromView(
      view,
      other.map((card) => card.id),
    );
  });

  it('draws the opened card and keeps the other pile card id hidden', () => {
    const dealt = createGame({
      seed: 8,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo', isBot: true, botLevel: 'easy' },
      ],
    });
    const hand =
      dealt.players[0]?.hand.filter((card): card is Card & { kind: 'animal' } => card.kind === 'animal') ??
      [];
    const opened = hand[0];
    const hidden = hand[1];
    if (!opened || !hidden) {
      throw new Error('hand');
    }
    const played = applyAction(dealt, {
      type: 'play',
      playerId: 's0',
      cardIds: [opened.id, hidden.id],
      claim: opened.animal,
    });
    if (!played.ok) {
      throw new Error(played.error.code);
    }
    const challenger = played.state.players[played.state.currentPlayerIndex];
    if (!challenger) {
      throw new Error('turn');
    }
    const challenged = applyAction(played.state, {
      type: 'challenge',
      playerId: challenger.id,
      revealCardIds: [opened.id],
    });
    if (!challenged.ok) {
      throw new Error(challenged.error.code);
    }
    const view = toPrivateView(roomFor(challenged.state), challenged.state, 'ann');
    expect(view.revealed).toEqual([
      {
        cardId: opened.id,
        ownerId: 's0',
        matched: opened.animal === played.state.claim,
        animal: opened.animal,
        special: null,
      },
    ]);
    assertCardIdsAbsentFromView(view, [hidden.id]);
  });

  it('publishes reconnectUntil only while reconnecting and still hides ids', () => {
    const room = lobbyRoom();
    const ann = room.seats[0];
    const bo = room.seats[1];
    if (!ann || !bo) {
      throw new Error('seats');
    }
    const until = 1_700_000_000_000;
    const view = toPrivateView(
      {
        ...room,
        passwordHash: 'secret-hash',
        seats: [
          {
            ...ann,
            userId: 'user-ann',
            presence: 'reconnecting',
            reconnectUntil: until,
          },
          {
            ...bo,
            userId: 'user-bob',
            presence: 'online',
            reconnectUntil: until,
          },
        ],
      },
      null,
      'user-ann',
    );
    expect(view.seats[0]).toMatchObject({ presence: 'reconnecting', reconnectUntil: until });
    expect(view.seats[1]).toMatchObject({ presence: 'online', reconnectUntil: null });
    expect(view.seats[0]).not.toHaveProperty('userId');
    const json = JSON.stringify(view);
    expect(json).not.toContain('user-ann');
    expect(json).not.toContain('user-bob');
    expect(json).not.toContain('secret-hash');
  });
});
