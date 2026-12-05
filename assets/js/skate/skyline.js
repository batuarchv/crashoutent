// The city all round the park, past the fog: a painted skyline band that follows the camera (one
// draw call, no fog, so the horizon never goes empty and black), and a handful of landmark towers
// standing in front of it, built low-poly and lit for the night:
//   Vienna   Donauturm (shaft, disc, mast), the Riesenrad (it turns), Stephansdom's spire
//   Vienna   Karlskirche on Karlsplatz (the green dome, the portico, the two columns)
//   Ankara   Atakule (shaft and its round head)
//   Istanbul Galata Tower, the 15 Temmuz Şehitler Köprüsü over a strip of the Bosphorus
// and in front of them, between the park walls and the landmarks, blocks of lit city buildings so the
// towers rise out of a city instead of standing alone on empty ground
import * as THREE from 'three';
import { batchStatic } from './batch.js?v=1';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- the painted band ----------
function bandCanvas() {
  const W = 4096, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const r = rng(808);
  // a low haze of city light along the horizon
  const haze = x.createLinearGradient(0, H, 0, H * 0.35);
  haze.addColorStop(0, 'rgba(110,60,40,0.7)'); haze.addColorStop(0.5, 'rgba(60,34,40,0.35)'); haze.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = haze; x.fillRect(0, 0, W, H);
  const windows = (bx, top, w, lit, cols) => {
    for (let y = top + 6; y < H - 4; y += 9) for (let xx = bx + 3; xx < bx + w - 4; xx += 7) {
      if (r() < lit) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.fillRect(xx, y, 3, 4); }
    }
  };
  const blocks = (minH, maxH, minW, maxW, fill, lit, cols) => {
    for (let bx = -20; bx < W; ) {
      const w = minW + r() * (maxW - minW), h = minH + r() * (maxH - minH), top = H - h;
      x.fillStyle = fill; x.fillRect(bx, top, w, h);
      if (r() < 0.3) { x.fillRect(bx + w * 0.3, top - 14, w * 0.4, 14); }            // a plant room on the roof
      if (r() < 0.15) { x.fillRect(bx + w / 2 - 1, top - 40, 2, 40); x.fillStyle = '#ff2a1a'; x.fillRect(bx + w / 2 - 2, top - 42, 4, 4); }
      windows(bx, top, w, lit, cols);
      bx += w + (r() < 0.2 ? 6 + r() * 30 : 0);
    }
  };
  // far: low, dim, close together
  blocks(150, 320, 30, 90, '#14141c', 0.16, ['rgba(233,179,106,0.7)', 'rgba(159,180,255,0.6)']);
  // landmarks painted into the far layer
  const sil = '#101016', lamp = '#ffcf7a';
  const spire = (cx, base) => {                                 // Stephansdom: the nave roof and the tall spire
    x.fillStyle = sil;
    x.beginPath(); x.moveTo(cx - 90, base); x.lineTo(cx - 90, base - 70); x.lineTo(cx - 30, base - 120); x.lineTo(cx + 60, base - 120); x.lineTo(cx + 90, base - 70); x.lineTo(cx + 90, base); x.fill();
    x.beginPath(); x.moveTo(cx - 22, base - 60); x.lineTo(cx - 14, base - 230); x.lineTo(cx - 3, base - 330); x.lineTo(cx + 8, base - 230); x.lineTo(cx + 16, base - 60); x.fill();
    x.fillStyle = 'rgba(255,214,150,0.5)'; for (let y = base - 220; y < base - 70; y += 22) x.fillRect(cx - 6, y, 6, 8);
  };
  const tall = (cx, base, w, h) => {                            // a glassy tower with a lit crown
    x.fillStyle = '#0f1018'; x.beginPath(); x.moveTo(cx - w / 2, base); x.lineTo(cx - w / 2, base - h); x.lineTo(cx + w / 2, base - h - 30); x.lineTo(cx + w / 2, base); x.fill();
    x.fillStyle = 'rgba(159,180,255,0.35)'; for (let y = base - h + 10; y < base; y += 6) x.fillRect(cx - w / 2 + 3, y, w - 6, 1);
    x.fillStyle = '#ff2a1a'; x.fillRect(cx + w / 2 - 3, base - h - 34, 4, 4);
  };
  tall(700, H, 30, 260);
  tall(1500, H, 40, 330);
  tall(2150, H, 34, 300);
  spire(2600, H);
  tall(3250, H, 28, 280);
  tall(3700, H, 26, 240);
  // near: taller and darker, more lit windows, in front of everything painted so far
  blocks(110, 250, 50, 140, '#0b0b10', 0.22, ['#e9b36a', '#e9b36a', '#9fb4ff', '#f1ece4']);
  return c;
}

