import {
  acceptControlDisabled,
  addControlDisabled,
  openingPlayDisabled,
  showAnimalPicker,
} from '../tableControls';

describe('table controls for believe-on-last-card', () => {
  it('keeps Add cards enabled for both values when the player can act and the count is valid', () => {
    expect(addControlDisabled({ canAct: true, countOk: true, allowBelieveOnLastCard: false })).toBe(false);
    expect(addControlDisabled({ canAct: true, countOk: true, allowBelieveOnLastCard: true })).toBe(false);
  });

  it('still disables Add cards when it is not this player or the count is wrong', () => {
    expect(addControlDisabled({ canAct: false, countOk: true, allowBelieveOnLastCard: true })).toBe(true);
    expect(addControlDisabled({ canAct: true, countOk: false, allowBelieveOnLastCard: true })).toBe(true);
  });

  it('disables I believe only when the setting is off', () => {
    expect(acceptControlDisabled({ canAct: true, allowBelieveOnLastCard: false })).toBe(true);
    expect(acceptControlDisabled({ canAct: true, allowBelieveOnLastCard: true })).toBe(false);
    expect(acceptControlDisabled({ canAct: false, allowBelieveOnLastCard: true })).toBe(true);
  });
});

describe('opening animal picker', () => {
  it('stays hidden until the opening player has chosen a card', () => {
    expect(showAnimalPicker(true, 0)).toBe(false);
    expect(showAnimalPicker(true, 1)).toBe(true);
    expect(showAnimalPicker(false, 3)).toBe(false);
  });

  it('keeps Play off until a pictured animal is tapped', () => {
    expect(openingPlayDisabled({ canAct: true, countOk: true, claim: null })).toBe(true);
    expect(openingPlayDisabled({ canAct: true, countOk: true, claim: 'fox' })).toBe(false);
    expect(openingPlayDisabled({ canAct: true, countOk: false, claim: 'fox' })).toBe(true);
    expect(openingPlayDisabled({ canAct: false, countOk: true, claim: 'fox' })).toBe(true);
  });
});
