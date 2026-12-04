// Canvas-made textures for the skate park: low-res concrete and asphalt, spray-painted graffiti
// built from the Crash Out brand files, the bomb face, the shop sign and the collectible letters.
// Everything is drawn small and sampled with nearest filtering, like an old console game.
import * as THREE from 'three';

export const loadImg = (src) => new Promise((res) => {
  const i = new Image();
  i.onload = () => res(i);
  i.onerror = () => res(null);
  i.src = src;
});
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};
export function tex(c, { repeat = [1, 1], nearest = true, wrap = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.repeat.set(repeat[0], repeat[1]);
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; }
  return t;
}

// ---------- surfaces ----------
export function concrete({ size = 128, base = [88, 85, 81], grain = 16, seed = 1, joints = true, cracks = 2, stains = 5, edge = null } = {}) {
  const [c, x] = canvas(size, size);
  const r = rng(seed);
  const img = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (r() - 0.5) * grain + (r() < 0.015 ? -22 : 0) + (r() < 0.01 ? 14 : 0);
    img.data[i * 4] = base[0] + n; img.data[i * 4 + 1] = base[1] + n; img.data[i * 4 + 2] = base[2] + n; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < stains; i++) {
    x.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.07})`;
    x.beginPath(); x.ellipse(r() * size, r() * size, 6 + r() * size * 0.2, 4 + r() * size * 0.12, r() * 3, 0, 7); x.fill();
  }
  x.strokeStyle = 'rgba(20,18,16,0.55)'; x.lineWidth = 1;
  for (let i = 0; i < cracks; i++) {
    let px = r() * size, py = r() * size;
    x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 9; k++) { px += (r() - 0.5) * 14; py += (r() - 0.3) * 10; x.lineTo(px, py); }
    x.stroke();
  }
  if (joints) {
    x.fillStyle = 'rgba(18,16,14,0.8)'; x.fillRect(0, 0, size, 2); x.fillRect(0, 0, 2, size);
    x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(0, 2, size, 1); x.fillRect(2, 0, 1, size);
  }
  if (edge) { x.fillStyle = edge; x.fillRect(0, size - 6, size, 6); }
  return c;
}
export function blocks({ w = 128, h = 128, seed = 3, base = [70, 68, 66] } = {}) {
  const c = concrete({ size: w, base, grain: 12, seed, joints: false, cracks: 1, stains: 6 });
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(15,14,13,0.7)';
  const bh = h / 4;
  for (let row = 0; row < 4; row++) {
    x.fillRect(0, row * bh, w, 2);
    const off = row % 2 ? w / 4 : 0;
    for (let k = 0; k < 3; k++) x.fillRect((off + k * w / 2) % w, row * bh, 2, bh);
  }
  return c;
}
export function asphalt(seed = 9) {
  return concrete({ size: 128, base: [44, 43, 42], grain: 22, seed, joints: false, cracks: 4, stains: 3 });
}
export function wood(seed = 4) {
  const [c, x] = canvas(64, 64);
  const r = rng(seed);
  for (let y = 0; y < 64; y++) {
    const v = 92 + Math.sin(y * 0.9 + r()) * 10 + (r() - 0.5) * 12;
    x.fillStyle = `rgb(${v + 30},${v + 4},${v - 24})`; x.fillRect(0, y, 64, 1);
  }
  x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, 31, 64, 2);
  return c;
}

// ---------- graffiti ----------
// drawMask paints the piece's shape (any colour) on a transparent canvas; the piece gets an outer
// black line, a light outline, a two-tone fill with a shine, drips and a little overspray.
export function graffiti(drawMask, { w = 512, h = 256, fill = ['#004fff', '#1b2fa8'], line = '#dddddd', out = '#0c0b0b', seed = 1, drips = 10, keep = false, wear = 0.05 } = {}) {
  const r = rng(seed);
  const [mask, mx] = canvas(w, h);
  drawMask(mx, w, h);
  const [c, x] = canvas(w, h);
  const ring = (rad, colour, alpha = 1) => {
    const [t, tx] = canvas(w, h);
    tx.drawImage(mask, 0, 0);
    tx.globalCompositeOperation = 'source-in'; tx.fillStyle = colour; tx.fillRect(0, 0, w, h);
    x.globalAlpha = alpha;
    const n = 16;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; x.drawImage(t, Math.cos(a) * rad, Math.sin(a) * rad); }
    x.globalAlpha = 1;
  };
  // overspray haze
  x.filter = 'blur(6px)'; ring(5, fill[0], 0.18); x.filter = 'none';
  ring(Math.max(6, w / 64), out);
  ring(Math.max(3.5, w / 110), line);
  // fill
  const [f, fx] = canvas(w, h);
  fx.drawImage(mask, 0, 0);
  if (!keep) {
    fx.globalCompositeOperation = 'source-in';
    const g = fx.createLinearGradient(0, h * 0.2, 0, h * 0.85);
    g.addColorStop(0, fill[0]); g.addColorStop(1, fill[1] || fill[0]);
    fx.fillStyle = g; fx.fillRect(0, 0, w, h);
    fx.globalCompositeOperation = 'source-atop';
    fx.strokeStyle = 'rgba(255,255,255,0.55)'; fx.lineWidth = Math.max(2, w / 160); fx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {                         // shine strokes
      const sx = r() * w, sy = h * (0.25 + r() * 0.2);
      fx.beginPath(); fx.moveTo(sx, sy); fx.lineTo(sx + w * 0.03, sy - h * 0.04); fx.stroke();
    }
  }
  x.drawImage(f, 0, 0);
  // drips from the lowest painted pixels
  if (drips) {
    const d = mx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < drips; i++) {
      const col = Math.floor(w * (0.08 + r() * 0.84));
      let y = -1;
      for (let yy = h - 1; yy >= 0; yy--) if (d[(yy * w + col) * 4 + 3] > 128) { y = yy; break; }
      if (y < 0) continue;
      const len = 8 + r() * h * 0.22, wd = 2 + r() * 3;
      x.fillStyle = keep ? line : fill[1] || fill[0];
      x.fillRect(col - wd / 2, y - 2, wd, len);
      x.beginPath(); x.arc(col, y + len, wd * 0.7, 0, 7); x.fill();
    }
  }
  // worn paint
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < w * h * wear * 0.01; i++) { x.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.5})`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  x.globalCompositeOperation = 'source-over';
  return c;
}
// fit an image inside the canvas with padding
export function fitImage(img, pad = 0.12, recolour = null) {
  return (x, w, h) => {
    if (!img) return;
    const s = Math.min((w * (1 - pad * 2)) / img.width, (h * (1 - pad * 2)) / img.height);
    const dw = img.width * s, dh = img.height * s;
    if (recolour) {
      const [t, tx] = canvas(w, h);
      tx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      tx.globalCompositeOperation = 'source-in'; tx.fillStyle = recolour; tx.fillRect(0, 0, w, h);
      x.drawImage(t, 0, 0);
    } else x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  };
}
export function fitText(text, font, { pad = 0.1, skew = -0.12, stretch = 1 } = {}) {
  return (x, w, h) => {
    let size = h;
    x.font = `${font.replace('SIZE', size)}`;
    const m = x.measureText(text).width;
    size = Math.min(h * 0.8, (size * w * (1 - pad * 2)) / m / stretch);
    x.font = `${font.replace('SIZE', size)}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save();
    x.translate(w / 2, h / 2);
    x.transform(stretch, skew * 0.4, skew, 1, 0, 0);
    x.fillStyle = '#fff'; x.fillText(text, 0, size * 0.04);
    x.restore();
  };
}
// a pasted-up poster: the image on a slightly torn paper sheet
export function pasteUp(img, { w = 256, h = 256, paper = '#e6e1d6', seed = 2 } = {}) {
  const r = rng(seed);
  const [c, x] = canvas(w, h);
  x.fillStyle = paper;
  x.beginPath();
  const m = 10;
  x.moveTo(m, m);
  for (let i = 1; i <= 8; i++) x.lineTo(m + ((w - 2 * m) * i) / 8, m + (r() - 0.5) * 6);
  for (let i = 1; i <= 8; i++) x.lineTo(w - m + (r() - 0.5) * 6, m + ((h - 2 * m) * i) / 8);
  for (let i = 7; i >= 0; i--) x.lineTo(m + ((w - 2 * m) * i) / 8, h - m + (r() - 0.5) * 6);
  for (let i = 7; i >= 1; i--) x.lineTo(m + (r() - 0.5) * 6, m + ((h - 2 * m) * i) / 8);
  x.closePath(); x.fill();
  if (img) fitImage(img, 0.1)(x, w, h);
  x.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 6; i++) x.fillRect(r() * w, 0, 1, h);               // creases
  return c;
}

// ---------- bomb face (equirectangular, the face looks along +Z) ----------
export function bombFace() {
  const [c, x] = canvas(256, 128);
  x.fillStyle = '#1d1b1b'; x.fillRect(0, 0, 256, 128);
  const r = rng(7);
  for (let i = 0; i < 900; i++) { const v = 20 + r() * 16; x.fillStyle = `rgb(${v},${v - 2},${v - 2})`; x.fillRect(r() * 256, r() * 128, 1, 1); }
  const cx = 64, cy = 60;                                   // u = 0.25 faces +Z
  // angry eye (viewer's left) with a heavy lid
  x.fillStyle = '#e2ddd3';
  x.beginPath(); x.ellipse(cx - 15, cy - 1, 11, 9, 0, 0, 7); x.fill();
  x.fillStyle = '#0e0d0d'; x.beginPath(); x.arc(cx - 12, cy + 2, 3.2, 0, 7); x.fill();
  x.fillStyle = '#1d1b1b';
  x.beginPath(); x.moveTo(cx - 28, cy - 12); x.lineTo(cx - 3, cy - 3); x.lineTo(cx - 3, cy - 14); x.closePath(); x.fill();
  // wide round eye
  x.fillStyle = '#e2ddd3'; x.beginPath(); x.ellipse(cx + 13, cy - 6, 12, 13, 0, 0, 7); x.fill();
  x.fillStyle = '#0e0d0d'; x.beginPath(); x.arc(cx + 9, cy - 3, 3.6, 0, 7); x.fill();
  // grin with zigzag teeth
  x.fillStyle = '#dcd6cb';
  x.beginPath(); x.moveTo(cx - 24, cy + 12); x.quadraticCurveTo(cx, cy + 30, cx + 26, cy + 8); x.quadraticCurveTo(cx + 2, cy + 22, cx - 24, cy + 12); x.fill();
  x.strokeStyle = '#1d1b1b'; x.lineWidth = 1.2;
  x.beginPath();
  for (let i = 0; i <= 10; i++) { const t = i / 10, px = cx - 22 + t * 46, py = cy + 14 + Math.sin(t * Math.PI) * 6; x.lineTo(px, py + (i % 2 ? 4 : -2)); }
  x.stroke();
  return c;
}

// ---------- shop ----------
export function shopSign(font) {
  const [c, x] = canvas(512, 96);
  x.fillStyle = '#0b0a0a'; x.fillRect(0, 0, 512, 96);
  x.strokeStyle = '#cc3300'; x.lineWidth = 4; x.strokeRect(6, 6, 500, 84);
  x.font = `800 46px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = '#ff5a1f'; x.shadowBlur = 14;
  x.fillStyle = '#f1ece4'; x.fillText('TABAK//TRAFİK', 256, 50);
  return c;
}
export function shopWindow(imgs, font) {
  const [c, x] = canvas(256, 128);
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#4a2a18'); g.addColorStop(1, '#1d120c');
  x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  // shelves with boxes and tees
  const r = rng(11);
  for (const sy of [46, 86]) {
    x.fillStyle = '#2a1a10'; x.fillRect(120, sy, 130, 4);
    for (let k = 0; k < 7; k++) {
      x.fillStyle = ['#dddddd', '#cc3300', '#004fff', '#141212'][Math.floor(r() * 4)];
      const bw = 10 + r() * 8, bh = 12 + r() * 14;
      x.fillRect(124 + k * 18, sy - bh, bw, bh);
    }
  }
  // poster wall
  if (imgs[0]) x.drawImage(imgs[0], 10, 14, 46, 46);
  if (imgs[1]) x.drawImage(imgs[1], 62, 14, 46, 46);
  x.font = `800 15px ${font}`; x.fillStyle = '#ff6a3d'; x.shadowColor = '#ff3a00'; x.shadowBlur = 8;
  x.fillText('CRASH//OUT', 12, 84);
  x.shadowBlur = 0;
  // glass reflection
  x.fillStyle = 'rgba(255,255,255,0.07)';
  x.beginPath(); x.moveTo(30, 0); x.lineTo(70, 0); x.lineTo(20, 128); x.lineTo(-20, 128); x.fill();
  return c;
}
export function letter(ch, font) {
  const [c, x] = canvas(64, 64);
  x.font = `800 44px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = '#0c0b0b'; x.strokeText(ch, 32, 34);
  x.lineWidth = 4; x.strokeStyle = '#f1ece4'; x.strokeText(ch, 32, 34);
  x.fillStyle = '#cc3300'; x.fillText(ch, 32, 34);
  return c;
}
export function blob() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}
export function glow(colour = '255,190,120') {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${colour},1)`); g.addColorStop(0.25, `rgba(${colour},0.5)`); g.addColorStop(1, `rgba(${colour},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}

// ---------- street layer: tags, throw-ups, stickers and buffs, layered like a real wall ----------
// A hand-style tag: illegible connected strokes with a slant, loops and an underline swoosh.
export function tag(x, cx, cy, size, { colour = '#0c0b0b', seed = 1, letters = 5, width = 0 } = {}) {
  const r = rng(seed);
  x.save();
  x.translate(cx, cy);
  x.rotate((r() - 0.6) * 0.35);
  x.transform(1, 0, -0.25 - r() * 0.2, 1, 0, 0);
  x.strokeStyle = colour; x.lineCap = 'round'; x.lineJoin = 'round';
  x.lineWidth = width || Math.max(1.2, size * (0.07 + r() * 0.05));
  const w = size * 0.55;
  let px = -letters * w / 2, py = 0;
  x.beginPath(); x.moveTo(px, py);
  for (let i = 0; i < letters; i++) {
    const kind = r();
    const top = -size * (0.45 + r() * 0.35), bot = size * (0.1 + r() * 0.15);
    if (kind < 0.3) {                                    // tall stem with a loop
      x.quadraticCurveTo(px + w * 0.1, top * 1.3, px + w * 0.35, top);
      x.quadraticCurveTo(px + w * 0.6, top * 0.4, px + w * 0.2, py);
    } else if (kind < 0.6) {                             // round bowl
      x.bezierCurveTo(px + w * 0.9, py - size * 0.1, px + w * 0.9, top, px + w * 0.3, top * 0.8);
      x.bezierCurveTo(px - w * 0.1, top * 0.4, px + w * 0.2, bot, px + w * 0.7, py);
    } else if (kind < 0.8) {                             // zig
      x.lineTo(px + w * 0.25, top); x.lineTo(px + w * 0.55, bot); x.lineTo(px + w * 0.8, top * 0.7);
    } else {                                             // drop below the line
      x.quadraticCurveTo(px + w * 0.3, bot * 2.5, px + w * 0.7, py - size * 0.05);
    }
    px += w * (0.75 + r() * 0.3); py += (r() - 0.5) * size * 0.1;
    x.lineTo(px, py);
  }
  x.stroke();
  // underline / crown swoosh and dots
  x.lineWidth *= 0.8;
  x.beginPath();
  x.moveTo(-letters * w / 2 - w * 0.3, size * 0.32);
  x.quadraticCurveTo(0, size * (0.55 + r() * 0.3), letters * w / 2 + w * 0.6, size * (0.05 - r() * 0.3));
  x.stroke();
  if (r() < 0.6) { x.beginPath(); x.arc(letters * w / 2 + w * 0.8, -size * 0.6, x.lineWidth * 0.8, 0, 7); x.fillStyle = colour; x.fill(); }
  if (r() < 0.5) {                                       // a crown or a star
    x.beginPath();
    const sx = -letters * w / 2, sy = -size * 1.05;
    x.moveTo(sx, sy); x.lineTo(sx + w * 0.2, sy - size * 0.35); x.lineTo(sx + w * 0.4, sy - size * 0.05); x.lineTo(sx + w * 0.6, sy - size * 0.4); x.lineTo(sx + w * 0.8, sy);
    x.stroke();
  }
  x.restore();
}
// A throw-up: fat bubble letters with a thick outline, a fill and a shine, slightly rotated.
export function throwUp(x, text, cx, cy, size, { fill = '#f1ece4', line = '#0c0b0b', shade = null, font = '"owners-xwide", "Arial Black", sans-serif', seed = 3, rot = 0 } = {}) {
  const r = rng(seed);
  x.save();
  x.translate(cx, cy);
  x.rotate(rot || (r() - 0.5) * 0.25);
  x.transform(1, 0, -0.12, 1, 0, 0);
  x.font = `800 ${size}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineJoin = 'round';
  // shadow block, outline, fill
  x.lineWidth = size * 0.42; x.strokeStyle = shade || line; x.strokeText(text, size * 0.08, size * 0.08);
  x.lineWidth = size * 0.36; x.strokeStyle = line; x.strokeText(text, 0, 0);
  x.lineWidth = size * 0.24; x.strokeStyle = fill; x.strokeText(text, 0, 0);
  x.fillStyle = fill; x.fillText(text, 0, 0);
  // inner line work
  x.lineWidth = Math.max(1, size * 0.03); x.strokeStyle = line; x.globalAlpha = 0.55; x.strokeText(text, 0, 0); x.globalAlpha = 1;
  // shine dashes
  x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = Math.max(1.5, size * 0.05); x.lineCap = 'round';
  const wd = x.measureText(text).width;
  for (let i = 0; i < 4; i++) { const sx = -wd / 2 + r() * wd; x.beginPath(); x.moveTo(sx, -size * 0.32); x.lineTo(sx + size * 0.12, -size * 0.38); x.stroke(); }
  x.restore();
}
// A sticker slapped on the wall: a label with text or an image, a bit rotated, with a white border.
export function sticker(x, cx, cy, w, h, { bg = '#f1ece4', fg = '#0c0b0b', text = '', img = null, font = '"owners-xwide", "Arial Black", sans-serif', seed = 5, border = '#f1ece4', round = false } = {}) {
  const r = rng(seed);
  x.save();
  x.translate(cx, cy);
  x.rotate((r() - 0.5) * 0.6);
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(-w / 2 + 2, -h / 2 + 2, w, h);
  x.fillStyle = border;
  if (round) { x.beginPath(); x.arc(0, 0, w / 2 + 2, 0, 7); x.fill(); } else x.fillRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4);
  x.fillStyle = bg;
  if (round) { x.beginPath(); x.arc(0, 0, w / 2, 0, 7); x.fill(); } else x.fillRect(-w / 2, -h / 2, w, h);
  if (img) {
    const s = Math.min((w * 0.9) / img.width, (h * 0.9) / img.height);
    x.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  }
  if (text) {
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = h * 0.6; x.font = `800 ${fs}px ${font}`;
    const m = x.measureText(text).width; if (m > w * 0.88) { fs *= (w * 0.88) / m; x.font = `800 ${fs}px ${font}`; }
    x.fillText(text, 0, h * 0.03);
  }
  // peeled corner
  if (r() < 0.5 && !round) { x.fillStyle = 'rgba(200,195,185,0.9)'; x.beginPath(); x.moveTo(w / 2, -h / 2); x.lineTo(w / 2 - w * 0.15, -h / 2); x.lineTo(w / 2, -h / 2 + h * 0.3); x.fill(); }
  x.restore();
}
// paint-over patches where old pieces were buffed
export function buff(x, cx, cy, w, h, colour = '#4a4744', seed = 9) {
  const r = rng(seed);
  x.save();
  x.globalAlpha = 0.9;
  x.fillStyle = colour;
  x.beginPath();
  x.moveTo(cx - w / 2, cy - h / 2 + r() * 6);
  for (let i = 1; i <= 6; i++) x.lineTo(cx - w / 2 + (w * i) / 6, cy - h / 2 + (r() - 0.5) * 10);
  for (let i = 1; i <= 4; i++) x.lineTo(cx + w / 2 + (r() - 0.5) * 12, cy - h / 2 + (h * i) / 4);
  for (let i = 5; i >= 0; i--) x.lineTo(cx - w / 2 + (w * i) / 6, cy + h / 2 + (r() - 0.5) * 10);
  x.closePath(); x.fill();
  x.restore();
}
// a stencil / paste of an image with a spray outline (keeps the image's own colours)
export function piece(x, img, cx, cy, size, { rot = 0, outline = '#f1ece4', seed = 2 } = {}) {
  if (!img) return;
  const s = size / Math.max(img.width, img.height), w = img.width * s, h = img.height * s;
  const [t, tx] = canvas(Math.ceil(w + 24), Math.ceil(h + 24));
  tx.drawImage(img, 12, 12, w, h);
  const [o, ox] = canvas(t.width, t.height);
  ox.drawImage(t, 0, 0); ox.globalCompositeOperation = 'source-in'; ox.fillStyle = outline; ox.fillRect(0, 0, o.width, o.height);
  x.save();
  x.translate(cx, cy); x.rotate(rot);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; x.drawImage(o, -t.width / 2 + Math.cos(a) * 5, -t.height / 2 + Math.sin(a) * 5); }
  x.drawImage(t, -t.width / 2, -t.height / 2);
  x.restore();
}
export function drips(x, cx, cy, w, n, colour, seed = 4) {
  const r = rng(seed);
  x.fillStyle = colour;
  for (let i = 0; i < n; i++) {
    const px = cx - w / 2 + r() * w, len = 6 + r() * 28, wd = 1.5 + r() * 2.5;
    x.fillRect(px, cy, wd, len); x.beginPath(); x.arc(px + wd / 2, cy + len, wd * 0.7, 0, 7); x.fill();
  }
}
export function spray(x, cx, cy, rad, colour, alpha = 0.25) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalAlpha = alpha; x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); x.globalAlpha = 1;
}
export function blank(w, h) { return canvas(w, h); }