// ---------- the landmark towers ----------
// one material per plain colour, shared, so the batching can merge every part of that colour
const plain = new Map();
const basic = (color, o) => {
  if (o) return new THREE.MeshBasicMaterial({ color, fog: false, ...o });
  if (!plain.has(color)) plain.set(color, new THREE.MeshBasicMaterial({ color, fog: false }));
  return plain.get(color);
};
function lightsTex(cols = ['#ffcf7a', '#ffcf7a', '#9fb4ff'], lit = 0.35, seed = 3) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d'), r = rng(seed);
  x.fillStyle = '#121117'; x.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 8) for (let xx = 3; xx < 64; xx += 8) if (r() < lit) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.fillRect(xx, y, 4, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter;
  return t;
}

function donauturm() {                                    // Vienna: a thin shaft, a two-tier disc, a mast
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 44, 10), basic('#1e1d24'));
  shaft.position.y = 22;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 3.4, 2.4, 16), basic('#ffffff', { map: lightsTex(['#ffe2a8', '#ffe2a8'], 0.85, 4) }));
  disc.position.y = 45;
  const disc2 = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.2, 1.2, 16), basic('#2a2830')); disc2.position.y = 47;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.5, 14, 6), basic('#3a3842')); mast.position.y = 54.6;
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.6, 6, 4), basic('#ff2a1a')); red.position.y = 61.8;
  g.add(shaft, disc, disc2, mast, red);
  return g;
}
function atakule() {                                      // Ankara: a shaft and its round, lit head
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 34, 12), basic('#d9cbb2'));
  shaft.position.y = 17;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 1.6, 3, 16), basic('#bfb19a')); neck.position.y = 35.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), basic('#ffffff', { map: lightsTex(['#ffcf7a', '#ffffff'], 0.7, 7) }));
  head.position.y = 37.2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 1.4, 12), basic('#2a2830')); cap.position.y = 41.6;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 5, 6), basic('#3a3842')); mast.position.y = 44.8;
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 4), basic('#ff2a1a')); red.position.y = 47.4;
  g.add(shaft, neck, head, cap, mast, red);
  return g;
}
function galata() {                                       // Istanbul: a round stone tower, a lit gallery, a cone roof
  const g = new THREE.Group();
  const stone = basic('#b89a72');
  const body = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 26, 16), stone); body.position.y = 13;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 2.6, 16), basic('#ffffff', { map: lightsTex(['#ffd27a'], 0.9, 9) })); band.position.y = 27.3;
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.0, 0.4, 16), basic('#6a5a48')); gal.position.y = 26;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.7, 9, 16), basic('#3a3f52')); roof.position.y = 33.1;
  const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 2, 5), basic('#d8b25a')); fin.position.y = 38.6;
  g.add(body, band, gal, roof, fin);
  return g;
}
function karlskirche() {                                  // Vienna: Karlskirche, the green oval dome, the portico, the two columns
  const g = new THREE.Group();
  const stone = basic('#cdbf9c'), stoneD = basic('#a89a7a'), copper = basic('#5f9a84'), gold = basic('#e2b85a');
  const nave = new THREE.Mesh(new THREE.BoxGeometry(20, 14, 16), stoneD); nave.position.set(0, 7, -6);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.8, 6, 20), basic('#ffffff', { map: lightsTex(['#ffd9a0'], 0.5, 21) })); drum.position.y = 17;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(8.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), copper); dome.scale.set(1, 1.45, 0.85); dome.position.y = 20;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 4, 8), stone); lantern.position.y = 34;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3, 8), copper); cap.position.y = 37.5;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.2, 0.25), gold); cross.position.y = 40;
  const front = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 4), stone); front.position.set(0, 6, 4);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 13, 3), stone); ped.rotation.set(0, 0, Math.PI / 2); ped.scale.set(1, 1, 0.55); ped.position.set(0, 13.6, 6.2);
  g.add(nave, drum, dome, lantern, cap, cross, front, ped);
  for (let i = 0; i < 6; i++) {                           // the portico's columns
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 11, 8), stone); c.position.set(-5 + i * 2, 5.5, 6.6); g.add(c);
  }
  for (const sx of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 26, 12), stone); col.position.set(sx * 11, 13, 5);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3, 4.6), stoneD); base.position.set(sx * 11, 1.5, 5);
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 4.2), stoneD); top.position.set(sx * 11, 26.7, 5);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.3, 2.4, 8), copper); crown.position.set(sx * 11, 28.6, 5);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), gold); ball.position.set(sx * 11, 30.4, 5);
    g.add(col, base, top, crown, ball);
    for (let k = 0; k < 7; k++) {                         // the relief winding up the column, read as lit bands
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.14, 4, 16), basic('#f0dcae')); ring.rotation.set(Math.PI / 2 + 0.22, 0, 0); ring.position.set(sx * 11, 4 + k * 3.2, 5); g.add(ring);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6, 15, 7), stone); wing.position.set(sx * 19, 7.5, 1);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5, 4), copper); roof.rotation.y = Math.PI / 4; roof.position.set(sx * 19, 17.5, 1);
    g.add(wing, roof);
  }
  const pool = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 14), basic('#0d1a26')); pool.position.set(0, 0.15, 19);   // the pond on Karlsplatz
  g.add(pool);
  return g;
}
function bridge() {                                       // Istanbul: 15 Temmuz Şehitler Köprüsü, a suspension bridge in changing light
  const g = new THREE.Group();
  const steel = basic('#2c2e38'), deckY = 14, half = 70, tw = 34, top = 40;
  const water = new THREE.Mesh(new THREE.BoxGeometry(64, 0.2, 120), basic('#0a121c')); water.position.y = 0.1; g.add(water);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 1.2, 7), steel); deck.position.y = deckY; g.add(deck);
  for (const tx of [-tw, tw]) {
    for (const z of [-3.2, 3.2]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, top, 1.6), steel); leg.position.set(tx, top / 2, z); g.add(leg); }
    for (const y of [deckY - 1, 26, top - 1]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 8), steel); beam.position.set(tx, y, 0); g.add(beam); }
  }
  // the cables: anchors at the ends, over the tower tops, sagging to just above the deck mid-span
  const cy = (x) => { const ax = Math.abs(x); return ax <= tw ? deckY + 2 + (top - deckY - 2) * (x / tw) ** 2 : top - (top - deckY) * ((ax - tw) / (half - tw)); };
  const lights = new THREE.Group(); lights.userData.dynamic = true;
  const lit = new THREE.MeshBasicMaterial({ color: '#7f6bff', fog: false });
  for (const z of [-3.4, 3.4]) {
    const pts = []; for (let x = -half; x <= half; x += 2) pts.push(new THREE.Vector3(x, cy(x), z));
    lights.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, 0.22, 4), lit));
    for (let x = -tw + 4; x < tw; x += 4) { const h = cy(x) - deckY; const hg = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), steel); hg.position.set(x, deckY + h / 2, z); g.add(hg); }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.25, 0.1), lit); strip.position.set(0, deckY - 0.5, z * 1.06); lights.add(strip);
  }
  g.add(lights);
  let t = 0;
  const glow = (dt) => { t += dt; lit.color.setHSL((0.72 + 0.12 * Math.sin(t * 0.25) + 1) % 1, 0.85, 0.62); };
  return { g, glow };
}
// the city in front of the landmarks: lit blocks between the park walls and the towers
function city(avoid) {
  const g = new THREE.Group(), r = rng(4242);
  const mats = [lightsTex(['#ffcf7a', '#ffcf7a', '#9fb4ff'], 0.3, 31), lightsTex(['#e9b36a', '#f1ece4'], 0.22, 32), lightsTex(['#9fb4ff', '#ffcf7a'], 0.38, 33)]
    .map((t) => new THREE.MeshBasicMaterial({ map: t, fog: false }));
  const roofM = new THREE.MeshBasicMaterial({ color: '#0d0d12', fog: false });
  const C = [17, -18];
  let n = 0;
  for (let i = 0; i < 2000 && n < 300; i++) {
    const a = r() * Math.PI * 2, rad = 64 + r() * 62;
    const x = C[0] + Math.cos(a) * rad, z = C[1] + Math.sin(a) * rad;
    if (x > -36 && x < 70 && z > -72 && z < 36) continue;               // the park, the yard, the metro and the bowl
    let near = Infinity, clear = false;
    for (const [lx, lz, cr] of avoid) { const d = Math.hypot(x - lx, z - lz); near = Math.min(near, d - cr); if (d < cr) clear = true; }
    if (clear) continue;
    const w = 6 + r() * 8, d = 6 + r() * 8;
    // low near the park and taller further out, so the rows step up towards the horizon
    let h = Math.max(4, (rad - 58) * (0.16 + r() * 0.14)) + r() * 3;
    if (near < 16) h = Math.min(h, 5 + r() * 5);                          // low round a landmark's foot, so it stands clear
    for (const [lx, lz] of avoid) {                                       // never in the line of sight from the park to a landmark
      const la = Math.atan2(lz - C[1], lx - C[0]), lr = Math.hypot(lx - C[0], lz - C[1]);
      const da = Math.abs(Math.atan2(Math.sin(a - la), Math.cos(a - la)));
      if (da < 0.16 && rad < lr) h = Math.min(h, 4 + r() * 3);
    }
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const j = f * 4 + k, u = uv.getX(j), v = uv.getY(j);
      if (f === 2 || f === 3) uv.setXY(j, 0.02, 0.995);                    // roofs: the dark band above the windows
      else uv.setXY(j, u * (f < 2 ? d : w) / 20, v * h / 40);
    }
    const m = new THREE.Mesh(geo, mats[Math.floor(r() * mats.length)]);
    m.position.set(x, h / 2, z); m.rotation.y = -a;
    g.add(m);
    if (r() < 0.35) { const pr = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 2.5, d * 0.4), roofM); pr.position.set(x, h + 1.25, z); pr.rotation.y = -a; g.add(pr); }
    n++;
  }
  return g;
}
function stephansdom() {                                  // Vienna: a steep tiled roof and the south spire
  const g = new THREE.Group();
  const stone = basic('#8f8676');
  const nave = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 26), stone); nave.position.y = 5;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 7.2, 10, 4, 1, false, Math.PI / 4).scale(1, 1, 2.6), basic('#3c4a3a')); roof.position.y = 15;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5, 22, 5), stone); tower.position.set(0, 11, 15);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 30, 8), stone); spire.position.set(0, 37, 15);
  const lights = new THREE.Mesh(new THREE.BoxGeometry(5.1, 18, 5.1), basic('#ffffff', { map: lightsTex(['#ffd6a0'], 0.25, 13), transparent: true, opacity: 0.5 })); lights.position.set(0, 11, 15);
  g.add(nave, roof, tower, spire, lights);
  return g;
}
function riesenrad() {                                    // Vienna: the old Ferris wheel, slowly turning, red cabins
  const g = new THREE.Group();
  const steel = basic('#3a3842');
  const R = 15, hub = 18;
  for (const sx of [-1.6, 1.6]) {                         // A-frame legs
    for (const lx of [-8, 8]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, Math.hypot(lx, hub), 5), steel);
      leg.position.set(lx / 2, hub / 2, sx); leg.rotation.z = Math.atan2(lx, hub); g.add(leg);
    }
  }
  const wheel = new THREE.Group(); wheel.position.y = hub; wheel.userData.dynamic = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.25, 4, 48), basic('#ffcf7a'));
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, 0.15, 4, 48), steel);
  wheel.add(rim, rim2);
  const cabins = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.12, R, 0.12), steel); sp.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 1.2), basic('#c8191d')); cab.position.set(Math.cos(a) * R, Math.sin(a) * R - 0.9, 0);
    wheel.add(cab); cabins.push(cab);
  }
  g.add(wheel);
  const spin = (dt) => { wheel.rotation.z += dt * 0.05; for (const c of cabins) c.rotation.z = -wheel.rotation.z; };
  return { g, spin };
}

