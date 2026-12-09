import { botStepNeedsBroadcast, shouldBroadcastBeforeBots } from '../botBroadcast';

describe('online bot broadcast order', () => {
  it('broadcasts the room version before a bot loop is scheduled', () => {
    expect(shouldBroadcastBeforeBots(true)).toBe(true);
    expect(shouldBroadcastBeforeBots(false)).toBe(true);
  });

  it('broadcasts after a persisted bot step even when another bot is pending', () => {
    expect(botStepNeedsBroadcast(true)).toBe(true);
    expect(botStepNeedsBroadcast(false)).toBe(true);
  });
});
