// Lightweight, fading footprints shared by local and remote players.
export function createPresenceTrail(THREE, scene, options = {}) {
  const lifetime = Math.max(5, Number(options.lifetime) || 18);
  const fadeStart = Math.min(lifetime - 1, Math.max(0, Number(options.fadeStart) || 5));
  const geometry = new THREE.CircleGeometry(1, 14);
  const entries = [];
  let disposed = false;

  function remove(entry) {
    scene.remove(entry.group);
    entry.material.dispose();
  }

  function add(x, z, yaw = 0, source = 'local') {
    if (disposed || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const color = source === 'remote' ? '#b7d8ae' : '#4e4630';
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: source === 'remote' ? 0.25 : 0.2,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const group = new THREE.Group();
    for (let index = 0; index < 2; index++) {
      const side = index === 0 ? -0.14 : 0.14;
      const stride = index === 0 ? -0.1 : 0.1;
      const foot = new THREE.Mesh(geometry, material);
      foot.scale.set(0.12, 0.22, 1);
      foot.rotation.set(-Math.PI / 2, yaw + (index === 0 ? -0.08 : 0.08), 0);
      foot.position.set(
        x + Math.cos(yaw) * side + Math.sin(yaw) * stride,
        0.018,
        z - Math.sin(yaw) * side + Math.cos(yaw) * stride
      );
      foot.renderOrder = 2;
      group.add(foot);
    }
    scene.add(group);
    const entry = { group, material, x, z, yaw, age: 0, source };
    entries.push(entry);
    while (entries.length > 72) remove(entries.shift());
    return entry;
  }

  function update(dt) {
    if (disposed) return;
    const delta = Math.max(0, Math.min(0.1, Number(dt) || 0));
    for (let index = entries.length - 1; index >= 0; index--) {
      const entry = entries[index];
      entry.age += delta;
      if (entry.age >= lifetime) {
        remove(entry);
        entries.splice(index, 1);
        continue;
      }
      const fade = entry.age <= fadeStart ? 1 : 1 - (entry.age - fadeStart) / (lifetime - fadeStart);
      entry.material.opacity = (entry.source === 'remote' ? 0.25 : 0.2) * Math.max(0, fade);
    }
  }

  function latest(maxAge = 12) {
    for (let index = entries.length - 1; index >= 0; index--) {
      const entry = entries[index];
      if (entry.age <= maxAge) return { x: entry.x, z: entry.z, age: entry.age, source: entry.source };
    }
    return null;
  }

  function clear() {
    while (entries.length) remove(entries.pop());
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    geometry.dispose();
  }

  return { add, update, latest, clear, dispose, get size() { return entries.length; } };
}
