export function canStartBotLoop(botStepAt: number | null, now: number, delayMs: number): boolean {
  if (botStepAt === null) {
    return true;
  }
  return now - botStepAt >= 3 * delayMs;
}

/** Keep the stamp while another bot must move. Clear it when the chain stops. */
export function nextBotStepAt(botPending: boolean, stepNow: number): number | null {
  return botPending ? stepNow : null;
}
