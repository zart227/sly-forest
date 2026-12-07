import type { Animal, Card, SpecialKind } from '@/engine';

type Asset = number;

export const cardImages = {
  bear: require('../assets/cards/bear.png'),
  hedgehog: require('../assets/cards/hedgehog.png'),
  fox: require('../assets/cards/fox.png'),
  hare: require('../assets/cards/hare.png'),
  owl: require('../assets/cards/owl.png'),
  squirrel: require('../assets/cards/squirrel.png'),
  wolf: require('../assets/cards/wolf.png'),
  badger: require('../assets/cards/badger.png'),
  deer: require('../assets/cards/deer.png'),
} as const satisfies Record<Animal, Asset>;

export const cardBack = require('../assets/cards/card_back.png') as Asset;

export const specialImages = {
  chameleon: require('../assets/cards/chameleon.png'),
  dormouse: require('../assets/cards/dormouse.png'),
  raven: require('../assets/cards/raven.png'),
} as const satisfies Record<SpecialKind, Asset>;

export const tableBackground = require('../assets/ui/table.png') as Asset;

export const avatars = {
  raccoon: require('../assets/avatars/raccoon.png'),
  cat: require('../assets/avatars/cat.png'),
  frog: require('../assets/avatars/frog.png'),
  penguin: require('../assets/avatars/penguin.png'),
  pig: require('../assets/avatars/pig.png'),
  panda: require('../assets/avatars/panda.png'),
} as const;

export const avatarList = [
  avatars.raccoon,
  avatars.cat,
  avatars.frog,
  avatars.penguin,
  avatars.pig,
  avatars.panda,
] as const;

export const effects = {
  caught: require('../assets/effects/caught.png'),
  honest: require('../assets/effects/honest.png'),
  confetti: require('../assets/effects/confetti.png'),
  dust: require('../assets/effects/dust.png'),
  glow: require('../assets/effects/glow.png'),
  sleep: require('../assets/effects/sleep.png'),
  magnifier: require('../assets/effects/magnifier.png'),
  chameleon: require('../assets/effects/chameleon.png'),
  swoosh: require('../assets/effects/swoosh.png'),
  quad: require('../assets/effects/quad.png'),
  crown: require('../assets/effects/crown.png'),
  cloud: require('../assets/effects/cloud.png'),
} as const;

export const sounds = {
  deal: require('../assets/sounds/deal.wav'),
  place: require('../assets/sounds/place.wav'),
  flip: require('../assets/sounds/flip.wav'),
  caught: require('../assets/sounds/caught.wav'),
  honest: require('../assets/sounds/honest.wav'),
  swoosh: require('../assets/sounds/swoosh.wav'),
  quad: require('../assets/sounds/quad.wav'),
  win: require('../assets/sounds/win.wav'),
  lose: require('../assets/sounds/lose.wav'),
  click: require('../assets/sounds/click.wav'),
  turn: require('../assets/sounds/turn.wav'),
  music: require('../assets/sounds/music.wav'),
} as const;

export type SoundName = keyof typeof sounds;
export type EffectName = keyof typeof effects;

export function cardFace(card: Card): Asset {
  return card.kind === 'animal' ? cardImages[card.animal] : specialImages[card.special];
}

export const preloadedImages: readonly Asset[] = [
  ...Object.values(cardImages),
  cardBack,
  ...Object.values(specialImages),
  tableBackground,
  ...avatarList,
  ...Object.values(effects),
];
