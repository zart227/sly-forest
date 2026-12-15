import type { Animal, BotLevel, Card, GameState, RuleErrorCode, SpecialKind } from '@/engine';

export type RoomStatus = 'lobby' | 'playing' | 'finished' | 'abandoned' | 'closed';
export type Presence = 'online' | 'reconnecting' | 'replaced';

export const ROOM_ERROR_CODES = [
  'room.denied',
  'room.locked',
  'room.full',
  'room.closed',
  'room.notLobby',
  'room.notHost',
  'room.kicked',
  'room.seatGone',
  'room.abandoned',
  'room.badKey',
  'room.conflict',
  'room.badRequest',
  'room.offline',
] as const;

export type RoomErrorCode = (typeof ROOM_ERROR_CODES)[number];
export type OnlineErrorCode = RoomErrorCode | RuleErrorCode;

export type Seat = {
  readonly slot: number;
  readonly userId: string | null;
  readonly name: string;
  readonly isBot: boolean;
  readonly botLevel: BotLevel | null;
  readonly presence: Presence;
  readonly replaced: boolean;
  readonly lastSeenAt: number;
  readonly reconnectUntil: number | null;
};

export type RoomRecord = {
  readonly id: string;
  readonly code: string;
  readonly passwordHash: string;
  readonly status: RoomStatus;
  readonly hostUserId: string;
  readonly specialCards: boolean;
  readonly failedAttempts: number;
  readonly lockedUntil: number | null;
  readonly version: number;
  readonly sealed: string | null;
  readonly seats: readonly Seat[];
  readonly createdAt: number;
  readonly finishedAt: number | null;
  readonly botStepAt: number | null;
};

export type PublicSeat = {
  readonly slot: number;
  readonly name: string;
  readonly isBot: boolean;
  readonly botLevel: BotLevel | null;
  readonly presence: Presence;
  readonly replaced: boolean;
  readonly cardCount: number;
  readonly reconnectUntil: number | null;
};

export type PrivateView = {
  readonly roomId: string;
  readonly code: string;
  readonly status: RoomStatus;
  readonly version: number;
  readonly youAreHost: boolean;
  readonly yourSlot: number | null;
  readonly yourHand: readonly Card[];
  readonly seats: readonly PublicSeat[];
  readonly currentSlot: number | null;
  readonly claim: Animal | null;
  readonly pileCount: number;
  readonly lastPlayCount: number;
  readonly winnerSlot: number | null;
  readonly loserSlot: number | null;
  readonly revealed: readonly {
    readonly cardId: string;
    readonly ownerId: string;
    readonly matched: boolean;
    readonly animal: Animal | null;
    readonly special: SpecialKind | null;
  }[];
  readonly discards: readonly { readonly playerId: string; readonly animal: Animal }[];
  readonly specialCards: boolean;
  readonly pending: PublicPending | null;
};

export type PublicPending =
  | { readonly kind: 'slap'; readonly actorSlot: number; readonly slappedSlots: readonly number[] }
  | {
      readonly kind: 'fish';
      readonly actorSlot: number;
      readonly waitingSlots: readonly number[];
      readonly offerSlots: readonly number[];
    };

export type ClientAction =
  | { readonly type: 'play'; readonly cardIds: readonly string[]; readonly claim: Animal }
  | { readonly type: 'add'; readonly cardIds: readonly string[] }
  | {
      readonly type: 'challenge';
      readonly revealCardIds?: readonly string[];
      readonly revealIndex?: number;
    }
  | { readonly type: 'accept' }
  | { readonly type: 'playSpecial'; readonly cardId: string }
  | { readonly type: 'slap' }
  | { readonly type: 'fishOffer'; readonly cardId: string }
  | { readonly type: 'fishReveal'; readonly targetSlot: number };

export type RoomFailure = {
  readonly ok: false;
  readonly error: OnlineErrorCode;
  readonly room: RoomRecord | null;
};

export type RoomSuccess = {
  readonly ok: true;
  readonly room: RoomRecord;
  readonly key: string | null;
  readonly view: PrivateView;
  readonly botPending: boolean;
  readonly deleteRoom: boolean;
  readonly kickedUserId: string | null;
};

export type RoomOutcome = RoomSuccess | RoomFailure;

export type OpenedMatch = {
  readonly state: GameState;
};
