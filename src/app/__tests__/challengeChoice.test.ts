import { humanChallenge } from '../challengeChoice';

const choice = {
  playerId: 'p1',
  lastPlayCardIds: ['a', 'b', 'c'],
};

describe('human challenge choice', () => {
  it('reveals the card the player tapped, not the first card of the last play', () => {
    expect(
      humanChallenge({
        ...choice,
        revealMode: 'one',
        selectedId: 'b',
      }),
    ).toEqual({ type: 'challenge', playerId: 'p1', revealCardIds: ['b'] });
  });

  it('waits for a tap before a single card can be confirmed', () => {
    expect(humanChallenge({ ...choice, revealMode: 'one', selectedId: null })).toBeNull();
  });

  it('rejects a card that is not in the last play', () => {
    expect(humanChallenge({ ...choice, revealMode: 'one', selectedId: 'missing' })).toBeNull();
  });

  it('does not ask for a card when the whole pile is opened', () => {
    expect(humanChallenge({ ...choice, revealMode: 'all', selectedId: 'b' })).toEqual({
      type: 'challenge',
      playerId: 'p1',
    });
  });
});
