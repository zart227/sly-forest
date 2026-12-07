import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = join(import.meta.dirname, '..');

const glyph = {
  a: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  b: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  c: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  d: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  e: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  f: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  g: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  h: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  i: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  j: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  k: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  l: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  m: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  n: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  o: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  p: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  r: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  s: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  t: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  u: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  v: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  w: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  x: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(width, height, paint) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      const index = row + 1 + x * 4;
      raw[index] = r;
      raw[index + 1] = g;
      raw[index + 2] = b;
      raw[index + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function parseHex(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function labeled(width, height, hex, text) {
  const background = parseHex(hex);
  const scale = Math.max(1, Math.floor(width / 90));
  const label = text.toLowerCase();
  const textWidth = label.length * 6 * scale - scale;
  const originX = Math.max(4, Math.floor((width - textWidth) / 2));
  const originY = Math.max(4, Math.floor((height - 7 * scale) / 2));
  return png(width, height, (x, y) => {
    const column = Math.floor((x - originX) / scale);
    const row = Math.floor((y - originY) / scale);
    const charIndex = Math.floor(column / 6);
    const char = label[charIndex];
    const rows = char ? glyph[char] : undefined;
    const bits = rows?.[row];
    if (bits && column >= 0 && bits[column % 6] === '1') {
      return [255, 248, 230];
    }
    return background;
  });
}

function write(relativePath, buffer) {
  const absolute = join(root, relativePath);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, buffer);
}

function wav() {
  const samples = 1600;
  const data = Buffer.alloc(samples * 2);
  for (let index = 0; index < samples; index += 1) {
    data.writeInt16LE(Math.round(Math.sin(index / 8) * 800), index * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8000, 24);
  header.writeUInt32LE(16000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const cards = {
  bear: '#8d5a32',
  hedgehog: '#c4a36a',
  fox: '#d4652f',
  hare: '#e6d2b5',
  owl: '#6d5a49',
  squirrel: '#b56b3c',
  wolf: '#6d7278',
  badger: '#3e3a36',
  deer: '#a9845b',
  card_back: '#1e4d3a',
  chameleon: '#3e9b62',
  dormouse: '#d7b48a',
  raven: '#2b3038',
};

for (const [name, color] of Object.entries(cards)) {
  write(`assets/cards/${name}.png`, labeled(120, 180, color, name.replace('_', ' ')));
}

const avatars = {
  raccoon: '#8ec6e8',
  cat: '#f3c7a5',
  frog: '#b7e2c2',
  penguin: '#d5c7ef',
  pig: '#f6c1d0',
  panda: '#f3e7b0',
};

for (const [name, color] of Object.entries(avatars)) {
  write(`assets/avatars/${name}.png`, labeled(256, 256, color, name));
}

const effects = [
  'caught',
  'honest',
  'confetti',
  'dust',
  'glow',
  'sleep',
  'magnifier',
  'chameleon',
  'swoosh',
  'quad',
  'crown',
  'cloud',
];

effects.forEach((name, index) => {
  const shade = 80 + index * 12;
  write(`assets/effects/${name}.png`, labeled(256, 128, `#${shade.toString(16).padStart(2, '0')}6644`, name));
});

write('assets/ui/table.png', labeled(180, 390, '#245c45', 'table'));
write('assets/images/icon.png', labeled(1024, 1024, '#1e4d3a', 'sly forest'));
write('assets/images/splash-icon.png', labeled(512, 512, '#1e4d3a', 'sly'));
write('assets/images/android-icon-foreground.png', labeled(512, 512, '#f6e7c1', 'sly'));
write('assets/images/android-icon-background.png', labeled(512, 512, '#1e4d3a', 'forest'));
write('assets/images/android-icon-monochrome.png', labeled(512, 512, '#ffffff', 'sly'));
write('assets/images/favicon.png', labeled(48, 48, '#1e4d3a', 's'));

for (const name of ['deal', 'place', 'flip', 'caught', 'honest', 'swoosh', 'quad', 'win', 'lose', 'click', 'turn', 'music']) {
  write(`assets/sounds/${name}.wav`, wav());
}

console.log('placeholders written');
