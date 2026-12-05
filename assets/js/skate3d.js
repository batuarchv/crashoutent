// Crash Out — skate park. A two-minute run in a walled lot at night, played like the old
// skateboarding games: charge and pop ollies, flip and grab with a direction, grind and manual on a
// balance meter, launch off the quarter pipes, link it all into one combo and bank it on a clean
// landing. Collect C-R-A-S-H, fill the special meter for the Crash Out. Touch a bomb and you blow up.
// Rendered at a low resolution with simple materials, so it looks like an old console and stays light.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPark, A } from './skate/park.js?v=11';
import { buildRider } from './skate/rider.js?v=4';
import { buildSky } from './skate/sky.js?v=8';
import * as art from './skate/art.js?v=2';
import { CATALOG, CATS, loadStore, deckArts, swatch, buildFx } from './skate/store.js?v=1';
import { buildSfx } from './skate/sfx.js?v=4';
import { buildMinimap } from './skate/minimap.js?v=1';
import { buildRain } from './skate/weather.js?v=2';
import { buildMusic } from './skate/music.js?v=1';
import { loadMissions, MISSIONS } from './skate/missions.js?v=4';
import { batchStatic } from './skate/batch.js?v=1';
import { buildSkyline } from './skate/skyline.js?v=3';
import { buildBoard } from './skate/board.js?v=3';

const panel = document.getElementById('oyun');
const canvas = panel?.querySelector('.game__canvas');
if (canvas) {
  let booted = false;
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || booted) return;
    booted = true;
    init().catch((err) => { console.error(err); panel.classList.add('no-game'); });
  }, { rootMargin: '60% 0px' }).observe(panel);
}

// ---------- tuning ----------
const G = 20, STEP = 1 / 120;
const TURN = 2.2, SPIN = 3.2 * Math.PI;
const PUSH = 7, MAX = 13, CRUISE = 9.5;
const OLLIE = 6.6;
const BOMB_R = 0.55, BODY_R = 0.42, CLEAR = 1.0;
const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
const PIXELS = 360;                                   // internal render height: chunky pixels, cheap frames

// tricks: the button plus a direction picks the trick
const FLIPS = { none: ['Kickflip', 100, 0.42], left: ['Heelflip', 100, 0.42], right: ['Pop Shove-it', 100, 0.36], up: ['360 Flip', 250, 0.52], down: ['Impossible', 200, 0.5] };
const GRABS = { none: 'Indy', left: 'Melon', right: 'Method', up: 'Nosegrab', down: 'Tailgrab' };
const GRINDS = { none: '50-50', left: 'Boardslide', right: 'Crooked', up: 'Nosegrind', down: '5-0' };

