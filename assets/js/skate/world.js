// The bigger park beyond the east wall: a yard with an upper deck you can ride on and under,
// a metro station below the street (with a train that comes through) and a sewer pipe off the
// end of the platform. Everything here is solids in layers, see park.js (H, blocked, ceil).
//
//   main lot  x -26..26,  z -26..26   (ground 0)
//   east yard x  26..60,  z -26..14   (ground 0), reached through a gap in the east wall
//   deck      x  27..46,  z -26..-14  top 3.4, underside 3.0, a ramp down to the east
//   metro     x  31..60,  z  -9..14   platform -4.5, track pit -5.7, stairs-ramp down at x 31..41
//   sewer     x  48..54,  z  14..40   a U pipe, floor -6.2
//   metro B   x  31..60,  z -13..-9   the far platform, across the tracks
//   passage   x  42..46,  z -27..-13  under the yard, stairs up into the park
//   park      x -26..60,  z -66..-27  grass, trees, a fountain; a gate from the main lot too
import * as THREE from 'three';
import * as art from './art.js?v=2';

export const ZONES = {
  deck: [26.6, -26, 46, -14],
  metro: [31, -13, 59.7, 13.7],
  platformB: [31, -13, 59.7, -9],
  passage: [42, -37.5, 46, -13],
  park: [-26, -66, 60.3, -26.6],
  fountain: [17, -46],
  pit: [31, -9, 59.7, -4],
  sewer: [48, 13.7, 54, 40],
  yard: [26.3, -26.3, 60.3, 14.3],
};

