import { level as l0 } from './l000/config.js';
import { level as l1 } from './l100/config.js';
import { level as l2 } from './l200/config.js';
export const levels = [l0, l1, l2];
export const abyss = {
  id: 'abyss', name: 'Глубина', chunked: true, danger: 'MAX',
  tags: 'глубина, темнота, ориентирование по звуку',
  seed: 913, sanityDrain: 0.35, ambient: 'deep', stepSurface: 'carpet',
  story: null, lore: [],
  biome: {
    name: 'abyss', height: 3, wallDensity: 0.24,
    palette: { wall: '#b8a24a', floor: '#6f6030', ceiling: '#a89877' },
    fog: { color: '#241c0c', near: 12, far: 60 },
    hemi: 1.15, ambientLight: 0.42, ambient: 'deep',
    entityType: 'none', entitySpeed: 0, openSky: false, water: false
  }
};
export const byId = { l0, l1, l2, abyss };
globalThis.__BR_LEVELS__ = levels;
globalThis.__BR_BYID__ = byId;
