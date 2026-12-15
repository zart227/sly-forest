export const ANIMALS = [
  'bear',
  'hedgehog',
  'fox',
  'hare',
  'owl',
  'squirrel',
  'wolf',
  'badger',
  'deer',
] as const;

export type Animal = (typeof ANIMALS)[number];

export type SpecialKind = 'chameleon' | 'dormouse' | 'raven';

export type BotLevel = 'easy' | 'medium' | 'hard';

export type Card =
  | { readonly id: string; readonly kind: 'animal'; readonly animal: Animal }
  | { readonly id: string; readonly kind: 'special'; readonly special: SpecialKind };

export type Player = {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly botLevel?: BotLevel;
  readonly hand: readonly Card[];
};

export type PilePlay = {
  readonly playerId: string;
  readonly claim: Animal;
  readonly cards: readonly Card[];
};

export type QuartetDiscard = {
  readonly playerId: string;
  readonly animal: Animal;
  readonly cards: readonly Card[];
};

export type RevealedCard = {
  readonly id: string;
  readonly ownerId: string;
  readonly kind: Card['kind'];
  readonly animal: Animal | null;
  readonly special: SpecialKind | null;
};

export type ChallengeRecord = {
  readonly challengerId: string;
  readonly claim: Animal;
  readonly matched: boolean;
  readonly pileTakerId: string;
  readonly revealed: readonly RevealedCard[];
};

export type HistoryEvent =
  | { readonly type: 'deal'; readonly leftover: number }
  | { readonly type: 'play'; readonly playerId: string; readonly claim: Animal; readonly count: number }
  | { readonly type: 'add'; readonly playerId: string; readonly claim: Animal; readonly count: number }
  | {
      readonly type: 'challenge';
      readonly challengerId: string;
      readonly claim: Animal;
      readonly matched: boolean;
      readonly pileTakerId: string;
      readonly revealed: readonly RevealedCard[];
    }
  | { readonly type: 'quartet'; readonly playerId: string; readonly animal: Animal }
  | { readonly type: 'accept'; readonly playerId: string; readonly winnerId: string }
  | { readonly type: 'special'; readonly playerId: string; readonly special: 'dormouse' | 'raven' }
  | { readonly type: 'slap'; readonly playerId: string; readonly takerId: string | null; readonly count: number }
  | {
      readonly type: 'fish';
      readonly playerId: string;
      readonly ownerId: string;
      readonly matched: boolean;
      readonly pileTakerId: string;
    };

export type SlapPending = {
  readonly kind: 'slap';
  readonly playerId: string;
  readonly slapped: readonly string[];
};

export type FishOffer = {
  readonly playerId: string;
  readonly card: Card;
};

export type FishPending = {
  readonly kind: 'fish';
  readonly playerId: string;
  readonly claim: Animal;
  readonly waitingFor: readonly string[];
  readonly offers: readonly FishOffer[];
};

export type SpecialPending = SlapPending | FishPending;

export type RulesConfig = {
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly minCardsPerMove: number;
  readonly maxCardsPerMove: number;
  /** `one` opens a single card from the latest play. `all` opens the whole pile. */
  readonly revealMode: 'one' | 'all';
  /** The next player may add cards, or accept a last-card claim without opening it. */
  readonly allowBelieveOnLastCard: boolean;
  readonly specialCardsEnabled: boolean;
  /** Who acts after a challenge. `taker` is whoever received the pile, or the challenger if it was discarded. */
  readonly nextTurnAfterReveal: 'taker' | 'next';
  /** An honest pile is taken by the challenger, or removed from the game. */
  readonly honestPileGoesTo: 'doubter' | 'discard';
};

export type GamePhase = 'playing' | 'finished';

export type GameState = {
  readonly rules: RulesConfig;
  readonly seed: number;
  readonly rngState: number;
  readonly players: readonly Player[];
  readonly currentPlayerIndex: number;
  readonly pile: readonly PilePlay[];
  readonly claim: Animal | null;
  readonly discards: readonly QuartetDiscard[];
  /** Honest piles removed from the game when `honestPileGoesTo` is `discard`. */
  readonly burned: readonly Card[];
  readonly phase: GamePhase;
  readonly winnerId: string | null;
  readonly loserId: string | null;
  /**
   * Set when a player has just played their last cards.
   * The next player must challenge that play or accept the win.
   */
  readonly pendingEmptyPlayerId: string | null;
  /** Slap race or fishing check. Ordinary turns wait until it resolves. */
  readonly pendingSpecial: SpecialPending | null;
  readonly lastChallenge: ChallengeRecord | null;
  readonly turnNumber: number;
  readonly cardsInPlay: number;
  readonly history: readonly HistoryEvent[];
};

