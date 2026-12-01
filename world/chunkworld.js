import { chunkLayout, CHUNK, GATES, idx } from './chunkgen.js';
import { makeTexturedClone, makeDetailMaps } from './textures.js';
import { prng } from '../core/prng.js';
const keyOf = (cx, cz) => cx + '|' + cz;
const arrowCache = new WeakMap();
const geoCache = new WeakMap();
function arrowTexture(THREE) {
  if (arrowCache.has(THREE)) return arrowCache.get(THREE);
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 128);
  x.fillStyle = '#0a0a0a';
  x.beginPath();
  x.moveTo(206, 64); x.lineTo(150, 26); x.lineTo(150, 48); x.lineTo(46, 48); x.lineTo(46, 80); x.lineTo(150, 80); x.lineTo(150, 102);
  x.closePath(); x.fill();
  for (let i = 0; i < 260; i++) { x.globalAlpha = 0.05 + Math.random() * 0.22; x.fillRect(20 + Math.random() * 216, 18 + Math.random() * 92, 1 + Math.random() * 2.4, 1 + Math.random() * 2.4); }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  arrowCache.set(THREE, t); return t;
}
function geos(T) {
  if (geoCache.has(T)) return geoCache.get(T);
  const g = {
    arrow: new T.PlaneGeometry(0.95, 0.48),
    lamp: new T.PlaneGeometry(1.5, 0.8),
    bottleBody: new T.CylinderGeometry(0.115, 0.132, 0.34, 20),
    bottleShoulder: new T.CylinderGeometry(0.067, 0.115, 0.065, 20),
    bottleNeck: new T.CylinderGeometry(0.052, 0.067, 0.105, 16),
    bottleCap: new T.CylinderGeometry(0.057, 0.057, 0.065, 14),
    bottleLabel: new T.CylinderGeometry(0.118, 0.118, 0.105, 20, 1, true),
    meat: new T.CylinderGeometry(0.14, 0.155, 0.075, 18),
    bone: new T.CylinderGeometry(0.025, 0.035, 0.18, 10),
    boneEnd: new T.SphereGeometry(0.045, 10, 8),
    crisp: new T.SphereGeometry(0.028, 8, 6),
    canBody: new T.CylinderGeometry(0.09, 0.09, 0.31, 18),
    canCap: new T.CylinderGeometry(0.055, 0.065, 0.075, 16),
    canBand: new T.CylinderGeometry(0.091, 0.091, 0.085, 18, 1, true),
    nozzle: new T.CylinderGeometry(0.018, 0.025, 0.025, 10),
    camBody: new T.BoxGeometry(0.22, 0.14, 0.11),
    camLens: new T.CylinderGeometry(0.05, 0.06, 0.07, 16),
    camRing: new T.TorusGeometry(0.055, 0.008, 6, 16),
    camFlash: new T.BoxGeometry(0.05, 0.03, 0.02),
    packBody: new T.BoxGeometry(0.31, 0.34, 0.17),
    packFlap: new T.BoxGeometry(0.32, 0.09, 0.19),
    packPocket: new T.BoxGeometry(0.22, 0.13, 0.045),
    packStrap: new T.BoxGeometry(0.055, 0.35, 0.045)
  };
  for (const k in g) g[k].userData.shared = true;
  geoCache.set(T, g);
  return g;
}
export class ChunkWorld {
  constructor(THREE, cfg = {}, scene) {
    this.THREE = THREE; this.cfg = cfg; this.scene = scene;
    this.size = Number(cfg.chunkSize) || CHUNK;
    this.view = Math.max(1, Number(cfg.viewDistance) || 2);
    this.seed = cfg.seed ?? 1;
    this.biome = cfg.biome || {};
    this.height = this.biome.height || 3;
    this.chunks = new Map(); this.matCache = new Map();
    this.taken = new Set(); this.interactables = [];
    const firstRoom = chunkLayout(this.seed, 0, 0).spawn || { x: 8, z: 8 };
    this.pos = { x: firstRoom.x + 0.5, z: firstRoom.z + 0.5 };
    this.yaw = 0;
    this.center = { cx: 0, cz: 0 };
    this.root = new THREE.Group(); scene.add(this.root);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: '#0b0b0b', map: arrowTexture(THREE), transparent: true, alphaTest: 0.05, depthWrite: false, side: THREE.DoubleSide });
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#fff2b0', emissive: '#fff2b0', emissiveIntensity: 2.2, roughness: 0.3, side: THREE.DoubleSide });
    this.stream(true);
  }
  paletteFor(type) { const v = (this.biome.palette || {})[type]; return typeof v === 'string' ? { base: v } : (v || {}); }
  material(type, rx, ry) {
    const k = type + '|' + rx + ',' + ry;
    if (this.matCache.has(k)) return this.matCache.get(k);
    const pal = this.paletteFor(type);
    const map = makeTexturedClone(this.THREE, type, pal, rx, ry);
    const det = makeDetailMaps(this.THREE, type, pal);
    const m = new this.THREE.MeshStandardMaterial({ map, bumpMap: det.bumpMap, bumpScale: 0.02, normalMap: det.normalMap, roughness: 0.92, metalness: 0.02 });
    this.matCache.set(k, m); return m;
  }
  pickupMesh(kind) {
    const T = this.THREE, G = geos(T), g = new T.Group();
    const std = (color, rough, metal, extra) => new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal || 0 }, extra || {}));
    if (kind === 'water') {
      const glass = std('#b9e8d2', 0.1, 0.02, { transparent: true, opacity: 0.5, depthWrite: false });
      const body = new T.Mesh(G.bottleBody, glass);
      const shoulder = new T.Mesh(G.bottleShoulder, glass); shoulder.position.y = 0.17;
      const neck = new T.Mesh(G.bottleNeck, glass); neck.position.y = 0.215;
      const cap = new T.Mesh(G.bottleCap, std('#477d4d', 0.58, 0.04)); cap.position.y = 0.295;
      const label = new T.Mesh(G.bottleLabel, std('#f7f0d7', 0.72, 0, { transparent: true, opacity: 0.85, side: T.DoubleSide })); label.position.y = -0.015;
      const liquid = new T.Mesh(G.bottleBody, std('#7fc4a8', 0.25, 0, { transparent: true, opacity: 0.55 })); liquid.scale.set(0.86, 0.62, 0.86); liquid.position.y = -0.05;
      g.add(body, shoulder, neck, cap, label, liquid);
    } else if (kind === 'food') {
      const meat = new T.Mesh(G.meat, std('#c98a3a', 0.74, 0, { emissive: '#6f3511', emissiveIntensity: 0.18 }));
      meat.scale.set(1.12, 1, 0.88); meat.rotation.z = 0.12; meat.rotation.y = -0.28;
      const bone = new T.Mesh(G.bone, std('#e8d9b8', 0.86)); bone.position.set(0.16, 0.01, 0.035); bone.rotation.z = Math.PI / 2.8;
      const eA = new T.Mesh(G.boneEnd, std('#e8d9b8', 0.86)); eA.position.set(0.235, 0.07, 0.035);
      const eB = new T.Mesh(G.boneEnd, std('#e8d9b8', 0.86)); eB.position.set(0.19, -0.06, 0.035);
      g.add(meat, bone, eA, eB);
      for (let i = 0; i < 5; i++) { const c = new T.Mesh(G.crisp, std('#a86a24', 0.8)); c.position.set(-0.08 + i * 0.04, 0.045, (i % 2 ? 0.05 : -0.05)); g.add(c); }
    } else if (kind === 'camera') {
      const body = new T.Mesh(G.camBody, std('#2b2b2e', 0.5, 0.3));
      const lens = new T.Mesh(G.camLens, std('#111', 0.2, 0.5)); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, 0.08);
      const ring = new T.Mesh(G.camRing, std('#8a8a90', 0.35, 0.7)); ring.position.set(0, 0, 0.11);
      const flash = new T.Mesh(G.camFlash, std('#d8d8de', 0.3, 0.4, { emissive: '#333', emissiveIntensity: 0.3 })); flash.position.set(-0.07, 0.08, 0.04);
      g.add(body, lens, ring, flash);
    } else if (kind === 'backpack') {
      const body = new T.Mesh(G.packBody, std('#8a6a3a', 0.94));
      const flap = new T.Mesh(G.packFlap, std('#a27b45', 0.9)); flap.position.set(0, 0.13, 0.015);
      const pocket = new T.Mesh(G.packPocket, std('#a27b45', 0.9)); pocket.position.set(0, -0.055, 0.105);
      const sL = new T.Mesh(G.packStrap, std('#4d3821', 0.88)); sL.position.set(-0.115, 0, -0.105);
      const sR = new T.Mesh(G.packStrap, std('#4d3821', 0.88)); sR.position.set(0.115, 0, -0.105);
      g.add(body, flap, pocket, sL, sR);
    } else {
      const body = new T.Mesh(G.canBody, std('#e8d27a', 0.48, 0.22, { emissive: '#72531c', emissiveIntensity: 0.12 }));
      const cap = new T.Mesh(G.canCap, std('#554321', 0.52, 0.28)); cap.position.y = 0.19;
      const band = new T.Mesh(G.canBand, std('#f5e9bb', 0.62, 0.04)); band.position.y = -0.015;
      const nozzle = new T.Mesh(G.nozzle, std('#f5e9bb', 0.62)); nozzle.position.y = 0.24;
      g.add(body, cap, band, nozzle);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  buildChunk(cx, cz) {
    const T = this.THREE, S = this.size, G = geos(T);
    const layout = chunkLayout(this.seed, cx, cz);
    const g = new T.Group(); g.position.set(cx * S, 0, cz * S);
    const floor = new T.Mesh(new T.PlaneGeometry(S, S), this.material('floor', S / 2, S / 2));
    floor.rotation.x = -Math.PI / 2; floor.position.set(S / 2, 0, S / 2); floor.receiveShadow = true;
    const ceil = new T.Mesh(new T.PlaneGeometry(S, S), this.material('ceiling', S / 2, S / 2));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(S / 2, this.height, S / 2);
    g.add(floor, ceil);
    const cells = [];
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) if (layout.walls[idx(x, z)]) cells.push([x, z]);
    const inst = new T.InstancedMesh(new T.BoxGeometry(1, this.height, 1), this.material('wall', 1, this.height / 2), cells.length);
    const m4 = new T.Matrix4();
    cells.forEach(([x, z], i) => { m4.makeTranslation(x + 0.5, this.height / 2, z + 0.5); inst.setMatrixAt(i, m4); });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true; inst.receiveShadow = true;
    inst.computeBoundingSphere();
    g.add(inst);
    const ar = prng('arrows|' + this.seed + '|' + cx + '|' + cz);
    const decals = [];
    for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
      if (!layout.walls[idx(x, z)] || !ar.chance(0.1)) continue;
      const dirs = [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]];
      const open = dirs.filter(d => this.freeCell(layout, x + d[0], z + d[1]));
      if (!open.length) continue;
      const d = open[ar.int(open.length)];
      decals.push({ x: x + 0.5 + d[0] * 0.51, z: z + 0.5 + d[1] * 0.51, rot: d[2], flip: ar.chance(0.5) });
    }
    if (decals.length) {
      const aim = new T.InstancedMesh(G.arrow, this.arrowMat, decals.length);
      const q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), sc = new T.Vector3(1, 1, 1);
      decals.forEach((d, i) => {
        e.set(0, d.rot, d.flip ? Math.PI : 0, 'YXZ'); q.setFromEuler(e); p.set(d.x, 1.5, d.z);
        m4.compose(p, q, sc); aim.setMatrixAt(i, m4);
      });
      aim.instanceMatrix.needsUpdate = true; aim.computeBoundingSphere();
      g.add(aim);
    }
    if (layout.rooms.length) {
      const lamps = new T.InstancedMesh(G.lamp, this.lampMat, layout.rooms.length);
      const q = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
      const p = new T.Vector3(), sc = new T.Vector3(1, 1, 1);
      layout.rooms.forEach((rm, i) => { p.set(rm.x + 0.5, this.height - 0.03, rm.z + 0.5); m4.compose(p, q, sc); lamps.setMatrixAt(i, m4); });
      lamps.instanceMatrix.needsUpdate = true; lamps.computeBoundingSphere();
      g.add(lamps);
    }
    const r = prng('items|' + this.seed + '|' + cx + '|' + cz);
    const items = [];
    if (r.chance(0.55) && layout.rooms.length) {
      const candidates = [];
      const seen = new Set();
      for (const room of layout.rooms) {
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const x = room.x + dx, z = room.z + dz, key = x + '|' + z;
          if (seen.has(key) || x < 1 || z < 1 || x >= S - 1 || z >= S - 1) continue;
          seen.add(key);
          let clear = true;
          for (let nz = -1; nz <= 1 && clear; nz++) for (let nx = -1; nx <= 1; nx++) if (layout.walls[idx(x + nx, z + nz)]) { clear = false; break; }
          if (clear) candidates.push([x, z]);
        }
      }
      if (candidates.length) {
        const [fx, fz] = candidates[r.int(candidates.length)];
        const roll = r.next();
        const kind = roll < 0.34 ? 'water' : roll < 0.62 ? 'food' : roll < 0.8 ? 'spraycan' : roll < 0.92 ? 'camera' : 'backpack';
        const id = 'ab_' + cx + '_' + cz;
        if (!this.taken.has(id)) {
          const mesh = this.pickupMesh(kind);
          const itemY = kind === 'food' ? 0.04 : kind === 'camera' ? 0.07 : kind === 'backpack' ? 0.17 : 0.17;
          mesh.position.set(fx + 0.5, itemY, fz + 0.5);
          mesh.rotation.y = r.next() * Math.PI * 2;
          g.add(mesh);
          items.push({ id, type: 'item', x: cx * S + fx + 0.5, z: cz * S + fz + 0.5, data: { kind, water: 1, count: 1 }, mesh, taken: false });
        }
      }
    }
    this.root.add(g);
    this.chunks.set(keyOf(cx, cz), { cx, cz, group: g, layout, items });
    this.interactables = [...this.chunks.values()].flatMap(c => c.items);
  }
  stream(force = false) {
    const S = this.size;
    const cx = Math.floor(this.pos.x / S), cz = Math.floor(this.pos.z / S);
    if (!force && cx === this.center.cx && cz === this.center.cz) return;
    this.center = { cx, cz };
    const need = new Set();
    for (let dx = -this.view; dx <= this.view; dx++) for (let dz = -this.view; dz <= this.view; dz++) need.add(keyOf(cx + dx, cz + dz));
    for (const [k, c] of [...this.chunks]) if (!need.has(k)) {
      this.root.remove(c.group);
      c.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
      for (const it of c.items) it.mesh.traverse(m => { if (m.isMesh) m.material?.dispose?.(); });
      this.chunks.delete(k);
    }
    for (const k of need) if (!this.chunks.has(k)) { const [a, b] = k.split('|').map(Number); this.buildChunk(a, b); }
    this.interactables = [...this.chunks.values()].flatMap(c => c.items);
  }
  freeCell(layout, x, z) { return x >= 0 && z >= 0 && x < this.size && z < this.size && !layout.walls[idx(x, z)]; }
  cellAt(x, z) {
    const S = this.size;
    const cx = Math.floor(x / S), cz = Math.floor(z / S);
    return chunkLayout(this.seed, cx, cz).walls[idx(Math.floor(x - cx * S), Math.floor(z - cz * S))] === 0;
  }
  isFree(x, z) {
    const r = 0.3;
    return this.cellAt(x - r, z - r) && this.cellAt(x + r, z - r) && this.cellAt(x - r, z + r) && this.cellAt(x + r, z + r);
  }
  hasFloorAt(x, z) { const S = this.size; return this.chunks.has(keyOf(Math.floor(x / S), Math.floor(z / S))); }
  playerPos() { return { x: this.pos.x, z: this.pos.z }; }
  update(dt, input, engine) {
    engine?.tickPlayerState?.(dt);
    const mv = input?.move || { x: 0, z: 0 };
    const speed = (input?.sprint ? 5.2 : input?.crouch ? 1.8 : 3.2) * dt;
    const dx = (Math.sin(this.yaw) * mv.z + Math.cos(this.yaw) * mv.x) * speed;
    const dz = (Math.cos(this.yaw) * mv.z - Math.sin(this.yaw) * mv.x) * speed;
    if (dx && this.isFree(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
    if (dz && this.isFree(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    this.stream();
  }
  dispose() {
    for (const [, c] of this.chunks) {
      this.root.remove(c.group);
      c.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
      for (const it of c.items) it.mesh.traverse(m => { if (m.isMesh) m.material?.dispose?.(); });
    }
    this.chunks.clear(); this.interactables = [];
    for (const m of this.matCache.values()) m.dispose();
    this.matCache.clear();
    this.arrowMat.dispose(); this.lampMat.dispose();
    this.scene.remove(this.root);
  }
}
