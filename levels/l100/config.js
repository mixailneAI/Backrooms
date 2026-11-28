import { build } from './build.js';
export const level = {
  id: 'l1', number: 1, name: 'Обитаемая зона', title: 'Уровень 1', danger: '1',
  chunked: false, seed: 1101, tags: 'бетон, туман, склады',
  desc: 'Бетонные залы и туман. Здесь уже кто-то жил до тебя.',
  hint: 'Иди к зелёной раме на дальнем углу.', goal: 'Пересечь зону',
  ambient: 'hum', sanityDrain: 0.2, stepSurface: 'tile',
  lore: [{ title: 'Записка 1', text: 'Свет здесь реже. Держись стен и считай двери.' }],
  biome: {
    name: 'habitable', height: 4, entityType: 'none',
    palette: { wall: { base: '#8f8a7a', dark: '#5c584c', light: '#b3aea0' }, floor: { base: '#6f6a5c', dark: '#46423a', light: '#8f8a7c' }, ceiling: { base: '#7c776a', dark: '#4e4a42', light: '#9c978a' } },
    fog: { color: '#2b2a24', near: 8, far: 44 }, hemi: 0.9, ambientLight: 0.3,
    bounds: { w: 32, d: 32 }
  },
  story: { next: 'l2', final: false },
  build
};
