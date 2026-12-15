export const colors = {
  felt: '#245C45',
  feltDeep: '#143528',
  cream: '#F6E7C1',
  ink: '#1C1915',
  moss: '#D7E7D2',
  ember: '#E07A3D',
  danger: '#C44536',
  ok: '#E7F6D8',
  line: '#F6E7C1',
} as const;

export const hitSize = 48;

const minCardWidth = 54;
/** Past a large phone the hand stops growing, so a wide window does not inflate every card. */
const maxCardWidth = 84;
const cardWidthRatio = 0.16;

export function cardSize(screenWidth: number): { width: number; height: number } {
  const grown = Math.round(screenWidth * cardWidthRatio);
  const width = Math.min(maxCardWidth, Math.max(minCardWidth, grown));
  return { width, height: Math.round((width * 3) / 2) };
}
