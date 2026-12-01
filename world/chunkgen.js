// M4: органический Backrooms-план. Открытое пространство режется перегородками,
// колоннами и комнатами-кольцами; связность保证 изогнутыми L-коридорами к хабу.
import { prng } from '../core/prng.js';
export const CHUNK = 16;
export const GATES = [4, 11];
const cache = new Map();
export const idx = (x, z) => z * CHUNK + x;
const inB = (x, z) => x >= 1 && z >= 1 && x <= CHUNK - 2 && z <= CHUNK - 2;
function setW(walls, x, z, v) { if (inB(x, z)) walls[idx(x, z)] = v; }
function clearLine(walls, x0, z0, x1, z1, wide) {
  const dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
  let x = x0, z = z0;
  for (;;) {
    for (let a = 0; a < wide; a++) for (let b = 0; b < wide; b++) setW(walls, x + a, z + b, 0);
    if (x === x1 && z === z1) break;
    x += dx; z += dz;
  }
}
function carveL(walls, x0, z0, x1, z1, hFirst) {
  if (hFirst) { clearLine(walls, x0, z0, x1, z0, 2); clearLine(walls, x1, z0, x1, z1, 2); }
  else { clearLine(walls, x0, z0, x0, z1, 2); clearLine(walls, x0, z1, x1, z1, 2); }
}
function bfs(walls, sx, sz) {
  const seen = new Set([idx(sx, sz)]);
  const q = [[sx, sz]];
  while (q.length) {
    const [x, z] = q.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= CHUNK || nz >= CHUNK) continue;
      const i = idx(nx, nz);
      if (walls[i] || seen.has(i)) continue;
      seen.add(i); q.push([nx, nz]);
    }
  }
  return seen;
}
export function chunkLayout(seed, cx, cz) {
  const key = seed + '|' + cx + '|' + cz;
  if (cache.has(key)) return cache.get(key);
  const r = prng('chunk|' + key);
  const walls = new Uint8Array(CHUNK * CHUNK);
  for (let i = 0; i < CHUNK; i++) { walls[idx(i, 0)] = 1; walls[idx(i, CHUNK - 1)] = 1; walls[idx(0, i)] = 1; walls[idx(CHUNK - 1, i)] = 1; }
  for (const g of GATES) {
    walls[idx(g, 0)] = 0; walls[idx(g + 1, 0)] = 0; walls[idx(g, CHUNK - 1)] = 0; walls[idx(g + 1, CHUNK - 1)] = 0;
    walls[idx(0, g)] = 0; walls[idx(0, g + 1)] = 0; walls[idx(CHUNK - 1, g)] = 0; walls[idx(CHUNK - 1, g + 1)] = 0;
  }
  const anomaly = r.chance(0.06);
  if (anomaly) {
    for (let z = 2; z <= 13; z++) for (let x = 2; x <= 13; x++) walls[idx(x, z)] = 0;
    for (let z = 4; z <= 12; z += 4) for (let x = 4; x <= 12; x += 4) walls[idx(x, z)] = 1;
  }
  const parts = 6 + r.int(5);
  for (let i = 0; i < parts; i++) {
    const len = 3 + r.int(7);
    if (r.chance(0.5)) {
      const z = 2 + r.int(12), x0 = 1 + r.int(Math.max(1, 14 - len));
      for (let x = x0; x < x0 + len; x++) setW(walls, x, z, 1);
      const d = x0 + 1 + r.int(Math.max(1, len - 2));
      setW(walls, d, z, 0); setW(walls, d + 1, z, 0);
    } else {
      const x = 2 + r.int(12), z0 = 1 + r.int(Math.max(1, 14 - len));
      for (let z = z0; z < z0 + len; z++) setW(walls, x, z, 1);
      const d = z0 + 1 + r.int(Math.max(1, len - 2));
      setW(walls, x, d, 0); setW(walls, x, d + 1, 0);
    }
  }
  const pillars = 4 + r.int(6);
  for (let i = 0; i < pillars; i++) {
    const x = 2 + r.int(12), z = 2 + r.int(12), s = r.chance(0.3) ? 2 : 1;
    for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) setW(walls, x + a, z + b, 1);
  }
  if (r.chance(0.5)) {
    const w = 4 + r.int(4), h = 4 + r.int(4);
    const x0 = 2 + r.int(Math.max(1, 13 - w)), z0 = 2 + r.int(Math.max(1, 13 - h));
    for (let x = x0; x < x0 + w; x++) { setW(walls, x, z0, 1); setW(walls, x, z0 + h - 1, 1); }
    for (let z = z0; z < z0 + h; z++) { setW(walls, x0, z, 1); setW(walls, x0 + w - 1, z, 1); }
    const side = r.int(4), dx = x0 + 1 + r.int(Math.max(1, w - 3)), dz = z0 + 1 + r.int(Math.max(1, h - 3));
    if (side === 0) { setW(walls, dx, z0, 0); setW(walls, dx + 1, z0, 0); }
    else if (side === 1) { setW(walls, dx, z0 + h - 1, 0); setW(walls, dx + 1, z0 + h - 1, 0); }
    else if (side === 2) { setW(walls, x0, dz, 0); setW(walls, x0, dz + 1, 0); }
    else { setW(walls, x0 + w - 1, dz, 0); setW(walls, x0 + w - 1, dz + 1, 0); }
  }
  const hub = { x: 5 + r.int(6), z: 5 + r.int(6) };
  for (const g of GATES) {
    carveL(walls, g, 1, hub.x, hub.z, r.chance(0.5));
    carveL(walls, g, CHUNK - 2, hub.x, hub.z, r.chance(0.5));
    carveL(walls, 1, g, hub.x, hub.z, r.chance(0.5));
    carveL(walls, CHUNK - 2, g, hub.x, hub.z, r.chance(0.5));
  }
  clearLine(walls, hub.x, hub.z - 3, hub.x, hub.z + 3, 2);
  const reach = bfs(walls, hub.x, hub.z);
  const rooms = [];
  for (let z = 2; z < CHUNK - 2 && rooms.length < 4; z += 2) {
    for (let x = 2; x < CHUNK - 2 && rooms.length < 4; x += 2) {
      if (!reach.has(idx(x, z))) continue;
      let open = true;
      for (let a = -1; a <= 1 && open; a++) for (let b = -1; b <= 1; b++) if (walls[idx(x + a, z + b)]) { open = false; break; }
      if (!open) continue;
      if (rooms.some(rm => Math.abs(rm.x - x) + Math.abs(rm.z - z) < 5)) continue;
      rooms.push({ x, z });
    }
  }
  if (!rooms.length) rooms.push({ x: hub.x, z: hub.z });
  let exit = rooms[rooms.length - 1], best = -1;
  for (const i of reach) {
    const x = i % CHUNK, z = (i / CHUNK) | 0;
    const d = Math.abs(x - hub.x) + Math.abs(z - hub.z);
    if (d > best && !walls[i]) { best = d; exit = { x, z }; }
  }
  const free = [];
  for (let z = 1; z < CHUNK - 1; z++) for (let x = 1; x < CHUNK - 1; x++) if (!walls[idx(x, z)] && reach.has(idx(x, z))) free.push([x, z]);
  const layout = { seed, cx, cz, size: CHUNK, walls, rooms, free, spawn: { x: hub.x, z: hub.z }, exit, anomaly };
  cache.set(key, layout);
  return layout;
}
export function reachable(layout, sx, sz) { return bfs(layout.walls, sx, sz); }
export function chunkBounds(cx, cz) { return { minX: cx * CHUNK, minZ: cz * CHUNK, w: CHUNK, d: CHUNK }; }
export function seamGatesFree(a, b, axis) {
  for (const g of GATES) {
    const ia = axis === 'x' ? idx(CHUNK - 1, g) : idx(g, CHUNK - 1);
    const ib = axis === 'x' ? idx(0, g) : idx(g, 0);
    if (a.walls[ia] || b.walls[ib]) return false;
  }
  return true;
}
