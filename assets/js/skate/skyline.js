// The city all round the park, past the fog: a painted skyline band that follows the camera (one
// draw call, no fog, so the horizon never goes empty and black), and a handful of landmark towers
// standing in front of it, built low-poly and lit for the night:
//   Vienna   Donauturm (shaft, disc, mast), the Riesenrad (it turns), Stephansdom's spire
//   Ankara   Atakule (shaft and its round head), a big mosque with four minarets
//   Istanbul Galata Tower, and on the band the Bosphorus bridge, domes and minarets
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
  haze.addColorStop(0, 'rgba(70,40,30,0.55)'); haze.addColorStop(0.5, 'rgba(40,26,30,0.25)'); haze.addColorStop(1, 'rgba(0,0,0,0)');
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
  blocks(70, 190, 30, 90, '#0d0d12', 0.08, ['rgba(233,179,106,0.55)', 'rgba(159,180,255,0.45)']);
  // landmarks painted into the far layer
  const sil = '#0b0b10', lamp = '#ffcf7a';
  const dome = (cx, base, R, mins = 2, minH = 150) => {         // a mosque: a big dome, half domes, minarets
    x.fillStyle = sil;
    x.beginPath(); x.arc(cx, base - 40, R, Math.PI, 0); x.fill(); x.fillRect(cx - R * 1.6, base - 40, R * 3.2, 40);
    x.beginPath(); x.arc(cx - R * 1.05, base - 40, R * 0.55, Math.PI, 0); x.arc(cx + R * 1.05, base - 40, R * 0.55, Math.PI, 0); x.fill();
    x.fillRect(cx - 1.5, base - 40 - R - 16, 3, 16);
    for (let i = 0; i < mins; i++) {
      const mx = cx + (i % 2 ? 1 : -1) * (R * 1.9 + Math.floor(i / 2) * 26);
      x.fillStyle = sil; x.fillRect(mx - 3, base - minH, 6, minH);
      x.beginPath(); x.moveTo(mx - 4, base - minH); x.lineTo(mx, base - minH - 26); x.lineTo(mx + 4, base - minH); x.fill();
      x.fillRect(mx - 6, base - minH * 0.72, 12, 3);
      x.fillStyle = lamp; x.fillRect(mx - 5, base - minH * 0.72 - 2, 10, 1);
    }
    x.fillStyle = 'rgba(255,207,122,0.6)'; for (let k = -3; k <= 3; k++) x.fillRect(cx + k * R * 0.35 - 2, base - 28, 3, 5);
  };
  const bridge = (x0, x1, deckY) => {                           // the Bosphorus bridge: two towers, a sag, its lights
    x.fillStyle = sil; x.fillRect(x0, deckY, x1 - x0, 5);
    const t0 = x0 + (x1 - x0) * 0.2, t1 = x0 + (x1 - x0) * 0.8, top = deckY - 120;
    for (const tx of [t0, t1]) { x.fillRect(tx - 4, top, 3, H - top); x.fillRect(tx + 2, top, 3, H - top); x.fillRect(tx - 4, top + 20, 9, 3); }
    x.strokeStyle = 'rgba(160,170,255,0.85)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(x0, deckY - 10); x.quadraticCurveTo(x0 + (t0 - x0) / 2, deckY - 20, t0, top);
    x.quadraticCurveTo((t0 + t1) / 2, deckY + 70, t1, top); x.quadraticCurveTo(x1 - (x1 - t1) / 2, deckY - 20, x1, deckY - 10); x.stroke();
    for (let k = 0; k <= 40; k++) { x.fillStyle = k % 2 ? '#9fb4ff' : '#c58bff'; x.fillRect(x0 + (x1 - x0) * k / 40, deckY - 2, 2, 2); }
  };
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
  dome(700, H, 60, 4, 170);
  bridge(1250, 1900, H - 60);
  tall(2150, H, 34, 300);
  spire(2600, H);
  dome(3250, H, 46, 2, 140);
  tall(3700, H, 26, 240);
  // near: taller and darker, more lit windows, in front of everything painted so far
  blocks(30, 120, 50, 140, '#060608', 0.12, ['#e9b36a', '#e9b36a', '#9fb4ff', '#f1ece4']);
  return c;
}

// ---------- the landmark towers ----------
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, fog: false, ...o });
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
function mosque() {                                       // Ankara: a big dome on a block, four minarets
  const g = new THREE.Group();
  const wall = basic('#cfc6b4');
  const base = new THREE.Mesh(new THREE.BoxGeometry(22, 9, 22), wall); base.position.y = 4.5;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 3, 20), basic('#ffffff', { map: lightsTex(['#ffcf7a'], 0.6, 11) })); drum.position.y = 10.5;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(8.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), basic('#5d6a7c')); dome.position.y = 12;
  const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 3, 5), basic('#d8b25a')); fin.position.y = 21.5;
  g.add(base, drum, dome, fin);
  for (const [mx, mz] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 30, 8), wall); m.position.set(mx, 15, mz);
    const bal = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.1, 0.6, 8), basic('#ffcf7a')); bal.position.set(mx, 22, mz);
    const bal2 = bal.clone(); bal2.position.y = 27;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4, 8), basic('#5d6a7c')); cone.position.set(mx, 32, mz);
    g.add(m, bal, bal2, cone);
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
  put(mosque(), 40, 95, 1, 0.3);                          // south
  put(stephansdom(), 100, 40, 1, -0.4);                   // south-east
  const wheel = riesenrad(); put(wheel.g, 25, -112, 1, 0.2);   // north, behind the park
  towers.traverse((o) => { if (o.material) o.material.fog = false; });
  scene.add(towers);
  batchStatic(towers);                                    // one draw per material, the wheel keeps turning

  return {
    update(dt, camera) {
      band.position.set(camera.position.x, HB / 2 - 10, camera.position.z);
      wheel.spin(dt);
    },
  };
}
