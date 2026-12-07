type AddControl = {
  readonly canAct: boolean;
  readonly countOk: boolean;
  readonly allowBelieveOnLastCard: boolean;
};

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