export function buildWorld(k) {
  const { scene, M, lam, FONT, addEl, block, holes, rails, railData, rail, ledge, quarter, kicker, wallBox, fence, paint, paintWall, piecePalette, imgs } = k;
  const { cover, ttSign, logo, sulga, se7en, mascots } = imgs;
  const r = art.rng(77);
  const fountain = {};

  // ---------- materials ----------
  const metres = (c, tile) => { const t = art.tex(c); t.repeat.set(1 / tile, 1 / tile); return t; };
  const concreteTop = lam({ map: metres(art.concrete({ base: [96, 92, 87], seed: 41, stains: 6, cracks: 2 }), 4) });
  const tiles = (() => {
    const [c, x] = art.blank(64, 64);
    x.fillStyle = '#5b5752'; x.fillRect(0, 0, 64, 64);
    for (let ty = 0; ty < 8; ty++) for (let tx = 0; tx < 4; tx++) {
      const v = 200 + Math.floor(r() * 22);
      x.fillStyle = `rgb(${v},${v - 6},${v - 16})`; x.fillRect(tx * 16 + 1, ty * 8 + 1, 14, 6);
    }
    return c;
  })();
  const tileMat = lam({ map: metres(tiles, 1), emissive: '#1a1916' });
  const platformMat = lam({ map: metres(art.concrete({ base: [120, 116, 108], seed: 43, stains: 4, cracks: 1, grain: 10 }), 3), emissive: '#121110' });
  const gravelMat = lam({ map: metres(art.concrete({ base: [58, 52, 48], seed: 44, grain: 40, joints: false, cracks: 0, stains: 2 }), 2) });
  const ceilingMat = lam({ color: '#2b2927', side: THREE.FrontSide });
  const sewerMat = lam({ map: metres(art.blocks({ seed: 45, base: [62, 66, 52] }), 2), emissive: '#0d100a' });
  const steel = lam({ color: '#4a4643' });
  const yellow = lam({ color: '#e2c23a', emissive: '#2a2200' });

  // flat quad with world-metre UVs
  const flat = (x0, z0, x1, z1, y, mat, down = false) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(down ? Math.PI / 2 : -Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    const m = new THREE.Mesh(g, mat); scene.add(m); return m;
  };
  // a box that is also a solid
  const solidBox = (x0, z0, x1, z1, y0, y1, mat) => {
    block(x0, z0, x1, z1, y0, y1);
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const wx = p.getX(i) + (x0 + x1) / 2, wy = p.getY(i) + (y0 + y1) / 2, wz = p.getZ(i) + (z0 + z1) / 2;
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, wx, wz); else uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? wz : wx, wy);
    }
    const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); scene.add(m); return m;
  };
  // set a font no bigger than fits maxW (signs must never cut a word off)
  const fit = (x, text, size, maxW, weight = 800) => {
    x.font = `${weight} ${size}px ${FONT}`;
    const w = x.measureText(text).width;
    if (w > maxW) x.font = `${weight} ${Math.floor(size * maxW / w)}px ${FONT}`;
  };
  const sign = (w, h, draw, emissive = true) => {
    const [c, x] = art.blank(Math.round(w * 64), Math.round(h * 64)); draw(x, c.width, c.height);
    const t = art.tex(c, { wrap: false, nearest: false });
    return emissive ? new THREE.MeshBasicMaterial({ map: t, toneMapped: false }) : lam({ map: t });
  };
  const plane = (w, h, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const pointLight = (col, i, d, x, y, z) => { const l = new THREE.PointLight(col, i, d, 1.3); l.position.set(x, y, z); scene.add(l); return l; };

  // ---------- east yard walls ----------
  wallBox(26.3, -26.3, 60.3, -26.3, 7.0);          // north, tall behind the deck
  wallBox(60.3, -26.3, 60.3, 14.3, 5.2);           // east
  wallBox(26.3, 14.3, 60.3, 14.3, 1.4);            // south, low
  fence(60.3, -26.3, 60.3, 14.3); fence(26.3, 14.3, 60.3, 14.3);
  paint(paintWall(33.4, 3.6, 606, { tags: 40, stickers: 10, pieces: [
    { img: sulga, fill: piecePalette[1], line: '#f1ece4', u: 0.62, y: 1.9, s: 5, aspect: 0.3 },
    { text: 'DECK', fill: piecePalette[0], u: 0.2, y: 1.8, s: 2.4 },
    { img: mascots[2], u: 0.88, y: 1.7, s: 2.2 },
  ] }), 33.4, 3.6, 43.45, 5.2, -25.99, 0);
  paint(paintWall(40, 5.2, 707, { tags: 50, stickers: 16, pieces: [
    { img: logo, fill: piecePalette[2], line: '#cc3300', u: 0.3, y: 3.2, s: 6 },
    { text: 'METRO', fill: piecePalette[1], u: 0.72, y: 2.0, s: 3, haze: 'rgba(0,79,255,1)' },
    { img: mascots[6], u: 0.9, y: 3.6, s: 2.2 },
    { text: '34', fill: piecePalette[3], u: 0.08, y: 1.4, s: 1.8 },
  ] }), 40, 5.2, 59.99, 2.6, -6, -Math.PI / 2);
  paint(paintWall(33.4, 1.4, 808, { from: 0, to: 1.4, tags: 26, stickers: 8, pieces: [
    { text: 'SEWER', fill: piecePalette[3], u: 0.7, y: 0.75, s: 1.3 },
  ] }), 33.4, 1.4, 43.45, 0.7, 13.99, Math.PI);

  // ---------- the upper deck: ride on top, ride under ----------
  const D = ZONES.deck, DTOP = 3.4, DBOT = 3.0;
  addEl({ cx: (D[0] + D[2]) / 2, cz: (D[1] + D[3]) / 2, a: 0, W: D[2] - D[0], z0: -(D[3] - D[1]) / 2, z1: (D[3] - D[1]) / 2, xs: [-(D[3] - D[1]) / 2, (D[3] - D[1]) / 2], prof: () => DTOP, bot: DBOT }, concreteTop, lam({ color: '#3a3735' }));
  flat(D[0], D[1], D[2], D[3], DBOT - 0.01, ceilingMat, true);
  for (const x of [32, 38, 44]) for (const z of [-20.5, -14.6]) solidBox(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 0, DBOT, lam({ map: metres(art.concrete({ base: [84, 80, 76], seed: 46 }), 2) }));
  // red coping along the drop, grindable
  const edge = new THREE.Mesh(new THREE.BoxGeometry(D[2] - D[0], 0.08, 0.08), M.coping); edge.position.set((D[0] + D[2]) / 2, DTOP - 0.03, D[3] - 0.04); scene.add(edge);
  rails.push(railData(D[0] + 0.6, D[3] - 0.06, D[2] - 0.4, D[3] - 0.06, DTOP, 'ledge'));
  // the ramp down to the yard, east of the deck
  addEl({ cx: 51, cz: -23, a: Math.PI / 2, W: 6, z0: -5, z1: 5, xs: [-5, 5], prof: (lz) => DTOP * (5 - lz) / 10, bot: 0 }, M.ramp, M.side);
  // on the deck: a quarter pipe against the wall, a rail and a ledge
  quarter(27.8, -20, -Math.PI / 2, 10, 1.6, 1.2, DTOP);
  rail(30.5, -17.4, 42, -17.4, DTOP + 0.6, DTOP);
  ledge(30, -24.6, 44, -24.6, DTOP + 0.5, 0.9, DTOP);
  // under the deck it is dark: one warm light
  pointLight(0xffc890, 8, 12, 38, 2.6, -18);

  // ---------- the metro station ----------
  const U = ZONES.metro, FLOOR = -4.5, PIT = -5.7, CEIL = -0.5;
  holes.push([31, 4, 41, 10]);                                          // the way down
  // stairs-ramp from the street to the platform
  const stairs = (() => {
    const [c, x] = art.blank(64, 64);
    x.drawImage(art.concrete({ base: [104, 100, 94], seed: 47, grain: 10 }), 0, 0);
    for (let i = 0; i < 64; i += 8) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, i, 64, 2); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, i + 2, 64, 1); }
    return c;
  })();
  const stairMat = lam({ map: (() => { const t = art.tex(stairs); t.repeat.set(0.5, 0.25); return t; })(), emissive: '#121110' });
  addEl({ cx: 36, cz: 7, a: Math.PI / 2, W: 6, z0: -5, z1: 5, xs: [-5, 5], prof: (lz) => FLOOR * (lz + 5) / 10, bot: FLOOR - 0.1 }, stairMat, tileMat);
  // railings around the opening on the street
  for (const [x0, z0, x1, z1] of [[31, 3.7, 41.3, 4.0], [31, 10.0, 41.3, 10.3], [41.0, 4.0, 41.3, 10.0]]) {
    block(x0, z0, x1, z1, 0, 1.05);
    const len = Math.max(x1 - x0, z1 - z0), along = x1 - x0 > z1 - z0;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(along ? len : 0.06, 0.06, along ? 0.06 : len), steel); bar.position.set((x0 + x1) / 2, 1.02, (z0 + z1) / 2); scene.add(bar);
    for (let t = 0; t <= len; t += 1.2) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.05), steel); post.position.set(along ? x0 + t : (x0 + x1) / 2, 0.5, along ? (z0 + z1) / 2 : z0 + t); scene.add(post); }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(along ? len : 0.03, 0.7, along ? 0.03 : len), lam({ color: '#1d2b52', emissive: '#05070d' })); panel.position.set((x0 + x1) / 2, 0.5, (z0 + z1) / 2); scene.add(panel);
  }
  // the M sign at the top of the stairs
  {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), steel); post.position.set(30.5, 1.5, 10.9); scene.add(post);
    const mMat = sign(1, 1, (x, w, h) => { x.fillStyle = '#c8191d'; x.fillRect(0, 0, w, h); x.fillStyle = '#f1ece4'; fit(x, 'M', h * 0.7, w * 0.78); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('M', w / 2, h * 0.53); });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), mMat); cube.position.set(30.5, 3.3, 10.9); scene.add(cube);
    const glowM = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.tex(art.glow('255,40,30'), { wrap: false, nearest: false }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }));
    glowM.scale.setScalar(2.6); glowM.position.set(30.5, 3.3, 10.9); scene.add(glowM);
  }
  // floors
  block(U[0], -4, U[2], U[3], FLOOR - 1.5, FLOOR);                     // platform
  block(U[0], -9, U[2], -4, PIT - 0.5, PIT);                           // track pit
  block(U[0], -13.3, U[2], -9, FLOOR - 1.5, FLOOR);                     // the far platform
  flat(U[0], -4, U[2], U[3], FLOOR, platformMat);
  flat(U[0], -9, U[2], -4, PIT, gravelMat);
  flat(30.7, -13.3, 60, -9, FLOOR, platformMat);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(U[2] - U[0], 0.02, 0.45), yellow); lip.position.set((U[0] + U[2]) / 2, FLOOR + 0.012, -3.78); scene.add(lip);
  // the pit walls between the gravel and each platform: concrete, lit a little, facing into the pit
  // (the near wall used to face away from the pit, so from the tracks it was invisible)
  const pitWallMat = lam({ map: (() => { const t = art.tex(art.concrete({ base: [82, 78, 72], seed: 48, grain: 18, stains: 5, cracks: 2 })); t.repeat.set((U[2] - U[0]) / 2, (FLOOR - PIT) / 2); return t; })(), emissive: '#141312' });
  plane(U[2] - U[0], FLOOR - PIT, pitWallMat, (U[0] + U[2]) / 2, (FLOOR + PIT) / 2, -4.0, Math.PI);
  rails.push(railData(U[0] + 0.6, -4.02, U[2] - 0.6, -4.02, FLOOR, 'ledge'));     // grind the platform edge
  const lipB = lip.clone(); lipB.position.z = -9.22; scene.add(lipB);
  plane(U[2] - U[0], FLOOR - PIT, pitWallMat, (U[0] + U[2]) / 2, (FLOOR + PIT) / 2, -9.0, 0);
  rails.push(railData(U[0] + 0.6, -8.98, U[2] - 0.6, -8.98, FLOOR, 'ledge'));     // and the far one
  kicker(52, -2.4, Math.PI, 2.6, 3.2, 1.1, FLOOR);                              // launch over the tracks to the far platform
  // track: two rails you can grind, sleepers under them
  for (const z of [-7.25, -5.75]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(U[2] - U[0], 0.14, 0.09), lam({ color: '#8d8882', emissive: '#151413' })); bar.position.set((U[0] + U[2]) / 2, PIT + 0.07, z); scene.add(bar);
    rails.push(railData(U[0] + 0.5, z, U[2] - 0.5, z, PIT + 0.14, 'track'));
  }
  const sleeper = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.08, 2.4), lam({ color: '#3a2f26' }), 40);
  const dm = new THREE.Object3D();
  for (let i = 0; i < 40; i++) { dm.position.set(U[0] + 0.5 + i * ((U[2] - U[0] - 1) / 39), PIT + 0.04, -6.5); dm.updateMatrix(); sleeper.setMatrixAt(i, dm.matrix); }
  scene.add(sleeper);
  // walls (tiled), ceiling with the stair opening
  wallBox(30.7, -13.3, 30.7, 14.0, CEIL - (PIT - 0.7), tileMat, PIT - 0.7);
  wallBox(60.0, -13.3, 60.0, 14.0, CEIL - (PIT - 0.7), tileMat, PIT - 0.7);
  wallBox(30.4, -13.3, 41.7, -13.3, CEIL - (PIT - 0.7), tileMat, PIT - 0.7);     // the far wall, open to the passage
  wallBox(46.3, -13.3, 60.3, -13.3, CEIL - (PIT - 0.7), tileMat, PIT - 0.7);
  wallBox(30.4, 14.0, 48.2, 14.0, CEIL - (FLOOR - 2), tileMat, FLOOR - 2);
  wallBox(53.8, 14.0, 60.3, 14.0, CEIL - (FLOOR - 2), tileMat, FLOOR - 2);
  {
    const sh = new THREE.Shape([new THREE.Vector2(30.6, -13.4), new THREE.Vector2(60.1, -13.4), new THREE.Vector2(60.1, 14.1), new THREE.Vector2(30.6, 14.1)]);
    sh.holes.push(new THREE.Path([new THREE.Vector2(31, 4), new THREE.Vector2(31, 10), new THREE.Vector2(41, 10), new THREE.Vector2(41, 4)]));
    const g = new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, ceilingMat); m.position.y = CEIL; scene.add(m);
  }
  // pillars, benches, tube lights
  for (const [x, z] of [[37, 1], [45, 1], [53, 1], [45, 9], [53, 9]]) solidBox(x - 0.35, z - 0.35, x + 0.35, z + 0.35, FLOOR, CEIL, tileMat);
  ledge(39, 12.7, 46.5, 12.7, FLOOR + 0.48, 0.7, FLOOR);
  const tube = new THREE.MeshBasicMaterial({ color: '#eef4ff' });
  for (let x = 34; x < 59; x += 4.2) for (const z of [-11, -6.5, 2, 10.5]) { const t = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 0.12), tube); t.position.set(x, CEIL - 0.05, z); scene.add(t); }
  pointLight(0xdfe8ff, 14, 18, 40, -1.2, 2);
  pointLight(0xdfe8ff, 14, 18, 53, -1.2, 2);
  // station name boards, ads and paint over the tiles
  const board = sign(6, 0.7, (x, w, h) => { x.fillStyle = '#1d2b52'; x.fillRect(0, 0, w, h); x.fillStyle = '#c8191d'; x.fillRect(0, h - 6, w, 6); x.fillStyle = '#f1ece4'; fit(x, 'CRASH//OUT', h * 0.5, w - 160); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CRASH//OUT', w / 2, h * 0.46); x.font = `700 ${h * 0.28}px ${FONT}`; x.textAlign = 'left'; x.fillText('M34', 10, h * 0.46); });
  plane(6, 0.7, board, 45, -1.6, 13.68, Math.PI);
  plane(6, 0.7, board, 36, -1.6, -13.0, 0);
  plane(6, 0.7, board, 53, -1.6, -13.0, 0);
  const ad = (im, bg, label) => sign(1.6, 2.2, (x, w, h) => {
    x.fillStyle = '#0c0b0b'; x.fillRect(0, 0, w, h); x.fillStyle = bg; x.fillRect(6, 6, w - 12, h - 12);
    if (im) { const s = Math.min((w - 24) / im.width, (h * 0.62) / im.height); x.drawImage(im, w / 2 - im.width * s / 2, 14, im.width * s, im.height * s); }
    x.fillStyle = bg === '#f1ece4' ? '#0c0b0b' : '#f1ece4'; fit(x, label, h * 0.07, w - 22); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, w / 2, h * 0.84);
  });
  [[cover, '#111', 'CRASH//OUT', 34], [ttSign, '#c8191d', 'TABAK//TRAFİK', 42.5], [cover, '#111', 'ŞİMDİ YAYINDA', 50], [mascots[3], '#f1ece4', 'CRASH OUT NIGHTS', 57]]
    .forEach(([im, bg, label, x]) => plane(1.6, 2.2, ad(im, bg, label), x < 42 ? x - 1 : x, -3.1, -12.98, 0));
  [[mascots[0], '#004fff', 'SE7EN OF 34', 36], [cover, '#111', 'CRASH//OUT', 41], [sulga, '#0c0b0b', 'SULGA', 49], [mascots[7], '#c8191d', 'BOMB', 57.5]]
    .forEach(([im, bg, label, x]) => plane(1.6, 2.2, ad(im, bg, label), x, -2.9, 13.68, Math.PI));
  paint(paintWall(11, 4.6, 909, { tags: 16, stickers: 4, pieces: [{ text: 'M34', fill: piecePalette[0], u: 0.55, y: 0.9, s: 1.6 }] }), 11, 4.6, 36.1, FLOOR + 1.9, -12.97, 0);
  paint(paintWall(13.7, 4.6, 912, { tags: 20, stickers: 4, pieces: [{ text: 'PARK ↑', fill: piecePalette[3], u: 0.25, y: 1.2, s: 1.4 }] }), 13.7, 4.6, 53.2, FLOOR + 1.9, -12.97, 0);
  paint(paintWall(17, 3.6, 910, { tags: 26, stickers: 10, pieces: [{ text: 'CRASH', fill: piecePalette[2], u: 0.5, y: 1.0, s: 1.6 }] }), 17, 3.6, 39.6, FLOOR + 1.8, 13.67, Math.PI);
  // tunnel mouths at both ends of the track
  const mouth = new THREE.MeshBasicMaterial({ color: '#030303' });
  plane(4.8, 3.3, mouth, U[0] + 0.01, PIT + 1.65, -6.5, Math.PI / 2);
  plane(4.8, 3.3, mouth, U[2] - 0.01, PIT + 1.65, -6.5, -Math.PI / 2);

  // ---------- the train ----------
  const train = new THREE.Group();
  const carC = (n) => {
    const [c, x] = art.blank(288, 96);
    x.fillStyle = '#b9bcc0'; x.fillRect(0, 0, 288, 96);
    x.fillStyle = '#c8191d'; x.fillRect(0, 62, 288, 10);
    for (let i = 0; i < 6; i++) { x.fillStyle = '#1a1c22'; x.fillRect(14 + i * 46, 18, 34, 30); x.fillStyle = 'rgba(255,230,170,0.65)'; x.fillRect(16 + i * 46, 20, 30, 26); }
    for (const dx of [60, 200]) { x.strokeStyle = '#6f7277'; x.lineWidth = 2; x.strokeRect(dx, 14, 30, 74); }
    x.fillStyle = '#0c0b0b'; x.font = `800 14px ${FONT}`; x.fillText('M34', 8, 88);
    if (n === 1) { art.throwUp(x, 'CRASH', 150, 40, 26, { fill: '#004fff', shade: '#1b2fa8', seed: 5 }); art.tag(x, 240, 80, 10, { colour: '#0c0b0b', seed: 6 }); }
    if (n === 2) { art.tag(x, 90, 40, 16, { colour: '#c8191d', seed: 8 }); art.tag(x, 210, 76, 10, { seed: 9 }); }
    return art.tex(c, { wrap: false });
  };
  const grey = lam({ color: '#8f9296' });
  for (let i = 0; i < 3; i++) {
    const side = lam({ map: carC(i), emissive: '#202020' });
    const car = new THREE.Mesh(new THREE.BoxGeometry(9, 2.9, 2.7), [grey, grey, grey, grey, side, side]);
    car.position.set(i * 9.3, PIT + 0.35 + 1.45, 0);
    train.add(car);
  }
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff7d8' });
  for (const end of [-4.55, 18.6 + 4.55]) for (const z of [-0.8, 0.8]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), headMat); h.position.set(end, PIT + 1.2, z); train.add(h); }
  const beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.tex(art.glow('255,240,200'), { wrap: false, nearest: false }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  beam.scale.setScalar(5); train.add(beam);
  train.position.z = -6.5;
  train.visible = false;
  scene.add(train);
  const TRAIN_LEN = 27.6, TRAIN_SPEED = 17;
  const T = { on: false, wait: 14, warn: 0, dir: 1, x: 0, x0: 0, x1: 0, top: PIT + 3.3, onWarn: null };
  const warnLight = pointLight(0xff3020, 0, 20, 45, -1.5, -6);

  // ---------- the sewer ----------
  const S = ZONES.sewer, SF = -6.2, SR = 3.0, SLIM = SR * Math.sin((70 * Math.PI) / 180), SZC = (S[1] + S[3]) / 2, SL = S[3] - S[1];
  const arcN = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  addEl({ cx: 51, cz: SZC, a: Math.PI / 2, W: SL, z0: -SLIM, z1: SLIM, xs: arcN(14, (t) => -SLIM + 2 * SLIM * t), prof: (lz) => SF + SR - Math.sqrt(Math.max(0, SR * SR - lz * lz)), bot: SF - 0.3 }, sewerMat, sewerMat);
  // the ramp up out of the pipe onto the platform
  addEl({ cx: 51, cz: 15.85, a: Math.PI, W: 2 * SLIM, z0: -2.15, z1: 2.15, xs: [-2.15, 2.15], prof: (lz) => SF + 1.7 * (lz + 2.15) / 4.3, bot: SF - 0.2 }, sewerMat, sewerMat);
  block(51 - SLIM - 0.6, S[1], 51 - SLIM, S[3], SF - 0.5, CEIL);
  block(51 + SLIM, S[1], 51 + SLIM + 0.6, S[3], SF - 0.5, CEIL);
  block(47.5, S[3], 54.5, S[3] + 0.6, SF - 0.5, CEIL);
  {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(SR - 0.05, SR - 0.05, SL, 18, 1, true, Math.PI / 2, Math.PI), lam({ map: (() => { const t = art.tex(art.blocks({ seed: 48, base: [54, 58, 46] })); t.repeat.set(4, 6); return t; })(), side: THREE.BackSide, emissive: '#0a0c08' }));
    top.rotation.x = Math.PI / 2; top.position.set(51, SF + SR, SZC); scene.add(top);
    // fill between the U and the arch
    for (const sx of [-1, 1]) plane(SL, SR - (SR - Math.sqrt(SR * SR - SLIM * SLIM)) + 0.1, sewerMat, 51 + sx * SLIM, SF + (SR - Math.sqrt(SR * SR - SLIM * SLIM)) + (SR - (SR - Math.sqrt(SR * SR - SLIM * SLIM))) / 2, SZC, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    // portal in the station wall, a grate at the far end
    const portal = sign(5.8, 6, (x, w, h) => {
      x.drawImage(tiles, 0, 0, w, h); x.globalCompositeOperation = 'destination-out';
      x.beginPath(); x.arc(w / 2, h - (SR / 6) * h - (0.2 / 6) * h, (SR / 5.8) * w, 0, Math.PI * 2); x.fill();
    }, false);
    portal.transparent = false; portal.alphaTest = 0.5;
    plane(5.8, 6, portal, 51, FLOOR - 2 + 3, 13.71, Math.PI);
    const grate = sign(6, 4, (x, w, h) => { x.fillStyle = '#050505'; x.fillRect(0, 0, w, h); x.strokeStyle = '#4d4a44'; x.lineWidth = 6; for (let i = 0; i < w; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } x.lineWidth = 10; x.beginPath(); x.moveTo(0, h * 0.5); x.lineTo(w, h * 0.5); x.stroke(); }, false);
    plane(6, 4, grate, 51, SF + 2, S[3] - 0.02, Math.PI);
    const sewerPaint = paintWall(SL, 1.6, 1001, { from: 0, to: 1.6, tags: 20, stickers: 2, pieces: [{ text: 'TT', fill: piecePalette[0], u: 0.4, y: 0.8, s: 1.2 }] });
    paint(sewerPaint, SL, 1.6, 51 - SLIM + 0.05, SF + 2.8, SZC, Math.PI / 2);
  }
  // water down the middle, crawling along
  const waterC = (() => { const [c, x] = art.blank(32, 64); for (let y = 0; y < 64; y++) { x.fillStyle = `rgba(${60 + (y % 7) * 4},${86 + (y % 5) * 6},${50},0.8)`; x.fillRect(0, y, 32, 1); } x.fillStyle = 'rgba(200,230,160,0.35)'; for (let i = 0; i < 20; i++) x.fillRect(r() * 32, r() * 64, 3, 1); return c; })();
  const waterT = art.tex(waterC); waterT.repeat.set(1, SL / 2);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.6, SL).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: waterT, transparent: true, opacity: 0.85, fog: true }));
  water.position.set(51, SF + 0.04, SZC); scene.add(water);
  pointLight(0xb8ffa0, 6, 14, 51, -1.8, 24);
  pointLight(0xb8ffa0, 5, 12, 51, -1.8, 35);

  // ---------- from the far platform: a passage under the yard, stairs up into the park ----------
  {
    const P = ZONES.passage;                                             // x 42..46, z -37.5..-13
    block(P[0], -27.5, P[2], -13.2, FLOOR - 1.5, FLOOR);
    flat(P[0], -27.5, P[2], -13.2, FLOOR, platformMat);
    flat(P[0], -27.5, P[2], -13.2, CEIL, ceilingMat, true);
    wallBox(41.7, -37.8, 41.7, -13.3, -(FLOOR - 1), tileMat, FLOOR - 1);
    wallBox(46.3, -37.8, 46.3, -13.3, -(FLOOR - 1), tileMat, FLOOR - 1);
    holes.push([P[0], -37.5, P[2], -27.5]);
    // stairs-ramp: -4.5 at the passage end, the street at the top (north)
    addEl({ cx: 44, cz: -32.5, a: Math.PI, W: 4, z0: -5, z1: 5, xs: [-5, 5], prof: (lz) => FLOOR * (5 - lz) / 10, bot: FLOOR - 0.1 }, stairMat, tileMat);
    for (let z = -26; z > -13.5; z -= 4.2) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.8), tube); t.position.set(44, CEIL - 0.05, z); scene.add(t); }
    pointLight(0xdfe8ff, 6, 12, 44, -1.4, -21);
    paint(paintWall(14, 3.6, 913, { tags: 22, stickers: 6, pieces: [{ text: 'PARK', fill: piecePalette[1], u: 0.5, y: 1.6, s: 1.8 }] }), 14, 3.6, 41.42, FLOOR + 1.8, -20.5, Math.PI / 2);
    paint(paintWall(14, 3.6, 914, { tags: 22, stickers: 6, pieces: [{ img: mascots[5], u: 0.4, y: 1.8, s: 2 }] }), 14, 3.6, 46.58, FLOOR + 1.8, -20.5, -Math.PI / 2);
    // railings around the opening up top, open to the north
    for (const [x0, z0, x1, z1] of [[41.7, -37.5, 42.0, -27.2], [46.0, -37.5, 46.3, -27.2], [41.7, -27.5, 46.3, -27.2]]) {
      block(x0, z0, x1, z1, 0, 1.05);
      const len = Math.max(x1 - x0, z1 - z0), along = x1 - x0 > z1 - z0;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(along ? len : 0.06, 0.06, along ? 0.06 : len), steel); bar.position.set((x0 + x1) / 2, 1.02, (z0 + z1) / 2); scene.add(bar);
      const pnl = new THREE.Mesh(new THREE.BoxGeometry(along ? len : 0.03, 0.7, along ? 0.03 : len), lam({ color: '#1d2b52', emissive: '#05070d' })); pnl.position.set((x0 + x1) / 2, 0.5, (z0 + z1) / 2); scene.add(pnl);
    }
  }

  // ---------- the park: grass, paths, trees, a fountain with a rim you can grind ----------
  const PK = ZONES.park, [FX, FZ] = ZONES.fountain;
  wallBox(PK[0] - 0.3, PK[1], PK[0] - 0.3, -26.3, 2.4);
  wallBox(PK[0] - 0.3, PK[1], PK[2], PK[1], 2.4);
  wallBox(PK[2], PK[1], PK[2], -26.3, 2.4);
  fence(PK[0] - 0.3, PK[1], PK[0] - 0.3, -26.3); fence(PK[0] - 0.3, PK[1], PK[2], PK[1]); fence(PK[2], PK[1], PK[2], -26.3);
  const grassC = (() => {
    const [c, x] = art.blank(64, 64);
    x.fillStyle = '#1f2e1c'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 700; i++) { const g = 34 + Math.floor(r() * 40); x.fillStyle = `rgb(${g - 14},${g + 12},${g - 18})`; x.fillRect(r() * 64, r() * 64, 1, 1 + Math.floor(r() * 2)); }
    return c;
  })();
  {
    const sh = new THREE.Shape([new THREE.Vector2(PK[0], -PK[1]), new THREE.Vector2(PK[2], -PK[1]), new THREE.Vector2(PK[2], -PK[3]), new THREE.Vector2(PK[0], -PK[3])].reverse());
    sh.holes.push(new THREE.Path([new THREE.Vector2(41.6, 37.8), new THREE.Vector2(46.4, 37.8), new THREE.Vector2(46.4, 27.1), new THREE.Vector2(41.6, 27.1)]));
    const g = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) uv.setXY(i, pp.getX(i) / 3, pp.getZ(i) / 3);
    const m = new THREE.Mesh(g, lam({ map: art.tex(grassC), emissive: '#060a05', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.position.y = 0.02; scene.add(m);
  }
  // paths: from the gate in the main lot, from the stairs, round the fountain
  const pathTex = metres(art.concrete({ base: [104, 98, 90], seed: 51, stains: 3, cracks: 1 }), 2);
  const pathMat = lam({ map: pathTex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const ringMat = lam({ map: pathTex, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  // each path stops at the fountain ring instead of running under it
  const path = (ax, az, bx, bz, w) => {
    const dx = bx - ax, dz = bz - az, L0 = Math.hypot(dx, dz);
    if (Math.hypot(bx - FX, bz - FZ) < 7.2) { const k = (L0 - (7.0 - Math.hypot(bx - FX, bz - FZ))) / L0; bx = ax + dx * k; bz = az + dz * k; }
    const len = Math.hypot(bx - ax, bz - az);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), pathMat);
    m.position.set((ax + bx) / 2, 0.035, (az + bz) / 2); m.rotation.y = Math.atan2(bx - ax, bz - az); scene.add(m);
  };
  path(22.75, -26.6, FX + 1.5, FZ + 6.8, 3.2);
  path(44, -37.6, FX + 6.8, FZ + 1.5, 3.2);
  path(PK[0] + 2, FZ, FX - 6.8, FZ, 3);
  path(FX, PK[1] + 1, FX, FZ - 6.8, 3);
  { const ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 7.2, 32).rotateX(-Math.PI / 2), ringMat); ring.position.set(FX, 0.045, FZ); scene.add(ring); }
  // the fountain: an octagonal rim (a ledge all the way round), water, a column and its spray
  {
    const R = 4.2, n = 8, rimMat = lam({ map: metres(art.concrete({ base: [150, 144, 134], seed: 52, cracks: 1 }), 1.5) });
    for (let i = 0; i < n; i++) {
      const a0 = ((i + 0.5) / n) * Math.PI * 2, a1 = ((i + 1.5) / n) * Math.PI * 2;
      ledge(FX + Math.cos(a0) * R, FZ + Math.sin(a0) * R, FX + Math.cos(a1) * R, FZ + Math.sin(a1) * R, 0.55, 0.5);
    }
    block(FX - 2.7, FZ - 2.7, FX + 2.7, FZ + 2.7, 0, 0.3);
    const wc = (() => { const [c, x] = art.blank(64, 64); x.fillStyle = '#1d4560'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(170,220,255,${0.15 + r() * 0.3})`; x.fillRect(r() * 64, r() * 64, 4 + r() * 8, 1); } return c; })();
    const wt = art.tex(wc); wt.repeat.set(2, 2);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, 8, Math.PI / 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.92 }));
    pool.position.set(FX, 0.36, FZ); scene.add(pool);
    block(FX - 0.6, FZ - 0.6, FX + 0.6, FZ + 0.6, 0, 1.6);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1.6, 10), rimMat); col.position.set(FX, 0.8, FZ); scene.add(col);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.45, 0.35, 12), rimMat); bowl.position.set(FX, 1.75, FZ); scene.add(bowl);
    const bowlW = new THREE.Mesh(new THREE.CircleGeometry(1.4, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.9 })); bowlW.position.set(FX, 1.9, FZ); scene.add(bowlW);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.7, 8), rimMat); top.position.set(FX, 2.2, FZ); scene.add(top);
    pointLight(0x9fd0ff, 9, 16, FX, 3.2, FZ);
    fountain.water = wt;
  }
  // spray: drops shot up from the top, falling back into the bowl and the pool
  {
    const N = 360, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    const shoot = (i, t) => {
      const a = Math.random() * Math.PI * 2, out = 0.5 + Math.random() * 1.3, inner = Math.random() < 0.35;
      pos[i * 3] = FX; pos[i * 3 + 1] = 2.55; pos[i * 3 + 2] = FZ;
      vel[i * 3] = Math.cos(a) * out * (inner ? 0.5 : 1); vel[i * 3 + 1] = (inner ? 2.6 : 4.2) + Math.random() * 1.2; vel[i * 3 + 2] = Math.sin(a) * out * (inner ? 0.5 : 1);
      if (t) for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * t, k === 1 && (vel[i * 3 + 1] -= 9.8 * t);
    };
    for (let i = 0; i < N; i++) shoot(i, Math.random() * 1.2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#cfeeff', size: 0.11, transparent: true, opacity: 0.85, depthWrite: false }));
    pts.frustumCulled = false; scene.add(pts);
    fountain.step = (dt) => {
      for (let i = 0; i < N; i++) {
        vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const d = Math.hypot(pos[i * 3] - FX, pos[i * 3 + 2] - FZ);
        if ((pos[i * 3 + 1] < 1.9 && d < 1.45 && vel[i * 3 + 1] < 0) || pos[i * 3 + 1] < 0.36) shoot(i, 0);
      }
      g.attributes.position.needsUpdate = true;
    };
  }
  // trees: a trunk you bump into and a few lumps of leaves
  {
    const SPOTS = [[-20, -32], [-14, -38], [-22, -47], [-8, -60], [-19, -59], [2, -33], [6, -59], [-3, -45], [30, -59], [36, -47], [53, -47], [56, -61], [51, -34], [28, -36], [9, -38], [-12, -52], [40, -62], [57, -40], [24, -63], [-24, -64]];
    const trunkG = new THREE.CylinderGeometry(0.16, 0.24, 2.8, 6), leafG = new THREE.IcosahedronGeometry(1, 0);
    const trunks = new THREE.InstancedMesh(trunkG, lam({ color: '#3b2b20' }), SPOTS.length);
    const leaves = new THREE.InstancedMesh(leafG, lam({ color: '#2d4a29', flatShading: true, emissive: '#070c06' }), SPOTS.length * 3);
    const dm2 = new THREE.Object3D();
    SPOTS.forEach(([x, z], i) => {
      block(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 0, 2.6);
      const s = 0.85 + r() * 0.45;
      dm2.position.set(x, 1.4 * s, z); dm2.rotation.set(0, r() * 3, 0); dm2.scale.set(s, s, s); dm2.updateMatrix(); trunks.setMatrixAt(i, dm2.matrix);
      for (let k = 0; k < 3; k++) {
        const ls = (1.2 + r() * 0.7) * s;
        dm2.position.set(x + (r() - 0.5) * 1.4 * s, (2.7 + k * 0.7 + r() * 0.4) * s, z + (r() - 0.5) * 1.4 * s);
        dm2.rotation.set(r() * 3, r() * 3, r() * 3); dm2.scale.set(ls, ls * 0.85, ls); dm2.updateMatrix(); leaves.setMatrixAt(i * 3 + k, dm2.matrix);
      }
    });
    scene.add(trunks, leaves);
  }
  // benches (ledges), a rail by the west path, lamps (light without the cost: just glow), a mural
  ledge(12.5, -41, 12.5, -35, 0.45, 0.6);                              // (the west one sits clear of the bowl)
  ledge(FX + 8.6, FZ - 3, FX + 8.6, FZ + 3, 0.45, 0.6);
  ledge(30, -53, 37, -53, 0.45, 0.6);
  ledge(-8, -36, -1, -36, 0.45, 0.6);
  rail(-18, -44, -6, -44, 0.6);
  kicker(-16, -55, -Math.PI / 2);
  // a small bowl in the middle west of the park: three quarter pipes facing in, open to the south to roll in
  {
    const BX0 = -4, BX1 = 10, BZ0 = -57, BZ1 = -47, HB = 1.4;
    quarter((BX0 + BX1) / 2, BZ0, Math.PI, BX1 - BX0, HB, 1.0);
    quarter(BX0, (BZ0 + BZ1) / 2, -Math.PI / 2, BZ1 - BZ0, HB, 1.0);
    quarter(BX1, (BZ0 + BZ1) / 2, Math.PI / 2, BZ1 - BZ0, HB, 1.0);
  }
  // a long rail through the trees on the east side
  rail(29, -42.5, 54, -42.5, 0.55);
  {
    const glowT = art.tex(art.glow('255,214,160'), { wrap: false, nearest: false });
    for (const [x, z] of [[FX - 7.5, FZ - 6], [FX + 7.5, FZ + 6], [FX + 7.5, FZ - 6], [FX - 7.5, FZ + 6], [24.5, -30], [41, -40], [-20, -42], [12, -62]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6), steel); post.position.set(x, 1.7, z); scene.add(post);
      const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe6bf' })); lampHead.position.set(x, 3.5, z); scene.add(lampHead);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 })); halo.scale.setScalar(2.4); halo.position.set(x, 3.5, z); scene.add(halo);
    }
  }
  paint(paintWall(36, 2.4, 1201, { from: 0, to: 2.4, tags: 40, stickers: 12, pieces: [
    { text: 'PARK', fill: piecePalette[0], u: 0.3, y: 1.25, s: 1.6 },
    { img: mascots[1], u: 0.55, y: 1.2, s: 1.8 },
    { text: 'CRASH', fill: piecePalette[2], u: 0.8, y: 1.2, s: 1.4 },
  ] }), 36, 2.4, FX, 1.2, PK[1] + 0.31, 0);
  // the M sign at the top of the park stairs
  {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), steel); post.position.set(47, 1.5, -38); scene.add(post);
    const mMat2 = sign(1, 1, (x, w, h) => { x.fillStyle = '#c8191d'; x.fillRect(0, 0, w, h); x.fillStyle = '#f1ece4'; fit(x, 'M', h * 0.7, w * 0.78); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('M', w / 2, h * 0.53); });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), mMat2); cube.position.set(47, 3.3, -38); scene.add(cube);
  }

  function update(dt) {
    waterT.offset.y -= dt * 0.4;
    fountain.step?.(dt);
    if (fountain.water) fountain.water.offset.x += dt * 0.05;
    // the train: a long wait, a warning, then it comes through the station
    if (!T.on) {
      T.wait -= dt;
      if (T.wait <= 3 && T.warn === 0) { T.warn = 1; T.onWarn?.(); }
      warnLight.intensity = T.warn ? (Math.sin(T.wait * 12) > 0 ? 16 : 0) : 0;
      if (T.wait <= 0) {
        T.on = true; T.warn = 0; warnLight.intensity = 0;
        T.x = T.dir > 0 ? U[0] - TRAIN_LEN - 6 : U[2] + 6;
        train.visible = true;
        train.scale.x = 1;
        beam.position.set(T.dir > 0 ? 18.6 + 7 : -7, PIT + 1.4, 0);
      }
    } else {
      T.x += T.dir * TRAIN_SPEED * dt;
      train.position.x = T.x + 4.5;
      if ((T.dir > 0 && T.x > U[2] + 6) || (T.dir < 0 && T.x + TRAIN_LEN < U[0] - 6)) {
        T.on = false; train.visible = false; T.dir = -T.dir; T.wait = 20 + Math.random() * 12;
      }
    }
    T.x0 = T.x - 0.2; T.x1 = T.x + TRAIN_LEN + 0.2;
  }
  // where the train is, for the game to check against the skater
  const trainHits = (p) => T.on && p.z > ZONES.pit[1] && p.z < ZONES.pit[3] && p.y < T.top && p.x > T.x0 && p.x < T.x1;

  return { update, train: T, trainHits, zones: ZONES };
}
