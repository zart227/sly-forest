import type { Animal } from '@/engine';

type AddControl = {
  readonly canAct: boolean;
  readonly countOk: boolean;
  readonly allowBelieveOnLastCard: boolean;
};

type OpeningPlay = {
  readonly canAct: boolean;
  readonly countOk: boolean;
  readonly claim: Animal | null;
};

/** Animal pictures appear on an opening turn once at least one card is chosen. */
export function showAnimalPicker(openingClaim: boolean, selectedCount: number): boolean {
  return openingClaim && selectedCount > 0;
}

/** An opening play needs a pictured animal. Nothing is chosen until the player taps one. */
export function openingPlayDisabled({ canAct, countOk, claim }: OpeningPlay): boolean {
  return !canAct || !countOk || claim === null;
}

type AcceptControl = {
  readonly canAct: boolean;
  readonly allowBelieveOnLastCard: boolean;
};

/** Add stays available for both believe settings. An emptied hand is blocked elsewhere. */
export function addControlDisabled({ canAct, countOk }: AddControl): boolean {
  return !canAct || !countOk;
}

/** Accept is the action the believe-on-last-card setting actually gates. */
export function acceptControlDisabled({ canAct, allowBelieveOnLastCard }: AcceptControl): boolean {
  return !canAct || !allowBelieveOnLastCard;
}
