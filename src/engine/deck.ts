import type { Rng } from './rng';
import { shuffleInPlace } from './rng';
import type { Animal, Card, RulesConfig, SpecialKind } from './types';
import { ANIMALS } from './types';

export const COPIES_PER_ANIMAL = 4;

export const SPECIAL_KINDS = ['chameleon', 'dormouse', 'raven'] as const satisfies readonly SpecialKind[];

type Face =
  | { readonly kind: 'animal'; readonly animal: Animal }
  | { readonly kind: 'special'; readonly special: SpecialKind };

function toCard(face: Face, id: string): Card {
  if (face.kind === 'animal') {
    return { id, kind: 'animal', animal: face.animal };
  }
  return { id, kind: 'special', special: face.special };
}

export function createDeck(specialCardsEnabled: boolean): Face[] {
  const faces: Face[] = [];
  for (const animal of ANIMALS) {
    for (let copy = 0; copy < COPIES_PER_ANIMAL; copy += 1) {
      faces.push({ kind: 'animal', animal });
    }
  }
  if (specialCardsEnabled) {
    for (const special of SPECIAL_KINDS) {
      faces.push({ kind: 'special', special });
    }
  }
  return faces;
}

/** Deals the whole deck. The remainder goes one card at a time to the earliest seats. */
export function deal(deck: readonly Card[], playerCount: number): Card[][] {
  const hands: Card[][] = Array.from({ length: playerCount }, () => []);
  for (let index = 0; index < deck.length; index += 1) {
    const card = deck[index];
    const hand = hands[index % playerCount];
    if (card && hand) {
      hand.push(card);
    }
  }
  return hands;
}

/** Builds a shuffled deck. Card ids do not encode the face. */
export function buildShuffledDeck(rules: RulesConfig, rng: Rng): Card[] {
  const faces = createDeck(rules.specialCardsEnabled);
  shuffleInPlace(faces, rng);
  return faces.map((face, index) => toCard(face, `c${index}`));
}
