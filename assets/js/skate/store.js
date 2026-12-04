// The little shop inside the game: points are the money. Ushanka and clothes colours, deck graphics
// and a few effects, bought with the points banked on runs and kept in localStorage.
import * as THREE from 'three';
import * as art from './art.js?v=2';

const FONT = '"owners-xwide", "Arial Black", sans-serif';
const KEY = 'co-skate3d-store';

export const CATS = [['hat', 'Ushanka'], ['fit', 'Kıyafet'], ['deck', 'Kaykay'], ['fx', 'Efekt']];
export const CATALOG = [
  { id: 'hat-classic', cat: 'hat', name: 'Klasik', price: 0, felt: '#2f4699', cuff: '#cf5530' },
  { id: 'hat-red', cat: 'hat', name: 'Kırmızı', price: 2000, felt: '#b3271a', cuff: '#1b1a1a' },
  { id: 'hat-snow', cat: 'hat', name: 'Kar', price: 3000, felt: '#e6e1d6', cuff: '#c8191d' },
  { id: 'hat-khaki', cat: 'hat', name: 'Haki', price: 4000, felt: '#59603e', cuff: '#c9b98f' },
  { id: 'hat-gold', cat: 'hat', name: 'Altın', price: 9000, felt: '#c9a13a', cuff: '#1b1a1a' },
  { id: 'fit-black', cat: 'fit', name: 'Siyah', price: 0, cloth: '#2b2727' },
  { id: 'fit-grey', cat: 'fit', name: 'Gri', price: 1500, cloth: '#6f6b66' },
  { id: 'fit-red', cat: 'fit', name: 'Kırmızı', price: 2500, cloth: '#9e2416' },
  { id: 'fit-blue', cat: 'fit', name: 'Mavi', price: 2500, cloth: '#24398a' },
  { id: 'fit-white', cat: 'fit', name: 'Beyaz', price: 3500, cloth: '#d9d3c8' },
  { id: 'deck-co', cat: 'deck', name: 'CRASH//OUT', price: 0 },
  { id: 'deck-bomb', cat: 'deck', name: 'Bomba Kafa', price: 2500 },
  { id: 'deck-tt', cat: 'deck', name: 'Tabak//Trafik', price: 3000 },
  { id: 'deck-grr', cat: 'deck', name: 'GRR.ABBITY', price: 3000 },
  { id: 'deck-cover', cat: 'deck', name: 'Crash//Out kapak', price: 4000 },
  { id: 'fx-sparks', cat: 'fx', name: 'Grind kıvılcımı', price: 2500 },
  { id: 'fx-trail', cat: 'fx', name: 'Kırmızı iz', price: 4000 },
  { id: 'fx-cash', cat: 'fx', name: 'Para yağmuru', price: 7000 },
];
const FREE = CATALOG.filter((i) => !i.price).map((i) => i.id);

export function loadStore() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { s = {}; }
  const st = {
    wallet: Math.max(0, Number(s.wallet) || 0),
    owned: new Set([...(Array.isArray(s.owned) ? s.owned : []), ...FREE]),
    wear: { hat: 'hat-classic', fit: 'fit-black', deck: 'deck-co', ...(s.wear || {}) },
    fx: new Set(Array.isArray(s.fx) ? s.fx : []),
  };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ wallet: st.wallet, owned: [...st.owned], wear: st.wear, fx: [...st.fx] })); } catch { /* private mode */ }
  };
  return Object.assign(st, { save });
}