// ramp surfaces: smooth trowelled concrete with panel joints, wheel marks and wax scuffs
export function rampSurface(seed = 5) {
  const c = concrete({ size: 128, base: [128, 124, 118], grain: 10, seed, joints: false, cracks: 1, stains: 2 });
  const x = c.getContext('2d'), r = rng(seed + 3);
  x.fillStyle = 'rgba(30,28,26,0.85)'; x.fillRect(0, 0, 128, 2); x.fillRect(0, 0, 2, 128);
  x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, 2, 128, 1);
  x.strokeStyle = 'rgba(15,14,13,0.35)'; x.lineWidth = 1;
  for (let i = 0; i < 9; i++) {                              // black wheel marks
    const y0 = r() * 128;
    x.beginPath(); x.moveTo(r() * 30, y0); x.quadraticCurveTo(64, y0 + (r() - 0.5) * 60, 98 + r() * 30, y0 + (r() - 0.5) * 40); x.stroke();
  }
  x.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(r() * 128, r() * 128, 10 + r() * 16, 3 + r() * 4, r() * 3, 0, 7); x.fill(); }
  return c;
}
// steel skin for the sides of ramps, with rivets and paint
export function rampSide(seed = 7) {
  const [c, x] = canvas(128, 64);
  const r = rng(seed);
  x.fillStyle = '#3c3a38'; x.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 600; i++) { const v = 50 + r() * 20; x.fillStyle = `rgb(${v},${v - 2},${v - 4})`; x.fillRect(r() * 128, r() * 64, 1, 1); }
  x.fillStyle = '#222'; x.fillRect(63, 0, 2, 64); x.fillRect(0, 0, 128, 2);
  x.fillStyle = '#777';
  for (let i = 4; i < 128; i += 12) { x.fillRect(i, 5, 2, 2); x.fillRect(i, 57, 2, 2); }
  return c;
}