export function buildSkyline(scene) {
  // the band: a tall open cylinder round the camera, pinned to its x/z so it never gets closer
  const tex = new THREE.CanvasTexture(bandCanvas());
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 1;
  const RB = 128, HB = 64;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(RB, RB, HB, 48, 1, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  band.renderOrder = -10; band.frustumCulled = false;
  scene.add(band);

  // the landmarks, out past the walls on every side (the level sits round x 17, z -10)
  const towers = new THREE.Group();
  const put = (o, x, z, s = 1, ry = 0) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = ry; towers.add(o); };
  put(donauturm(), -70, -95, 1);                          // north-west, over the park
  put(galata(), 95, -40, 1.1);                            // east, past the yard
  put(atakule(), -85, 45, 1);                             // south-west
  const br = bridge(); put(br.g, 40, 104, 1, 0);          // south: the bridge over its strip of water
  put(karlskirche(), -94, -20, 1.25, Math.PI / 2);         // west: Karlskirche, facing the park
  put(stephansdom(), 100, 40, 1, -0.4);                   // south-east
  const wheel = riesenrad(); put(wheel.g, 25, -112, 1, 0.2);   // north, behind the park
  // clear ground round every landmark [x, z, radius]; the bridge keeps its water and both ends free
  towers.add(city([[-70, -95, 9], [95, -40, 10], [-85, 45, 9], [100, 40, 18], [25, -112, 20], [-94, -20, 34], [40, 104, 36], [-30, 104, 10], [110, 104, 10]]));
  towers.traverse((o) => { if (o.material) o.material.fog = false; });
  scene.add(towers);
  batchStatic(towers);                                    // one draw per material, the wheel keeps turning

  return {
    update(dt, camera) {
      band.position.set(camera.position.x, HB / 2 - 2, camera.position.z);
      wheel.spin(dt);
      br.glow(dt);
    },
  };
}
