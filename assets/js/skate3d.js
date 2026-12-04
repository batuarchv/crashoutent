// Crash Out — 3D skate park. The standing clay figure rides a board through a concrete park,
// seen from a fixed third-person chase camera. Ollie, spin, flip and grind for skill points;
// a trick combo is banked on a clean landing and lost on a bail. Touch a bomb and you blow up.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { addClay, loadMascot, RIDER } from './mascot.js?v=2';

const panel = document.getElementById('oyun');
const canvas = panel?.querySelector('.game__canvas');
if (canvas) {
  // build the scene only when the player gets close to the game
  let booted = false;
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || booted) return;
    booted = true;
    init().catch((err) => { console.error(err); panel.classList.add('no-game'); });
  }, { rootMargin: '60% 0px' }).observe(panel);
}

// ---------- tuning ----------
const A = 30;              // arena half size (m)
const G = 20;              // gravity
const STEP = 1 / 120;      // fixed physics step
const TURN = 2.1;          // ground steering (rad/s)
const SPIN = 3 * Math.PI;  // air spin (rad/s)
const PUSH = 7, MAX = 13, CRUISE = 10;
const OLLIE = 6.8;
const FLIP_TIME = 0.42;
const BOMB_R = 0.55, BODY_R = 0.42, CLEAR = 1.0;
const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);