// deck graphics, 64 x 256, nose at the top
export async function deckArts() {
  const [cover, tt, grr, tip] = await Promise.all(['shop/crashout-cover.jpg', 'tabak-trafik-sign.png', 'grabbity.png', 'maskot/tip03.png'].map((f) => art.loadImg('assets/img/' + f)));
  const make = (bg, draw) => { const [c, x] = art.blank(64, 256); x.fillStyle = bg; x.fillRect(0, 0, 64, 256); draw(x); return c; };
  const fit = (x, im, cx, cy, w, h, rot = 0) => {
    if (!im) return;
    const s = Math.min(w / im.width, h / im.height);
    x.save(); x.translate(cx, cy); x.rotate(rot); x.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s); x.restore();
  };
  const word = (x, text, colour, size) => { x.save(); x.translate(32, 128); x.rotate(-Math.PI / 2); x.font = `800 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = colour; x.fillText(text, 0, 0); x.restore(); };
  return {
    'deck-co': make('#cc3300', (x) => word(x, 'CRASH//OUT', '#0c0b0b', 22)),
    'deck-bomb': make('#e6e1d6', (x) => { fit(x, tip, 32, 128, 60, 120); x.fillStyle = '#c8191d'; x.fillRect(0, 0, 64, 18); x.fillRect(0, 238, 64, 18); }),
    'deck-tt': make('#0c0b0b', (x) => { fit(x, tt, 32, 128, 150, 60, -Math.PI / 2); x.fillStyle = '#c8191d'; x.fillRect(0, 0, 64, 10); x.fillRect(0, 246, 64, 10); }),
    'deck-grr': make('#121212', (x) => { fit(x, grr, 32, 128, 220, 56, -Math.PI / 2); x.strokeStyle = '#9be33b'; x.lineWidth = 4; x.strokeRect(3, 3, 58, 250); }),
    'deck-cover': make('#111', (x) => { fit(x, cover, 32, 70, 62, 62); fit(x, cover, 32, 186, 62, 62); }),
  };
}

// a small square preview for the item list
export function swatch(item, decks) {
  const [c, x] = art.blank(96, 96);
  x.fillStyle = '#141212'; x.fillRect(0, 0, 96, 96);
  if (item.cat === 'hat') {
    x.fillStyle = item.felt; x.beginPath(); x.ellipse(48, 46, 32, 26, 0, Math.PI, 0); x.fill(); x.fillRect(16, 44, 64, 10);
    x.fillStyle = item.cuff; x.fillRect(14, 50, 68, 12);
    x.fillStyle = item.felt; x.fillRect(12, 58, 14, 22); x.fillRect(70, 58, 14, 22);
  } else if (item.cat === 'fit') {
    x.fillStyle = item.cloth; x.beginPath();
    x.moveTo(30, 22); x.lineTo(40, 18); x.quadraticCurveTo(48, 26, 56, 18); x.lineTo(66, 22); x.lineTo(84, 40); x.lineTo(74, 50); x.lineTo(66, 44);
    x.lineTo(66, 80); x.lineTo(30, 80); x.lineTo(30, 44); x.lineTo(22, 50); x.lineTo(12, 40); x.closePath(); x.fill();
  } else if (item.cat === 'deck') {
    const d = decks?.[item.id];
    if (d) { x.save(); x.translate(48, 48); x.rotate(-Math.PI / 4); x.drawImage(d, -11, -44, 22, 88); x.restore(); }
  } else {
    if (item.id === 'fx-sparks') { for (let i = 0; i < 14; i++) { x.strokeStyle = i % 2 ? '#ffb347' : '#fff2c0'; x.lineWidth = 2; const a = -Math.PI / 2 + (i / 13 - 0.5) * 2.4; x.beginPath(); x.moveTo(48, 70); x.lineTo(48 + Math.cos(a) * 34, 70 + Math.sin(a) * 34); x.stroke(); } }
    if (item.id === 'fx-trail') { const g = x.createLinearGradient(10, 0, 86, 0); g.addColorStop(0, 'rgba(255,42,26,0)'); g.addColorStop(1, '#ff2a1a'); x.fillStyle = g; x.fillRect(10, 40, 76, 16); }
    if (item.id === 'fx-cash') { for (let i = 0; i < 6; i++) { x.save(); x.translate(20 + (i % 3) * 28, 26 + Math.floor(i / 3) * 36); x.rotate((i - 2.5) * 0.3); x.fillStyle = '#7fbf6a'; x.fillRect(-12, -7, 24, 14); x.fillStyle = '#e6f2df'; x.beginPath(); x.arc(0, 0, 3.5, 0, 7); x.fill(); x.restore(); } }
  }
  return c;
}

// ---------- effects ----------
export function buildFx(scene) {
  const glowTex = (rgb) => art.tex(art.glow(rgb), { wrap: false, nearest: false });
  const add = (map, n, size) => Array.from({ length: n }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.visible = false; s.scale.setScalar(size); scene.add(s);
    return { s, v: new THREE.Vector3(), life: 0, max: 1 };
  });
  const sparks = add(glowTex('255,180,70'), 48, 0.16);
  const trail = add(glowTex('255,40,26'), 40, 0.5);
  // banknotes: green with the round mark, like the ones falling past the sign in the film
  const [bc, bx] = art.blank(48, 24);
  bx.fillStyle = '#7fbf6a'; bx.fillRect(0, 0, 48, 24); bx.strokeStyle = '#4f8f43'; bx.lineWidth = 2; bx.strokeRect(2, 2, 44, 20);
  bx.fillStyle = '#e6f2df'; bx.beginPath(); bx.arc(24, 12, 6, 0, 7); bx.fill(); bx.fillStyle = '#4f8f43'; bx.beginPath(); bx.arc(24, 12, 3, 0, 7); bx.fill();
  const billMat = new THREE.MeshBasicMaterial({ map: art.tex(bc, { wrap: false }), side: THREE.DoubleSide, transparent: true });
  const billGeo = new THREE.PlaneGeometry(0.34, 0.17);
  const bills = Array.from({ length: 36 }, () => {
    const m = new THREE.Mesh(billGeo, billMat.clone()); m.visible = false; scene.add(m);
    return { s: m, v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0, max: 1 };
  });
  let si = 0, ti = 0, trailAcc = 0;
  const spawn = (pool, i, at, v, max) => { const p = pool[i % pool.length]; p.s.visible = true; p.s.position.copy(at); p.v.copy(v); p.life = 0; p.max = max; return p; };
  return {
    spark(at, dir) {
      for (let k = 0; k < 2; k++) {
        const v = new THREE.Vector3(-dir.x * (2 + Math.random() * 3) + (Math.random() - 0.5) * 2, 1 + Math.random() * 2.5, -dir.z * (2 + Math.random() * 3) + (Math.random() - 0.5) * 2);
        spawn(sparks, si++, at, v, 0.3 + Math.random() * 0.25);
      }
    },
    trail(at, dt) {
      trailAcc += dt;
      if (trailAcc < 0.03) return;
      trailAcc = 0;
      spawn(trail, ti++, at, new THREE.Vector3(0, 0.15, 0), 0.7);
    },
    cash(at) {
      for (const b of bills) {
        b.s.visible = true; b.life = 0; b.max = 2.2 + Math.random() * 0.8;
        b.s.position.set(at.x + (Math.random() - 0.5) * 2.4, at.y + 2.6 + Math.random() * 1.6, at.z + (Math.random() - 0.5) * 2.4);
        b.v.set((Math.random() - 0.5) * 1.2, -0.6 - Math.random() * 0.8, (Math.random() - 0.5) * 1.2);
        b.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        b.s.material.opacity = 1;
      }
    },
    update(dt) {
      for (const p of sparks) {
        if (!p.s.visible) continue;
        p.life += dt; if (p.life > p.max) { p.s.visible = false; continue; }
        p.v.y -= 14 * dt; p.s.position.addScaledVector(p.v, dt);
        p.s.material.opacity = 1 - p.life / p.max;
      }
      for (const p of trail) {
        if (!p.s.visible) continue;
        p.life += dt; if (p.life > p.max) { p.s.visible = false; continue; }
        p.s.position.addScaledVector(p.v, dt);
        const k = 1 - p.life / p.max; p.s.material.opacity = 0.8 * k; p.s.scale.setScalar(0.5 * (0.4 + 0.6 * k));
      }
      for (const b of bills) {
        if (!b.s.visible) continue;
        b.life += dt; if (b.life > b.max) { b.s.visible = false; continue; }
        b.s.position.addScaledVector(b.v, dt);
        b.s.position.x += Math.sin(b.life * 4 + b.w.x) * dt * 0.8;
        b.s.rotation.set(b.s.rotation.x + b.w.x * dt, b.s.rotation.y + b.w.y * dt, b.s.rotation.z + b.w.z * dt);
        b.s.material.opacity = Math.min(1, (b.max - b.life) * 2);
      }
    },
  };
}