async function init() {
  const $ = (s) => panel.querySelector(s);
  const scoreEl = $('.game__score'), bestEl = $('.game__best'), hintEl = $('.game__hint'), timeEl = $('.game__time');
  const uprecEl = $('.game__uprec'), missionEl = $('.game__mission'), soundBtn = $('.game__sound');
  const comboEl = $('.game__combo'), msgEl = $('.game__msg'), pad = $('.game__pad');
  const specialEl = $('.game__special i'), balanceEl = $('.game__balance'), balanceNeedle = $('.game__balance i');
  const letterEls = [...panel.querySelectorAll('.game__letters b')];
  const coarse = matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (coarse) pad.hidden = false;
  // two ways to play: Kolay (the game catches you, balances for you and throws in specials) and Pro
  let easy = localStorage.getItem('co-skate3d-mode') !== 'pro';
  // the controls, said simply: a row of key chips under the game, and a picture card before it starts
  const HINTS = {
    keys: (pro) => [['↑', 'it'], ['← →', 'dön'], ['Space', pro ? 'basılı tut, bırak: zıpla' : 'zıpla'], ['J', 'flip'], ['K', 'grab'],
      ...(pro ? [['L', 'grind'], ['Q', 'özel']] : []), ['B', 'yürü'], ['F', 'dükkan'], ['R', 'kurtar'], ['N', 'şarkı'], ['H', 'yardım']],
    touch: (pro) => [['◀ ▶', 'dön'], ['Ollie', pro ? 'basılı tut, bırak' : 'zıpla'], ['Flip · Grab', 'havada'], ...(pro ? [['Grind', 'rayda']] : []), ['Yürü', 'kaykay elde'], ['↺', 'kurtar']],
    pad: (pro) => [['Sol çubuk', 'sür'], ['A / ✕', 'zıpla'], ['X / ▢', 'flip'], ['B / ◯', 'grab'], ...(pro ? [['Y / △', 'grind']] : []), ['L3', 'yürü'], ['LB', 'dükkan'], ['Select', 'kurtar']],
  };
  const hasPad = () => [...(navigator.getGamepads?.() || [])].some(Boolean);
  const input = () => (hasPad() ? 'pad' : coarse ? 'touch' : 'keys');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function showPadHint() {
    hintEl.textContent = '';
    for (const [k, v] of HINTS[input()](!easy)) { const c = el('span', 'game__chip'); c.append(el('kbd', null, k), ' ' + v); hintEl.append(c); }
    renderIntro();
  }
  // ---------- the how-to card ----------
  const intro = el('div', 'game__intro'); intro.hidden = true;
  panel.querySelector('.game__stage').append(intro);
  let introPaused = false;
  const caps = (...ks) => { const g = el('div', 'game__caps'); for (const k of ks) g.append(typeof k === 'string' ? el('kbd', null, k) : k); return g; };
  const wide = (k) => el('kbd', 'is-wide', k);
  const hot = (k) => el('kbd', 'is-hot', k);
  function arrows() {
    const g = el('div', 'game__arrows');
    for (const [k, a] of [['↑', 'u'], ['←', 'l'], ['↓', 'd'], ['→', 'r']]) { const c = el('kbd', null, k); c.style.gridArea = a; g.append(c); }
    return g;
  }
  function card(graphic, title, text) {
    const c = el('div', 'game__card');
    c.append(graphic, el('b', null, title), el('span', null, text));
    return c;
  }
  function appendInstall() {
    const inst = window.__coInstall;
    if (input() === 'touch' && inst?.can()) {
      const box = el('div', 'game__install');
      const txt = el('p', null); txt.append(el('b', null, 'Ana ekrana ekle'), el('span', null, inst.prompt ? 'Tam ekran oyna, daha akıcı.' : inst.ios ? 'Safari’de Paylaş → Ana Ekrana Ekle. Tam ekran, daha akıcı.' : 'Tarayıcı menüsü → Ana ekrana ekle. Tam ekran, daha akıcı.'));
      box.append(txt);
      if (inst.prompt) { const go = el('button', 'game__install-go', 'Ekle'); go.type = 'button'; go.addEventListener('click', (e) => { e.stopPropagation(); inst.how(); }); box.append(go); }
      const x = el('button', 'game__install-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Kapat');
      x.addEventListener('click', (e) => { e.stopPropagation(); localStorage.setItem('co-install', 'done'); box.remove(); });
      box.append(x);
      intro.append(box);
    }
  }
  function renderIntro() {
    const pro = !easy, how = input();
    intro.textContent = '';
    intro.classList.toggle('is-door', how === 'touch' && !document.documentElement.classList.contains('play'));
    if (intro.classList.contains('is-door')) {          // in the page on a phone: just the way in
      intro.append(el('h3', null, 'Crash Out Skate'), el('p', 'game__intro-mode', 'Tam ekran açılır · dik ya da yatay'));
      const go = el('span', 'game__play', 'Oyna'); intro.append(go);
      appendInstall();
      return;
    }
    intro.append(el('h3', null, 'Nasıl oynanır'), el('p', 'game__intro-mode', pro ? 'Pro · denge ve zamanlama sende' : 'Kolay · denge oyunda, raylara kendin oturursun'));
    appendInstall();
    const grid = el('div', 'game__cards');
    if (how === 'keys') {
      grid.append(
        card(arrows(), 'Sür', '↑ it · ← → dön · ↓ fren'),
        card(caps(wide('Space')), 'Zıpla', pro ? 'basılı tut, bırak: ollie' : 'bas: ollie'),
        card(caps('J', 'K', ...(pro ? ['L', 'Q'] : [])), 'Numara', pro ? 'havada J flip, K grab · L grind / manual · Q özel' : 'havada J flip · K grab'),
        card(caps(hot('B')), 'Yürü', 'kaykayı eline al, merdiven çık'),
        card(caps('F'), 'Dükkan', 'kapının önünde içeri gir'),
        card(caps('R'), 'Kurtar', 'takılınca güvenli yere dön'),
      );
    } else if (how === 'touch') {
      grid.append(
        card(caps('◀', '▶'), 'Dön', 'kaykay kendi gider'),
        card(caps(wide('Ollie')), 'Zıpla', pro ? 'basılı tut, bırak' : 'dokun'),
        card(caps('Flip', 'Grab', ...(pro ? ['Grind'] : [])), 'Numara', pro ? 'havada flip, grab · rayda grind' : 'havada dokun'),
        card(caps(hot('Yürü')), 'Yürü', 'kaykayı eline al'),
        card(caps('İçeri gir'), 'Dükkan', 'kapının önünde dokun'),
        card(caps('↺'), 'Kurtar', 'takılınca dokun'),
      );
    } else {
      grid.append(
        card(caps('Sol çubuk'), 'Sür', 'yukarı it · sağa sola dön'),
        card(caps(wide('A / ✕')), 'Zıpla', pro ? 'basılı tut, bırak' : 'bas'),
        card(caps('X', 'B', ...(pro ? ['Y'] : [])), 'Numara', pro ? 'X flip · B grab · Y grind' : 'havada X flip · B grab'),
        card(caps(hot('L3')), 'Yürü', 'sol çubuğa bas'),
        card(caps('LB'), 'Dükkan', 'kapının önünde'),
        card(caps('Select'), 'Kurtar', 'takılınca'),
      );
    }
    intro.append(grid);
    intro.append(el('p', 'game__intro-tip', 'Bombalara değme, üstünden atla · C-R-A-S-H harflerini topla · metroya dikkat'));
    intro.append(el('p', 'game__intro-go', how === 'touch' ? 'Dokun · başla' : how === 'pad' ? 'A / ✕ · başla' : introPaused ? 'H · devam' : 'Boşluk · başla'));
    if (how === 'keys') intro.append(el('p', 'game__intro-tip', 'P durdur · M ses · N sonraki şarkı · T skor tablosu · H bu ekran'));
  }
  function showIntro(v) {
    intro.hidden = !v; panel.classList.toggle('is-intro', v);
    if (v) { renderIntro(); msgEl.classList.remove('is-on'); }
  }
  function toggleIntro() {
    if (!intro.hidden) {
      showIntro(false);
      if (introPaused && state === 'pause') { introPaused = false; togglePause(); }
      else if (state === 'idle' || state === 'over') say(coarse ? 'Dokun · başla' : 'Boşluk · başla', 0, 'tr');
      return;
    }
    if (state === 'run') { togglePause(); introPaused = true; }
    showIntro(true);
  }
  intro.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.game__install')) return;
    e.preventDefault(); sfx.unlock();
    // phone, still in the page: the first tap opens the game full screen with the how-to card
    if (coarse && !document.documentElement.classList.contains('play')) { enterPlay(); renderIntro(); return; }
    if (introPaused) toggleIntro(); else if (state === 'idle' || state === 'over') press('jump');
  });
  showPadHint();
  addEventListener('gamepadconnected', showPadHint);
  addEventListener('gamepaddisconnected', showPadHint);

  // ---------- renderer: low resolution, no shadow maps ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 22, 62);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 260);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;   // only the clay skater uses it
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0x9aa0b4, 0x2a221c, 2.1));
  const moon = new THREE.DirectionalLight(0xb9c4ff, 1.1);
  moon.position.set(-12, 20, 8);
  const lamps = new THREE.DirectionalLight(0xffd2a0, 1.6);
  lamps.position.set(10, 18, -6);
  scene.add(moon, lamps);

  const park = await buildPark(scene, { anisotropy: 1 });
  const { H, hit, blocked, ceil, inside, rails, letters, blobMat } = park;
  const world = park.world;
  const batched = batchStatic(scene);                   // the static level: hundreds of meshes into a few dozen draws
  const skyline = buildSkyline(scene);                  // the city on the horizon and its landmark towers
  const sky = await buildSky(scene, { city: park.city }).catch((err) => { console.warn(err); return null; });
  const rain = buildRain(scene);
  let wetNow = 0;                                        // 0 dry .. 1 soaked: less grip, a darker shinier street
  const groundCol = park.M.ground.color.clone(), wetCol = new THREE.Color('#5d6a80');

  // ---------- the skater ----------
  const deckArt = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#cc3300'; x.fillRect(0, 0, 64, 256);
    x.save(); x.translate(32, 128); x.rotate(-Math.PI / 2);
    x.font = '800 22px "owners-xwide", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#0c0b0b'; x.fillText('CRASH//OUT', 0, 0);
    x.restore();
    return c;
  })();
  const rider = await buildRider(deckArt);
  // the shop: wallet, owned items, what the skater wears
  const store = loadStore();
  const decks = await deckArts().catch(() => ({}));
  const itemById = Object.fromEntries(CATALOG.map((i) => [i.id, i]));
  function applyLook() {
    const h = itemById[store.wear.hat], f = itemById[store.wear.fit];
    rider.setLook({ felt: h?.felt, cuff: h?.cuff, cloth: f?.cloth, deck: decks[store.wear.deck] || null });
  }
  applyLook();
  const fx = buildFx(scene);
  const sfx = buildSfx();
  const music = buildMusic();
  music.setMuted(sfx.muted);
  const missions = loadMissions();
  const rig = new THREE.Group(), lean = new THREE.Group();
  rig.add(lean); lean.add(rider.root);
  scene.add(rig);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), blobMat);
  blob.renderOrder = 2;
  scene.add(blob);

  // ---------- bombs with the Crash Out face ----------
  const bombGeo = new THREE.SphereGeometry(BOMB_R, 14, 10);
  const bombMat = new THREE.MeshLambertMaterial({ map: park.faceTex });
  const capGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.12, 8);
  const fuseGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.26, 5);
  const capMat = new THREE.MeshLambertMaterial({ color: '#cf5530' }), fuseMat = new THREE.MeshLambertMaterial({ color: '#ddd6c9' });
  const sparkTex = art.tex(art.glow('255,170,80'), { wrap: false, nearest: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: '#cc3300', transparent: true, opacity: 0.5, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.82, 0.92, 24).rotateX(-Math.PI / 2);
  const STATIC = [[4, -1], [-8, 2], [11, 6], [-16, 16], [18, -8], [-6, -18], [8, 22], [-20, -4], [40, -6], [52, 4], [36, -22, 3.4], [48, 5, -4.5], [39, 11, -4.5], [51, 30, -6.2], [13, -45], [30, -48], [-12, -58], [46, -60], [-2, -38], [35, -11.4, -4.5]];
  const LANES = [[-14, -13, 14, -13, 3.2], [20, -20, 20, 20, 3.8], [-8, 13, 8, 13, 3.4], [-23, -20, -23, 4, 3.2], [30, -9, 57, -9, 3.6], [33, 7, 58, 7, 3.0, -4.5], [31, -16, 44, -16, 3.0, 3.4], [-20, -62, 10, -62, 3.2], [36, -32, 36, -60, 3.4]];
  let bombs = [];
  function makeBomb(x, z, lane = null, lvl = 0) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bombGeo, bombMat); body.position.y = BOMB_R;
    const cap = new THREE.Mesh(capGeo, capMat); cap.position.y = BOMB_R * 2;
    const fuse = new THREE.Mesh(fuseGeo, fuseMat); fuse.position.set(0.04, BOMB_R * 2 + 0.17, 0); fuse.rotation.z = -0.3;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.position.set(0.09, BOMB_R * 2 + 0.32, 0); sp.scale.setScalar(0.4);
    g.add(body, cap, fuse, sp);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    scene.add(g, ring);
    const b = { g, ring, sp, x, z, lane, lvl, s: 0, dir: 1, alive: true, seed: Math.random() * 10 };
    place(b);
    bombs.push(b);
    return b;
  }
  function place(b) {
    b.g.position.set(b.x, H(b.x, b.z, b.lvl + 0.3), b.z);
    b.ring.position.set(b.x, b.g.position.y + 0.015, b.z);
  }
  function addRoller() {
    const [ax, az, bx, bz, v, lvl = 0] = LANES[bombs.filter((b) => b.lane).length % LANES.length];
    const b = makeBomb(ax, az, { ax, az, bx, bz, v, len: Math.hypot(bx - ax, bz - az) }, lvl);
    b.s = Math.random() * b.lane.len;
  }
  function layBombs() {
    bombs.forEach((b) => scene.remove(b.g, b.ring));
    bombs = [];
    STATIC.forEach(([x, z, lvl = 0]) => makeBomb(x, z, null, lvl));
    addRoller(); addRoller();
  }

  // ---------- explosion ----------
  const SH = 90;
  const shards = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshLambertMaterial(), SH);
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shards.frustumCulled = false;
  const palette = ['#2f4699', '#cf5530', '#2b2727', '#2b2727', '#e2ddd3', '#d4542c', '#1d1b1b'].map((c) => new THREE.Color(c));
  for (let i = 0; i < SH; i++) shards.setColorAt(i, palette[i % palette.length]);
  shards.count = 0;
  scene.add(shards);
  const shardData = Array.from({ length: SH }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
  const smokeTex = art.tex(art.glow('255,255,255'), { wrap: false, nearest: false });
  const smoke = Array.from({ length: 14 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#3b3735', transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; scene.add(s);
    return { s, v: new THREE.Vector3(), k: 1 };
  });
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffd29a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const fire = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#cc3300', transparent: true, depthWrite: false }));
  flash.visible = fire.visible = false;
  const boom = new THREE.PointLight(0xff7a3a, 0, 22, 1.2);
  scene.add(flash, fire, boom);
  const dummy = new THREE.Object3D();
  let fxT = -1, shake = 0;
  function explode(at) {
    fxT = 0;
    sfx.play('boom');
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
      m.k = 1.6 + Math.random() * 1.4;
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
      const gh = H(d.p.x, d.p.z, d.p.y) + 0.06;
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
  const p = new THREE.Vector3(), vel = new THREE.Vector3();
  let state = 'idle';                  // idle | run | pause | shop | dead | over
  let mode = 'ground';                 // ground | walk | air | grind | manual | bail
  let walkVy = 0, walkPhase = 0, walkSp = 0;   // walking with the board in hand
  let heading = Math.PI, offset = 0, speed = 0, lastVy = 0, steerNow = 0;
  let airT = 0, spinAcc = 0, spinDir = 0, autoRot = 0, hopped = new Set();
  let charge = -1, crouchNow = 0, squash = 0;
  let flip = null;                     // { kind, name, pts, t, dur, special }
  let grab = null;                     // { name, t, k, held }
  let grind = null, man = null, manualArmed = false, grindWant = false, grindDir = 'none';
  let bailT = 0, pushing = false, pushPhase = 0;
  let tricks = [], used = new Map(), score = 0, special = 0, upT = 0, rollerT = 0, runT = 0;
  // uptime: how long you have stayed on the board since the last fall; the longest one is the record
  let streak = 0, runUp = 0, airY0 = 0, airZ0 = 0;
  const upKey = () => (easy ? 'co-skate3d-up-easy' : 'co-skate3d-up');
  let bestUp = Number(localStorage.getItem(upKey()) || 0);
  const bestKey = () => (easy ? 'co-skate3d-best-easy' : 'co-skate3d-best');
  let best = Number(localStorage.getItem(bestKey()) || 0);
  let specialCd = 8, respawnT = 0, stuckT = 0;
  const stuckAt = new THREE.Vector3();
  bestEl.textContent = best;

  function reset() {
    p.set(0, 0, 21); vel.set(0, 0, 0);
    heading = Math.PI; offset = 0; speed = 0; lastVy = 0;
    mode = 'ground'; flip = grab = grind = man = null; manualArmed = grindWant = false; charge = -1; specialCd = 8; respawnT = 0;
    best = Number(localStorage.getItem(bestKey()) || 0); bestEl.textContent = best;
    tricks = []; used = new Map(); score = 0; special = 0; upT = 0; streak = 0; runUp = 0;
    bestUp = Number(localStorage.getItem(upKey()) || 0); uprecEl.textContent = fmtTime(bestUp); hudTime = '';
    scoreEl.textContent = '0';
    rollerT = 18; runT = 0;
    rig.visible = true;
    letters.forEach((l) => { l.got = false; l.s.visible = true; });
    letterEls.forEach((b) => b.classList.remove('is-got'));
    layBombs();
    renderCombo(); renderHud();
  }

  // ---------- tricks and score ----------
  function addTrick(name, pts) {
    const n = used.get(name) || 0;                 // the same trick again in one combo is worth less
    used.set(name, n + 1);
    tricks.push({ name, pts: Math.round(pts * Math.max(0.25, 1 - 0.3 * n)) });
    renderCombo();
  }
  function addSpin() {
    const n = Math.round(spinAcc / Math.PI);
    if (n >= 1) addTrick(`${spinDir > 0 ? 'FS' : 'BS'} ${n * 180}`, n * 100 + (n - 1) * 60);
    spinAcc = 0;
  }
  function liveTricks() {
    const list = tricks.slice();
    if (mode === 'air' && spinAcc > Math.PI * 0.85) list.push({ name: `${spinDir > 0 ? 'FS' : 'BS'} ${Math.round(spinAcc / Math.PI) * 180}`, pts: 0 });
    if (grab) list.push({ name: grab.name, pts: grabPts() });
    if (flip) list.push({ name: flip.name, pts: flip.pts });
    if (mode === 'grind' && grind) list.push({ name: grind.name, pts: Math.round(100 + grind.t * 220) });
    if (mode === 'manual' && man) list.push({ name: man.name, pts: Math.round(80 + man.t * 200) });
    return list;
  }
  let comboText = '';
  function renderCombo() {
    const list = liveTricks();
    let text = '';
    if (list.length) {
      const sum = list.reduce((s, t) => s + t.pts, 0);
      text = `${list.map((t) => t.name).join(' + ')}   ${sum} × ${list.length}`;
    }
    if (text !== comboText) { comboText = text; comboEl.textContent = text; }
  }
  function bank() {
    if (!tricks.length) return;
    const sum = tricks.reduce((s, t) => s + t.pts, 0), pts = sum * tricks.length;
    score += pts;
    scoreEl.textContent = score;
    earn(pts);
    saveBest();
    if (store.fx.has('fx-cash') && pts >= 800) fx.cash(p);
    if (special < 1) {
      special = Math.min(1, special + pts / 4000);
      if (special >= 1) say('Special', 0.9);
    }
    say(pts >= 5000 ? `Sick! +${pts}` : `+${pts}`);
    sfx.play('bank', pts >= 5000);
    if (pts >= 5000) mission('combo');
    tricks = []; used = new Map();
    renderCombo(); renderHud();
  }
  function earn(pts) { store.wallet += pts; store.save(); }
  let msgTimer = 0;
  function say(text, hold = 0.9, lang = 'en') {
    msgEl.lang = lang;
    msgEl.textContent = text;
    msgEl.classList.remove('is-on'); void msgEl.offsetWidth; msgEl.classList.add('is-on');
    clearTimeout(msgTimer);
    if (hold) msgTimer = setTimeout(() => msgEl.classList.remove('is-on'), hold * 1000);
  }
  let hudTime = '';
  function fmtTime(sec) {
    const s = Math.floor(sec), h = Math.floor(s / 3600);
    return `${h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  // a fall ends the uptime streak
  function fell() { runUp = Math.max(runUp, streak); streak = 0; timeEl.classList.remove('is-rec'); }
  // ---------- missions ----------
  function renderMission(done) {
    const m = missions.current;
    missionEl.textContent = '';
    if (!m) { missionEl.append('Tüm görevler tamam'); return; }
    const b = document.createElement('b'); b.textContent = `Görev ${missions.index + 1}/${MISSIONS.length} · `;
    const em = document.createElement('em'); em.textContent = ` +${m.bonus}`;
    missionEl.append(b, m.text + (m.n ? ` (${missions.count}/${m.n})` : ''), em);
    if (done) { missionEl.classList.remove('is-done'); void missionEl.offsetWidth; missionEl.classList.add('is-done'); }
  }
  function mission(id, amount) {
    if (state !== 'run') return;
    const r = missions.hit(id, amount);
    if (!r) return;
    if (r.progress) { renderMission(); return; }
    earn(r.bonus);
    sfx.play('mission');
    setTimeout(() => say(`Görev tamam +${r.bonus}`, 1.6, 'tr'), 350);
    renderMission(true);
  }
  function renderHud() {
    // no clock: the run lasts as long as you stay up; the HUD counts the uptime
    const t = fmtTime(streak);
    if (t !== hudTime) {
      hudTime = t; timeEl.textContent = t;
      if (streak > bestUp) { bestUp = streak; localStorage.setItem(upKey(), Math.floor(bestUp)); uprecEl.textContent = t; timeEl.classList.add('is-rec'); }
    }
    specialEl.style.width = `${Math.round(special * 100)}%`;
    panel.classList.toggle('is-special', special >= 1);
  }

  // ---------- movement ----------
  const fwd = (h) => [Math.sin(h), Math.cos(h)];
  const keys = new Set(), touch = { left: false, right: false, up: false, down: false };
  const SPECIALS = [
    { kind: 'Double Kickflip', name: 'Crash Out', pts: 1500, dur: 0.66 },
    { kind: '360 Flip', name: 'Bomb Drop 360', pts: 1200, dur: 0.6 },
    { kind: 'Hardflip', name: 'Fuse Burner', pts: 1200, dur: 0.6 },
  ];
  const KEYS = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    jump: ['Space'], rescue: ['KeyR'], flip: ['KeyJ', 'KeyZ'], grab: ['KeyK', 'KeyX'], grind: ['KeyL', 'KeyC'], special: ['KeyQ', 'KeyE'], enter: ['KeyF'], pause: ['KeyP'], sound: ['KeyM'], board: ['KeyT'], walk: ['KeyB'], help: ['KeyH'],
  };
  const gp = {};                                         // what the controller holds right now
  const held = (a) => touch[a] || gp[a] || KEYS[a].some((c) => keys.has(c));
  const dirNow = () => (held('up') ? 'up' : held('down') ? 'down' : held('left') ? 'left' : held('right') ? 'right' : 'none');
  const steerIn = () => (held('left') ? 1 : 0) - (held('right') ? 1 : 0);

  function enterAir(vy) {
    if (mode === 'manual') endManual();
    const [fx, fz] = fwd(heading);
    vel.set(fx * speed, Math.min(vy, 12), fz * speed);
    mode = 'air'; airT = 0; spinAcc = 0; spinDir = 0; autoRot = 0; hopped = new Set(); airY0 = p.y; airZ0 = p.z;
    grindWant = held('grind');
    pushing = false;
  }
  function ollie() {
    const power = charge < 0 ? 0.75 : 0.75 + Math.min(1, charge / 0.35) * 0.25;
    charge = -1;
    if (mode === 'ground' || mode === 'manual') { squash = -0.1; sfx.play('pop'); enterAir(OLLIE * power + Math.max(0, lastVy) * 0.5); }
    else if (mode === 'grind') { sfx.play('pop'); endGrind(OLLIE * 0.85); }
  }
  // a vert launch off a quarter pipe lip: straight up, drifting back onto the ramp, with an automatic 180
  function vertLaunch(el) {
    const nx = -el.s, nz = -el.c, tx = el.c, tz = -el.s;
    const [fx, fz] = fwd(heading);
    const vt = (fx * tx + fz * tz) * speed;
    const vy = clamp(Math.hypot(speed, lastVy) * 0.85, 5, 11.5);
    const look = heading + offset;
    p.x += nx * 0.08; p.z += nz * 0.08;
    speed = 0;
    enterAir(vy);
    vel.x = nx * 0.75 + tx * vt; vel.z = nz * 0.75 + tz * vt;
    heading = Math.atan2(vel.x, vel.z);
    offset = wrap(look - heading);
    autoRot = wrap(-offset);                          // the automatic 180: face down the ramp by the landing
  }
  // which way a wall faces: sample the solids around the point (from the solid towards the open)
  function wallNormal(x, z, y) {
    const e = 0.3;
    return [(blocked(x + e, z, y) ? 1 : 0) - (blocked(x - e, z, y) ? 1 : 0), (blocked(x, z + e, y) ? 1 : 0) - (blocked(x, z - e, y) ? 1 : 0)];
  }
  function bounce(nx, nz) {
    let [gx, gz] = wallNormal(nx, nz, p.y);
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

  const localLz = (el, x, z) => (x - el.cx) * el.s + (z - el.cz) * el.c;

  // is there a wall a short way ahead (the board's nose, the walker's toes)? Walk the probe along the
  // surface in small steps, so a ramp or a slope that rises steadily is climbed and only a real step up
  // (a wall, the side of a block) counts: probing at the feet's height took a steep transition for a wall
  function noseBlocked(x, z, fx, fz, len) {
    let y = p.y;
    for (let k = 1; k <= 4; k++) {
      const qx = x + fx * len * k / 4, qz = z + fz * len * k / 4;
      if (blocked(qx, qz, y)) return true;
      y = Math.max(y - 0.45, H(qx, qz, y));
    }
    return false;
  }
  function stepGround(dt, manual = false) {
    const steer = manual ? steerIn() * 0.25 : steerIn();
    steerNow += (steer - steerNow) * Math.min(1, dt * 10);
    heading += steerNow * TURN * dt * (manual ? 0.5 : 1) * (1 - 0.18 * wetNow);
    const wantPush = !manual && (held('up') || (coarse && speed < CRUISE)) && speed < MAX;
    pushing = wantPush && charge < 0;
    if (pushing) { speed = Math.min(MAX, speed + PUSH * dt); pushPhase += dt * 1.25; }
    if (held('down') && !coarse && !manual) speed = Math.max(0, speed - 14 * (1 - 0.5 * wetNow) * dt);
    speed = Math.max(0, speed - (manual ? 0.9 : 0.45) * (1 - 0.55 * wetNow) * dt);
    // never inside a solid: if something put us below the surface, stand on it
    const y0 = p.y;
    const here = H(p.x, p.z, y0);
    if (here - p.y > 0.05) { p.y = here; lastVy = 0; }
    // gravity along the surface: the full downhill pull, so ramps carve you back down
    H(p.x, p.z, y0);
    const groundEl = hit.el;
    const e = 0.12;
    let gx = (H(p.x + e, p.z, y0) - H(p.x - e, p.z, y0)) / (2 * e), gz = (H(p.x, p.z + e, y0) - H(p.x, p.z - e, y0)) / (2 * e);
    if (Math.hypot(gx, gz) > 4) { gx = 0; gz = 0; }           // a vertical side, not a slope
    let [fx, fz] = fwd(heading);
    const vx = fx * speed - G * 0.7 * gx * dt, vz = fz * speed - G * 0.7 * gz * dt;
    const ns = Math.hypot(vx, vz);
    if (ns > 0.05) {
      const nh = Math.atan2(vx, vz);
      if (Math.abs(wrap(nh - heading)) > Math.PI / 2) offset = wrap(offset + Math.PI);   // rolled back: now fakie
      heading = nh;
    }
    speed = ns;
    // riding fakie on flat ground: revert (spin the board and body back round to regular)
    if (!manual && Math.hypot(gx, gz) < 0.15 && Math.abs(wrap(offset)) > 0.01) {
      const o = wrap(offset), stepR = Math.min(Math.abs(o), 7 * dt);
      offset = o - Math.sign(o) * stepR;
    }
    [fx, fz] = fwd(heading);
    const nx = p.x + fx * speed * dt, nz = p.z + fz * speed * dt;
    // the board's nose is ~0.4 m ahead of the feet: feel for walls there too, so it never sinks into one
    const px0 = nx + fx * 0.38, pz0 = nz + fz * 0.38;
    if (blocked(nx, nz, p.y)) { bounce(nx, nz); return; }
    if (speed > 0.3 && noseBlocked(nx, nz, fx, fz, 0.38)) { bounce(px0, pz0); return; }
    const nh = H(nx, nz, p.y);
    for (const r of rails) {                                 // rails are solid when you roll into them
      if (r.kind !== 'rail') continue;
      const s = (nx - r.ax) * r.ux + (nz - r.az) * r.uz;
      if (s < -0.1 || s > r.len + 0.1 || p.y > r.h - 0.2) continue;
      const qx = r.ax + r.ux * s, qz = r.az + r.uz * s;
      if (Math.hypot(nx - qx, nz - qz) < 0.3 && r.h - H(qx, qz, r.h) > 0.3) {
        let wx = fx * speed, wz = fz * speed;
        const d = wx * -r.uz + wz * r.ux;
        if (Math.abs(d) < 0.3 * speed) { wx = -wx; wz = -wz; }    // into the end of the rail
        else { wx -= 2 * d * -r.uz; wz -= 2 * d * r.ux; }
        heading = Math.atan2(wx, wz); speed *= 0.45;
        return;
      }
    }
    // up a quarter pipe and over its lip: vert
    if (groundEl?.vert && lastVy > 1.5 && localLz(groundEl, p.x, p.z) < 0 && localLz(groundEl, nx, nz) >= -0.02) { vertLaunch(groundEl); return; }
    const pathY = p.y + lastVy * dt;
    if (lastVy > 1.2 && pathY - nh > 0.08) { p.x = nx; p.z = nz; enterAir(lastVy); return; }   // off a kicker lip
    if (p.y - nh > 0.25) { p.x = nx; p.z = nz; enterAir(Math.min(0, lastVy)); return; }          // off a ledge
    // a step up that the slope does not explain (the side of a kicker, a curb) is climbed, never launched off
    const e2 = 0.12;
    let hx = (H(nx + e2, nz, p.y) - H(nx - e2, nz, p.y)) / (2 * e2), hz = (H(nx, nz + e2, p.y) - H(nx, nz - e2, p.y)) / (2 * e2);
    if (Math.hypot(hx, hz) > 4) { hx = 0; hz = 0; }
    const rise = nh - p.y;
    const expect = Math.max(0, Math.max(gx * fx + gz * fz, hx * fx + hz * fz)) * speed * dt;
    lastVy = rise > expect + 0.025 ? expect / dt : clamp(rise / dt, -25, 14);
    p.set(nx, nh, nz);
  }

  // on foot, the board under the arm: walk, turn, hop up curbs and stairs; B puts the board back down
  const WALK = 3.4;
  function stepWalk(dt) {
    const steer = steerIn();
    steerNow += (steer - steerNow) * Math.min(1, dt * 10);
    heading += steerNow * 3.2 * dt;
    const want = held('up') || coarse ? WALK : held('down') ? -1.6 : 0;
    walkSp += (want - walkSp) * Math.min(1, dt * (want ? 6 : 10));
    speed = Math.abs(walkSp); pushing = false; offset = 0;
    const [fx, fz] = fwd(heading);
    const nx = p.x + fx * walkSp * dt, nz = p.z + fz * walkSp * dt;
    const ground = H(p.x, p.z, p.y + 0.05);
    const dirW = Math.sign(walkSp) * 0.25;
    if (Math.abs(walkSp) > 0.01 && !blocked(nx, nz, p.y) && !noseBlocked(nx, nz, fx, fz, dirW)) {
      const nh = H(nx, nz, p.y + 0.5);                        // a curb or a stair is stepped up
      if (nh - p.y < 0.5 && !(ceil && ceil(nx, nz, nh) < nh + 1.7)) { p.x = nx; p.z = nz; walkPhase += Math.abs(walkSp) * dt * 1.5; }
      else walkSp *= 0.3;
    }
    const gh = H(p.x, p.z, p.y + 0.5);
    if (walkVy > 0 || p.y - gh > 0.02) {                      // hopping or stepping off something
      walkVy -= G * dt; p.y += walkVy * dt;
      if (p.y <= gh) { if (walkVy < -6) sfx.play('land', 0.5); p.y = gh; walkVy = 0; }
    } else { p.y = gh; walkVy = 0; }
    if (ground > p.y + 0.6) p.y = ground;                     // never inside a solid
    lastVy = 0;
  }
  function toggleWalk() {
    if (state !== 'run') return;
    if (mode === 'walk') {                                    // drop the board and ride off at walking pace
      mode = 'ground'; speed = Math.max(0, walkSp); walkSp = 0; walkVy = 0; squash = -0.1; sfx.play('land', 0.4);
      say('Kaykay', 0.6, 'tr');
    } else if (mode === 'ground') {
      if (tricks.length) bank();
      mode = 'walk'; walkSp = Math.min(speed, WALK); walkVy = 0; offset = 0; speed = 0; pushing = false; charge = -1;
      sfx.play('click'); say('Yürü', 0.6, 'tr');
    }
  }

  function grabPts() { return grab ? Math.round(120 + Math.max(0, grab.t - 0.15) * 260) : 0; }
  function endGrab() {
    if (!grab) return;
    if (grab.t > 0.12) addTrick(grab.name, grabPts());
    grab = null;
  }
  function stepAir(dt) {
    airT += dt;
    const prevY = p.y;
    vel.y -= G * dt;
    const px0 = p.x, pz0 = p.z;
    p.addScaledVector(vel, dt);
    // into a wall: back out and bounce off it (or drop straight down when there is no clear way)
    if (blocked(p.x, p.z, p.y)) {
      const [gx, gz] = wallNormal(p.x, p.z, p.y);
      p.x = px0; p.z = pz0;
      const gl = Math.hypot(gx, gz);
      const d = gl ? (vel.x * gx + vel.z * gz) / gl : 0;
      if (gl && d > 0) { vel.x = (vel.x - 2 * d * gx / gl) * 0.45; vel.z = (vel.z - 2 * d * gz / gl) * 0.45; }
      else { vel.x = 0; vel.z = 0; }
    }
    // a ceiling over your head
    const top = ceil(p.x, p.z, prevY);
    if (p.y + 1.5 > top) { p.y = Math.min(p.y, top - 1.5); if (vel.y > 0) vel.y = 0; }
    const spin = steerIn();
    if (spin) { offset += spin * SPIN * dt; spinAcc += SPIN * dt; spinDir = spin; }
    if (autoRot) {
      const st = Math.sign(autoRot) * Math.min(Math.abs(autoRot), 3.6 * dt);
      offset += st; autoRot -= st;
    }
    if (flip) {
      flip.t += dt / flip.dur;
      if (flip.t >= 1) { addTrick(flip.name, flip.pts); flip = null; }
    }
    if (grab) {
      grab.t += dt;
      grab.k = Math.min(1, grab.k + dt * 7);
      if (!grab.held) endGrab();
    }
    for (const b of bombs) {
      if (!b.alive || hopped.has(b)) continue;
      if (Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z) < 1.2 && p.y - b.g.position.y >= CLEAR) { hopped.add(b); addTrick('Bomb Hop', 150); mission('hops'); }
    }
    // easy: a worked-out special now and then, only when there is air time to land it
    if (easy && !flip && !grab && special >= 0 && specialCd <= 0 && airT > 0.04 && timeToLand() > 0.72) {
      const sp = SPECIALS[Math.floor(Math.random() * SPECIALS.length)];
      flip = { ...sp, t: 0, special: true };
      sfx.play('flip');
      specialCd = 12 + Math.random() * 10;
    }
    // over the tracks while the metro is right under you
    const T = world?.train;
    if (T?.on && !hopped.has(T) && p.y >= T.top && p.x > T.x0 && p.x < T.x1 && p.z > world.zones.pit[1] && p.z < world.zones.pit[3]) { hopped.add(T); addTrick('Train Hop', 1000); }
    // platform to platform over the track pit
    const PZ = world?.zones.pit;
    if (PZ && !hopped.has('gap') && airY0 > -5 && p.y > -5 && p.x > PZ[0] && p.x < PZ[2] && ((airZ0 > PZ[3] - 0.1 && p.z < PZ[1]) || (airZ0 < PZ[1] + 0.1 && p.z > PZ[3]))) { hopped.add('gap'); addTrick('Track Gap', 400); mission('train'); }
    if (vel.y < 0 && (grindWant || held('grind') || easy) && tryGrind(prevY)) return;
    const h = H(p.x, p.z, Math.max(p.y, prevY));
    const el = hit.el;
    if (p.y > h) return;
    land(h, el);
  }

  function land(h, el) {
    p.y = h;
    const hv = Math.hypot(vel.x, vel.z);
    if (hv > 0.05) heading = Math.atan2(vel.x, vel.z);
    const rel = wrap(offset), fakie = Math.abs(rel) > Math.PI / 2;
    const err = fakie ? Math.PI - Math.abs(rel) : Math.abs(rel);
    if (!easy && (err > 0.6 || (flip && flip.t < 0.82) || (grab && grab.held && grab.t > 0.1))) { bail(flip?.special ? 'Crash out' : 'Bail'); return; }
    sfx.play('land', Math.min(1, 0.35 + Math.abs(vel.y) / 14));
    if (airY0 > 3 && h < 0.5 && h > -0.5) mission('drop');
    if (grab) grab.held = false;                         // easy: the game finishes the trick for you
    if (flip) { addTrick(flip.name, flip.pts); flip = null; }
    endGrab();
    addSpin();
    if (airT > 1.2) addTrick('Big Air', 100);
    offset = fakie ? Math.PI : 0;
    // landing on a slope keeps some of the fall as speed
    speed = hv;
    if (el && h > 0.3) speed += Math.abs(vel.y) * (el.vert ? 0.45 : 0.25);
    autoRot = 0;
    lastVy = 0; squash = 0.25;
    if (manualArmed || held('grind')) { manualArmed = false; startManual(); return; }
    mode = 'ground';
    bank();
  }

  function tryGrind(prevY) {
    const sp = Math.hypot(vel.x, vel.z);
    if (sp < 0.8) return false;
    for (const r of rails) {
      const s = (p.x - r.ax) * r.ux + (p.z - r.az) * r.uz;
      if (s < 0.2 || s > r.len - 0.2) continue;
      const qx = r.ax + r.ux * s, qz = r.az + r.uz * s;
      if (Math.hypot(p.x - qx, p.z - qz) > 0.55) continue;
      if (!(prevY >= r.h - 0.05 && p.y <= r.h + 0.2)) continue;
      const dot = (vel.x * r.ux + vel.z * r.uz) / sp;
      if (Math.abs(dot) < 0.45) continue;
      const dir = Math.sign(dot);
      const railYaw = Math.atan2(r.ux * dir, r.uz * dir);
      addSpin();
      if (flip) { if (flip.t > 0.75) addTrick(flip.name, flip.pts); flip = null; }
      endGrab();
      let name = GRINDS[grindDir];
      if (r.kind === 'ledge' && name === 'Boardslide') name = 'Lipslide';
      const slide = name === 'Boardslide' || name === 'Lipslide';
      const fak = Math.abs(wrap(heading + offset - railYaw)) > Math.PI / 2;
      grind = { r, s, dir, t: 0, name, b: (Math.random() - 0.5) * 0.2, bv: 0 };
      heading = railYaw;
      offset = slide ? (wrap(offset) >= 0 ? Math.PI / 2 : -Math.PI / 2) : fak ? Math.PI : 0;
      speed = Math.max(4, sp * Math.abs(dot));
      p.set(qx, r.h, qz);
      mode = 'grind'; manualArmed = false;
      squash = 0.15;
      sfx.play('grindOn');
      if (r.kind === 'track') mission('track');
      return true;
    }
    return false;
  }
  // balance: the needle falls away from the middle faster the longer you hold it; ← → push it back
  function timeToLand() {
    const h0 = H(p.x, p.z, p.y);
    return (vel.y + Math.sqrt(Math.max(0, vel.y * vel.y + 2 * G * (p.y - h0)))) / G;
  }
  function balanceStep(o, dt, hard) {
    if (easy) {                                            // the needle pulls itself back to the middle
      o.bv += (o.b * 0.6 - o.b * 4 + (Math.random() - 0.5) * 0.8) * dt;
      o.bv -= steerIn() * 3 * dt;
      o.bv *= 1 - dt * 2;
      o.b = clamp(o.b + o.bv * dt, -0.85, 0.85);
      return false;
    }
    o.bv += (o.b * (2.2 + o.t * hard) + (Math.random() - 0.5) * 2.4) * dt;
    o.bv -= steerIn() * 5.5 * dt;
    o.bv *= 1 - dt * 0.6;
    o.b += o.bv * dt;
    return Math.abs(o.b) > 1;
  }
  function stepGrind(dt) {
    const g = grind;
    g.t += dt;
    g.s += g.dir * speed * dt;
    speed = Math.max(3.5, speed - 0.6 * dt);
    if (balanceStep(g, dt, 0.5)) { grind = null; bail('Bail'); return; }
    if (g.s <= 0 || g.s >= g.r.len) { endGrind(1.5); return; }
    p.set(g.r.ax + g.r.ux * g.s, g.r.h, g.r.az + g.r.uz * g.s);
  }
  function endGrind(vy) {
    addTrick(grind.name, Math.round(100 + grind.t * 220));
    grind = null;
    offset = Math.abs(wrap(offset)) > Math.PI / 2 ? Math.PI : 0;
    enterAir(vy);
  }
  function startManual() {
    const nose = held('up');
    man = { name: nose ? 'Nose Manual' : 'Manual', nose, t: 0, b: (Math.random() - 0.5) * 0.2, bv: 0 };
    mode = 'manual';
  }
  function endManual() {
    if (!man) return;
    if (man.t > 0.2) addTrick(man.name, Math.round(80 + man.t * 200));
    man = null;
  }
  function stepManual(dt) {
    man.t += dt;
    if (balanceStep(man, dt, 0.35)) { man = null; bail('Bail'); return; }
    stepGround(dt, true);
    if (mode !== 'manual') return;                           // rolled off something
    if (speed < 1.2) { endManual(); mode = 'ground'; bank(); }
  }

  function bail(text) {
    mode = 'bail'; bailT = 0; flip = null; grab = null; grind = null; man = null; spinAcc = 0; autoRot = 0; manualArmed = false;
    tricks = []; used = new Map(); renderCombo();
    special = 0;
    renderHud();
    speed *= 0.3;
    p.y = H(p.x, p.z, p.y);
    say(text);
    sfx.play('bail');
    fell();
  }
  function stepBail(dt) {
    bailT += dt;
    speed = Math.max(0, speed - 5 * dt);
    const [fx, fz] = fwd(heading);
    const nx = p.x + fx * speed * dt, nz = p.z + fz * speed * dt;
    if (!blocked(nx, nz, p.y)) { p.x = nx; p.z = nz; }
    p.y = H(p.x, p.z, p.y);
    if (bailT > 1.4) {
      // fell on a ramp: get up at the bottom of it
      const el = hit.el;
      if (el && !el.flat && el.prof(hit.lz) - (el.bot || 0) > 0.3) {
        const ux = -el.s, uz = -el.c, tx = p.x + ux * 3.5, tz = p.z + uz * 3.5;
        if (!blocked(tx, tz, el.bot || 0)) { p.x = tx; p.z = tz; p.y = H(tx, tz, (el.bot || 0) + 0.2); heading = Math.atan2(ux, uz); }
      }
      mode = 'ground'; offset = 0; lastVy = 0; speed = 0;
    }
  }

  function die(b) {
    if (easy) {                                            // easy: blow up, lose the combo, carry on
      b.alive = false;
      scene.remove(b.g, b.ring);
      rig.visible = false;
      flip = grab = grind = man = null; tricks = []; used = new Map(); renderCombo();
      balanceEl.classList.remove('is-on');
      explode(new THREE.Vector3((p.x + b.g.position.x) / 2, p.y, (p.z + b.g.position.z) / 2));
      mode = 'respawn'; respawnT = 1.6;
      if (!crash.hit(b.g.position)) say('Crash out');
      fell();
      return;
    }
    state = 'dead';
    b.alive = false;
    scene.remove(b.g, b.ring);
    rig.visible = false;
    tricks = []; renderCombo();
    balanceEl.classList.remove('is-on');
    explode(new THREE.Vector3((p.x + b.g.position.x) / 2, p.y, (p.z + b.g.position.z) / 2));
    gameOver(crash.hit(b.g.position) ? '' : 'Crash out');
  }
  // the metro comes through: same as a bomb, the train wins
  function trainHit() {
    rig.visible = false;
    flip = grab = grind = man = null; tricks = []; used = new Map(); renderCombo();
    balanceEl.classList.remove('is-on');
    explode(p.clone().setY(p.y + 0.5));
    mode = 'respawn'; respawnT = 1.6; speed = 0; vel.set(0, 0, 0);    // never leave a grind/manual mode without its data
    const shown = crash.hit(p.clone().setY(p.y + 0.5));
    if (easy) { if (!shown) say('Metro!'); fell(); return; }
    state = 'dead';
    gameOver(shown ? '' : 'Metro!');
  }
  // Pro: the run is over; offer the score to the shared board
  function gameOver(text) {
    saveBest(); fell();
    panel.classList.add('is-over');
    if (text) say(text, 0); else msgEl.classList.remove('is-on');
    setTimeout(() => {
      state = 'over'; say(coarse ? 'Dokun · tekrar' : 'Boşluk · tekrar', 0, 'tr'); panel.classList.remove('is-over');
      board.offer();
    }, 2200);
  }
  function saveBest() {
    if (score > best) { best = score; localStorage.setItem(bestKey(), best); bestEl.textContent = best; }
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
      if (state === 'run' && mode !== 'bail' && mode !== 'respawn' && Math.hypot(p.x - b.x, p.z - b.z) < BOMB_R + BODY_R && p.y - b.g.position.y < CLEAR && p.y - b.g.position.y > -1.2) die(b);
    }
  }
  function stepLetters() {
    for (const l of letters) {
      if (l.got) continue;
      if (Math.hypot(p.x - l.x, p.z - l.z) < 1.3 && Math.abs(p.y + 1 - l.y) < 1.4) {
        l.got = true; l.s.visible = false;
        letterEls['CRASH'.indexOf(l.ch)]?.classList.add('is-got');
        if (letters.every((x) => x.got)) { score += 2500; earn(2500); scoreEl.textContent = score; say('C-R-A-S-H +2500', 1.4); sfx.play('crash'); mission('crash'); }
        else { say(l.ch, 0.6); sfx.play('letter'); }
      }
    }
  }

  function togglePause() {
    if (state === 'pause' && introPaused) { introPaused = false; showIntro(false); }
    if (state === 'run') { state = 'pause'; keys.clear(); charge = -1; say(coarse ? 'Durdu · dokun devam' : 'Durdu · P devam', 0, 'tr'); }
    else if (state === 'pause') { state = 'run'; msgEl.classList.remove('is-on'); canvas.focus({ preventScroll: true }); }
  }
  function step(dt) {
    if (state === 'pause') return;
    runT += dt;
    if (state === 'run') {
      if (mode === 'ground') stepGround(dt);
      else if (mode === 'walk') stepWalk(dt);
      else if (mode === 'air') stepAir(dt);
      else if (mode === 'grind') stepGrind(dt);
      else if (mode === 'manual') stepManual(dt);
      else if (mode === 'respawn') { respawnT -= dt; if (respawnT <= 0) rescue(true); }
      else stepBail(dt);
      if (charge >= 0) charge += dt;
      specialCd -= dt;
      // watchdog: lost in space, flying forever or pushing against something without moving -> back to a safe spot
      if (!Number.isFinite(p.x + p.y + p.z) || p.y > 30 || p.y < -20 || (mode === 'air' && airT > 5)) rescue();
      if (mode === 'ground' && pushing) {
        stuckT += dt;
        if (stuckT > 2.5) { if (p.distanceTo(stuckAt) < 0.3) rescue(); stuckT = 0; stuckAt.copy(p); }
      } else { stuckT = 0; stuckAt.copy(p); }
      stepLetters();
      rollerT -= dt;
      if (rollerT <= 0 && bombs.filter((b) => b.lane).length < 6) { addRoller(); rollerT = 18; }
      upT += dt;
      if (mode !== 'respawn' && mode !== 'bail') {
        streak += dt;
        if (streak >= 60) mission('up');
      }
      const Z = world?.zones;
      if (Z && (mode === 'ground' || mode === 'walk')) {
        const inZ = (r) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];
        if (p.y > 3 && inZ(Z.deck)) mission('deck');
        else if (p.y < -4 && p.y > -5 && inZ(Z.metro)) mission('metro');
        else if (p.y < -5.5 && p.z > Z.sewer[1] + 4 && inZ(Z.sewer)) mission('sewer');
        if (Z.fountain && Math.abs(p.y) < 1 && Math.hypot(p.x - Z.fountain[0], p.z - Z.fountain[1]) < 7.5) mission('park');
        if (mode === 'walk' && Z.park && inZ(Z.park)) mission('walk');
      }
    }
    stepBombs(dt, runT);
    if (state === 'run' && mode !== 'respawn' && mode !== 'bail' && world?.trainHits(p)) trainHit();
    updateFx(dt);
  }

  // ---------- rescue: back to the nearest open spot, away from bombs ----------
  const SAFE = [[0, 21], [0, 14], [-8, 8], [8, 9], [14, 10], [-14, 0], [6, -12], [-8, -10], [16, -2], [-17, 21], [13, 22], [-4, 2], [-6, -20], [10, -20], [34, -4], [50, -6], [56, 10], [36, -20, 3.4], [42, -16, 3.4], [44, 6, -4.5], [56, 6, -4.5], [51, 25, -6.2], [44, -11, -4.5], [44, -20, -4.5], [22.75, -32], [16, -57], [40, -56], [-18, -40], [-8, -42]];
  function rescue(quiet = false) {
    if (state !== 'run') return;
    let bestD = Infinity, spot = SAFE[0];
    for (const s2 of SAFE) {
      const sy = s2[2] || 0;
      if (bombs.some((b) => b.alive && Math.hypot(b.x - s2[0], b.z - s2[1]) < 3 && Math.abs(b.lvl - sy) < 1)) continue;
      const d = Math.hypot(p.x - s2[0], p.z - s2[1], (p.y - sy) * 3);
      if (d < bestD) { bestD = d; spot = s2; }
    }
    p.set(spot[0], H(spot[0], spot[1], (spot[2] || 0) + 0.3), spot[1]); vel.set(0, 0, 0); camY = p.y;
    heading = Math.atan2(-spot[0], -spot[1] || -1); camYaw = heading;
    offset = 0; speed = 0; lastVy = 0; autoRot = 0; spinAcc = 0;
    flip = grab = grind = man = null; manualArmed = false; charge = -1;
    if (tricks.length) { tricks = []; used = new Map(); renderCombo(); }
    mode = 'ground';
    rig.visible = true;
    stuckT = 0; stuckAt.copy(p);
    if (!quiet) { say('↺'); fell(); }
  }

  // ---------- input ----------
  function press(a) {
    if (a === 'sound') { toggleSound(); return; }
    if (a === 'help') { if (state !== 'shop' && state !== 'board') toggleIntro(); return; }
    if (state === 'board') { if (a === 'board' || a === 'grab') board.close(); return; }
    if (a === 'board') { if (state !== 'shop') board.open(); return; }
    if (state === 'shop') { storeNav(a); return; }
    if (a === 'enter') { if (nearShop()) openStore(); return; }
    if (a === 'pause') { togglePause(); return; }
    if (state === 'pause') { if (a === 'jump') togglePause(); return; }
    if (a === 'rescue') { rescue(); return; }
    if (state === 'idle' || state === 'over') { if (a === 'jump') start(); return; }
    if (state !== 'run') return;
    if (a === 'walk') { toggleWalk(); return; }
    if (mode === 'walk') { if (a === 'jump' && walkVy === 0) { walkVy = 4.8; sfx.play('click'); } return; }
    const d = dirNow();
    if (a === 'jump') { if (mode === 'ground' || mode === 'manual' || mode === 'grind') charge = 0; }
    else if (a === 'flip' && mode === 'air' && !flip && !grab) {
      const [name, pts, dur] = FLIPS[d];
      flip = { kind: name, name, pts, t: 0, dur };
      sfx.play('flip');
    } else if (a === 'grab' && mode === 'air' && !flip && !grab) {
      grab = { name: GRABS[d], t: 0, k: 0, held: true };
    } else if (a === 'special' && mode === 'air' && special >= 1 && !flip && !grab) {
      flip = { kind: 'Double Kickflip', name: 'Crash Out', pts: 1500, t: 0, dur: 0.8, special: true };
      sfx.play('flip');
    } else if (a === 'grind') {
      grindDir = d;
      if (mode === 'air') { grindWant = true; manualArmed = true; }
      else if (mode === 'ground' && speed > 2) startManual();
    }
  }
  function release(a) {
    if (state !== 'run') return;
    if (a === 'jump' && charge >= 0) ollie();
    if (a === 'grab' && grab) grab.held = false;
  }
  function start() {
    reset();
    state = 'run';
    showIntro(false); introPaused = false;
    msgEl.classList.remove('is-on');
    canvas.focus({ preventScroll: true });
  }
  let active = false, visible = false;
  addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.target.closest?.('input, textarea')) return;          // typing a nickname
    sfx.unlock(); music.unlock();
    if (e.code === 'KeyN' && state !== 'board') { music.next(); return; }   // next song
    const a = Object.keys(KEYS).find((k) => KEYS[k].includes(e.code));
    if (state === 'shop' && e.code === 'Escape') { e.preventDefault(); closeStore(); return; }
    if (state === 'board' && e.code === 'Escape') { e.preventDefault(); board.close(); return; }
    if (!a) return;
    if (state === 'run' || state === 'shop' || state === 'board' || a === 'jump') e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) press(a);
  });
  addEventListener('keyup', (e) => {
    const a = Object.keys(KEYS).find((k) => KEYS[k].includes(e.code));
    keys.delete(e.code);
    if (a && !held(a)) release(a);
  });
  addEventListener('blur', () => { keys.clear(); charge = -1; if (grab) grab.held = false; });
  panel.addEventListener('pointerdown', () => { sfx.unlock(); music.unlock(); }, { capture: true });
  // a long press on the game must not open the copy menu or the magnifier (iOS); typing a nickname still works
  panel.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, a')) e.preventDefault(); });
  pad.addEventListener('touchstart', (e) => { if (e.target.closest('button')) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('pointerdown', () => { enterPlay(); if (state === 'pause') togglePause(); else if (state !== 'run' && state !== 'shop') press('jump'); });
  pad.querySelectorAll('[data-act]').forEach((btn) => {
    const act = btn.dataset.act;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      if (act in touch) touch[act] = true;
      navigator.vibrate?.(act === 'jump' ? 12 : 6);
      press(act);
    });
    const off = () => { if (act in touch) touch[act] = false; release(act); };
    ['pointerup', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, off));
  });

  // ---------- frame ----------
  let camYaw = heading, camY = 0, camBack = 1;
  const look = new THREE.Vector3();
  const rs = { mode: 'ground', crouch: 0, steer: 0, speed: 0, push: false, pushPhase: 0, grab: null, grabK: 0, flip: null,
    grind: null, balance: 0, land: 0, bail: 0, special: 0, nose: false, airT: 0 };
  const fl = { kind: '', t: 0 };
  let specialFx = 0, prevOffset = 0, spinRate = 0;
  function updateRig(dt, t) {
    rig.position.copy(p);
    rig.rotation.y = heading + offset;
    squash += (0 - squash) * Math.min(1, dt * 8);
    const [bx, bz] = fwd(heading + offset);
    let pitch = 0, roll = 0;
    if (mode === 'ground' || mode === 'manual') {
      // tilt with the surface under the board, but not across a step: a nose hanging over a ledge
      // edge or a curb used to tip the board into the ground below (or into the block behind)
      const h0 = H(p.x, p.z, p.y), el0 = hit.el;
      const sH = (x, z) => { const h = H(x, z, p.y); return hit.el !== el0 && Math.abs(h - h0) > 0.12 ? h0 : h; };
      pitch = -Math.atan((sH(p.x + bx * 0.4, p.z + bz * 0.4) - sH(p.x - bx * 0.4, p.z - bz * 0.4)) / 0.8);
      roll = Math.atan((sH(p.x + bz * 0.3, p.z - bx * 0.3) - sH(p.x - bz * 0.3, p.z + bx * 0.3)) / 0.6) - steerNow * Math.min(1, speed / 10) * 0.2;
      if (mode === 'manual' && man) roll += man.b * 0.25;
    } else if (mode === 'grind') {
      roll = (grind?.b || 0) * 0.45;
    } else if (mode === 'bail') {
      roll = Math.min(1, bailT * 2.2) * 1.35 * (bailT < 1.2 ? 1 : Math.max(0, 1 - (bailT - 1.2) * 5));
    }
    lean.rotation.x += (pitch - lean.rotation.x) * Math.min(1, dt * 12);
    lean.rotation.z += (roll - lean.rotation.z) * Math.min(1, dt * (mode === 'bail' ? 6 : 10));
    const crouchT = (charge >= 0 ? 0.9 : 0.12) + (mode === 'grind' ? 0.3 : 0) + Math.min(1, speed / MAX) * 0.08;
    crouchNow += (Math.min(1, crouchT) - crouchNow) * Math.min(1, dt * 12);
    specialFx += ((flip?.special ? 1 : special >= 1 ? 0.25 : 0) - specialFx) * Math.min(1, dt * 6);
    rs.mode = mode; rs.walkPhase = walkPhase; rs.walkSp = walkSp; rs.crouch = crouchNow; rs.steer = steerNow; rs.speed = speed; rs.push = pushing && mode === 'ground';
    rs.pushPhase = pushPhase; rs.grab = flip?.special ? 'Crash Out' : grab?.name || null; rs.grabK = flip?.special ? 1 : grab?.k || 0;
    if (flip) { fl.kind = flip.kind; fl.t = flip.t; rs.flip = fl; } else rs.flip = null;
    rs.grind = grind?.name || null; rs.balance = grind ? grind.b : man ? man.b : 0;
    rs.land = Math.max(0, squash) * 3; rs.bail = bailT; rs.special = specialFx; rs.nose = man?.nose || false; rs.airT = airT;
    rs.vy = mode === 'air' ? vel.y : 0; rs.toLand = mode === 'air' ? timeToLand() : 1; rs.grabT = grab?.t || 0;
    const dOff = Math.atan2(Math.sin(offset - prevOffset), Math.cos(offset - prevOffset)); prevOffset = offset;
    spinRate += ((mode === 'air' && dt > 0 ? dOff / dt : 0) - spinRate) * Math.min(1, dt * 10); rs.spin = spinRate;
    rider.update(dt, rs);
    // blob shadow on whatever is below
    const gh = H(p.x, p.z, p.y);
    blob.position.set(p.x, gh + 0.03, p.z);
    blob.scale.setScalar(Math.max(0.35, 1 - (p.y - gh) * 0.25));
    blob.visible = rig.visible;
    // balance meter
    const bal = grind ? grind.b : man ? man.b : null;
    balanceEl.classList.toggle('is-on', bal !== null && state === 'run');
    if (bal !== null) balanceNeedle.style.left = `${50 + clamp(bal, -1, 1) * 50}%`;
    // letters bob, bomb faces watch the player, fuses spark
    for (const l of letters) if (!l.got) l.s.position.y = l.y + Math.sin(t * 2 + l.x) * 0.12;
    for (const b of bombs) {
      if (!b.alive) continue;
      b.sp.scale.setScalar(0.35 + Math.abs(Math.sin(t * 17 + b.seed)) * 0.3);
      const want = Math.atan2(p.x - b.x, p.z - b.z);
      b.g.rotation.y += wrap(want - b.g.rotation.y) * Math.min(1, dt * 3);
    }
    ringMat.opacity = 0.35 + Math.sin(t * 4) * 0.15;
  }
  function updateCamera(dt) {
    if (state === 'shop') {                          // in front of the shop: the skater and the window
      camera.position.copy(SHOP_CAM); camera.lookAt(SHOP_LOOK);
      return;
    }
    const follow = mode === 'air' ? 1.4 : 3.2;
    camYaw += wrap(heading - camYaw) * (1 - Math.exp(-dt * follow));
    camY += (p.y - camY) * (1 - Math.exp(-dt * (mode === 'air' ? 3 : 2.4)));
    const [fx, fz] = fwd(camYaw);
    let cx = p.x - fx * 6 + fz * 0.6, cz = p.z - fz * 6 - fx * 0.6;
    let cy = Math.max(camY + 2.6, H(cx, cz, camY + 2.6) + 1.6);
    const roof = ceil(p.x, p.z, p.y + 0.5);
    if (cy > roof - 0.25) cy = roof - 0.25;
    // walk out from the head and stop short of anything solid
    const hx = p.x, hy = Math.min(p.y + 1.3, roof - 0.3), hz = p.z;
    let k = 1;
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      if (inside(hx + (cx - hx) * t, hy + (cy - hy) * t, hz + (cz - hz) * t)) { k = Math.max(0.12, (i - 1.5) / 14); break; }
    }
    camBack += (k - camBack) * (1 - Math.exp(-dt * (k < camBack ? 30 : 4)));
    cx = hx + (cx - hx) * camBack; cy = hy + (cy - hy) * camBack; cz = hz + (cz - hz) * camBack;
    camera.position.set(cx, cy, cz);
    look.set(p.x + fx * 3, camY + 1.2, p.z + fz * 3);
    if (panT > 0) {                                  // something blew up: glance over at it for a moment
      panT -= dt;
      const w = Math.min(1, (1.6 - panT) * 4, panT * 2) * 0.45;
      panDir.subVectors(panAt, camera.position).normalize().multiplyScalar(look.distanceTo(camera.position)).add(camera.position);
      look.lerp(panDir, Math.max(0, w));
    }
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      shake = Math.max(0, shake - dt * 1.2);
    }
    camera.lookAt(look);
    if (testView) {                                  // test hook only: a fixed close view around the skater
      const [vx, vy, vz] = testView, yaw = heading + offset;
      camera.position.set(p.x + vx * Math.cos(yaw) + vz * Math.sin(yaw), p.y + vy, p.z - vx * Math.sin(yaw) + vz * Math.cos(yaw));
      camera.lookAt(p.x, p.y + 0.9, p.z);
    }
    if (camFn) camFn({ camera, p, yaw: heading + offset, heading, mode, speed, dt, H });
  }
  let testView = null, panT = 0, camFn = null, manualClock = false, pixOverride = 0;
  const panAt = new THREE.Vector3(), panDir = new THREE.Vector3();

  // ---------- the skater in chunkier pixels than the park ----------
  // The rider lives on layer 1. The park is drawn first (layer 0); then the rider alone goes into a
  // small target (RIDER_K of the canvas resolution) with its own depth, and a full-screen quad lays
  // it over the frame, writing that depth so walls and ramps in front still hide it. Nearest
  // sampling keeps the big pixels square.
  const RIDER_K = 0.5;
  const riderRT = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(2, 2) });
  const compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const compMat = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: riderRT.texture }, tDepth: { value: riderRT.depthTexture } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tColor; uniform sampler2D tDepth; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tColor, vUv);
        if (c.a < 0.5) discard;
        gl_FragDepth = texture2D(tDepth, vUv).x;
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: true, depthWrite: true,
  });
  const compScene = new THREE.Scene();
  compScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compMat));
  rig.traverse((o) => o.layers.set(1));
  const lightsOnRider = () => scene.traverse((o) => { if (o.isLight) o.layers.enable(1); });
  const dbSize = new THREE.Vector2();
  function renderFrame() {
    camera.layers.set(0);
    renderer.render(scene, camera);
    if (rig.visible) renderRider();
    crash.render();
  }
  function renderRider() {
    renderer.getDrawingBufferSize(dbSize);
    const rw = Math.max(1, Math.round(dbSize.x * RIDER_K)), rh = Math.max(1, Math.round(dbSize.y * RIDER_K));
    if (riderRT.width !== rw || riderRT.height !== rh) riderRT.setSize(rw, rh);
    camera.layers.set(1);
    renderer.setRenderTarget(riderRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    camera.layers.set(0);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(compScene, compCam);
    renderer.autoClear = ac;
  }

  // ---------- crash out: the screen breaks like glass ----------
  // A bomb or the metro gets you: the frame freezes, cracks run out from the blast, the pieces fall
  // away to show the game going on behind, and CRASH OUT slams in over it. All in WebGL, so it is in
  // any screen recording of the canvas too.
  const crash = (() => {
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const sc = new THREE.Scene();
    let fb = null, t = -1, want = null, pieces = [], cracks = null, aspect = 1;
    // the copied frame is already display colour: sample it and write it back as it is
    const shardMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, opacity: { value: 1 } },
      vertexShader: 'attribute float shade; varying vec2 vUv; varying float vS; void main() { vUv = uv; vS = shade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float opacity; varying vec2 vUv; varying float vS; void main() { vec3 c = texture2D(map, vUv).rgb; gl_FragColor = vec4(c * vS + max(vS - 1.0, 0.0) * 0.5, opacity); }',
      transparent: true, depthTest: false, depthWrite: false,
    });
    const crackMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false, depthWrite: false });
    const edgeMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false, depthWrite: false });
    // the words, drawn once the brand font is in
    const wc = document.createElement('canvas'); wc.width = 1024; wc.height = 300;
    const wTex = new THREE.CanvasTexture(wc); wTex.colorSpace = THREE.SRGBColorSpace;
    const word = new THREE.Mesh(new THREE.PlaneGeometry(1, 300 / 1024), new THREE.MeshBasicMaterial({ map: wTex, transparent: true, depthTest: false, depthWrite: false }));
    word.renderOrder = 3; word.visible = false;
    function drawWord() {
      const x = wc.getContext('2d');
      x.clearRect(0, 0, wc.width, wc.height);
      x.font = '800 150px "owners-xwide", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const sz = Math.min(150, 150 * 960 / x.measureText('CRASH OUT').width);
      x.font = `800 ${sz}px "owners-xwide", "Arial Black", sans-serif`;
      x.lineJoin = 'round'; x.lineWidth = sz * 0.16; x.strokeStyle = '#0c0b0b'; x.strokeText('CRASH OUT', 512, 160);
      x.fillStyle = '#e0401f'; x.fillText('CRASH OUT', 512, 150);
      x.lineWidth = sz * 0.035; x.strokeStyle = '#f1ece4'; x.strokeText('CRASH OUT', 512, 150);
      wTex.needsUpdate = true;
    }
    document.fonts?.ready.then(drawWord); drawWord();
    function build(cx, cy) {
      for (const p0 of pieces) { sc.remove(p0.m); p0.m.geometry.dispose(); p0.m.children[0].geometry.dispose(); }
      if (cracks) { sc.remove(cracks); cracks.geometry.dispose(); }
      pieces = [];
      const R = [0, 0.1, 0.26, 0.5, 0.85, 1.35, 3.2], N = 11, jit = Math.random() * TAU;
      const V = R.map((r, k) => Array.from({ length: N }, (_, j) => {
        const a = jit + (j + (k ? (Math.random() - 0.5) * 0.55 : 0)) / N * TAU, rr = r * (k ? 0.85 + Math.random() * 0.3 : 0);
        return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
      }));
      const lines = [];
      const add = (poly, k) => {
        const c = poly.reduce((o, q) => [o[0] + q[0] / poly.length, o[1] + q[1] / poly.length], [0, 0]);
        const pos = [], uv = [], sh = [], edge = [];
        // each piece catches the light a little differently, brighter along the edge it broke off from
        const tilt = 0.82 + Math.random() * 0.36, gx = Math.random() - 0.5, gy = Math.random() - 0.5;
        for (let i = 1; i + 1 < poly.length; i++) for (const q of [poly[0], poly[i], poly[i + 1]]) {
          pos.push(q[0] - c[0], q[1] - c[1], 0); uv.push((q[0] / aspect + 1) / 2, (q[1] + 1) / 2);
          sh.push(tilt + ((q[0] - c[0]) * gx + (q[1] - c[1]) * gy) * 1.4);
        }
        for (const q of poly) edge.push(q[0] - c[0], q[1] - c[1], 0);
        for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; lines.push(a[0], a[1], 0, b[0], b[1], 0); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(sh, 1));
        const m = new THREE.Mesh(g, shardMat); m.position.set(c[0], c[1], 0); m.renderOrder = 1; sc.add(m);
        const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
        const e = new THREE.LineLoop(eg, edgeMat); e.renderOrder = 2; m.add(e);
        const dx = c[0] - cx, dy = c[1] - cy, dl = Math.hypot(dx, dy) || 1;
        const sp = 0.25 + Math.random() * 0.6;
        pieces.push({ m, c, k, vx: dx / dl * sp, vy: dy / dl * sp * 0.4 + 0.15 + Math.random() * 0.35, w: (Math.random() - 0.5) * 6, at: 0.3 + k * 0.03 + Math.random() * 0.12, nx: dx / dl, ny: dy / dl });
      };
      for (let k = 0; k + 1 < R.length; k++) for (let j = 0; j < N; j++) {
        const a = V[k][j], b = V[k][(j + 1) % N], c = V[k + 1][(j + 1) % N], d = V[k + 1][j];
        if (k === 0) add([a, c, d], k);
        else if (k >= 3) { add([a, b, c], k); add([a, c, d], k); }
        else add([a, b, c, d], k);
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
      cracks = new THREE.LineSegments(lg, crackMat); cracks.renderOrder = 2; sc.add(cracks);
    }
    sc.add(word);
    return {
      // ask for it now; the next drawn frame (the blast already in it) is the glass that breaks
      hit(at) { if (!canvas.isConnected) return false; want = at.clone(); return true; },
      update(dt) {
        if (t < 0) return;
        t += dt;
        if (t > 1.7) { t = -1; word.visible = false; return; }
        const g = 6.5;
        for (const q of pieces) {
          const f = Math.max(0, t - q.at);
          const pre = Math.min(1, t / 0.2) * 0.006 * q.k;                     // pieces settle apart along the cracks
          q.m.position.set(q.c[0] + q.nx * pre + q.vx * f, q.c[1] + q.ny * pre + q.vy * f - 0.5 * g * f * f, 0);
          q.m.rotation.z = q.w * f;
          q.m.scale.setScalar(1 - Math.min(0.3, f * 0.35));
        }
        shardMat.uniforms.opacity.value = t < 1.2 ? 1 : Math.max(0, 1 - (t - 1.2) / 0.4);
        crackMat.opacity = 0.95 * Math.min(1, t / 0.06) * Math.max(0, 1 - Math.max(0, t - 0.3) / 0.12);
        edgeMat.opacity = 0.55 * Math.min(1, t / 0.06) * shardMat.uniforms.opacity.value;
        const w = Math.max(0, t - 0.1);
        word.visible = w > 0;
        const pop = w < 0.12 ? 1.6 - 0.6 * (w / 0.12) : 1;                  // slams in, then holds
        const ww = Math.min(2.3, aspect * 1.85);
        word.scale.set(ww * pop, ww * pop, 1);
        word.rotation.z = -0.07;
        word.position.set(0, aspect < 1 ? 0.12 : 0.05, 0);
        word.material.opacity = w < 1.3 ? 1 : Math.max(0, 1 - (w - 1.3) / 0.3);
      },
      render() {
        if (want) {
          renderer.getDrawingBufferSize(dbSize);
          if (!fb || fb.image.width !== dbSize.x || fb.image.height !== dbSize.y) {
            fb?.dispose();
            fb = new THREE.FramebufferTexture(dbSize.x, dbSize.y);
            fb.minFilter = fb.magFilter = THREE.NearestFilter;
            shardMat.uniforms.map.value = fb;
          }
          renderer.copyFramebufferToTexture(fb);
          aspect = dbSize.x / dbSize.y;
          cam.left = -aspect; cam.right = aspect; cam.updateProjectionMatrix();
          const v = want.clone().project(camera);
          const cx = THREE.MathUtils.clamp(v.x, -0.8, 0.8) * aspect, cy = THREE.MathUtils.clamp(v.y, -0.8, 0.8);
          build(reduced ? 0 : cx, reduced ? 0 : cy);
          if (reduced) pieces.forEach((q) => { q.vx = q.vy = q.w = 0; });
          want = null; t = 0;
          sfx.play('shatter');
        }
        if (t < 0) return;
        const ac = renderer.autoClear;
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(sc, cam);
        renderer.autoClear = ac;
      },
    };
  })();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(pixOverride ? pixOverride / Math.min(w, h) : Math.min(1, PIXELS / Math.min(w, h)));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? Math.min(88, 60 + (h / w - 1) * 24) : 60;     // tall phone: see more of the park
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  // ---------- controller (standard mapping: PlayStation / Xbox / Switch Pro) ----------
  // ✕/A ollie, ▢/X flip, ◯/B grab, △/Y grind, R2/L2 special, Options/Start starts; stick or d-pad steers
  const PAD_BTN = { jump: [0], grab: [1], flip: [2], grind: [3], special: [6, 7], rescue: [8], enter: [4, 5], walk: [10, 11] };
  const padWas = {};
  function pollPad() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const g = pads.find((x) => x.mapping === 'standard') || pads[0];
    if (!g) return;
    if (!padWas.seen) { padWas.seen = true; showPadHint(); }
    const b = (i) => !!g.buttons[i]?.pressed;
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0, dz = 0.4;
    const next = {
      left: b(14) || ax < -dz, right: b(15) || ax > dz, up: b(12) || ay < -dz, down: b(13) || ay > dz,
    };
    for (const a in PAD_BTN) next[a] = PAD_BTN[a].some(b);
    const startBtn = b(9);
    if (!active) {                                     // only Start does anything while the game is off screen
      if (startBtn && !padWas.start && visible) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      padWas.start = startBtn;
      for (const a in next) gp[a] = false;
      return;
    }
    for (const a in next) {
      gp[a] = next[a];
      if (next[a] && !padWas[a]) press(a);
      else if (!next[a] && padWas[a] && !held(a)) release(a);
      padWas[a] = next[a];
    }
    if (startBtn && !padWas.start) {
      if (state === 'run' || state === 'pause') togglePause();
      else if (state !== 'dead' && state !== 'shop') press('jump'), release('jump');
    }
    padWas.start = startBtn;
  }

  let last = performance.now(), acc = 0, raf = 0, clock = 0, wasNear = false;
  const fxAt = new THREE.Vector3(), fxDir = new THREE.Vector3();
  // one bad frame must never stop the game: log it once, put the skater somewhere safe, keep going
  let frameErr = 0;
  let perfMs = 0;
  function frame(now) {
    if (manualClock) { raf = requestAnimationFrame(frame); return; }
    const t0 = performance.now();
    try { frameBody(now); perfMs += (performance.now() - t0 - perfMs) * 0.05; } catch (err) {
      if (!frameErr++) console.error(err);
      if (state === 'run') { mode = 'ground'; flip = grab = grind = man = null; try { rescue(true); } catch {} }
      last = now;
    }
    raf = visible ? requestAnimationFrame(frame) : 0;
  }
  function frameBody(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    pollPad();
    if (active) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n++ < 12) { step(STEP); acc -= STEP; }
      if (mode !== 'ground') renderCombo();
      if (state === 'run') renderHud();
    }
    updateRig(dt, clock);
    updateCamera(dt);
    sky?.update(dt, camera);
    skyline.update(dt, camera);
    rain.update(dt, camera, p.y < -1.5 || camera.position.y < -0.5 || ceil(camera.position.x, camera.position.z, camera.position.y) < 1e8);   // no rain under a roof
    extras(dt, clock);
    park.shop?.spin(dt);
    world?.update(dt);
    if (state === 'run' && active) {
      if (store.fx.has('fx-sparks') && mode === 'grind') { const [fx0, fz0] = fwd(heading); fxDir.set(fx0, 0, fz0); fxAt.set(p.x, p.y + 0.04, p.z); fx.spark(fxAt, fxDir); }
      if (store.fx.has('fx-trail') && (mode === 'ground' || mode === 'manual') && speed > 4) { fxAt.set(p.x, p.y + 0.08, p.z); fx.trail(fxAt, dt); }
    }
    fx.update(dt);
    crash.update(dt);
    sfx.update(state === 'run' && active && (mode === 'ground' || mode === 'manual'), speed, state === 'run' && active && mode === 'grind', false, active ? wetNow * (p.y > -2 ? 1 : 0.25) : 0);
    const near = nearShop();
    if (near !== wasNear) { wasNear = near; enterBtn.hidden = !near; if (near) enterBtn.querySelector('b').textContent = store.wallet.toLocaleString('tr-TR'); }
    renderFrame();
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    active = e.intersectionRatio > 0.5;
    if (!active) { keys.clear(); charge = -1; if (state === 'run') togglePause(); }
    if (visible && !raf) { last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); }
  }, { threshold: [0, 0.5, 1] }).observe(panel);

  // test hook (only with ?skatetest in the address): a view of the run for automated checks
  if (new URLSearchParams(location.search).has('skatetest')) {
    window.__skate = {
      get s() { return { state, mode, heading, p: p.toArray().map((v) => +v.toFixed(2)), speed: +speed.toFixed(2), offset: +offset.toFixed(2), score, tricks: tricks.map((t) => t.name), live: comboText, special, time: +upT.toFixed(1), up: +streak.toFixed(1), bestUp, mission: missions.index, letters: letters.filter((l) => l.got).map((l) => l.ch).join('') }; },
      set(x, z, h, sp, y = 0.5) { p.set(x, H(x, z, y), z); camY = p.y; heading = h; camYaw = h; speed = sp; mode = 'ground'; lastVy = 0; offset = 0; vel.set(0, 0, 0); flip = grab = grind = man = null; rig.visible = true; },
      special(v) { special = v; },
      view(v) { testView = v; },
      rain(v) { rain.force(v); },
      bonus() { dropBonus(); return { ...bonus }; },
      sky(i, ev) { if (i !== undefined) sky?.force(i, ev); return sky?.state(); },
      freeze(v) { if (v) state = 'idle'; },
      world, H, blocked,
      // promo recording: drive the game frame by frame with a fixed step, inputs and a camera of our own
      press, release, gp, camera, scene,
      cam(f) { camFn = f; },
      pixels(n) { pixOverride = n; resize(); },
      get bombs() { return bombs; },
      crash(x, y, z) { crash.hit(new THREE.Vector3(x, y, z)); },
      sfxCapture(c, clk, g) { sfx.capture(c, clk, g); },
      // first opaque thing on the line a→b (for a recording camera that must not sit behind a lamp post)
      ray(ax, ay, az, bx, by, bz) {
        const o = new THREE.Vector3(ax, ay, az), d = new THREE.Vector3(bx - ax, by - ay, bz - az), L = d.length();
        const rc = new THREE.Raycaster(o, d.normalize(), 0.05, L); rc.camera = camera;
        for (const h of rc.intersectObjects(scene.children, true)) {
          let q = h.object, vis = true;
          for (let u = q; u; u = u.parent) if (!u.visible) { vis = false; break; }
          if (!vis || q.isSprite || q.isPoints || q.isLine || q === rig) continue;
          const mt = [].concat(q.material)[0];
          if (mt && mt.transparent && mt.opacity < 0.7) continue;
          return h.distance;
        }
        return -1;
      },
      manual(v) { manualClock = v; last = 0; },
      tick(dt) { active = true; const now = last + dt * 1000; try { frameBody(now); } catch (err) { console.error(err); } },
      tune(o) { if ('special' in o) special = o.special; if ('heading' in o) heading = o.heading; if ('speed' in o) speed = o.speed; },
      info() { const r = renderer.info.render; let n = 0, m = 0; scene.traverse((o) => { n++; if (o.isMesh && o.visible) m++; }); return { batched, calls: r.calls, tris: r.triangles, objs: n, meshes: m, progs: renderer.info.programs.length, ms: perfMs }; },
    };
  }

  // ---------- mode switch and rescue button ----------
  const modeBtns = [...panel.querySelectorAll('[data-mode]')];
  const markMode = () => modeBtns.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mode === 'easy') === easy)));
  markMode();
  modeBtns.forEach((btn) => btn.addEventListener('click', () => {
    const want = btn.dataset.mode === 'easy';
    if (want === easy) return;
    if (state === 'shop') closeStore();
    easy = want;
    localStorage.setItem('co-skate3d-mode', easy ? 'easy' : 'pro');
    markMode(); showPadHint();
    if (state !== 'dead') { state = 'idle'; reset(); say(coarse ? 'Dokun · başla' : 'Boşluk · başla', 0, 'tr'); }
    btn.blur();
  }));
  panel.querySelector('.game__rescue')?.addEventListener('click', (e) => { rescue(); e.currentTarget.blur(); canvas.focus({ preventScroll: true }); });

  // ---------- phones: full-screen play, one menu button, the home-screen offer, music ----------
  const root = document.documentElement;
  const standalone = root.classList.contains('app');
  function iOSnow() { return /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  const isIOS = iOSnow();
  panel.classList.toggle('is-touch', coarse);
  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; renderMenu(); if (!intro.hidden) renderIntro(); });
  addEventListener('appinstalled', () => { installEvt = null; localStorage.setItem('co-install', 'done'); renderMenu(); });
  // on a phone the game takes the whole screen once you start, in either orientation
  function enterPlay() {
    if (!coarse || document.documentElement.classList.contains('play')) return;
    document.documentElement.classList.add('play');
    if (!document.documentElement.classList.contains('app') && !iOSnow() && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    requestAnimationFrame(() => dispatchEvent(new Event('resize')));
  }
  function exitPlay() {
    if (document.documentElement.classList.contains('app')) return;
    document.documentElement.classList.remove('play');
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    requestAnimationFrame(() => { dispatchEvent(new Event('resize')); panel.scrollIntoView({ block: 'start' }); });
  }
  if (standalone && coarse) root.classList.add('play');
  addEventListener('orientationchange', () => setTimeout(() => dispatchEvent(new Event('resize')), 250));
  // the install offer: Android gets the real prompt, iPhone gets the two taps it takes in Safari
  const canInstall = () => coarse && !standalone && localStorage.getItem('co-install') !== 'done';
  function installHow() {
    if (installEvt) { installEvt.prompt(); installEvt.userChoice.then((r) => { if (r.outcome === 'accepted') localStorage.setItem('co-install', 'done'); installEvt = null; renderMenu(); }); return; }
    say(isIOS ? 'Paylaş  →  Ana Ekrana Ekle' : 'Menü ⋮  →  Ana ekrana ekle', 3.2, 'tr');
  }
  window.__coInstall = { can: canInstall, how: installHow, ios: isIOS, get prompt() { return !!installEvt; } };

  const menuBtn = $('.game__menubtn'), menuEl = $('.game__menu'), trackEl = $('.game__track');
  if (coarse) menuBtn.hidden = false;
  function renderMenu() {
    if (!menuEl) return;
    menuEl.querySelectorAll('[data-m="easy"],[data-m="pro"]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.m === 'easy') === easy)));
    menuEl.querySelector('.game__m-sound').textContent = sfx.muted ? 'kapalı' : 'açık';
    const hasMusic = music.count > 0;
    menuEl.querySelector('[data-m="music"]').disabled = !hasMusic;
    menuEl.querySelector('[data-m="next"]').disabled = !hasMusic || !music.on;
    menuEl.querySelector('.game__m-music').textContent = !hasMusic ? 'yakında' : music.on ? 'açık' : 'kapalı';
    const t = music.current();
    menuEl.querySelector('.game__m-track').textContent = t ? t.title : '—';
    menuEl.querySelector('[data-m="install"]').hidden = !canInstall();
    menuEl.querySelector('[data-m="exit"]').hidden = standalone;
    menuEl.querySelector('.game__menu-title').textContent = state === 'idle' || state === 'over' ? 'Menü' : 'Durdu';
  }
  function openMenu() {
    if (state === 'shop' || state === 'board') return;
    if (state === 'run') togglePause();
    msgEl.classList.remove('is-on');
    renderMenu();
    menuEl.hidden = false; panel.classList.add('is-menu');
    menuEl.querySelector('.game__menu-go').focus({ preventScroll: true });
  }
  function closeMenu(resume = true) {
    menuEl.hidden = true; panel.classList.remove('is-menu');
    if (resume && state === 'pause') togglePause();
    else if (state === 'pause') say('Durdu · dokun devam', 0, 'tr');
  }
  menuBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  menuBtn.addEventListener('click', (e) => { e.stopPropagation(); if (menuEl.hidden) openMenu(); else closeMenu(); });
  menuEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  menuEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-m]');
    if (!b || b.disabled) return;
    const m = b.dataset.m;
    if (m === 'resume') closeMenu();
    else if (m === 'easy' || m === 'pro') { modeBtns.find((x) => x.dataset.mode === m)?.click(); closeMenu(false); }
    else if (m === 'rescue') { closeMenu(); rescue(); }
    else if (m === 'board') { closeMenu(false); board.open(); }
    else if (m === 'sound') { toggleSound(); renderMenu(); }
    else if (m === 'music') { music.setOn(!music.on); renderMenu(); }
    else if (m === 'next') { music.next(); renderMenu(); }
    else if (m === 'help') { closeMenu(false); introPaused = state === 'pause'; showIntro(true); }
    else if (m === 'install') { closeMenu(false); installHow(); }
    else if (m === 'exit') { closeMenu(false); exitPlay(); }
  });
  // the song that just started, for a few seconds at the bottom of the screen
  let trackT = 0;
  music.onTrack((t) => {
    renderMenu();
    if (!t || !trackEl) return;
    trackEl.textContent = '';
    trackEl.append(el('b', null, t.title), ' ' + (t.artist || ''));
    trackEl.classList.add('is-on'); clearTimeout(trackT);
    trackT = setTimeout(() => trackEl.classList.remove('is-on'), 3600);
  });
  music.ready.then(renderMenu);

  // ---------- TABAK//TRAFİK: ride up to the screen, go in, spend points ----------
  const enterBtn = $('.game__enter'), storeEl = $('.game__store'), walletEl = $('.game__wallet b'), itemsEl = $('.game__items');
  const tabs = [...panel.querySelectorAll('.game__tabs button')];
  const door = park.shop?.door || { x: -A, z0: -5, z1: 4 };
  const doorZ = (door.z0 + door.z1) / 2;
  const SHOP_CAM = new THREE.Vector3(-A + 4.6, 1.9, doorZ - 3.4), SHOP_LOOK = new THREE.Vector3(-A - 1.4, 1.5, doorZ + 0.9);
  let storeCat = 'hat', before = 'run';
  const swatches = new Map();
  function nearShop() { return state === 'run' && (mode === 'ground' || mode === 'walk') && p.x < -A + 4.5 && p.z > door.z0 - 0.5 && p.z < door.z1 + 0.5; }
  function openStore() {
    before = state; state = 'shop';
    keys.clear(); charge = -1; speed = 0; pushing = false; vel.set(0, 0, 0);
    if (tricks.length) { tricks = []; used = new Map(); renderCombo(); }
    p.set(-A + 1.5, H(-A + 1.5, doorZ + 1.2, 0.5), doorZ + 1.2);
    heading = Math.atan2(SHOP_CAM.x - p.x, SHOP_CAM.z - p.z); offset = 0;
    msgEl.classList.remove('is-on');
    enterBtn.hidden = true; wasNear = false;
    panel.classList.add('is-store'); storeEl.hidden = false;
    renderStore();
    storeEl.querySelector('.game__item')?.focus({ preventScroll: true });
  }
  function closeStore() {
    storeEl.hidden = true; panel.classList.remove('is-store');
    state = before === 'run' ? 'run' : before;
    heading = Math.PI / 2; camYaw = heading; mode = 'ground'; stuckT = 0; stuckAt.copy(p);
    canvas.focus({ preventScroll: true });
  }
  function renderStore(focusId) {
    walletEl.textContent = store.wallet.toLocaleString('tr-TR');
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.cat === storeCat)));
    itemsEl.textContent = '';
    for (const it of CATALOG.filter((i) => i.cat === storeCat)) {
      const own = store.owned.has(it.id), on = it.cat === 'fx' ? store.fx.has(it.id) : store.wear[it.cat] === it.id;
      if (!swatches.has(it.id)) swatches.set(it.id, swatch(it, decks).toDataURL());
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'game__item'; b.dataset.id = it.id;
      b.classList.toggle('is-on', own && on);
      b.classList.toggle('is-locked', !own && store.wallet < it.price);
      const im = document.createElement('img'); im.src = swatches.get(it.id); im.alt = ''; im.width = 48; im.height = 48;
      const nm = document.createElement('span'); nm.className = 'game__item-name'; nm.textContent = it.name;
      const st = document.createElement('span'); st.className = 'game__item-state';
      st.textContent = !own ? `${it.price.toLocaleString('tr-TR')} puan` : it.cat === 'fx' ? (on ? 'Açık' : 'Kapalı') : on ? 'Giyili' : 'Giy';
      b.append(im, nm, st);
      b.addEventListener('click', () => choose(it));
      li.append(b); itemsEl.append(li);
    }
    if (focusId) itemsEl.querySelector(`[data-id="${focusId}"]`)?.focus({ preventScroll: true });
  }
  function choose(it) {
    if (!store.owned.has(it.id)) {
      if (store.wallet < it.price) { storeMsg(`${(it.price - store.wallet).toLocaleString('tr-TR')} puan daha lazım`); sfx.play('deny'); return; }
      store.wallet -= it.price; store.owned.add(it.id);
      sfx.play('buy');
      if (it.cat === 'fx') store.fx.add(it.id); else store.wear[it.cat] = it.id;
      storeMsg(`${it.name} senin`);
    } else if (it.cat === 'fx') {
      if (store.fx.has(it.id)) store.fx.delete(it.id); else store.fx.add(it.id);
    } else store.wear[it.cat] = it.id;
    store.save(); applyLook(); renderStore(it.id);
  }
  const storeNote = $('.game__store-note');
  let noteTimer = 0;
  function storeMsg(t) { storeNote.textContent = t; clearTimeout(noteTimer); noteTimer = setTimeout(() => { storeNote.textContent = ''; }, 1800); }
  function storeNav(a) {
    const list = [...storeEl.querySelectorAll('button, a')];
    const i = list.indexOf(document.activeElement);
    if (a === 'grab' || a === 'enter') { closeStore(); return; }
    if (a === 'jump') { if (i >= 0) list[i].click(); else list[0]?.focus(); return; }
    if (a === 'special') {                               // shoulder triggers flip through the tabs
      const k = CATS.findIndex(([c]) => c === storeCat);
      storeCat = CATS[(k + 1) % CATS.length][0]; renderStore(); storeEl.querySelector('.game__item')?.focus({ preventScroll: true });
      return;
    }
    const step = a === 'left' || a === 'up' ? -1 : a === 'right' || a === 'down' ? 1 : 0;
    if (step) list[(Math.max(0, i) + step + list.length) % list.length]?.focus({ preventScroll: true });
  }
  tabs.forEach((t) => t.addEventListener('click', () => { storeCat = t.dataset.cat; renderStore(); }));
  enterBtn.addEventListener('click', () => { if (nearShop()) openStore(); });
  $('.game__leave').addEventListener('click', closeStore);
  if (hasPad()) enterBtn.querySelector('kbd').textContent = 'LB';
  else if (coarse) enterBtn.querySelector('kbd').hidden = true;

  // ---------- sound toggle, train horn, the shared scoreboard ----------
  function toggleSound() { sfx.setMuted(!sfx.muted); music.setMuted(sfx.muted); soundBtn.setAttribute('aria-pressed', String(!sfx.muted)); renderMenu?.(); }
  soundBtn.setAttribute('aria-pressed', String(!sfx.muted));
  soundBtn.addEventListener('click', (e) => { sfx.unlock(); toggleSound(); e.currentTarget.blur(); });
  // a crash in the sky: the bang reaches the park a little late and softer the further it is
  if (sky) sky.onBoom = (at, k) => {
    const d = camera.position.distanceTo(at);
    setTimeout(() => sfx.play('boom', clamp(1.2 * k * 30 / Math.max(30, d), 0.25, 1)), Math.min(400, d * 3));
    if (state === 'run' && p.y > -2 && (mode === 'ground' || mode === 'walk') && !reduced) { panAt.copy(at); panT = 1.6; }
    if (k >= 2 && state === 'run') setTimeout(dropBonus, 900);       // the blimp lets a bonus fall
  };
  if (world) world.train.onWarn = () => { if (p.x > 24 && p.y < 1) sfx.play('horn'); };
  const board = buildBoard(panel, {
    open() { before = state === 'run' ? 'pause' : state; if (state === 'run') { keys.clear(); charge = -1; } state = 'board'; panel.classList.add('is-board'); },
    close() { state = before === 'board' ? 'idle' : before; panel.classList.remove('is-board'); canvas.focus({ preventScroll: true }); if (state === 'pause') say(coarse ? 'Durdu · dokun devam' : 'Durdu · P devam', 0, 'tr'); },
    mode: () => (easy ? 'easy' : 'pro'),
    mine: () => ({ score: best, up: bestUp, mode: easy ? 'easy' : 'pro' }),
    fmtTime,
  });
  $('.game__boardbtn').addEventListener('click', (e) => { e.currentTarget.blur(); if (state === 'board') board.close(); else if (state !== 'shop') board.open(); });
  // ---------- mission target, the falling bonus, the minimap, the weather ----------
  const tgt = new THREE.Vector3();
  const Z = world?.zones;
  const metroIn = [[36, 7, 0], [44, -36, 0]], metroOut = [[38, 7, -4.5], [44, -20, -4.5]];
  const nearestOf = (list) => list.reduce((a, b) => (Math.hypot(b[0] - p.x, b[1] - p.z) < Math.hypot(a[0] - p.x, a[1] - p.z) ? b : a));
  // where the current mission wants you; a way down or up first when it is on another level
  function missionTarget() {
    const m = missions.current;
    if (!m || !Z) return null;
    let x, z, y = 0;
    switch (m.id) {
      case 'deck': case 'drop': x = 36; z = -20; y = 3.4; break;
      case 'metro': x = 40; z = 2; y = -4.5; break;
      case 'sewer': x = 51; z = 22; y = -6.2; break;
      case 'track': x = 44; z = -6.5; y = -5.7; break;
      case 'train': x = 52; z = -1; y = -4.5; break;
      case 'park': case 'walk': x = Z.fountain[0]; z = Z.fountain[1] + 6; break;
      case 'hops': { let bd = Infinity; for (const b of bombs) { if (!b.alive) continue; const d = Math.hypot(b.x - p.x, b.z - p.z) + Math.abs(b.lvl - p.y) * 10; if (d < bd) { bd = d; x = b.x; z = b.z; y = b.lvl; } } if (x === undefined) return null; break; }
      case 'crash': { let bd = Infinity; for (const l of letters) { if (l.got) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd) { bd = d; x = l.x; z = l.z; y = l.y - 1; } } if (x === undefined) return null; break; }
      default: return null;
    }
    const down = p.y < -2, wantDown = y < -2;
    if (wantDown && !down) { const e = nearestOf(metroIn); return tgt.set(e[0], 0, e[1]); }
    if (!wantDown && down) { const e = z < -26 ? metroOut[1] : nearestOf(metroOut); return tgt.set(e[0], e[2], e[1]); }
    return tgt.set(x, y, z);
  }
  // a bonus that drops from the blimp, on a little parachute, somewhere near you
  const bonusG = new THREE.Group();
  {
    const gold = new THREE.MeshBasicMaterial({ color: '#ffd25a', fog: false });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 16).rotateX(Math.PI / 2), gold);
    const chute = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#cc3300', side: THREE.DoubleSide, fog: false }));
    chute.position.y = 1.6; chute.name = 'chute';
    const glowB = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(art.glow('255,210,90')), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    glowB.scale.setScalar(2.2);
    bonusG.add(coin, chute, glowB); bonusG.visible = false; scene.add(bonusG);
  }
  const bonus = { on: false, x: 0, z: 0, y: 0, ground: 0, t: 0 };
  function dropBonus() {
    if (state !== 'run' || bonus.on) return;
    const lvl = p.y > 2.5 ? 3.4 : p.y < -2 ? (p.y < -5.5 ? -6.2 : -4.5) : 0;
    const spots = SAFE.filter((q) => Math.abs((q[2] || 0) - lvl) < 1 && Math.hypot(q[0] - p.x, q[1] - p.z) > 6);
    const q = spots.length ? spots.reduce((a, b) => (Math.hypot(b[0] - p.x, b[1] - p.z) < Math.hypot(a[0] - p.x, a[1] - p.z) ? b : a)) : SAFE[0];
    bonus.on = true; bonus.x = q[0]; bonus.z = q[1]; bonus.ground = H(q[0], q[1], (q[2] || 0) + 0.3) + 0.8; bonus.y = Math.min(bonus.ground + 16, (ceil(q[0], q[1], bonus.ground) || 99) - 0.6); bonus.t = 0;
    bonusG.visible = true; bonusG.getObjectByName('chute').visible = true;
    say('Bonus düşüyor!', 1.2, 'tr');
  }
  const mapEl = $('.game__map');
  const map = mapEl && Z ? buildMinimap(mapEl, { A, zones: Z, door }) : null;
  addEventListener('resize', () => map?.resize());
  let mapT = 0;
  function extras(dt, t) {
    // weather: the street darkens and takes on a wet sheen
    wetNow = rain.wet;
    park.M.ground.color.copy(groundCol).lerp(wetCol, wetNow * 0.45);
    // bonus
    if (bonus.on) {
      bonus.t += dt;
      if (bonus.y > bonus.ground) bonus.y = Math.max(bonus.ground, bonus.y - dt * 3.2);
      else bonusG.getObjectByName('chute').visible = false;
      bonusG.position.set(bonus.x + Math.sin(bonus.t * 1.3) * (bonus.y > bonus.ground ? 0.6 : 0), bonus.y + (bonus.y <= bonus.ground ? Math.sin(t * 3) * 0.12 : 0), bonus.z);
      bonusG.children[0].rotation.y += dt * 3;
      if (state === 'run' && Math.hypot(p.x - bonus.x, p.z - bonus.z) < 1.5 && Math.abs(p.y + 0.8 - bonus.y) < 1.8) {
        bonus.on = false; bonusG.visible = false;
        score += 1000; earn(1000); scoreEl.textContent = score; say('Bonus +1000', 1.2, 'tr'); sfx.play('buy');
      } else if (bonus.t > 45 || state === 'over') { bonus.on = false; bonusG.visible = false; }
    }
    // the mission target only shows on the minimap
    const T = state === 'run' ? missionTarget() : null;
    // minimap, a few times a second
    panel.classList.toggle('is-run', state === 'run');
    music.setDuck(state === 'run' ? 1 : 0.4);
    if (map && (mapT -= dt) <= 0) { mapT = 0.08; map.draw(p, heading + offset, T, bonus.on ? bonus : null, t); }
  }

  renderMission();

  reset();
  resize();
  showIntro(true);
  panel.classList.add('has-game');
  lightsOnRider();                                       // every light in the level also lights the skater's layer
  if (!raf) raf = requestAnimationFrame(frame);
}
