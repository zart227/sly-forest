import { canStartBotLoop, nextBotStepAt } from '../botLoop';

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

  it('starts the next bot one second after the chain ends, without waiting out the stamp', () => {
    const delayMs = 1000;
    const lastStep = 10_000;
    const stored = nextBotStepAt(false, lastStep);
    const humanMovedAt = lastStep + 1000;

    expect(stored).toBeNull();
    expect(canStartBotLoop(stored, humanMovedAt, delayMs)).toBe(true);
    expect(canStartBotLoop(lastStep, humanMovedAt, delayMs)).toBe(false);
  });

  it('keeps the stamp while another bot still has to move', () => {
    expect(nextBotStepAt(true, 10_000)).toBe(10_000);
  });
});
