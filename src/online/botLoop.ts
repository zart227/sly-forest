export function canStartBotLoop(botStepAt: number | null, now: number, delayMs: number): boolean {
  if (botStepAt === null) {
    return true;
  }
  return now - botStepAt >= 3 * delayMs;
}
