import { build } from './build.js';
export const level = {
  id: 'l2', number: 2, name: 'Трубные сны', title: 'Уровень 2', danger: '2',
  chunked: false, seed: 2202, tags: 'трубы, пар, узкие коридоры',
  desc: 'Тесные бетонные коридоры и пар. Выход где-то за кольцом.',
  hint: 'Обойди центральное кольцо по краю.', goal: 'Найти выход за кольцом',
  ambient: 'deep', sanityDrain: 0.3, stepSurface: 'tile',
  lore: [{ title: 'Записка 2', text: 'Пар скрывает шаги. Не беги вслепую.' }],
  biome: {
    name: 'pipes', height: 3, entityType: 'none',
    palette: { wall: { base: '#7a6f5c', dark: '#4a4234', light: '#9c9078' }, floor: { base: '#5c5344', dark: '#37302a', light: '#7a6f5c' }, ceiling: { base: '#6b6152', dark: '#403a30', light: '#8a7f6c' } },
    fog: { color: '#241f18', near: 6, far: 36 }, hemi: 0.8, ambientLight: 0.28,
    bounds: { w: 28, d: 28 }
  },
  story: { next: null, final: true },
  build
};
