import { randomDigits } from '../digits';

describe('randomDigits', () => {
  it('builds a fixed-length digit string from each roll', () => {
    const rolls = [0.05, 0.19, 0.99, 0, 0.5, 0.29];
    let index = 0;
    expect(randomDigits(6, () => rolls[index++] ?? 0)).toBe('019052');
  });
});