async function init() {
  const $ = (s) => panel.querySelector(s);
  const scoreEl = $('.game__score'), bestEl = $('.game__best'), hintEl = $('.game__hint');
  const comboEl = $('.game__combo'), msgEl = $('.game__msg'), pad = $('.game__pad');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  hintEl.textContent = coarse
    ? '◀ ▶ dön · ollie · havada ◀ ▶ spin, flip'
    : 'WASD / oklar sür · boşluk ollie · havada ← → spin, ↑ ↓ flip';
  if (coarse) pad.hidden = false;

  // ---------- renderer, light ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 20, 58);        // the park dissolves into the black page
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 120);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1a1a, 0.35));
  const sun = new THREE.DirectionalLight(0xfff1e4, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1);
  rim.position.set(-10, 8, -14);
  scene.add(rim);

  // ---------- materials: matte clay and concrete ----------
  const mat = (color, clay = {}, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, ...extra });
    addClay(m, clay);
    return m;
  };
  const concrete = { tone: 0.07, lumps: 0.0015, grit: 0.0007, scale: 0.5 };
  const M = {
    ramp: mat('#5e5954', concrete),
    ledge: mat('#6a645e', concrete),
    wall: mat('#1f1d1c', concrete),
    coping: mat('#cc3300', { tone: 0.03 }),
    metal: mat('#5d5955', { tone: 0.04 }),
    ink: mat('#232020', { tone: 0.05 }),
    deck: mat('#1d1b1b', { tone: 0.04 }),
    under: mat('#cf5530', { tone: 0.03 }),
    cream: mat('#e2ddd3', { tone: 0.03 }),
  };
  const spark = new THREE.MeshBasicMaterial({ color: '#ffb35c' });
  const ringMat = new THREE.MeshBasicMaterial({ color: '#cc3300', transparent: true, opacity: 0.5, depthWrite: false });
  const shadowy = (o) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

  // ground: concrete slabs with seams every 4 m
  const seam = document.createElement('canvas');
  seam.width = seam.height = 256;
  const sc = seam.getContext('2d');
  sc.fillStyle = '#fff'; sc.fillRect(0, 0, 256, 256);
  sc.fillStyle = '#a8a39e'; sc.fillRect(0, 0, 256, 3); sc.fillRect(0, 0, 3, 256);
  const seamTex = new THREE.CanvasTexture(seam);
  seamTex.wrapS = seamTex.wrapT = THREE.RepeatWrapping;
  seamTex.repeat.set(A / 2, A / 2);
  seamTex.colorSpace = THREE.SRGBColorSpace;
  seamTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const groundMat = mat('#2b2826', { tone: 0.09, lumps: 0.001, grit: 0.0008, scale: 0.35 }, { map: seamTex });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2 * A), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------- park: every solid is a profile extruded across its width ----------
  // An element's height is prof(lz) inside its footprint (local z along `a`, width W across).
  const els = [], rails = [];
  function addEl(o, material, solid = true) {
    o.c = Math.cos(o.a); o.s = Math.sin(o.a);
    if (solid) els.push(o);
    const shape = new THREE.Shape();
    const pts = [[o.z0, 0], ...o.xs.map((lz) => [lz, o.prof(lz)]), [o.z1, 0]];
    let prev = null;
    pts.forEach(([x, y], i) => {
      if (prev && Math.abs(prev[0] - x) < 1e-6 && Math.abs(prev[1] - y) < 1e-6) return;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
      prev = [x, y];
    });
    const geo = new THREE.ExtrudeGeometry(shape, { depth: o.W, bevelEnabled: false, curveSegments: 1 });
    geo.rotateY(-Math.PI / 2);
    geo.translate(o.W / 2, 0, 0);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(o.cx, 0, o.cz);
    mesh.rotation.y = o.a;
    scene.add(shadowy(mesh));
    return mesh;
  }
  function H(x, z) {
    let h = 0;
    for (const o of els) {
      const dx = x - o.cx, dz = z - o.cz;
      const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
      if (Math.abs(lx) <= o.W / 2 && lz >= o.z0 && lz <= o.z1) { const v = o.prof(lz); if (v > h) h = v; }
    }
    return h;
  }
  const coping = (mesh, W, lz, h) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, W, 10), M.coping);
    c.rotation.z = Math.PI / 2;
    c.position.set(0, h, lz);
    mesh.add(shadowy(c));
  };
  const kicker = (cx, cz, a, W = 3, L = 3.2, Hk = 1.1) => {
    const prof = (lz) => Hk * Math.pow(Math.max(0, (lz + L / 2) / L), 1.7);
    const xs = Array.from({ length: 17 }, (_, i) => -L / 2 + (L * i) / 16);
    coping(addEl({ cx, cz, a, W, z0: -L / 2, z1: L / 2, xs, prof }, M.ramp), W, L / 2 - 0.04, Hk);
  };
  const funbox = (cx, cz, a, P = 5, R = 2.6, Hf = 0.9, W = 4) => {
    const prof = (lz) => (Math.abs(lz) <= P / 2 ? Hf : Hf * (1 - (Math.abs(lz) - P / 2) / R));
    const m = addEl({ cx, cz, a, W, z0: -P / 2 - R, z1: P / 2 + R, xs: [-P / 2 - R, -P / 2, P / 2, P / 2 + R], prof }, M.ramp);
    coping(m, W, -P / 2, Hf); coping(m, W, P / 2, Hf);
  };
  const bankRamp = () => {
    const D = 7, S = 4, Hb = 2.2;
    const prof = (lz) => (lz < -D / 2 + S ? (Hb * (lz + D / 2)) / S : Hb);
    coping(addEl({ cx: 0, cz: -A + D / 2, a: Math.PI, W: 36, z0: -D / 2, z1: D / 2, xs: [-D / 2, -D / 2 + S, D / 2], prof }, M.ramp), 36, -D / 2 + S, Hb);
  };
  const railData = (ax, az, bx, bz, h) => {
    const len = Math.hypot(bx - ax, bz - az);
    return { ax, az, ux: (bx - ax) / len, uz: (bz - az) / len, len, h };
  };
  const ledge = (ax, az, bx, bz, h = 0.5, W = 0.9) => {
    const r = railData(ax, az, bx, bz, h);
    const m = addEl({ cx: (ax + bx) / 2, cz: (az + bz) / 2, a: Math.atan2(r.ux, r.uz), W, z0: -r.len / 2, z1: r.len / 2, xs: [-r.len / 2, r.len / 2], prof: () => h }, M.ledge);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, r.len), M.coping);
      e.position.set(s * (W / 2 - 0.03), h - 0.03, 0);
      m.add(shadowy(e));
    }
    rails.push(r);
  };
  const rail = (ax, az, bx, bz, h = 0.6) => {
    const r = railData(ax, az, bx, bz, h);
    rails.push(r);
    const g = new THREE.Group();
    g.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    g.rotation.y = Math.atan2(r.ux, r.uz);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, r.len, 12), M.coping);
    bar.rotation.x = Math.PI / 2;
    bar.position.y = h;
    g.add(bar);
    const n = Math.max(2, Math.round(r.len / 3) + 1);
    for (let i = 0; i < n; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 8), M.metal);
      post.position.set(0, h / 2, -r.len / 2 + 0.3 + ((r.len - 0.6) * i) / (n - 1));
      g.add(post);
    }
    scene.add(shadowy(g));
  };
  // low perimeter wall (visual; the arena edge is enforced in code), taller behind the bank deck
  const wall = (cx, cz, a, h) => addEl({ cx, cz, a, W: 2 * A + 2, z0: -0.5, z1: 0.5, xs: [-0.5, 0.5], prof: () => h }, M.wall, false);
  wall(0, -A - 0.5, 0, 2.9); wall(0, A + 0.5, 0, 1.2); wall(-A - 0.5, 0, Math.PI / 2, 1.2); wall(A + 0.5, 0, Math.PI / 2, 1.2);

  kicker(0, 6, Math.PI);
  kicker(-17, -4, Math.PI / 2);
  kicker(18, 10, -Math.PI / 2);
  kicker(14, -13, Math.PI * 0.75);
  funbox(0, -12, Math.PI / 2);
  rail(-1.9, -12, 1.9, -12, 1.35);
  bankRamp();
  ledge(11, 20, 23, 20);
  ledge(-20, -20, -20, -8);
  rail(-12, 10, -12, 22);
  rail(6, -2, 16, -2);

  // ---------- bombs ----------
  const bombGeo = new THREE.SphereGeometry(BOMB_R, 32, 20);
  const capGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.12, 16);
  const fuseGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8);
  const sparkGeo = new THREE.SphereGeometry(0.07, 10, 8);
  const ringGeo = new THREE.RingGeometry(0.82, 0.92, 48).rotateX(-Math.PI / 2);
  const STATIC = [[4, -4], [-9, 2], [12, 4], [-20, 16], [22, -6], [-6, -20], [9, 25]];
  const LANES = [
    [-16, -17.5, 24, -17.5, 3.2], [26, -21, 26, 25, 4], [-8, 14, 8, 14, 3.6], [-26, -20, -26, 24, 3.4],
  ];
  let bombs = [];
  function makeBomb(x, z, lane = null) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bombGeo, M.ink); body.position.y = BOMB_R;
    const cap = new THREE.Mesh(capGeo, M.metal); cap.position.y = BOMB_R * 2;
    const fuse = new THREE.Mesh(fuseGeo, M.cream); fuse.position.set(0.04, BOMB_R * 2 + 0.17, 0); fuse.rotation.z = -0.3;
    const sp = new THREE.Mesh(sparkGeo, spark); sp.position.set(0.09, BOMB_R * 2 + 0.31, 0);
    g.add(body, cap, fuse, sp);
    shadowy(g);
    sp.castShadow = false;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.012;
    scene.add(g, ring);
    const b = { g, ring, sp, x, z, lane, s: 0, dir: 1, alive: true, seed: Math.random() * 10 };
    place(b);
    bombs.push(b);
    return b;
  }
  function place(b) {
    b.g.position.set(b.x, H(b.x, b.z), b.z);
    b.ring.position.set(b.x, b.g.position.y + 0.012, b.z);
  }
  function addRoller() {
    const [ax, az, bx, bz, v] = LANES[bombs.filter((b) => b.lane).length % LANES.length];
    const b = makeBomb(ax, az, { ax, az, bx, bz, v, len: Math.hypot(bx - ax, bz - az) });
    b.s = Math.random() * b.lane.len;
  }
  function clearBombs() { bombs.forEach((b) => scene.remove(b.g, b.ring)); bombs = []; }
  function layBombs() {
    clearBombs();
    STATIC.forEach(([x, z]) => makeBomb(x, z));
    addRoller(); addRoller();
  }

  // ---------- the rider: board + clay head ----------
  const rig = new THREE.Group();
  const lean = new THREE.Group();
  const boardSpin = new THREE.Group();
  const headG = new THREE.Group();
  rig.add(lean);
  lean.add(boardSpin, headG);
  scene.add(rig);
  const BS = 1.3;                      // board scale (cartoon proportions next to the big head)
  boardSpin.position.y = 0.1 * BS;
  boardSpin.scale.setScalar(BS);
  {
    const deckShape = (w, l, r) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, -l / 2 + r);
      s.absarc(0, -l / 2 + r, w / 2, Math.PI, TAU, false);
      s.lineTo(w / 2, l / 2 - r);
      s.absarc(0, l / 2 - r, w / 2, 0, Math.PI, false);
      s.closePath();
      return s;
    };
    const deckGeo = new THREE.ExtrudeGeometry(deckShape(0.24, 0.84, 0.12), { depth: 0.022, bevelEnabled: false, curveSegments: 12 }).rotateX(-Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, M.deck); deck.position.y = 0.012;
    const under = new THREE.Mesh(deckGeo, M.under); under.scale.y = 0.4; under.position.y = 0.002;
    boardSpin.add(deck, under);
    const wheelGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.034, 14).rotateZ(Math.PI / 2);
    for (const z of [-0.28, 0.28]) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.035, 0.05), M.metal);
      truck.position.set(0, -0.03, z);
      boardSpin.add(truck);
      for (const x of [-0.1, 0.1]) {
        const w = new THREE.Mesh(wheelGeo, M.cream);
        w.position.set(x, -0.066, z);
        boardSpin.add(w);
      }
    }
    shadowy(boardSpin);
  }
  // the standing figure, sideways on the board (regular stance: left foot forward), joints on its legs
  const { model: fig, flame, flameCore } = await loadMascot(RIDER);
  const J = {};
  fig.traverse((o) => { J[o.name] = o; });
  const FIG_H = 1.75;
  {
    const box = new THREE.Box3().setFromObject(fig);
    fig.scale.setScalar(FIG_H / box.getSize(new THREE.Vector3()).y);
    fig.rotation.y = -Math.PI / 2;
    fig.position.y = 0.155 * BS;                              // soles on the deck
    headG.add(shadowy(fig));
  }
  const HIP_Y = J.hips.position.y;
  const L1 = J.shin_l.position.length(), L2 = J.foot_l.position.length();   // thigh and shin lengths
  // crouch 0..1 bends the knees and keeps the soles on the deck; tuck pulls the knees up in the air
  function pose(crouch, tuck, look) {
    const k = 0.42 + 0.7 * crouch + 0.9 * tuck, a = 0.36;
    for (const [s, sg] of [['l', 1], ['r', -1]]) {
      J['thigh_' + s].rotation.set(-k / 2, 0, sg * a);
      J['shin_' + s].rotation.set(k, 0, 0);
      J['foot_' + s].rotation.set(-k / 2, 0, -sg * a);
    }
    const drop = (L1 + L2) * (1 - Math.cos(k / 2) * Math.cos(a));
    J.hips.position.y = HIP_Y - drop;
    J.torso.rotation.x = 0.12 + 0.22 * crouch + 0.2 * tuck;
    J.head.rotation.set(-0.1 - 0.1 * crouch, look, 0);
  }
  const flameBase = flame ? 0.18 : 1, coreBase = flameCore ? flameCore.material.emissiveIntensity : 1;
  let crouchNow = 0, tuckNow = 0;

  // ---------- explosion ----------
  const SH = 120;
  const shards = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), SH);
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shards.castShadow = true;
  shards.frustumCulled = false;
  const palette = ['#2f4699', '#cf5530', '#2b2727', '#2b2727', '#e2ddd3', '#d4542c', '#1d1b1b'].map((c) => new THREE.Color(c));
  for (let i = 0; i < SH; i++) shards.setColorAt(i, palette[i % palette.length]);
  shards.count = 0;
  scene.add(shards);
  const shardData = Array.from({ length: SH }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const smoke = Array.from({ length: 16 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#3b3735', transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false;
    scene.add(s);
    return { s, v: new THREE.Vector3(), k: 1 };
  });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffd29a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const fire = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#cc3300', transparent: true, depthWrite: false }));
  flash.visible = fire.visible = false;
  const boom = new THREE.PointLight(0xff7a3a, 0, 22, 1.2);
  scene.add(flash, fire, boom);
  const dummy = new THREE.Object3D();
  let fxT = -1, shake = 0;
  const origin = new THREE.Vector3();
  function explode(at) {
    origin.copy(at);
    fxT = 0;
    shake = reduced ? 0 : 0.7;
    shardData.forEach((d) => {
      d.p.set(at.x + (Math.random() - 0.5) * 0.6, at.y + 0.3 + Math.random() * 0.8, at.z + (Math.random() - 0.5) * 0.6);
      const a = Math.random() * TAU, up = 0.35 + Math.random() * 0.9, sp = 4 + Math.random() * 8;
      d.v.set(Math.cos(a) * sp, up * sp, Math.sin(a) * sp);
      d.r.set(Math.random() * TAU, Math.random() * TAU, 0);
      d.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
      d.s = 0.6 + Math.random() * 1.3;
    });
    shards.count = SH;
    smoke.forEach((m) => {
      m.s.visible = true;
      m.s.position.set(at.x + (Math.random() - 0.5) * 1.2, at.y + 0.4 + Math.random(), at.z + (Math.random() - 0.5) * 1.2);
      m.v.set((Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4);
      m.k = 0.8 + Math.random() * 0.8;
    });
    flash.position.copy(at).y += 0.6;
    fire.position.copy(flash.position);
    boom.position.copy(flash.position);
  }
  function updateFx(dt) {
    if (fxT < 0) return;
    fxT += dt;
    const f1 = Math.min(1, fxT / 0.35), f2 = Math.min(1, fxT / 0.75);
    flash.visible = f1 < 1; flash.scale.setScalar(0.4 + 4.2 * ease(f1)); flash.material.opacity = 1 - f1;
    fire.visible = f2 < 1; fire.scale.setScalar(0.4 + 2.8 * ease(f2)); fire.material.opacity = 0.9 * (1 - f2);
    boom.intensity = 70 * Math.max(0, 1 - fxT / 0.7);
    const fade = fxT > 3 ? Math.max(0, 1 - (fxT - 3) / 1.4) : 1;
    shardData.forEach((d, i) => {
      d.v.y -= G * dt;
      d.p.addScaledVector(d.v, dt);
      const gh = H(d.p.x, d.p.z) + 0.06;
      if (d.p.y < gh) { d.p.y = gh; d.v.y *= -0.32; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.6); }
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      dummy.position.copy(d.p); dummy.rotation.copy(d.r); dummy.scale.setScalar(d.s * fade);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    });
    shards.instanceMatrix.needsUpdate = true;
    smoke.forEach((m) => {
      m.s.position.addScaledVector(m.v, dt);
      m.v.multiplyScalar(1 - dt * 0.8);
      m.s.scale.setScalar((1 + fxT * 2.6) * m.k);
      m.s.material.opacity = 0.6 * Math.max(0, 1 - fxT / 2.6);
    });
    if (fxT > 4.5) { fxT = -1; shards.count = 0; smoke.forEach((m) => { m.s.visible = false; }); }
  }

  // ---------- state ----------
  const p = new THREE.Vector3();
  const vel = new THREE.Vector3();
  let state = 'idle';                // idle | run | dead | over
  let mode = 'ground';               // ground | air | grind | bail
  let heading = Math.PI, offset = 0, speed = 0, lastVy = 0, steerNow = 0;
  let airT = 0, spinAcc = 0, flipping = false, flipT = 0, flipDir = 1, flipName = '';
  let grind = null, bailT = 0, squash = 0, hopped = new Set();
  let tricks = [], score = 0, rollerT = 0, runT = 0;
  let best = Number(localStorage.getItem('co-skate3d-best') || 0);
  bestEl.textContent = best;

  function reset() {
    p.set(0, 0, 22); vel.set(0, 0, 0);
    heading = Math.PI; offset = 0; speed = 0; lastVy = 0;
    mode = 'ground'; flipping = false; grind = null; tricks = [];
    score = 0; scoreEl.textContent = '0';
    rollerT = 20; runT = 0;
    rig.visible = true;
    layBombs();
    renderCombo();
  }

  // ---------- tricks and score ----------
  const addTrick = (name, pts) => { tricks.push({ name, pts }); renderCombo(); };
  function addSpin() {
    const n = Math.round(spinAcc / Math.PI);
    if (n >= 1) addTrick(String(n * 180), n * 100 + (n - 1) * 50);
    spinAcc = 0;
  }
  function liveTricks() {
    const list = tricks.slice();
    if (mode === 'air' && spinAcc > Math.PI * 0.85) list.push({ name: String(Math.round(spinAcc / Math.PI) * 180), pts: 0 });
    if (mode === 'grind') list.push({ name: grind.name, pts: Math.round(100 + grind.t * 250) });
    return list;
  }
  function renderCombo() {
    const list = liveTricks();
    if (!list.length) { comboEl.textContent = ''; return; }
    const sum = list.reduce((s, t) => s + t.pts, 0);
    comboEl.textContent = `${list.map((t) => t.name).join(' + ')}  ${sum} × ${list.length}`;
  }
  function bank() {
    if (!tricks.length) return;
    const pts = tricks.reduce((s, t) => s + t.pts, 0) * tricks.length;
    score += pts;
    scoreEl.textContent = score;
    tricks = [];
    renderCombo();
    say(`+${pts}`);
  }
  let msgTimer = 0;
  function say(text, hold = 0.9, lang = 'en') {
    msgEl.lang = lang;
    msgEl.textContent = text;
    msgEl.classList.remove('is-on'); void msgEl.offsetWidth; msgEl.classList.add('is-on');
    clearTimeout(msgTimer);
    if (hold) msgTimer = setTimeout(() => msgEl.classList.remove('is-on'), hold * 1000);
  }

  // ---------- movement ----------
  const fwd = (h) => [Math.sin(h), Math.cos(h)];
  function enterAir(vy) {
    const [fx, fz] = fwd(heading);
    vel.set(fx * speed, vy, fz * speed);
    mode = 'air'; airT = 0; spinAcc = 0; flipping = false; hopped = new Set();
  }
  function ollie() {
    if (mode === 'ground') { squash = -0.12; enterAir(OLLIE + Math.max(0, lastVy) * 0.5); }
    else if (mode === 'grind') endGrind(OLLIE * 0.9);
  }
  function flip(dir, name) {
    if (mode !== 'air' || flipping) return;
    flipping = true; flipT = 0; flipDir = dir; flipName = name;
  }
  // bounce off a step or wall: reflect the horizontal velocity about the surface's uphill direction
  function bounce(nx, nz) {
    const e = 0.25;
    let gx = H(nx + e, nz) - H(nx - e, nz), gz = H(nx, nz + e) - H(nx, nz - e);
    const gl = Math.hypot(gx, gz);
    let [vx, vz] = fwd(heading); vx *= speed; vz *= speed;
    if (gl < 1e-4) { vx = -vx; vz = -vz; }
    else {
      gx /= gl; gz /= gl;
      const d = vx * gx + vz * gz;
      if (d > 0) { vx -= 2 * d * gx; vz -= 2 * d * gz; }
    }
    heading = Math.atan2(vx, vz);
    speed = Math.hypot(vx, vz) * 0.45;
  }
  function arenaClamp(v) {
    const L = A - 0.45;
    let hit = false;
    if (Math.abs(p.x) > L) { p.x = Math.sign(p.x) * L; v[0] = -Math.sign(p.x) * Math.abs(v[0]) * 0.5; hit = true; }
    if (Math.abs(p.z) > L) { p.z = Math.sign(p.z) * L; v[1] = -Math.sign(p.z) * Math.abs(v[1]) * 0.5; hit = true; }
    return hit;
  }

  const keys = new Set(), touch = { left: false, right: false, up: false, down: false };
  const KEYS = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], jump: ['Space'] };
  const held = (a) => touch[a] || KEYS[a].some((c) => keys.has(c));

  function stepGround(dt) {
    const steer = (held('left') ? 1 : 0) - (held('right') ? 1 : 0);
    steerNow += (steer - steerNow) * Math.min(1, dt * 10);
    heading += steerNow * TURN * dt;
    if (held('up')) speed = Math.min(MAX, speed + PUSH * dt);
    else if (coarse && speed < CRUISE) speed = Math.min(CRUISE, speed + PUSH * 0.8 * dt);
    if (held('down') && !coarse) speed = Math.max(0, speed - 14 * dt);
    speed = Math.max(0, speed - 0.45 * dt);
    let [fx, fz] = fwd(heading);
    // gravity along the slope: uphill slows, downhill speeds up; stall on the bank and roll back fakie
    const slope = (H(p.x + fx * 0.3, p.z + fz * 0.3) - H(p.x - fx * 0.3, p.z - fz * 0.3)) / 0.6;
    speed -= G * 0.7 * slope * dt;
    if (speed < 0) { heading += Math.PI; offset = wrap(offset + Math.PI); speed = -speed; [fx, fz] = fwd(heading); }
    const nx = p.x + fx * speed * dt, nz = p.z + fz * speed * dt;
    const nh = H(nx, nz);
    if (nh - p.y > 0.3) { bounce(nx, nz); return; }
    for (const r of rails) {                       // rails are solid when you roll into them
      const s = (nx - r.ax) * r.ux + (nz - r.az) * r.uz;
      if (s < -0.1 || s > r.len + 0.1 || p.y > r.h - 0.2) continue;
      const qx = r.ax + r.ux * s, qz = r.az + r.uz * s;
      if (Math.hypot(nx - qx, nz - qz) < 0.3 && r.h - H(qx, qz) > 0.3) {
        let vx = fx * speed, vz = fz * speed;
        const d = vx * -r.uz + vz * r.ux;
        vx -= 2 * d * -r.uz; vz -= 2 * d * r.ux;
        heading = Math.atan2(vx, vz); speed *= 0.45;
        return;
      }
    }
    const pathY = p.y + lastVy * dt;
    if (lastVy > 1.2 && pathY - nh > 0.08) { p.x = nx; p.z = nz; enterAir(lastVy); return; }   // off a lip
    if (p.y - nh > 0.25) { p.x = nx; p.z = nz; enterAir(Math.min(0, lastVy)); return; }          // off a ledge
    lastVy = (nh - p.y) / dt;
    p.set(nx, nh, nz);
    const v = [fx * speed, fz * speed];
    if (arenaClamp(v)) { heading = Math.atan2(v[0], v[1]); speed = Math.hypot(v[0], v[1]); }
  }

  function stepAir(dt) {
    airT += dt;
    const prevY = p.y;
    vel.y -= G * dt;
    p.addScaledVector(vel, dt);
    const v = [vel.x, vel.z];
    if (arenaClamp(v)) { vel.x = v[0]; vel.z = v[1]; heading = Math.atan2(vel.x, vel.z); }
    const spin = (held('left') ? 1 : 0) - (held('right') ? 1 : 0);
    offset += spin * SPIN * dt;
    spinAcc += Math.abs(spin) * SPIN * dt;
    if (flipping) {
      flipT += dt / FLIP_TIME;
      if (flipT >= 1) { flipping = false; flipT = 0; addTrick(flipName, 150); }
    }
    for (const b of bombs) {
      if (!b.alive || hopped.has(b)) continue;
      if (Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z) < 1.2 && p.y - b.g.position.y >= CLEAR) { hopped.add(b); addTrick('Bomb Hop', 150); }
    }
    if (vel.y < 0 && tryGrind(prevY)) return;
    const h = H(p.x, p.z);
    if (p.y > h) return;
    if (h - prevY > 0.3) {                         // flew into the side of something
      p.x -= vel.x * dt; p.z -= vel.z * dt; p.y = prevY;
      const e = 0.25, nx = p.x + vel.x * dt * 4, nz = p.z + vel.z * dt * 4;
      let gx = H(nx + e, nz) - H(nx - e, nz), gz = H(nx, nz + e) - H(nx, nz - e);
      const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
      const d = vel.x * gx + vel.z * gz;
      if (d > 0) { vel.x = (vel.x - 2 * d * gx) * 0.45; vel.z = (vel.z - 2 * d * gz) * 0.45; }
      heading = Math.atan2(vel.x, vel.z);
      return;
    }
    land(h);
  }

  function land(h) {
    p.y = h;
    const rel = wrap(offset), fakie = Math.abs(rel) > Math.PI / 2;
    const err = fakie ? Math.PI - Math.abs(rel) : Math.abs(rel);
    speed = Math.hypot(vel.x, vel.z);
    heading = Math.atan2(vel.x, vel.z);
    if (err > 0.65 || (flipping && flipT < 0.8)) { bail(); return; }
    if (flipping) { flipping = false; addTrick(flipName, 150); }
    addSpin();
    if (airT > 1.1) addTrick('Big Air', 100);
    offset = fakie ? Math.PI : 0;
    mode = 'ground'; lastVy = 0; squash = 0.22;
    bank();
  }

  function tryGrind(prevY) {
    const sp = Math.hypot(vel.x, vel.z);
    if (sp < 1) return false;
    for (const r of rails) {
      const s = (p.x - r.ax) * r.ux + (p.z - r.az) * r.uz;
      if (s < 0.2 || s > r.len - 0.2) continue;
      const qx = r.ax + r.ux * s, qz = r.az + r.uz * s;
      if (Math.hypot(p.x - qx, p.z - qz) > 0.45) continue;
      if (!(prevY >= r.h - 0.02 && p.y <= r.h + 0.12)) continue;
      const dot = (vel.x * r.ux + vel.z * r.uz) / sp;
      if (Math.abs(dot) < 0.6) continue;
      const dir = Math.sign(dot);
      const railYaw = Math.atan2(r.ux * dir, r.uz * dir);
      const rel = wrap(heading + offset - railYaw);
      addSpin();
      if (flipping) { if (flipT > 0.8) addTrick(flipName, 150); flipping = false; }
      const straight = Math.abs(rel) < 0.6 || Math.abs(rel) > Math.PI - 0.6;
      grind = { r, s, dir, t: 0, name: straight ? '50-50' : 'Boardslide' };
      offset = straight ? (Math.abs(rel) < 0.6 ? 0 : Math.PI) : Math.sign(rel) * Math.PI / 2;
      heading = railYaw;
      speed = Math.max(4, sp * Math.abs(dot));
      p.set(qx, r.h, qz);
      mode = 'grind';
      squash = 0.12;
      return true;
    }
    return false;
  }
  function stepGrind(dt) {
    const g = grind;
    g.t += dt;
    g.s += g.dir * speed * dt;
    speed = Math.max(3.5, speed - 0.6 * dt);
    if (g.s <= 0 || g.s >= g.r.len) { endGrind(1.5); return; }
    p.set(g.r.ax + g.r.ux * g.s, g.r.h, g.r.az + g.r.uz * g.s);
  }
  function endGrind(vy) {
    addTrick(grind.name, Math.round(100 + grind.t * 250));
    grind = null;
    offset = Math.abs(wrap(offset)) > Math.PI / 2 ? Math.PI : 0;
    enterAir(vy);
  }

  function bail() {
    mode = 'bail'; bailT = 0; flipping = false; spinAcc = 0;
    tricks = []; renderCombo();
    speed *= 0.3;
    say('Bail');
  }
  function stepBail(dt) {
    bailT += dt;
    speed = Math.max(0, speed - 4 * dt);
    const [fx, fz] = fwd(heading);
    const nx = p.x + fx * speed * dt, nz = p.z + fz * speed * dt;
    if (H(nx, nz) - p.y < 0.3) { p.x = nx; p.z = nz; p.y = H(nx, nz); }
    if (bailT > 1.1) { mode = 'ground'; offset = 0; lastVy = 0; }
  }

  function die(b) {
    state = 'dead';
    b.alive = false;
    scene.remove(b.g, b.ring);
    rig.visible = false;
    tricks = []; renderCombo();
    explode(new THREE.Vector3((p.x + b.g.position.x) / 2, p.y, (p.z + b.g.position.z) / 2));
    if (score > best) { best = score; localStorage.setItem('co-skate3d-best', best); bestEl.textContent = best; }
    panel.classList.add('is-over');
    say('Crash out', 0);
    setTimeout(() => { state = 'over'; say(coarse ? 'Dokun · tekrar' : 'Boşluk · tekrar', 0, 'tr'); panel.classList.remove('is-over'); }, 2200);
  }

  function stepBombs(dt, t) {
    for (const b of bombs) {
      if (!b.alive) continue;
      if (b.lane) {
        const L = b.lane;
        b.s += b.dir * L.v * dt;
        if (b.s > L.len) { b.s = L.len; b.dir = -1; } else if (b.s < 0) { b.s = 0; b.dir = 1; }
        b.x = L.ax + ((L.bx - L.ax) * b.s) / L.len;
        b.z = L.az + ((L.bz - L.az) * b.s) / L.len;
        place(b);
        b.g.rotation.z = Math.sin(t * 7 + b.seed) * 0.1;
      }
      if (state === 'run' && Math.hypot(p.x - b.x, p.z - b.z) < BOMB_R + BODY_R && p.y - b.g.position.y < CLEAR) die(b);
    }
  }

  function step(dt) {
    runT += dt;
    if (state === 'run') {
      if (mode === 'ground') stepGround(dt);
      else if (mode === 'air') stepAir(dt);
      else if (mode === 'grind') stepGrind(dt);
      else stepBail(dt);
      rollerT -= dt;
      if (rollerT <= 0 && bombs.filter((b) => b.lane).length < 7) { addRoller(); rollerT = 20; }
    }
    stepBombs(dt, runT);
    updateFx(dt);
  }

  // ---------- input ----------
  function press(a) {
    if (state === 'idle' || state === 'over') { if (a === 'jump') start(); return; }
    if (state !== 'run') return;
    if (a === 'jump') ollie();
    else if (a === 'up') flip(1, 'Kickflip');
    else if (a === 'down') flip(-1, 'Heelflip');
  }
  function start() {
    reset();
    state = 'run';
    msgEl.classList.remove('is-on');
    canvas.focus({ preventScroll: true });
  }
  let active = false, visible = false;
  addEventListener('keydown', (e) => {
    if (!active) return;
    const a = Object.keys(KEYS).find((k) => KEYS[k].includes(e.code));
    if (!a) return;
    if (state === 'run' || a === 'jump') e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) press(a);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', () => { if (state !== 'run') press('jump'); });
  pad.querySelectorAll('[data-act]').forEach((btn) => {
    const act = btn.dataset.act;
    const on = (e) => {
      e.preventDefault();
      if (act === 'left' || act === 'right') touch[act] = true;
      press(act === 'ollie' ? 'jump' : act === 'flip' ? 'up' : act);
    };
    const off = () => { if (act === 'left' || act === 'right') touch[act] = false; };
    btn.addEventListener('pointerdown', on);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => btn.addEventListener(ev, off));
  });

  // ---------- frame ----------
  let camYaw = heading, camY = 0;
  const look = new THREE.Vector3();
  function updateRig(dt, t) {
    rig.position.copy(p);
    rig.rotation.y = heading + offset;
    squash += (0 - squash) * Math.min(1, dt * 9);
    const [bx, bz] = fwd(heading + offset);
    let pitch = 0, roll = 0;
    if (mode === 'ground') {
      pitch = -Math.atan((H(p.x + bx * 0.4, p.z + bz * 0.4) - H(p.x - bx * 0.4, p.z - bz * 0.4)) / 0.8);
      roll = -steerNow * Math.min(1, speed / 10) * 0.28;
    } else if (mode === 'air') {
      pitch = THREE.MathUtils.clamp(-vel.y * 0.025, -0.3, 0.3) * Math.cos(offset);
    } else if (mode === 'grind') {
      roll = Math.sin(t * 9) * 0.05;
    } else {
      roll = Math.sin(bailT * 16) * 0.6 * Math.max(0, 1 - bailT);
      pitch = Math.sin(bailT * 11) * 0.3 * Math.max(0, 1 - bailT);
    }
    lean.rotation.x += (pitch - lean.rotation.x) * Math.min(1, dt * 12);
    lean.rotation.z += (roll - lean.rotation.z) * Math.min(1, dt * 10);
    const crouchT = (mode === 'grind' ? 0.45 : 0.15) + Math.max(0, squash) * 3 + (held('up') && mode === 'ground' ? 0.15 : 0);
    const tuckT = mode === 'air' ? Math.min(1, airT * 5) * (vel.y > -4 ? 1 : 0.4) : 0;
    crouchNow += (Math.min(1, crouchT) - crouchNow) * Math.min(1, dt * 12);
    tuckNow += (tuckT - tuckNow) * Math.min(1, dt * 10);
    pose(crouchNow, tuckNow, 1.15 - Math.min(1, Math.abs(steerNow)) * 0.15);
    boardSpin.rotation.z = flipping ? flipDir * TAU * ease(Math.min(1, flipT)) : 0;
    if (flame && !reduced) {
      const f = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 21.7) * 0.08 + Math.sin(t * 5.3) * 0.06;
      flame.material.emissiveIntensity = flameBase * f;
      if (flameCore) flameCore.material.emissiveIntensity = coreBase * (2 - f);
    }
    for (const b of bombs) b.sp.scale.setScalar(0.8 + Math.abs(Math.sin(t * 17 + b.seed)) * 0.6);
    ringMat.opacity = 0.35 + Math.sin(t * 4) * 0.15;
  }
  function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 3.2);
    camYaw += wrap(heading - camYaw) * k;
    camY += (p.y - camY) * (1 - Math.exp(-dt * 2.4));
    const [fx, fz] = fwd(camYaw);
    const L = A - 0.6;
    camera.position.set(
      THREE.MathUtils.clamp(p.x - fx * 5.6, -L, L),
      camY + 2.9,
      THREE.MathUtils.clamp(p.z - fz * 5.6, -L, L),
    );
    look.set(p.x + fx * 3.4, camY + 1.15, p.z + fz * 3.4);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      shake = Math.max(0, shake - dt * 1.2);
    }
    camera.lookAt(look);
    sun.position.set(p.x + 8, 16, p.z + 6);
    sun.target.position.set(p.x, 0, p.z);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 64 : 52;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  let last = performance.now(), acc = 0, raf = 0, clock = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    if (active) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n++ < 12) { step(STEP); acc -= STEP; }
      if (mode === 'air' || mode === 'grind') renderCombo();
    }
    updateRig(dt, clock);
    updateCamera(dt);
    renderer.render(scene, camera);
    raf = visible ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    active = e.intersectionRatio > 0.5;
    if (!active) keys.clear();
    if (visible && !raf) { last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); }
  }, { threshold: [0, 0.5, 1] }).observe(panel);

  reset();
  resize();
  say(coarse ? 'Dokun · başla' : 'Boşluk · başla', 0, 'tr');
  panel.classList.add('has-game');
  if (!raf) raf = requestAnimationFrame(frame);
}
