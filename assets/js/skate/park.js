// The park: a walled concrete lot at night. Quarter pipes on two walls, a funbox with a rail,
// kickers, ledges and rails in the middle, graffiti from the Crash Out roster on every wall and the
// TABAK//TRAFİK shop lit up on the west side. Every rideable solid is a profile extruded across its
// width, so the game can ask the height of the park at any point (H) without a physics engine.
import * as THREE from 'three';
import * as art from './art.js?v=1';

export const A = 26;                       // arena half size (m)
const IMG = 'assets/img/';

export async function buildPark(scene, { anisotropy = 1 } = {}) {
  const FONT = '"owners-xwide", "Arial Black", sans-serif';
  await Promise.race([document.fonts.load('800 40px owners-xwide').catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  const [logo, sulga, se7en, ...tips] = await Promise.all([
    art.loadImg(IMG + 'co-logo.svg'), art.loadImg(IMG + 'sulga.png'), art.loadImg(IMG + 'se7en.svg'),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => art.loadImg(`${IMG}maskot/tip0${i}.png`)),
  ]);

  // ---------- materials (Lambert, low-res nearest textures: cheap and old-school) ----------
  const T = (c, rep) => { const t = art.tex(c, { repeat: rep }); t.anisotropy = anisotropy; return t; };
  const lam = (o) => new THREE.MeshLambertMaterial(o);
  const M = {
    ground: lam({ map: T(art.concrete({ base: [74, 71, 68], seed: 2, stains: 8, cracks: 3 }), [A / 2, A / 2]) }),
    ramp: lam({ map: T(art.concrete({ base: [112, 108, 103], seed: 5, grain: 12, cracks: 1, stains: 3 }), [1, 1]) }),
    side: lam({ map: T(art.concrete({ base: [84, 80, 76], seed: 6, joints: false, cracks: 1 }), [1, 1]) }),
    ledge: lam({ map: T(art.concrete({ base: [120, 116, 110], seed: 8, grain: 10, cracks: 0, stains: 2 }), [1, 1]) }),
    wall: lam({ map: T(art.blocks({ seed: 3 }), [1, 1]) }),
    coping: lam({ color: '#cc3300' }),
    metal: lam({ color: '#6b6865' }),
    dark: lam({ color: '#141212' }),
    post: lam({ color: '#2a2827' }),
  };
  // texture coordinates are in metres; one ramp tile is 2 m, one wall tile 4 m
  M.ramp.map.repeat.set(0.5, 0.5); M.side.map.repeat.set(0.5, 0.5); M.ledge.map.repeat.set(0.5, 0.5); M.wall.map.repeat.set(0.25, 0.25);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2 * A + 14, 2 * A + 14), M.ground);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // ---------- rideable solids ----------
  const els = [], rails = [], letters = [];
  // a profile (lz -> height) swept across width W, built as flat-shaded quads with metre UVs
  function profileMesh(o, top, side) {
    const pts = o.xs.map((lz) => [lz, o.prof(lz)]);
    const pos = [], uv = [], gTop = [], W2 = o.W / 2;
    const quad = (a, b, c, d, ua, ub, uc, ud) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {                 // riding surface
      const [z0, h0] = pts[i], [z1, h1] = pts[i + 1];
      const ds = Math.hypot(z1 - z0, h1 - h0);
      quad([-W2, h0, z0], [W2, h0, z0], [W2, h1, z1], [-W2, h1, z1], [-W2, s], [W2, s], [W2, s + ds], [-W2, s + ds]);
      s += ds;
    }
    gTop.push(pos.length / 3);
    for (const x of [-W2, W2]) {                               // the two sides
      for (let i = 0; i < pts.length - 1; i++) {
        const [z0, h0] = pts[i], [z1, h1] = pts[i + 1];
        const a = [x, 0, z0], b = [x, 0, z1], c = [x, h1, z1], d = [x, h0, z0];
        if (x < 0) quad(a, b, c, d, [z0, 0], [z1, 0], [z1, h1], [z0, h0]);
        else quad(b, a, d, c, [z1, 0], [z0, 0], [z0, h0], [z1, h1]);
      }
    }
    for (const [i, sgn] of [[0, -1], [pts.length - 1, 1]]) {   // end faces
      const [z, h] = pts[i];
      if (h < 0.01) continue;
      const a = [-W2, 0, z], b = [W2, 0, z], c = [W2, h, z], d = [-W2, h, z];
      if (sgn > 0) quad(a, b, c, d, [-W2, 0], [W2, 0], [W2, h], [-W2, h]);
      else quad(b, a, d, c, [W2, 0], [-W2, 0], [-W2, h], [W2, h]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    g.addGroup(0, gTop[0], 0);
    g.addGroup(gTop[0], pos.length / 3 - gTop[0], 1);
    const mesh = new THREE.Mesh(g, [top, side]);
    mesh.position.set(o.cx, 0, o.cz);
    mesh.rotation.y = o.a;
    scene.add(mesh);
    return mesh;
  }
  function addEl(o, top = M.ramp, side = M.side) {
    o.c = Math.cos(o.a); o.s = Math.sin(o.a);
    els.push(o);
    return profileMesh(o, top, side);
  }
  // height of the park at (x, z); also reports which solid it is (for vert launches)
  const hit = { el: null, lz: 0 };
  function H(x, z) {
    let h = 0; hit.el = null;
    for (const o of els) {
      const dx = x - o.cx, dz = z - o.cz;
      const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
      if (Math.abs(lx) <= o.W / 2 && lz >= o.z0 && lz <= o.z1) { const v = o.prof(lz); if (v > h) { h = v; hit.el = o; hit.lz = lz; } }
    }
    return h;
  }
  const coping = (mesh, W, lz, h) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, W, 6), M.coping);
    c.rotation.z = Math.PI / 2;
    c.position.set(0, h, lz);
    mesh.add(c);
  };
  const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  // quarter pipe: a circular transition up to 70 degrees, a short deck behind it; lz = 0 is the lip
  function quarter(cx, cz, a, W, Hq = 2.2, deck = 1.2) {
    const th = (70 * Math.PI) / 180, R = Hq / (1 - Math.cos(th)), run = R * Math.sin(th);
    const prof = (lz) => (lz >= 0 ? Hq : R - Math.sqrt(Math.max(0, R * R - (lz + run) ** 2)));
    const xs = [...arc(10, (t) => -run + run * t), deck];
    const m = addEl({ cx, cz, a, W, z0: -run, z1: deck, xs, prof, vert: true }, M.ramp, M.side);
    coping(m, W, 0.02, Hq);
    return { run, Hq };
  }
  const kicker = (cx, cz, a, W = 3, L = 3.2, Hk = 1.1) => {
    const prof = (lz) => Hk * Math.pow(Math.max(0, (lz + L / 2) / L), 1.7);
    coping(addEl({ cx, cz, a, W, z0: -L / 2, z1: L / 2, xs: arc(8, (t) => -L / 2 + L * t), prof }), W, L / 2 - 0.04, Hk);
  };
  const funbox = (cx, cz, a, P = 5, R = 2.6, Hf = 0.9, W = 4) => {
    const prof = (lz) => (Math.abs(lz) <= P / 2 ? Hf : Hf * (1 - (Math.abs(lz) - P / 2) / R));
    const m = addEl({ cx, cz, a, W, z0: -P / 2 - R, z1: P / 2 + R, xs: [-P / 2 - R, -P / 2, P / 2, P / 2 + R], prof });
    coping(m, W, -P / 2, Hf); coping(m, W, P / 2, Hf);
  };
  const railData = (ax, az, bx, bz, h, kind) => {
    const len = Math.hypot(bx - ax, bz - az);
    return { ax, az, ux: (bx - ax) / len, uz: (bz - az) / len, len, h, kind };
  };
  const ledge = (ax, az, bx, bz, h = 0.5, W = 0.9) => {
    const r = railData(ax, az, bx, bz, h, 'ledge');
    const m = addEl({ cx: (ax + bx) / 2, cz: (az + bz) / 2, a: Math.atan2(r.ux, r.uz), W, z0: -r.len / 2, z1: r.len / 2, xs: [-r.len / 2, r.len / 2], prof: () => h }, M.ledge, M.ledge);
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, r.len), M.coping);
      e.position.set(sx * (W / 2 - 0.03), h - 0.03, 0);
      m.add(e);
    }
    rails.push(r);
  };
  const rail = (ax, az, bx, bz, h = 0.6) => {
    const r = railData(ax, az, bx, bz, h, 'rail');
    rails.push(r);
    const g = new THREE.Group();
    g.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    g.rotation.y = Math.atan2(r.ux, r.uz);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, r.len, 6), M.coping);
    bar.rotation.x = Math.PI / 2;
    bar.position.y = h;
    g.add(bar);
    const n = Math.max(2, Math.round(r.len / 3) + 1);
    for (let i = 0; i < n; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 5), M.metal);
      post.position.set(0, h / 2, -r.len / 2 + 0.3 + ((r.len - 0.6) * i) / (n - 1));
      g.add(post);
    }
    scene.add(g);
  };

  // north: a long quarter pipe across the wall; east: a shorter one
  const qn = quarter(0, -A + 1.2, Math.PI, 40);
  quarter(A - 1.2, 3, Math.PI / 2, 22);
  funbox(0, -6, 0);
  rail(1.1, -8.4, 1.1, -3.6, 1.35);
  kicker(0, 10, Math.PI);
  kicker(-17, -10, Math.PI / 2);
  kicker(14, -14, -Math.PI / 2 - 0.5);
  ledge(7, 17, 20, 17);
  ledge(-19, -16, -7, -16);
  ledge(-21, 12, -21, 22, 0.45, 1.4);                         // the long bench by the shop
  rail(-12, 8, -12, 20);
  rail(6, 2, 16, 2);

  // ---------- walls, backdrop, the shop ----------
  const wallH = 3.6;
  const wallBox = (x0, z0, x1, z1, h = wallH, mat = M.wall) => {
    const w = Math.abs(x1 - x0) || 0.6, d = Math.abs(z1 - z0) || 0.6;
    const g = new THREE.BoxGeometry(w, h, d);
    // world-space UVs so the blocks keep their size on every face
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + (z0 + z1) / 2 : p.getX(i) + (x0 + x1) / 2;
      uv.setXY(i, ax, p.getY(i) + h / 2);
    }
    const m = new THREE.Mesh(g, mat);
    m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    scene.add(m);
    return m;
  };
  const W0 = A + 0.3;
  wallBox(-W0, -W0, W0, -W0);                    // north
  wallBox(-W0, W0, W0, W0, 1.4);                 // south (low, the camera looks over it)
  wallBox(W0, -W0, W0, W0);                      // east
  wallBox(-W0, -W0, -W0, -7.5);                  // west, either side of the shop
  wallBox(-W0, 7.5, -W0, W0);

  // dark city blocks beyond the walls with a few lit windows
  const winC = (() => {
    const [c, x] = [document.createElement('canvas'), null];
    c.width = 64; c.height = 128;
    const g = c.getContext('2d'), r = art.rng(21);
    g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, 64, 128);
    for (let y = 6; y < 128; y += 10) for (let xx = 4; xx < 64; xx += 10) {
      if (r() < 0.22) { g.fillStyle = r() < 0.7 ? '#e9b36a' : '#9fb4ff'; g.fillRect(xx, y, 5, 6); }
    }
    return c;
  })();
  const cityMat = lam({ color: '#ffffff', map: art.tex(winC, { repeat: [1, 1] }), emissive: '#ffffff', emissiveMap: art.tex(winC, { repeat: [1, 1] }), emissiveIntensity: 0.9 });
  const rc = art.rng(5);
  for (const [x, z, w, d] of [[-18, -40, 14, 8], [0, -44, 12, 10], [17, -39, 12, 8], [40, -12, 8, 16], [41, 12, 8, 14], [-42, -22, 10, 14], [-41, 24, 8, 12]]) {
    const h = 10 + rc() * 16;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cityMat);
    const g = b.geometry.attributes.uv;
    for (let i = 0; i < g.count; i++) g.setXY(i, g.getX(i) * w / 6, g.getY(i) * h / 12);
    b.position.set(x, h / 2, z);
    scene.add(b);
  }

  // TABAK//TRAFİK — a little shop in the west wall: lit sign, shop window, door
  const shop = new THREE.Group();
  shop.position.set(-W0, 0, 0);
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(6, 5.2, 15), lam({ color: '#1a1817' }));
    body.position.set(-3, 2.6, 0);
    const facade = new THREE.Mesh(new THREE.PlaneGeometry(15, 5.2), lam({ map: art.tex(art.blocks({ seed: 12, base: [58, 54, 52] }), { repeat: [3.75, 1.3] }) }));
    facade.position.set(0.02, 2.6, 0); facade.rotation.y = Math.PI / 2;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: art.tex(art.shopSign(FONT), { wrap: false, nearest: false }) }));
    sign.position.set(0.08, 4.15, 0); sign.rotation.y = Math.PI / 2;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.5), new THREE.MeshBasicMaterial({ map: art.tex(art.shopWindow([tips[6], tips[2]], FONT), { wrap: false }) }));
    win.position.set(0.06, 1.75, -2.6); win.rotation.y = Math.PI / 2;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), lam({ color: '#0c0b0b', emissive: '#3a1a0a' }));
    door.position.set(0.06, 1.3, 3.6); door.rotation.y = Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 7.3), M.post);
    frame.position.set(0.02, 1.75, -2.6);
    const awn = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 12), M.coping);
    awn.position.set(0.6, 3.15, 0); awn.rotation.z = -0.22;
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 2.2), M.ledge);
    step.position.set(0.45, 0.06, 3.6);
    shop.add(body, frame, facade, win, sign, door, awn, step);
  }
  scene.add(shop);
  const shopLight = new THREE.PointLight(0xff8a4a, 14, 16, 1.4);
  shopLight.position.set(-A + 2.2, 3.2, -1);
  scene.add(shopLight);

  // ---------- graffiti ----------
  const decal = (c, w, h, x, y, z, ry, opts = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam({ map: art.tex(c, { wrap: false }), transparent: true, alphaTest: 0.35, depthWrite: false, ...opts }));
    m.position.set(x, y, z); m.rotation.y = ry;
    m.renderOrder = 1;
    scene.add(m);
    return m;
  };
  const N = -W0 + 0.31, E = W0 - 0.31, Wst = -W0 + 0.31, S = W0 - 0.31;
  const fontMask = (t, opts) => art.fitText(t, `800 SIZEpx ${FONT}`, opts);
  // north wall, above the big quarter pipe
  decal(art.graffiti(art.fitImage(logo, 0.06), { w: 512, h: 160, fill: ['#ff5a1f', '#cc3300'], seed: 2 }), 13, 4.1, -6, 1.9 + 0.2, N, 0);
  decal(art.graffiti(art.fitImage(tips[0], 0.04), { w: 256, h: 256, keep: true, drips: 0, line: '#f1ece4', seed: 3 }), 3.2, 3.2, 3.6, 1.9, N, 0);
  decal(art.graffiti(art.fitImage(sulga, 0.05), { w: 512, h: 140, fill: ['#5a7bff', '#004fff'], line: '#f1ece4', seed: 4 }), 9, 2.5, 12.5, 2.0, N, 0);
  decal(art.graffiti(fontMask('34'), { w: 128, h: 128, fill: ['#f1ece4', '#bdb6aa'], seed: 9, drips: 4 }), 1.8, 1.8, -16, 2.2, N, 0);
  decal(art.graffiti(art.fitImage(tips[4], 0.04), { w: 256, h: 256, keep: true, drips: 0, seed: 5 }), 3, 3, -20.5, 1.9, N, 0);
  // east wall, behind the second quarter pipe and along the run
  decal(art.graffiti(art.fitImage(se7en, 0.06), { w: 512, h: 140, fill: ['#f1ece4', '#9a948a'], line: '#cc3300', seed: 6 }), 10, 2.7, E, 2.0, 3, -Math.PI / 2);
  decal(art.graffiti(fontMask('CRASH//OUT', { skew: -0.2 }), { w: 512, h: 128, fill: ['#e6ff3a', '#9cc400'], seed: 7 }), 10, 2.5, E, 1.8, -16, -Math.PI / 2);
  decal(art.graffiti(art.fitImage(tips[8], 0.04), { w: 256, h: 256, keep: true, drips: 0, seed: 8 }), 3, 3, E, 1.7, 18.5, -Math.PI / 2);
  decal(art.graffiti(art.fitImage(tips[3], 0.04), { w: 256, h: 256, keep: true, drips: 0, seed: 10 }), 2.6, 2.6, E, 1.6, 13, -Math.PI / 2);
  // west wall, either side of the shop
  decal(art.graffiti(fontMask('TABAK//TRAFİK', { skew: -0.15 }), { w: 512, h: 112, fill: ['#ff5a1f', '#a52800'], seed: 11 }), 11, 2.4, Wst, 1.9, -16.5, Math.PI / 2);
  decal(art.graffiti(art.fitImage(tips[1], 0.04), { w: 256, h: 256, keep: true, drips: 0, seed: 12 }), 3, 3, Wst, 1.8, 11, Math.PI / 2);
  decal(art.graffiti(art.fitImage(tips[5], 0.04), { w: 256, h: 256, keep: true, drips: 0, seed: 13 }), 2.8, 2.8, Wst, 1.8, 18.5, Math.PI / 2);
  decal(art.graffiti(art.fitImage(sulga, 0.05), { w: 512, h: 140, fill: ['#f1ece4', '#c9c2b6'], line: '#004fff', seed: 14 }), 6.5, 1.8, Wst, 1.6, 23, Math.PI / 2);
  // south wall (low, seen when riding back)
  decal(art.graffiti(fontMask('CRASH OUT ENT.', { skew: -0.1 }), { w: 512, h: 96, fill: ['#5a7bff', '#2340c8'], seed: 15, drips: 6 }), 8, 1.2, -6, 0.75, S, Math.PI);
  decal(art.graffiti(art.fitImage(tips[7], 0.04), { w: 256, h: 256, keep: true, drips: 0, seed: 16 }), 1.3, 1.3, 9, 0.7, S, Math.PI);
  // the funbox sides and the quarter pipe deck face carry small tags
  decal(art.graffiti(fontMask('CO'), { w: 128, h: 96, fill: ['#cc3300', '#7a1e00'], seed: 17, drips: 3 }), 1.2, 0.8, -2.01, 0.42, -6, -Math.PI / 2);
  decal(art.graffiti(fontMask('SE7EN'), { w: 256, h: 96, fill: ['#f1ece4', '#bdb6aa'], seed: 18, drips: 3 }), 1.8, 0.66, 2.01, 0.42, -6, Math.PI / 2);
  // pasted-up posters by the shop door
  decal(art.pasteUp(tips[6], { seed: 3 }), 1.3, 1.3, Wst + 0.02, 1.7, 9, Math.PI / 2, { alphaTest: 0.5 });
  decal(art.pasteUp(tips[2], { seed: 4 }), 1.1, 1.1, Wst + 0.02, 1.45, -9, Math.PI / 2, { alphaTest: 0.5 });

  // ---------- props: lamps, cones, a dumpster ----------
  const glowTex = art.tex(art.glow(), { wrap: false, nearest: false });
  const lamp = (x, z) => {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.4, 6), M.post); post.position.y = 2.7;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.2), M.post); arm.position.set(0, 5.35, 0.5);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: '#ffe2b0' })); head.position.set(0, 5.27, 1.0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc88a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
    halo.scale.setScalar(3); halo.position.set(0, 5.1, 1.0);
    g.add(post, arm, head, halo);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z);
    scene.add(g);
  };
  lamp(-A + 0.9, -A + 0.9); lamp(A - 0.9, -A + 0.9); lamp(A - 0.9, A - 0.9); lamp(-A + 0.9, A - 0.9);
  const coneMat = lam({ color: '#ff5a1f' }), stripe = lam({ color: '#f1ece4' });
  for (const [x, z] of [[-23.6, -9.2], [-23.0, 9.4], [-22.4, 9.9], [22.5, 22.5]]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 6), coneMat); c.position.set(x, 0.32, z);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.15, 0.1, 6), stripe); s.position.set(x, 0.36, z);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.46), M.dark); b.position.set(x, 0.02, z);
    scene.add(c, s, b);
  }
  const dumpster = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 2.6), lam({ color: '#1f3a2c' }));
  dumpster.position.set(A - 1.2, 0.65, 21.5);
  scene.add(dumpster);
  decal(art.graffiti(fontMask('CO'), { w: 128, h: 96, fill: ['#f1ece4', '#bdb6aa'], seed: 19, drips: 2 }), 1.1, 0.8, A - 1.96, 0.8, 21.5, -Math.PI / 2);

  // ---------- the C-R-A-S-H letters ----------
  const LETTER_SPOTS = [['C', 1.1, 2.75, -6], ['R', 9, 4.2, -A + 1.5], ['A', 0, 2.6, 5.2], ['S', A - 1.5, 4.0, -1], ['H', 13.5, 1.6, 17]];
  for (const [ch, x, y, z] of LETTER_SPOTS) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.tex(art.letter(ch, FONT), { wrap: false }), transparent: true, alphaTest: 0.3 }));
    s.scale.setScalar(1.1);
    s.position.set(x, y, z);
    scene.add(s);
    letters.push({ ch, s, x, y, z, got: false });
  }

  // a blob shadow material, shared
  const blobMat = new THREE.MeshBasicMaterial({ map: art.tex(art.blob(), { wrap: false, nearest: false }), transparent: true, depthWrite: false });

  return { H, hit, els, rails, letters, blobMat, shopLight, qn, faceTex: art.tex(art.bombFace(), { wrap: true }) };
}
