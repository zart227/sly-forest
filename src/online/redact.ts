import type { GameState } from '@/engine';
import type { PrivateView, RoomRecord } from './types';

export function seatPlayerId(slot: number): string {
  return `s${slot}`;
}

export function toPrivateView(room: RoomRecord, state: GameState | null, actorUserId: string): PrivateView {
  const actor = room.seats.find((seat) => seat.userId === actorUserId) ?? null;
  const self = state?.players.find((player) => player.id === (actor ? seatPlayerId(actor.slot) : '')) ?? null;
  const current = state?.players[state.currentPlayerIndex] ?? null;
  const currentSlot = current ? Number(current.id.slice(1)) : null;
  const slotOf = (playerId: string | null): number | null => {
    if (!playerId || !playerId.startsWith('s')) {
      return null;
    }
    const slot = Number(playerId.slice(1));
    return Number.isInteger(slot) ? slot : null;
  };
  return {
    roomId: room.id,
    code: room.code,
    status: room.status,
    version: room.version,
    youAreHost: room.hostUserId === actorUserId,
    yourSlot: actor?.slot ?? null,
    yourHand: self?.hand ?? [],
    seats: room.seats.map((seat) => ({
      slot: seat.slot,
      name: seat.name,
      isBot: seat.isBot,
      botLevel: seat.botLevel,
      presence: seat.presence,
      replaced: seat.replaced,
      cardCount: state?.players.find((player) => player.id === seatPlayerId(seat.slot))?.hand.length ?? 0,
      reconnectUntil: seat.presence === 'reconnecting' ? seat.reconnectUntil : null,
    })),
    currentSlot,
    claim: state?.claim ?? null,
    pileCount: state?.pile.reduce((sum, play) => sum + play.cards.length, 0) ?? 0,
    lastPlayCount: state?.claim ? (state.pile[state.pile.length - 1]?.cards.length ?? 0) : 0,
    winnerSlot: slotOf(state?.winnerId ?? null),
    loserSlot: slotOf(state?.loserId ?? null),
    revealed:
      state?.lastChallenge?.revealed.map((card) => ({
        cardId: card.id,
        ownerId: card.ownerId,
        matched: state.lastChallenge?.matched ?? false,
        animal: card.animal,
        special: card.special,
      })) ?? [],
    discards: state?.discards.map((entry) => ({ playerId: entry.playerId, animal: entry.animal })) ?? [],
    specialCards: room.specialCards,
    pending: publicPending(state, slotOf),
  };
}

function publicPending(
  state: GameState | null,
  slotOf: (playerId: string | null) => number | null,
): PrivateView['pending'] {
  const pending = state?.pendingSpecial;
  if (!pending) {
    return null;
  }
  const slots = (ids: readonly string[]): number[] =>
    ids.flatMap((id) => {
      const slot = slotOf(id);
      return slot === null ? [] : [slot];
    });
  if (pending.kind === 'slap') {
    return { kind: 'slap', actorSlot: slotOf(pending.playerId) ?? -1, slappedSlots: slots(pending.slapped) };
  }
  return {
    kind: 'fish',
    actorSlot: slotOf(pending.playerId) ?? -1,
    waitingSlots: slots(pending.waitingFor),
    offerSlots: slots(pending.offers.map((offer) => offer.playerId)),
  };
}
