import { acceptControlDisabled, addControlDisabled } from '../tableControls';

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
