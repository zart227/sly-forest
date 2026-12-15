export type HandLayout = {
  readonly step: number;
  readonly contentWidth: number;
  readonly scroll: boolean;
  readonly angles: readonly number[];
  /** Horizontal padding so a rotated end card stays inside the screen. */
  readonly inset: number;
  /** Space above the cards for fan tilt. The hand adds the selection lift on top. */
  readonly topInset: number;
};

type Input = {
  readonly cardCount: number;
  readonly cardWidth: number;
  readonly cardHeight?: number;
  readonly availableWidth: number;
  readonly fanStepDeg: number;
  readonly maxFanDeg: number;
};

const stepWidthRatio = 0.55;
const edgeGutter = 8;
const rotationSlop = 4;

function fanAngles(cardCount: number, fanStepDeg: number, maxFanDeg: number): number[] {
  if (cardCount <= 0) {
    return [];
  }
  if (cardCount === 1) {
    return [0];
  }
  const center = (cardCount - 1) / 2;
  const edge = center * fanStepDeg;
  const scale = edge > maxFanDeg && edge > 0 ? maxFanDeg / edge : 1;
  return Array.from({ length: cardCount }, (_, index) => (index - center) * fanStepDeg * scale);
}

function fanOverflow(cardWidth: number, cardHeight: number, angleDeg: number): { side: number; top: number } {
  const radians = (Math.abs(angleDeg) * Math.PI) / 180;
  const boxWidth = cardWidth * Math.abs(Math.cos(radians)) + cardHeight * Math.abs(Math.sin(radians));
  const boxHeight = cardWidth * Math.abs(Math.sin(radians)) + cardHeight * Math.abs(Math.cos(radians));
  return {
    side: Math.ceil(Math.max(0, (boxWidth - cardWidth) / 2)),
    top: Math.ceil(Math.max(0, (boxHeight - cardHeight) / 2)),
  };
}

function emptyLayout(angles: readonly number[]): HandLayout {
  return { step: 0, contentWidth: 0, scroll: false, angles, inset: 0, topInset: 0 };
}

/**
 * Fits the whole hand on screen. A large hand overlaps more instead of scrolling,
 * and the side inset keeps rotated cards off the screen edge.
 * The step stays a fraction of the card, so a wider card does not cover the one behind it.
 */
export function layoutHand(input: Input): HandLayout {
  const angles = fanAngles(input.cardCount, input.fanStepDeg, input.maxFanDeg);
  if (input.cardCount <= 0) {
    return emptyLayout(angles);
  }

  const cardHeight = input.cardHeight ?? input.cardWidth * 1.5;
  const maxAngle = angles.reduce((peak, angle) => Math.max(peak, Math.abs(angle)), 0);
  const overflow = fanOverflow(input.cardWidth, cardHeight, maxAngle);
  let inset = Math.max(edgeGutter, overflow.side + rotationSlop);
  const topInset = overflow.top + rotationSlop;

  if (input.cardWidth + inset * 2 > input.availableWidth) {
    inset = Math.max(0, Math.floor((input.availableWidth - input.cardWidth) / 2));
  }

  if (input.cardCount === 1) {
    return {
      step: 0,
      contentWidth: Math.min(input.availableWidth, input.cardWidth + inset * 2),
      scroll: false,
      angles,
      inset,
      topInset,
    };
  }

  const usable = Math.max(input.cardWidth, input.availableWidth - inset * 2);
  const maxStep = input.cardWidth * stepWidthRatio;
  const naturalWidth = (input.cardCount - 1) * maxStep + input.cardWidth;
  const step =
    naturalWidth <= usable ? maxStep : Math.max(0, (usable - input.cardWidth) / (input.cardCount - 1));
  const contentWidth = Math.min(
    input.availableWidth,
    (input.cardCount - 1) * step + input.cardWidth + inset * 2,
  );

  return { step, contentWidth, scroll: false, angles, inset, topInset };
}
