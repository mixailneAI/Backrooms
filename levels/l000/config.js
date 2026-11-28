import { build } from './build.js';
export const level = {
  id: 'l0', number: 0, name: 'Лобби-0', title: 'Уровень 0', danger: '0',
  storyBranch: true, chunked: false, manualFallback: true, seed: 20261126,
  tags: 'ковёр, гул ламп, жёлтые стены, хаб',
  desc: 'Ты вошёл сюда не там, где надо. Гул ламп и мокрый ковёр под ногами. Отсюда двери ведут дальше.',
  hint: 'Три рамы по углам — выходы в другие секторы.', goal: 'Выбери сектор и найди выход',
  toast: 'Лобби-0. Тишина обманчива.',
  ambient: 'hum', sanityDrain: 0.12, stepSurface: 'carpet',
  lore: [{ title: 'Записка 0', text: 'Если гул стал громче — не оборачивайся. Просто иди на свет.' }],
  biome: {
    name: 'lobby', wallDensity: 0.28, height: 3, entityType: 'bacteria', entitySpeed: 1.6,
    palette: {
      wall: { base: '#c7b65a', dark: '#8e7a32', light: '#ded08a' },
      floor: { base: '#8a7a3a', dark: '#5f5428', light: '#b3a46a' },
      ceiling: { base: '#b7a98a', dark: '#665d49', light: '#d6cdb4' }
    },
    fog: { color: '#342b15', near: 10, far: 54 },
    hemi: 1.08, ambientLight: 0.32, ambient: 'hum',
    openSky: false, water: false, bounds: { w: 24, d: 24 }
  },
  story: { next: 'l1', final: false, water: 1 },
  build
};