export type PlayAction = {
  readonly type: 'play';
  readonly playerId: string;
  readonly cardIds: readonly string[];
  readonly claim: Animal;
};

export type AddAction = {
  readonly type: 'add';
  readonly playerId: string;
  readonly cardIds: readonly string[];
};

export type ChallengeAction = {
  readonly type: 'challenge';
  readonly playerId: string;
  readonly revealCardIds?: readonly string[];
};

export type AcceptAction = {
  readonly type: 'accept';
  readonly playerId: string;
};

export type PlaySpecialAction = {
  readonly type: 'playSpecial';
  readonly playerId: string;
  readonly cardId: string;
};

export type SlapAction = {
  readonly type: 'slap';
  readonly playerId: string;
};

export type FishOfferAction = {
  readonly type: 'fishOffer';
  readonly playerId: string;
  readonly cardId: string;
};

export type FishRevealAction = {
  readonly type: 'fishReveal';
  readonly playerId: string;
  readonly targetPlayerId: string;
};

export type GameAction =
  | PlayAction
  | AddAction
  | ChallengeAction
  | AcceptAction
  | PlaySpecialAction
  | SlapAction
  | FishOfferAction
  | FishRevealAction;

/** Names from the stage-2 checklist. The action tag stays play, add, challenge, or accept. */
export type PlayCardsAction = PlayAction;
export type AddCardsAction = AddAction;
export type CallBluffAction = ChallengeAction;
export type AcceptClaimAction = AcceptAction;

export type GameEvent =
  | {
      readonly type: 'CardsPlayed';
      readonly playerId: string;
      readonly cardIds: readonly string[];
      readonly claim: Animal;
    }
  | { readonly type: 'ClaimMade'; readonly playerId: string; readonly animal: Animal; readonly count: number }
  | { readonly type: 'BluffCalled'; readonly playerId: string; readonly claim: Animal }
  | { readonly type: 'CardRevealed'; readonly cardId: string; readonly ownerId: string; readonly matched: boolean }
  | { readonly type: 'PileTaken'; readonly playerId: string; readonly count: number; readonly burned: boolean }
  | { readonly type: 'QuadDiscarded'; readonly playerId: string; readonly animal: Animal }
  | { readonly type: 'PlayerFinished'; readonly playerId: string }
  | { readonly type: 'GameEnded'; readonly winnerId: string; readonly loserId: string }
  | {
      readonly type: 'SpecialPlayed';
      readonly playerId: string;
      readonly special: 'dormouse' | 'raven';
      readonly cardId: string;
    };

export type RuleErrorCode =
  | 'gameOver'
  | 'unknownPlayer'
  | 'outOfTurn'
  | 'tooManyCards'
  | 'tooFewCards'
  | 'duplicateCards'
  | 'cardsNotInHand'
  | 'claimAlreadyActive'
  | 'noActiveClaim'
  | 'cannotBelieve'
  | 'mustResolveEmptyHand'
  | 'nothingToAccept'
  | 'emptyPile'
  | 'invalidReveal'
  | 'revealCountMismatch'
  | 'specialNotInClaim'
  | 'mustResolveSpecial'
  | 'alreadySlapped'
  | 'specialWrongCard'
  | 'noFishTarget';

export type RuleError = {
  readonly code: RuleErrorCode;
};

export type ApplyResult =
  | { ok: true; state: GameState; events: readonly GameEvent[] }
  | { ok: false; error: RuleError };

export type CreatePlayer = {
  readonly id: string;
  readonly name: string;
  readonly isBot?: boolean;
  readonly botLevel?: BotLevel;
};

export type CreateGameInput = {
  readonly seed: number;
  readonly players: readonly CreatePlayer[];
  readonly rules?: Partial<RulesConfig>;
};
