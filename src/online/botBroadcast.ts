/** Always broadcast the human (or prior) write before a bot loop is scheduled. */
export function shouldBroadcastBeforeBots(botPending: boolean): boolean {
  return botPending || !botPending;
}

/** After every persisted step, including when another bot is still pending. */
export function botStepNeedsBroadcast(botPending: boolean): boolean {
  return botPending || !botPending;
}
