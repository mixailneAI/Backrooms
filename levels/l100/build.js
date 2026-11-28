export function build(w, seed, pal) {
  const p = pal || {};
  w.perimeter({ w: 32, d: 32, palette: p.wall || {} });
  w.floor({ x: 0, z: 0, w: 32, d: 32, type: 'concrete', palette: p.floor || {} });
  w.ceiling({ x: 0, z: 0, w: 32, d: 32, type: 'ceiling', palette: p.ceiling || {} });
  for (const x of [-8, 0, 8]) for (const z of [-8, 0, 8]) w.box({ x, z, w: 2, d: 2, h: 4, palette: p.wall || {} });
  w.lightPanel({ x: -8, z: -8 }); w.lightPanel({ x: 8, z: 8 }); w.lightPanel({ x: 0, z: 0 });
  w.spawn({ x: -12, z: -12 });
  w.exit({ id: 'exit1', x: 12, z: 12, data: { kind: 'frame' } });
  w.item({ id: 'water1', x: -4, z: 0, color: '#bfefff', data: { kind: 'bottle', water: 1 } });
  w.item({ id: 'food3', x: 4, z: 4, color: '#c98a3a', data: { kind: 'food', count: 1 } });
  w.note({ id: 'note1', x: 0, z: -6, color: '#fff2b0', data: { kind: 'paper', loreIndex: 0 } });
}
