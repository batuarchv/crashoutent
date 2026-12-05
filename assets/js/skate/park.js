// The park: a walled concrete lot at night. Quarter pipes on two walls, a funbox with a rail,
// kickers, ledges and rails in the middle, graffiti from the Crash Out roster on every wall and the
// TABAK//TRAFİK shop lit up on the west side. Every rideable solid is a profile extruded across its
// width, so the game can ask the height of the park at any point (H) without a physics engine.
import * as THREE from 'three';
import * as art from './art.js?v=2';
import { buildShopfront } from './shopfront.js?v=3';
import { buildWorld } from './world.js?v=5';

export const A = 26;                       // arena half size (m)
const IMG = 'assets/img/';

export async function buildPark(scene, { anisotropy = 1 } = {}) {
  const FONT = '"owners-xwide", "Arial Black", sans-serif';
  await Promise.race([document.fonts.load('800 40px owners-xwide').catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  const [cover, ttSign, logo, sulga, se7en, ...tips] = await Promise.all([
    art.loadImg(IMG + 'shop/crashout-cover.jpg'), art.loadImg(IMG + 'tabak-trafik-sign.png'), art.loadImg(IMG + 'co-logo.svg'), art.loadImg(IMG + 'sulga.png'), art.loadImg(IMG + 'se7en.svg'),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => art.loadImg(`${IMG}maskot/tip0${i}.png`)),
  ]);

  // ---------- materials (Lambert, low-res nearest textures: cheap and old-school) ----------
  const T = (c, rep) => { const t = art.tex(c, { repeat: rep }); t.anisotropy = anisotropy; return t; };
  const lam = (o) => new THREE.MeshLambertMaterial(o);
  const M = {
    ground: lam({ map: T(art.concrete({ base: [74, 71, 68], seed: 2, stains: 8, cracks: 3 }), [A / 2, A / 2]) }),
    ramp: lam({ map: T(art.rampSurface(5), [1, 1]) }),
    side: lam({ map: T(art.rampSide(6), [1, 1]) }),
    ledge: lam({ map: T(art.concrete({ base: [120, 116, 110], seed: 8, grain: 10, cracks: 0, stains: 2 }), [1, 1]) }),
    wall: lam({ map: T(art.blocks({ seed: 3 }), [1, 1]) }),
    coping: lam({ color: '#cc3300' }),
    metal: lam({ color: '#6b6865' }),
    dark: lam({ color: '#141212' }),
    post: lam({ color: '#2a2827' }),
  };
  // texture coordinates are in metres; one ramp tile is 2 m, one wall tile 4 m
  M.ramp.map.repeat.set(0.5, 0.5); M.side.map.repeat.set(0.5, 1); M.ledge.map.repeat.set(0.5, 0.5); M.wall.map.repeat.set(0.25, 0.25);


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
      quad([-W2, h0, z0], [-W2, h1, z1], [W2, h1, z1], [W2, h0, z0], [-W2, s], [-W2, s + ds], [W2, s + ds], [W2, s]);   // wound to face up
      s += ds;
    }
    gTop.push(pos.length / 3);
    const B = o.bot || 0;
    for (const x of [-W2, W2]) {                               // the two sides
      for (let i = 0; i < pts.length - 1; i++) {
        const [z0, h0] = pts[i], [z1, h1] = pts[i + 1];
        const a = [x, B, z0], b = [x, B, z1], c = [x, h1, z1], d = [x, h0, z0];
        if (x < 0) quad(a, b, c, d, [z0, 0], [z1, 0], [z1, h1], [z0, h0]);
        else quad(b, a, d, c, [z1, 0], [z0, 0], [z0, h0], [z1, h1]);
      }
    }
    for (const [i, sgn] of [[0, -1], [pts.length - 1, 1]]) {   // end faces
      const [z, h] = pts[i];
      if (h - B < 0.01) continue;
      const a = [-W2, B, z], b = [W2, B, z], c = [W2, h, z], d = [-W2, h, z];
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
    addSolid(o);
    return profileMesh(o, top, side);
  }
  // a solid with no mesh of its own (walls, slabs drawn some other way)
  function addSolid(o) {
    o.c = Math.cos(o.a || 0); o.s = Math.sin(o.a || 0); o.bot = o.bot || 0;
    els.push(o);
    return o;
  }
  // an axis-aligned block from bot to top, as a solid
  const block = (x0, z0, x1, z1, bot, top) => addSolid({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, a: 0, W: Math.abs(x1 - x0), z0: -Math.abs(z1 - z0) / 2, z1: Math.abs(z1 - z0) / 2, prof: () => top, bot, flat: top });

  // ---------- the park in layers ----------
  // The street is a slab (top 0, underside -0.5) everywhere except in the holes cut for the way down.
  // Solids stack: H(x, z, y) is the highest surface you can stand on from height y (a step of STEP
  // at most), blocked() says a solid is in the way of the body, ceil() is the underside above you.
  const STEP = 0.45, BODY = 1.5, SLAB = -0.5;
  const holes = [];
  const inHole = (x, z) => holes.some((h) => x > h[0] && x < h[2] && z > h[1] && z < h[3]);
  const hit = { el: null, lz: 0 };
  const local = (o, x, z) => {
    const dx = x - o.cx, dz = z - o.cz;
    const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
    return Math.abs(lx) <= o.W / 2 && lz >= o.z0 && lz <= o.z1 ? lz : null;
  };
  function H(x, z, y = 1e9) {
    let h = -60; hit.el = null;
    if (y + STEP >= 0 && !inHole(x, z)) h = 0;
    for (const o of els) {
      const lz = local(o, x, z);
      if (lz === null) continue;
      const v = o.prof(lz);
      if (v <= y + STEP && v > h) { h = v; hit.el = o; hit.lz = lz; }
    }
    return h;
  }
  function blocked(x, z, y) {
    if (y < -STEP && y + BODY > SLAB && !inHole(x, z)) return true;          // head into the street from below
    for (const o of els) {
      if (o.bot >= y + BODY) continue;
      const lz = local(o, x, z);
      if (lz !== null && o.prof(lz) > y + STEP) return true;
    }
    return false;
  }
  function ceil(x, z, y) {
    let c = 1e9;
    if (y < SLAB && !inHole(x, z)) c = SLAB;
    for (const o of els) {
      if (o.bot < y + 0.3 || o.bot >= c) continue;
      if (local(o, x, z) !== null) c = o.bot;
    }
    return c;
  }
  // is a point inside anything (for the camera)
  function inside(x, y, z) {
    if (y < 0 && y > SLAB && !inHole(x, z)) return true;
    for (const o of els) {
      if (y <= o.bot) continue;
      const lz = local(o, x, z);
      if (lz !== null && y < o.prof(lz)) return true;
    }
    return false;
  }
  const coping = (mesh, W, lz, h) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, W, 6), M.coping);
    c.rotation.z = Math.PI / 2;
    c.position.set(0, h, lz);
    mesh.add(c);
  };
  const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  // quarter pipe: a circular transition up to 70 degrees, a short deck behind it; lz = 0 is the lip
  function quarter(cx, cz, a, W, Hq = 2.2, deck = 1.2, base = 0) {
    const th = (70 * Math.PI) / 180, R = Hq / (1 - Math.cos(th)), run = R * Math.sin(th);
    const prof = (lz) => base + (lz >= 0 ? Hq : R - Math.sqrt(Math.max(0, R * R - (lz + run) ** 2)));
    const xs = [...arc(10, (t) => -run + run * t), deck];
    const m = addEl({ cx, cz, a, W, z0: -run, z1: deck, xs, prof, vert: true, bot: base }, M.ramp, M.side);
    coping(m, W, 0.02, base + Hq);
    return { run, Hq };
  }
  const kicker = (cx, cz, a, W = 3, L = 3.2, Hk = 1.1, base = 0) => {
    const prof = (lz) => base + Hk * Math.pow(Math.max(0, (lz + L / 2) / L), 1.7);
    coping(addEl({ cx, cz, a, W, z0: -L / 2, z1: L / 2, xs: arc(8, (t) => -L / 2 + L * t), prof, bot: base }), W, L / 2 - 0.04, base + Hk);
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
  const ledge = (ax, az, bx, bz, h = 0.5, W = 0.9, base = 0) => {
    const r = railData(ax, az, bx, bz, h, 'ledge');
    const m = addEl({ cx: (ax + bx) / 2, cz: (az + bz) / 2, a: Math.atan2(r.ux, r.uz), W, z0: -r.len / 2, z1: r.len / 2, xs: [-r.len / 2, r.len / 2], prof: () => h, bot: base }, M.ledge, M.ledge);
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, r.len), M.coping);
      e.position.set(sx * (W / 2 - 0.03), h - 0.03, 0);
      m.add(e);
    }
    rails.push(r);
  };
  const rail = (ax, az, bx, bz, h = 0.6, base = 0) => {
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
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h - base, 5), M.metal);
      post.position.set(0, base + (h - base) / 2, -r.len / 2 + 0.3 + ((r.len - 0.6) * i) / (n - 1));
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
  const wallBox = (x0, z0, x1, z1, h = wallH, mat = M.wall, y0 = 0) => {
    const w = Math.abs(x1 - x0) || 0.6, d = Math.abs(z1 - z0) || 0.6;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    block(mx - w / 2, mz - d / 2, mx + w / 2, mz + d / 2, y0, y0 + h);
    const g = new THREE.BoxGeometry(w, h, d);
    // world-space UVs so the blocks keep their size on every face
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + (z0 + z1) / 2 : p.getX(i) + (x0 + x1) / 2;
      uv.setXY(i, ax, p.getY(i) + h / 2 + y0);
    }
    const m = new THREE.Mesh(g, mat);
    m.position.set((x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2);
    scene.add(m);
    return m;
  };
  const W0 = A + 0.3;
  wallBox(-W0, -W0, 21, -W0, 5.2);               // north, tall behind the quarter pipe, a gate to the park at x 21..24.5
  wallBox(24.5, -W0, W0, -W0, 5.2);
  wallBox(21, -W0, 24.5, -W0, 2.6, M.wall, 2.6);  // over the gate
  wallBox(-W0, W0, W0, W0, 1.4);                 // south (low, the camera looks over it)
  wallBox(W0, -W0, W0, -24, 5.2);                // east, with a gap through to the east yard
  wallBox(W0, -10.5, W0, W0, 5.2);
  wallBox(W0, -24, W0, -10.5, 2.2, M.wall, 3.0); // lintel over the gap, under the upper deck
  wallBox(-W0, -W0, -W0, -7.5);                  // west, either side of the shop
  wallBox(-W0, 7.5, -W0, W0);
  block(-W0 - 6.2, -7.5, -W0 + 0.22, 7.5, 0, 6.4);      // the shop and its chain-link front
  // the outer walls keep going up as invisible solids, so nothing flies out of the park
  const fence = (x0, z0, x1, z1) => block(Math.min(x0, x1) - 0.3, Math.min(z0, z1) - 0.3, Math.max(x0, x1) + 0.3, Math.max(z0, z1) + 0.3, 0, 30);
  fence(-W0, -W0, 21, -W0); fence(24.5, -W0, 60.3, -W0); fence(-W0, W0, W0, W0); fence(-W0, -W0, -W0, W0);
  fence(W0, -10.5, W0, W0); fence(W0, -W0, W0, -24);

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
  const rc = art.rng(5), city = [];
  for (const [x, z, w, d] of [[-18, -78, 14, 8], [4, -82, 12, 10], [26, -77, 12, 8], [50, -80, 14, 8], [-40, -50, 8, 14], [70, -8, 8, 16], [69, 14, 8, 14], [40, 30, 16, 8], [14, 40, 12, 8], [-41, 24, 8, 12]]) {
    const h = 8 + rc() * 8;                                  // low enough that the landmarks behind stay in view
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cityMat);
    const g = b.geometry.attributes.uv;
    for (let i = 0; i < g.count; i++) g.setXY(i, g.getX(i) * w / 6, g.getY(i) * h / 12);
    b.position.set(x, h / 2, z);
    scene.add(b);
    city.push({ x, z, w, d, h });
  }

  // TABAK//TRAFİK — the record shop in the west wall (see shopfront.js)
  const front = buildShopfront({ W0, M, lam, imgs: { cover, ttSign, logo, sulga, se7en, tips } });
  scene.add(front.shop, ...front.lights);
  const shopLight = front.lights[1];

  // ---------- graffiti: every wall gets one layered paint skin, like a real spot ----------
  // buffed patches, pieces from the roster and the logo, throw-ups, hand-style tags over everything,
  // sticker clusters and tape, drips and overspray. Drawn once into a low-res canvas per wall.
  const PPM = 36;                                            // canvas pixels per metre
  const mascots = tips.filter(Boolean);
  const piecePalette = [['#ff5a1f', '#cc3300'], ['#5a7bff', '#004fff'], ['#f1ece4', '#bdb6aa'], ['#e2ff4a', '#9cc400'], ['#0c0b0b', '#2b2727']];
  const tagInk = ['#0c0b0b', '#0c0b0b', '#0c0b0b', '#f1ece4', '#cc3300', '#004fff'];
  const words = ['CRASH', 'OUT', 'CO', '34', 'SE7EN', 'SULGA', 'TT', 'BOMB', 'C//O'];
  const stickerTexts = ['CRASH//OUT', 'SE7EN OF 34', 'SULGA', 'TABAK TRAFİK', 'CO ENT.', '2026', 'NIGHT @WU', 'BOMB'];
  const stickerBg = [['#f1ece4', '#0c0b0b'], ['#cc3300', '#f1ece4'], ['#004fff', '#f1ece4'], ['#0c0b0b', '#f1ece4'], ['#e2ff4a', '#0c0b0b']];
  function paintWall(lenM, hM, seed, { pieces = [], from = 0, to = hM, stickers = 12, tags = 30 } = {}) {
    const W = Math.round(lenM * PPM), Hh = Math.round(hM * PPM);
    const [c, x] = art.blank(W, Hh);
    const r = art.rng(seed);
    const Y = (m) => Hh - m * PPM;                           // metres above the ground to canvas y
    const lo = from + 0.25, hi = to - 0.25;
    // old buffed patches
    for (let i = 0; i < Math.round(lenM / 7); i++) art.buff(x, r() * W, Y(lo + r() * (hi - lo)), (2 + r() * 4) * PPM, (0.8 + r() * 1.3) * PPM, ['#4a4744', '#55524e', '#3d3a38', '#5e2a22'][i % 4], seed + i);
    // older tags under the pieces
    for (let i = 0; i < tags / 2; i++) art.tag(x, r() * W, Y(lo + r() * (hi - lo)), (0.25 + r() * 0.4) * PPM, { colour: tagInk[Math.floor(r() * tagInk.length)], seed: seed * 7 + i, letters: 3 + Math.floor(r() * 4) });
    // the pieces, each with its own rotation and overspray
    for (const pc of pieces) {
      const cx = pc.u * W, cy = Y(pc.y), size = pc.s * PPM, rot = (r() - 0.5) * 0.2;
      art.spray(x, cx, cy, size * 0.8, pc.haze || 'rgba(255,90,31,1)', 0.12);
      if (pc.img) {
        const col = pc.fill;
        if (col) {
          const g = art.graffiti(art.fitImage(pc.img, 0.05), { w: Math.round(size * 1.6), h: Math.round(size * 1.6 * (pc.aspect || 0.32)), fill: col, line: pc.line || '#f1ece4', seed: seed + 3, drips: 8 });
          x.save(); x.translate(cx, cy); x.rotate(rot); x.drawImage(g, -g.width / 2, -g.height / 2); x.restore();
        } else art.piece(x, pc.img, cx, cy, size, { rot, outline: pc.line || '#f1ece4', seed });
      } else if (pc.text) {
        art.throwUp(x, pc.text, cx, cy, size * 0.42, { fill: pc.fill?.[0] || '#f1ece4', line: '#0c0b0b', shade: pc.fill?.[1], seed: seed + pc.text.length });
        art.drips(x, cx, cy + size * 0.2, size * 1.2, 5, pc.fill?.[1] || '#0c0b0b', seed + 5);
      }
    }
    // tape strips like the inspo
    for (let i = 0; i < Math.max(1, Math.round(lenM / 18)); i++) {
      const cx = r() * W, cy = Y(lo + 0.6 + r() * (hi - lo - 1)), L = (3 + r() * 4) * PPM, th = 0.28 * PPM;
      x.save(); x.translate(cx, cy); x.rotate((r() - 0.5) * 0.5);
      x.fillStyle = '#e9e4dc'; x.fillRect(-L / 2, -th / 2, L, th);
      x.fillStyle = '#0c0b0b'; x.font = `800 ${th * 0.7}px ${FONT}`; x.textBaseline = 'middle';
      for (let k = -L / 2 + 4; k < L / 2 - 40; k += th * 5.2) x.fillText('CRASH//OUT', k, th * 0.04);
      x.restore();
    }
    // fresh tags over everything
    for (let i = 0; i < tags; i++) art.tag(x, r() * W, Y(lo + r() * (hi - lo)), (0.2 + r() * 0.5) * PPM, { colour: tagInk[Math.floor(r() * tagInk.length)], seed: seed * 13 + i, letters: 3 + Math.floor(r() * 5) });
    // sticker clusters at hand height
    const placed = [];
    for (let k = 0; k < Math.max(1, Math.round(stickers / 6)); k++) {
      const cx = r() * W, cy = Y(Math.min(hi, Math.max(lo, 1.3 + r() * 0.8)));
      for (let i = 0; i < 6; i++) {
        const [bg, fg] = stickerBg[Math.floor(r() * stickerBg.length)];
        const roundS = r() < 0.25, isImg = r() < 0.3;
        const w = (isImg ? 0.32 : roundS ? 0.28 : 0.3 + r() * 0.35) * PPM, h = (isImg ? 0.32 : roundS ? 0.28 : 0.12 + r() * 0.12) * PPM;
        // find a free spot in the cluster: stickers sit side by side instead of on top of each other
        let sx = 0, sy = 0, ok = false;
        for (let tries = 0; tries < 10 && !ok; tries++) {
          sx = cx + (r() - 0.5) * PPM * 1.6; sy = cy + (r() - 0.5) * PPM * 0.8;
          ok = placed.every((q) => Math.abs(q[0] - sx) > (q[2] + w) / 2 + 4 || Math.abs(q[1] - sy) > (q[3] + h) / 2 + 4);
        }
        if (!ok) continue;
        placed.push([sx, sy, w * 1.15, h * 1.3]);
        if (isImg) art.sticker(x, sx, sy, w, h, { img: r() < 0.5 && ttSign ? ttSign : mascots[Math.floor(r() * mascots.length)], bg: '#f1ece4', seed: seed + k * 9 + i, round: true });
        else art.sticker(x, sx, sy, w, h, { text: stickerTexts[Math.floor(r() * stickerTexts.length)], bg, fg, seed: seed + k * 9 + i, round: roundS });
      }
    }
    return c;
  }
  const paint = (c, w, h, x, y, z, ry) => {
    const t = art.tex(c, { wrap: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam({ map: t, transparent: true, alphaTest: 0.3, depthWrite: false }));
    m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 1;
    scene.add(m);
  };
  const N = -W0 + 0.31, E = W0 - 0.31, Wst = -W0 + 0.31, S = W0 - 0.31, LEN = 2 * W0 - 0.7;
  // north: above the big quarter pipe (its deck is 2.2 m up)
  paint(paintWall(LEN, 5.2, 101, { from: 2.3, to: 5.2, tags: 46, stickers: 10, pieces: [
    { img: logo, fill: piecePalette[0], u: 0.38, y: 3.75, s: 6.2 },
    { img: mascots[0], u: 0.56, y: 3.7, s: 2.6, line: '#f1ece4' },
    { text: 'CRASH', fill: piecePalette[1], u: 0.16, y: 3.7, s: 3.4, haze: 'rgba(0,79,255,1)' },
    { img: sulga, fill: piecePalette[2], line: '#004fff', u: 0.76, y: 3.8, s: 5.6, aspect: 0.3 },
    { img: mascots[4], u: 0.93, y: 3.6, s: 2.2 },
    { text: '34', fill: piecePalette[3], u: 0.04, y: 3.6, s: 1.8 },
  ] }), LEN, 5.2, 0, 2.6, N, 0);
  // east: behind the second quarter pipe (z -8..14) and along the run, south of the gap
  paint(paintWall(36.5, 5.2, 202, { from: 0, to: 5.2, tags: 50, stickers: 18, pieces: [
    { img: se7en, fill: piecePalette[2], line: '#cc3300', u: 0.55, y: 3.7, s: 6.5, aspect: 0.3 },
    { text: 'C//O', fill: piecePalette[3], u: 0.2, y: 1.6, s: 3, haze: 'rgba(200,255,60,1)' },
    { img: mascots[8], u: 0.08, y: 1.7, s: 2.4 },
    { img: mascots[3], u: 0.88, y: 1.6, s: 2.2 },
    { text: 'BOMB', fill: piecePalette[0], u: 0.33, y: 3.9, s: 2.6 },
    { img: mascots[6], u: 0.73, y: 3.9, s: 2.0 },
  ] }), 36.5, 5.2, E, 2.6, (W0 - 10.5) / 2 + 0.1, -Math.PI / 2);
  // west, either side of the shop
  const WL = W0 - 7.5;
  paint(paintWall(WL, 3.6, 303, { tags: 26, stickers: 18, pieces: [
    { text: 'TT', fill: piecePalette[0], u: 0.3, y: 1.9, s: 2.6 },
    { img: mascots[1], u: 0.62, y: 1.8, s: 2.4 },
    { text: 'SULGA', fill: piecePalette[1], u: 0.86, y: 2.2, s: 2.2 },
  ] }), WL, 3.6, Wst, 1.8, -(W0 + 7.5) / 2, Math.PI / 2);
  paint(paintWall(WL, 3.6, 404, { tags: 26, stickers: 18, pieces: [
    { img: mascots[5], u: 0.2, y: 1.8, s: 2.3 },
    { text: 'CRASH', fill: piecePalette[4], u: 0.55, y: 2.0, s: 2.4 },
    { img: logo, fill: piecePalette[2], line: '#cc3300', u: 0.85, y: 2.2, s: 3.4 },
  ] }), WL, 3.6, Wst, 1.8, (W0 + 7.5) / 2, Math.PI / 2);
  // south: the low wall behind the start
  paint(paintWall(LEN, 1.4, 505, { from: 0, to: 1.4, tags: 34, stickers: 14, pieces: [
    { text: 'OUT', fill: piecePalette[0], u: 0.3, y: 0.75, s: 1.4 },
    { img: mascots[7], u: 0.62, y: 0.7, s: 1.1 },
    { text: 'SE7EN', fill: piecePalette[2], u: 0.85, y: 0.75, s: 1.3 },
  ] }), LEN, 1.4, 0, 0.7, S, Math.PI);
  // the funbox sides carry throw-ups
  const fbox = (txt, fill, z, ry, x0) => {
    const [c, x] = art.blank(200, 36);
    art.throwUp(x, txt, 100, 18, 15, { fill: fill[0], shade: fill[1], seed: txt.length });
    art.tag(x, 40, 14, 8, { colour: '#0c0b0b', seed: 9 + txt.length });
    paint(c, 5.4, 0.86, x0, 0.45, z, ry);
  };
  fbox('CO', piecePalette[0], -6, -Math.PI / 2, -2.01);
  fbox('SE7EN', piecePalette[2], -6, Math.PI / 2, 2.01);

  // ---------- the east yard, the upper deck, the metro and the sewer ----------
  const world = buildWorld({ scene, M, lam, FONT, A, W0, addEl, addSolid, block, holes, rails, railData, rail, ledge, quarter, kicker, coping, arc, wallBox, fence, paint, paintWall, piecePalette, imgs: { cover, ttSign, logo, sulga, se7en, mascots } });

  // the street: one sheet with the holes cut out, UVs in metres
  {
    const sh = new THREE.Shape([new THREE.Vector2(-40, -52), new THREE.Vector2(72, -52), new THREE.Vector2(72, 72), new THREE.Vector2(-40, 72)]);
    for (const [x0, z0, x1, z1] of holes) sh.holes.push(new THREE.Path([new THREE.Vector2(x0, -z0), new THREE.Vector2(x0, -z1), new THREE.Vector2(x1, -z1), new THREE.Vector2(x1, -z0)]));
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    const gt = M.ground.map; gt.repeat.set(0.2, 0.2);
    const ground = new THREE.Mesh(g, M.ground);
    scene.add(ground);
  }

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
  lamp(59.4, -2); lamp(59.4, 13.4); lamp(27.5, 13.4);       // the east yard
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
  {
    const [c, x] = art.blank(96, 80);
    art.throwUp(x, 'CO', 48, 36, 26, { fill: '#f1ece4', seed: 19 });
    art.tag(x, 50, 66, 10, { colour: '#cc3300', seed: 20 });
    paint(c, 1.2, 1.0, A - 1.94, 0.75, 21.5, -Math.PI / 2);
  }

  // ---------- the C-R-A-S-H letters ----------
  const LETTER_SPOTS = [['C', 1.1, 2.75, -6], ['R', 9, 4.2, -A + 1.5], ['A', 0, 2.6, 5.2], ['S', 40, 4.6, -18.5], ['H', 47, -4.6, -6.5]];
  for (const [ch, x, y, z] of LETTER_SPOTS) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.tex(art.letter(ch, FONT), { wrap: false }), transparent: true, alphaTest: 0.3 }));
    s.scale.setScalar(1.1);
    s.position.set(x, y, z);
    scene.add(s);
    letters.push({ ch, s, x, y, z, got: false });
  }

  // a blob shadow material, shared
  const blobMat = new THREE.MeshBasicMaterial({ map: art.tex(art.blob(), { wrap: false, nearest: false }), transparent: true, depthWrite: false });

  return { H, hit, blocked, ceil, inside, inHole, city, M, els, rails, letters, blobMat, shopLight, qn, blade: null, shop: front, world, faceTex: art.tex(art.bombFace(), { wrap: true }) };
}
