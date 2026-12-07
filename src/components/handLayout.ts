export type HandLayout = {
  readonly step: number;
  readonly contentWidth: number;
  readonly scroll: boolean;
  readonly angles: readonly number[];
};

type Input = {
  readonly cardCount: number;
  readonly cardWidth: number;
  readonly availableWidth: number;
  readonly fanStepDeg: number;
  readonly maxFanDeg: number;
};

const maxStepPx = 36;
const stepWidthRatio = 0.55;
const minFitStepPx = 24;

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

/** Fits the fan to the screen. A step below the readable minimum scrolls instead of stacking. */
export function layoutHand(input: Input): HandLayout {
  const angles = fanAngles(input.cardCount, input.fanStepDeg, input.maxFanDeg);
  if (input.cardCount <= 0) {
    return { step: 0, contentWidth: 0, scroll: false, angles };
  }
  if (input.cardCount === 1) {
    return { step: 0, contentWidth: input.cardWidth, scroll: input.cardWidth > input.availableWidth, angles };
  }

  const maxStep = Math.min(input.cardWidth * stepWidthRatio, maxStepPx);
  const naturalWidth = (input.cardCount - 1) * maxStep + input.cardWidth;
  if (naturalWidth <= input.availableWidth) {
    return { step: maxStep, contentWidth: naturalWidth, scroll: false, angles };
  }

  const fitStep = (input.availableWidth - input.cardWidth) / (input.cardCount - 1);
  if (fitStep >= minFitStepPx) {
    return {
      step: fitStep,
      contentWidth: (input.cardCount - 1) * fitStep + input.cardWidth,
      scroll: false,
      angles,
    };
  }

  return { step: maxStep, contentWidth: naturalWidth, scroll: true, angles };
}
