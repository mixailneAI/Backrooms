// Бактерия (Kane Pixels / Escape-the-Backrooms canon): высокая тонкая чёрная
// «связка проводов», длинные руки до пола, массивная голова/пасть.
// Поведение: lurk (приманивает стуком) -> chase (кричит, ускоряется) -> contact=death.
export function createEntity(THREE, scene, opts = {}) {
  const speed = opts.speed ?? 1.6;
  const detect = opts.detect ?? 9;
  const killRadius = opts.killRadius ?? 0.7;
  const onKill = opts.onKill || (() => {});
  const onScream = opts.onScream || (() => {});
  const onKnock = opts.onKnock || (() => {});
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.9, metalness: 0.05 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff3b2f' });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 8), mat);
  torso.position.y = 1.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat);
  head.position.y = 2.35;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), mat);
  jaw.position.set(0, 2.24, 0.1);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.06, 2.38, 0.13); eyeR.position.set(0.06, 2.38, 0.13);
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.6, 6), mat);
  const armR = armL.clone();
  armL.position.set(-0.14, 1.4, 0); armR.position.set(0.14, 1.4, 0);
  armL.rotation.z = 0.12; armR.rotation.z = -0.12;
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.8, 6), mat);
  const legR = legL.clone();
  legL.position.set(-0.07, 0.4, 0); legR.position.set(0.07, 0.4, 0);
  group.add(torso, head, jaw, eyeL, eyeR, armL, armR, legL, legR);
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  scene.add(group);
  const pos = { x: opts.x ?? 12, z: opts.z ?? 12 };
  group.position.set(pos.x, 0, pos.z);
  let mode = 'lurk', chaseTime = 0, knockTimer = 3, screamTimer = 0, sway = 0;
  function update(dt, player, alive = true, scent = null) {
    if (!alive) return;
    const dx = player.x - pos.x, dz = player.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const scentX = Number(scent && scent.x) - pos.x;
    const scentZ = Number(scent && scent.z) - pos.z;
    const scentDistance = scent && Number.isFinite(scentX) && Number.isFinite(scentZ) ? Math.hypot(scentX, scentZ) : Infinity;
    const hasFreshScent = !!scent && Number(scent.age) <= 12 && scentDistance < detect * 1.8;
    if (mode === 'lurk') {
      knockTimer -= dt;
      if (knockTimer <= 0) { knockTimer = 4 + Math.random() * 4; onKnock(); }
      if (dist < detect || hasFreshScent) { mode = 'chase'; chaseTime = 0; onScream(); }
    } else {
      chaseTime += dt;
      screamTimer -= dt;
      if (screamTimer <= 0) { screamTimer = 2.2; onScream(); }
      const accel = Math.min(2.2, 1 + chaseTime * 0.12);
      const v = speed * accel * dt;
      const scentWeight = hasFreshScent ? 0.62 * Math.max(0, 1 - Number(scent.age) / 12) : 0;
      const aimX = dx * (1 - scentWeight) + scentX * scentWeight;
      const aimZ = dz * (1 - scentWeight) + scentZ * scentWeight;
      const aimLength = Math.hypot(aimX, aimZ);
      if (aimLength > 0.001) { pos.x += (aimX / aimLength) * v; pos.z += (aimZ / aimLength) * v; }
      if (dist > detect * 1.8 && !hasFreshScent) { mode = 'lurk'; chaseTime = 0; }
      if (dist < killRadius) { onKill(); return; }
    }
    sway += dt * 6;
    group.position.set(pos.x, Math.sin(sway) * 0.03, pos.z);
    group.rotation.y = Math.atan2(dx, dz);
    armL.rotation.x = Math.sin(sway) * 0.2; armR.rotation.x = -Math.sin(sway) * 0.2;
  }
  function dispose() {
    scene.remove(group);
    group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); } });
    mat.dispose(); eyeMat.dispose();
  }
  return { group, update, dispose, get mode() { return mode; }, pos };
}
