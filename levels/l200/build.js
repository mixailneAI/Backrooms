export function build(w, seed, pal) {
  const p = pal || {};
  w.perimeter({ w: 28, d: 28, palette: p.wall || {} });
  w.floor({ x: 0, z: 0, w: 28, d: 28, type: 'concrete', palette: p.floor || {} });
  w.ceiling({ x: 0, z: 0, w: 28, d: 28, type: 'ceiling', palette: p.ceiling || {} });
  w.box({ x: 0, z: -6, w: 12, d: 0.5, palette: p.wall || {} });
  w.box({ x: 0, z: 6, w: 12, d: 0.5, palette: p.wall || {} });
  w.box({ x: -6, z: 0, w: 0.5, d: 12, palette: p.wall || {} });
  w.box({ x: 6, z: 0, w: 0.5, d: 12, palette: p.wall || {} });
  w.lightPanel({ x: -10, z: -10 }); w.lightPanel({ x: 10, z: 10 });
  w.spawn({ x: -10, z: -10 });
  w.exit({ id: 'exit2', x: 10, z: 10, data: { kind: 'frame' } });
  w.item({ id: 'water2', x: 10, z: 0, color: '#bfefff', data: { kind: 'bottle', water: 1 } });
  w.item({ id: 'food4', x: 0, z: 10, color: '#c98a3a', data: { kind: 'food', count: 1 } });
  w.note({ id: 'note2', x: -10, z: 0, color: '#fff2b0', data: { kind: 'paper', loreIndex: 0 } });
}
