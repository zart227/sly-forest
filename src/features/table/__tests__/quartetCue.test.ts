import { nextQuartetIndex, quartetFaces } from '../quartetCue';

describe('quartet announcement', () => {
  it('builds four faces of the discarded animal', () => {
    const faces = quartetFaces('bear');
    expect(faces).toHaveLength(4);
    expect(faces.every((card) => card.animal === 'bear' && card.kind === 'animal')).toBe(true);
    expect(new Set(faces.map((card) => card.id)).size).toBe(4);
  });

  it('announces quartets in order and starts over when the list shrinks', () => {
    expect(nextQuartetIndex(0, 0)).toBeNull();
    expect(nextQuartetIndex(0, 2)).toBe(0);
    expect(nextQuartetIndex(1, 2)).toBe(1);
    expect(nextQuartetIndex(2, 2)).toBeNull();
    expect(nextQuartetIndex(3, 2)).toBe(0);
    expect(nextQuartetIndex(-1, 2)).toBe(0);
  });
});
