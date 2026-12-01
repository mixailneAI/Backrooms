// Бактерия: высокая чёрная «связка проводов». Позвоночник, рёбра, челюсть с зубами,
// длинные руки до пола с пальцами, лозы-сухожилия. lurk -> chase -> contact=death.
export function createEntity(THREE, scene, opts = {}) {
  const speed = opts.speed ?? 1.6;
  const detect = opts.detect ?? 9;
  const killRadius = opts.killRadius ?? 0.7;
  const onKill = opts.onKill || (() => {});
  const onScream = opts.onScream || (() => {});
  const onKnock = opts.onKnock || (() => {});
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#0b0b0e', roughness: 0.38, metalness: 0.12, emissive: '#050507', emissiveIntensity: 0.4 });
  const wet = new THREE.MeshStandardMaterial({ color: '#141419', roughness: 0.22, metalness: 0.2 });
  const bone = new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.5, metalness: 0.15 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff3b2f' });
  const mouthMat = new THREE.MeshBasicMaterial({ color: '#3a0d0a' });
  const geo = [];
  const mesh = (g, m) => { geo.push(g); const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
  const spine = [];
  for (let i = 0; i < 9; i++) {
    const v = mesh(new THREE.SphereGeometry(0.055 - i * 0.002, 10, 8), skin);
    v.position.set(Math.sin(i * 0.7) * 0.02, 1.05 + i * 0.14, Math.cos(i * 0.5) * 0.02);
    v.scale.set(1, 0.8, 1.25);
    spine.push(v); group.add(v);
  }
  for (let i = 0; i < 5; i++) {
    const rib = mesh(new THREE.TorusGeometry(0.16 - i * 0.015, 0.012, 6, 14, Math.PI * 1.25), bone);
    rib.position.set(0, 1.35 + i * 0.11, 0.02);
    rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.87);
    group.add(rib);
  }
  const pelvis = mesh(new THREE.SphereGeometry(0.09, 10, 8), skin); pelvis.position.y = 1.0; pelvis.scale.set(1.2, 0.8, 1); group.add(pelvis);
  const skull = mesh(new THREE.SphereGeometry(0.15, 14, 12), skin); skull.position.y = 2.42; skull.scale.set(0.9, 1.15, 1.05); group.add(skull);
  const brow = mesh(new THREE.BoxGeometry(0.2, 0.04, 0.1), bone); brow.position.set(0, 2.48, 0.1); group.add(brow);
  const jaw = new THREE.Group(); jaw.position.set(0, 2.34, 0.06);
  const jawBone = mesh(new THREE.BoxGeometry(0.16, 0.07, 0.16), skin); jawBone.position.set(0, -0.03, 0.05); jaw.add(jawBone);
  const mouth = mesh(new THREE.BoxGeometry(0.12, 0.03, 0.12), mouthMat); mouth.position.set(0, 0.0, 0.05); jaw.add(mouth);
  for (let i = 0; i < 6; i++) {
    const tooth = mesh(new THREE.ConeGeometry(0.012, 0.05, 6), bone);
    tooth.position.set(-0.05 + i * 0.02, 0.02, 0.11); tooth.rotation.x = Math.PI; jaw.add(tooth);
    const tooth2 = mesh(new THREE.ConeGeometry(0.011, 0.045, 6), bone);
    tooth2.position.set(-0.05 + i * 0.02, -0.05, 0.11); jaw.add(tooth2);
  }
  group.add(jaw);
  const eyeL = mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat); eyeL.position.set(-0.055, 2.45, 0.13);
  const eyeR = mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat); eyeR.position.set(0.055, 2.45, 0.13);
  group.add(eyeL, eyeR);
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = mesh(new THREE.SphereGeometry(0.05, 8, 8), skin); shoulder.position.set(side * 0.14, 2.12, 0); group.add(shoulder);
    const upper = mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.75, 8), skin); upper.position.set(side * 0.17, 1.75, 0); upper.rotation.z = side * 0.1; group.add(upper);
    const elbow = mesh(new THREE.SphereGeometry(0.032, 8, 8), bone); elbow.position.set(side * 0.2, 1.38, 0); group.add(elbow);
    const fore = mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.85, 8), skin); fore.position.set(side * 0.22, 0.95, 0.02); fore.rotation.z = side * 0.05; group.add(fore);
    const hand = mesh(new THREE.SphereGeometry(0.035, 8, 8), skin); hand.position.set(side * 0.23, 0.52, 0.03); group.add(hand);
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const finger = mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.34, 6), skin);
      finger.position.set(side * 0.23 + (f - 1.5) * 0.016, 0.34, 0.03 + (f % 2) * 0.012);
      finger.rotation.z = (f - 1.5) * 0.06;
      fingers.push(finger); group.add(finger);
    }
    arms.push({ upper, fore, hand, fingers, side });
  }
  const legs = [];
  for (const side of [-1, 1]) {
    const thigh = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 8), skin); thigh.position.set(side * 0.07, 0.75, 0); group.add(thigh);
    const knee = mesh(new THREE.SphereGeometry(0.035, 8, 8), bone); knee.position.set(side * 0.07, 0.5, 0); group.add(knee);
    const shin = mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.5, 8), skin); shin.position.set(side * 0.07, 0.25, 0); group.add(shin);
    const foot = mesh(new THREE.BoxGeometry(0.06, 0.03, 0.16), skin); foot.position.set(side * 0.07, 0.015, 0.05); group.add(foot);
    legs.push({ thigh, shin, side });
  }
  const tendrils = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.1, 1.9 + (i % 3) * 0.12, Math.sin(a) * 0.1),
      new THREE.Vector3(Math.cos(a) * 0.22, 1.4, Math.sin(a) * 0.22),
      new THREE.Vector3(Math.cos(a) * 0.16, 0.8, Math.sin(a) * 0.16),
      new THREE.Vector3(Math.cos(a) * 0.24, 0.15, Math.sin(a) * 0.24)
    ]);
    const tube = mesh(new THREE.TubeGeometry(curve, 12, 0.008, 5, false), wet);
    tendrils.push(tube); group.add(tube);
  }
  scene.add(group);
  const pos = { x: opts.x ?? 12, z: opts.z ?? 12 };
  group.position.set(pos.x, 0, pos.z);
  let mode = 'lurk', chaseTime = 0, knockTimer = 3, screamTimer = 0, sway = 0, jawOpen = 0;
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
    sway += dt * (mode === 'chase' ? 11 : 5);
    jawOpen += ((mode === 'chase' ? 0.55 : 0.06) - jawOpen) * Math.min(1, dt * 8);
    jaw.rotation.x = jawOpen;
    group.position.set(pos.x, Math.sin(sway) * 0.03, pos.z);
    group.rotation.y = Math.atan2(dx, dz);
    skull.rotation.z = Math.sin(sway * 0.37) * 0.12;
    skull.rotation.x = mode === 'chase' ? 0.18 : -0.06;
    for (const arm of arms) {
      const swing = Math.sin(sway + (arm.side > 0 ? 0 : Math.PI)) * (mode === 'chase' ? 0.5 : 0.18);
      arm.upper.rotation.x = swing;
      arm.fore.rotation.x = swing * 0.7;
      arm.hand.rotation.x = swing * 0.5;
      arm.fingers.forEach((f, i) => { f.rotation.x = Math.sin(sway * 1.3 + i) * 0.15 + (mode === 'chase' ? 0.3 : 0.05); });
    }
    for (const leg of legs) {
      const swing = Math.sin(sway + (leg.side > 0 ? Math.PI : 0)) * (mode === 'chase' ? 0.45 : 0.12);
      leg.thigh.rotation.x = swing;
      leg.shin.rotation.x = -swing * 0.6;
    }
    tendrils.forEach((t, i) => { t.rotation.y = Math.sin(sway * 0.5 + i) * 0.1; t.rotation.x = Math.cos(sway * 0.4 + i) * 0.06; });
    spine.forEach((v, i) => { v.position.x = Math.sin(i * 0.7 + sway * 0.3) * 0.02; });
    const pulse = 0.7 + Math.sin(sway * 2) * 0.3;
    eyeMat.color.setRGB(1, 0.23 * pulse, 0.18 * pulse);
  }
  function dispose() {
    scene.remove(group);
    for (const g of geo) g.dispose();
    skin.dispose(); wet.dispose(); bone.dispose(); eyeMat.dispose(); mouthMat.dispose();
  }
  return { group, update, dispose, get mode() { return mode; }, pos };
}
