/** Fixed-length decimal string. `roll` returns a number in [0, 1). */
export function randomDigits(length: number, roll: () => number = Math.random): string {
  let digits = '';
  for (let index = 0; index < length; index += 1) {
    const unit = Math.floor(roll() * 10);
    digits += String(unit >= 0 && unit <= 9 ? unit : 0);
  }
  return digits;
}
