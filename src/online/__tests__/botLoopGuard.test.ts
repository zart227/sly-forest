import { canStartBotLoop } from '../botLoop';

describe('canStartBotLoop', () => {
  it('blocks a second loop while the stamp is fresher than 3 delays', () => {
    expect(canStartBotLoop(1000, 1000 + 3 * 1000 - 1, 1000)).toBe(false);
  });

  it('allows a new loop after 3 delays', () => {
    expect(canStartBotLoop(1000, 1000 + 3 * 1000, 1000)).toBe(true);
  });

  it('allows a loop when the room has never stepped a bot', () => {
    expect(canStartBotLoop(null, 1000, 1000)).toBe(true);
  });
});
