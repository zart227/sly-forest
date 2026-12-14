/** Toggles a hand card and never keeps more than the rules allow in one move. */
export function toggleCardSelection(
  selectedIds: readonly string[],
  cardId: string,
  maxCards: number,
): string[] {
  if (selectedIds.includes(cardId)) {
    return selectedIds.filter((id) => id !== cardId);
  }
  if (maxCards < 1 || selectedIds.length >= maxCards) {
    return selectedIds.slice();
  }
  return [...selectedIds, cardId];
}
