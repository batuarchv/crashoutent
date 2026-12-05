// Rain now and then: streaks falling round the camera, the street going dark and wet, wheels sliding
// a little more. wet runs 0..1 so the game can ease into it and back out.
import * as THREE from 'three';

export function buildRain(scene) {
  const N = 1400, BOX = 36, TOP = 18;
  const pos = new Float32Array(N * 6);
  const seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { seed[i * 3] = (Math.random() - 0.5) * BOX; seed[i * 3 + 1] = Math.random() * TOP; seed[i * 3 + 2] = (Math.random() - 0.5) * BOX; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#9fb0c8', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const lines = new THREE.LineSegments(g, mat);
  lines.frustumCulled = false; lines.visible = false;
  scene.add(lines);

  let wet = 0, raining = false, timer = 100 + Math.random() * 60;   // the first shower after a couple of minutes
  const FALL = 22, SLANT = 2.5;
  let open = 1;                                     // 0 under a roof: the metro, the sewer, under the deck
  function update(dt, camera, covered = false) {
    timer -= dt;
    if (timer <= 0) { raining = !raining; timer = raining ? 50 + Math.random() * 30 : 150 + Math.random() * 110; }
    wet += ((raining ? 1 : 0) - wet) * Math.min(1, dt * 0.35);
    open += ((covered ? 0 : 1) - open) * Math.min(1, dt * 6);
    lines.visible = wet > 0.02 && open > 0.02;
    if (!lines.visible) return;
    mat.opacity = 0.4 * wet * open;
    const cx = camera.position.x, cy = camera.position.y - 4, cz = camera.position.z;
    const shown = Math.floor(N * Math.min(1, wet * 1.2));
    for (let i = 0; i < N; i++) {
      let y = seed[i * 3 + 1] - FALL * dt;
      if (y < 0) y += TOP;
      seed[i * 3 + 1] = y;
      const o = i * 6;
      if (i >= shown) { pos.fill(0, o, o + 6); pos[o + 1] = pos[o + 4] = -999; continue; }
      // wrap the drops round the camera so the box follows it
      const x = cx + ((((seed[i * 3] - cx) % BOX) + BOX * 1.5) % BOX) - BOX / 2;
      const z = cz + ((((seed[i * 3 + 2] - cz) % BOX) + BOX * 1.5) % BOX) - BOX / 2;
      pos[o] = x; pos[o + 1] = cy + y; pos[o + 2] = z;
      pos[o + 3] = x + SLANT * 0.03; pos[o + 4] = cy + y + 0.55; pos[o + 5] = z;
    }
    g.attributes.position.needsUpdate = true;
  }
  return {
    update,
    get wet() { return wet; },
    get raining() { return raining; },
    force(v) { raining = v; timer = v ? 60 : 200; },
  };
}
