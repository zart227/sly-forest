import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const maxBytes = 500 * 1024;

const required = [
  ...['bear', 'hedgehog', 'fox', 'hare', 'owl', 'squirrel', 'wolf', 'badger', 'deer', 'card_back', 'chameleon', 'dormouse', 'raven'].map(
    (name) => `assets/cards/${name}.png`,
  ),
  'assets/ui/table.png',
  ...['raccoon', 'cat', 'frog', 'penguin', 'pig', 'panda'].map((name) => `assets/avatars/${name}.png`),
  ...['caught', 'honest', 'confetti', 'dust', 'glow', 'sleep', 'magnifier', 'chameleon', 'swoosh', 'quad', 'crown', 'cloud'].map(
    (name) => `assets/effects/${name}.png`,
  ),
  ...['deal', 'place', 'flip', 'caught', 'honest', 'swoosh', 'quad', 'win', 'lose', 'click', 'turn', 'music'].map(
    (name) => `assets/sounds/${name}.wav`,
  ),
];

function pngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

let failed = false;
for (const relative of required) {
  const absolute = join(root, relative);
  if (!existsSync(absolute)) {
    console.error(`Missing ${relative}`);
    failed = true;
    continue;
  }
  const size = statSync(absolute).size;
  if (relative.endsWith('.png') && size > maxBytes) {
    console.error(`Too large ${relative}: ${size}`);
    failed = true;
  }
  if (relative.endsWith('.png') && relative.includes('/cards/')) {
    const { width, height } = pngSize(absolute);
    if (Math.abs(width / height - 2 / 3) > 0.05) {
      console.error(`Card ratio ${relative}: ${width}x${height}`);
      failed = true;
    }
  }
  if (relative.includes('/effects/')) {
    const { width, height } = pngSize(absolute);
    if (width / height !== 2) {
      console.error(`Effect sheet ${relative} should be 4x2 frames (2:1), got ${width}x${height}`);
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}
console.log(`Checked ${required.length} assets`);
