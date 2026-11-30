export function build(w, seed, pal) {
  const p = pal || {};
  const wallPal = p.wall || {};
  const floorPal = p.floor || {};
  const ceilPal = p.ceiling || {};
  const sign = (o) => { if (typeof w.sign === 'function') w.sign(o); };
  const surface = (x, z) => {
    w.box({ x, z, w: 0.56, d: 0.56, h: 0.48, palette: wallPal });
    w.box({ x, y: 0.48, z, w: 1.05, d: 0.84, h: 0.08, palette: wallPal });
  };
  w.perimeter({ w: 24, d: 24, palette: wallPal });
  w.floor({ x: 0, z: 0, w: 24, d: 24, type: 'carpet', palette: floorPal });
  w.ceiling({ x: 0, z: 0, w: 24, d: 24, type: 'ceiling', palette: ceilPal });
  w.lightPanel({ x: -6, z: -8 }); w.lightPanel({ x: 6, z: -8 });
  w.lightPanel({ x: -6, z: 0 }); w.lightPanel({ x: 6, z: 0 });
  w.lightPanel({ x: -6, z: 8 }); w.lightPanel({ x: 6, z: 8 });
  w.box({ x: -6, z: -4, w: 8, d: 0.5, palette: wallPal });
  w.box({ x: 6, z: -4, w: 8, d: 0.5, palette: wallPal });
  w.box({ x: -6, z: 4, w: 8, d: 0.5, palette: wallPal });
  w.box({ x: 6, z: 4, w: 8, d: 0.5, palette: wallPal });
  w.box({ x: 0, z: -8, w: 0.5, d: 8, palette: wallPal });
  w.box({ x: 0, z: 8, w: 0.5, d: 8, palette: wallPal });
  if (typeof w.wallArrow === 'function') { w.wallArrow({ x: -6, y: 1.5, z: -3.72, rot: 0, flip: false }); w.wallArrow({ x: 6, y: 1.5, z: 3.72, rot: Math.PI, flip: true }); }
  w.spawn({ x: -9, z: -9 });
  w.exit({ id: 'exit0', x: 9, z: 9, data: { kind: 'frame' } });
  w.exit({ id: 'exit_l2', x: -9, z: 9, color: '#7fdfff', data: { kind: 'frame', next: 'l2' } });
  w.exit({ id: 'exit_abyss', x: 9, z: -9, color: '#ff6a4a', data: { kind: 'frame', next: 'abyss' } });
  // Supplies are staged on small tables in open room areas, not in the central routes.
  for (const [x, z] of [[-7, -8], [-10, -8], [-7, 8], [-5, 10], [5, -8], [5, 8]]) surface(x, z);
  w.item({ id: 'water0', x: -7, z: -8, y: 0.72, color: '#bfefff', data: { kind: 'bottle', water: 1 } });
  w.note({ id: 'note0', x: -5, z: 3, color: '#fff2b0', data: { kind: 'paper', loreIndex: 0 } });
  w.item({ id: 'food0', x: -7, z: 8, y: 0.60, color: '#c98a3a', data: { kind: 'food', count: 1 } });
  w.item({ id: 'food1', x: 5, z: -8, y: 0.60, color: '#c98a3a', data: { kind: 'food', count: 1 } });
  w.item({ id: 'food2', x: 5, z: 8, y: 0.60, color: '#c98a3a', data: { kind: 'food', count: 1 } });
  w.item({ id: 'spraycan0', x: -10, z: -8, y: 0.715, color: '#e8d27a', data: { kind: 'spraycan', count: 1 } });
  w.item({ id: 'backpack0', x: -5, z: 10, y: 0.73, color: '#8a6a3a', data: { kind: 'backpack', count: 1 } });
}
