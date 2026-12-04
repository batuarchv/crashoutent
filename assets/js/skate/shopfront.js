// TABAK//TRAFİK — the record shop in the west wall. A dark front with the tufted roundel flat on the
// facade (the long white bar running through it, a red glow behind), a red awning and a storefront
// closed off by a thick chain-link screen. The lights are on inside: posters with the CRASH//OUT
// cover, record bins, a CD rack, a merch rail and a turntable spinning on the counter.
// The group's origin is on the wall line; +x faces the park, the shop runs into -x.
import * as THREE from 'three';
import * as art from './art.js?v=2';

const FONT = '"owners-xwide", "Arial Black", sans-serif';
export const SHOP = { z0: -5.5, z1: 4.5, depth: 5.6, h: 6.2, half: 7.5 };   // the storefront opening (local z) and the shell

// the roundel, drawn clean and then roughed up so it reads like the tufted sign in the film
function roundelCanvas() {
  const W = 768, Hh = 400;
  const [c0, x] = art.blank(W, Hh);
  const cx = 384, cy = 200, R = 178;
  // the bar through the ring, a little past it on both sides like the logo
  const BL = cx - R - 70, BR = cx + R + 70;
  const bar = () => { x.beginPath(); x.rect(BL, cy - 30, BR - BL, 58); };
  // ring
  x.fillStyle = '#f1ece4'; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#c8191d'; x.beginPath(); x.arc(cx, cy, R - 16, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#f1ece4'; x.beginPath(); x.arc(cx, cy, R - 74, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#0d0c0c'; x.beginPath(); x.arc(cx, cy, R - 86, 0, Math.PI * 2); x.fill();
  // lettering around the band
  x.fillStyle = '#f1ece4'; x.font = `800 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const arc = (text, a0, a1, top) => {
    const n = text.length;
    // each letter gets an equal share of the arc; squeeze the font until the widest one fits its share
    const share = (Math.abs(a1 - a0) * (R - 45)) / n;
    let fs = 44; x.font = `800 ${fs}px ${FONT}`;
    const widest = Math.max(...[...text].map((ch) => x.measureText(ch).width * 0.78));
    if (widest > share * 0.9) { fs = Math.floor(fs * share * 0.9 / widest); x.font = `800 ${fs}px ${FONT}`; }
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
      x.save(); x.translate(cx + Math.cos(a) * (R - 45), cy + Math.sin(a) * (R - 45));
      x.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2);
      x.scale(0.78, 1); x.fillText(text[i], 0, 2); x.restore();
    }
  };
  arc('TABAK', -Math.PI * 0.86, -Math.PI * 0.14, true);
  arc('TRAFIK', Math.PI * 0.88, Math.PI * 0.12, false);
  // the bar sits over the ring with a darker underside
  x.fillStyle = '#c9c3b8'; x.fillRect(BL, cy + 18, BR - BL, 12);
  bar(); x.fillStyle = '#f1ece4'; x.fill();
  // tufting: every pixel samples a little to the side and gets a speckled tone
  const src = x.getImageData(0, 0, W, Hh), [c1, y] = art.blank(W, Hh), out = y.createImageData(W, Hh);
  const r = art.rng(17);
  for (let py = 0; py < Hh; py++) for (let px = 0; px < W; px++) {
    const sx = Math.min(W - 1, Math.max(0, px + Math.round((r() - 0.5) * 6)));
    const sy = Math.min(Hh - 1, Math.max(0, py + Math.round((r() - 0.5) * 6)));
    const i = (sy * W + sx) * 4, o = (py * W + px) * 4, k = 0.8 + r() * 0.28;
    out.data[o] = Math.min(255, src.data[i] * k); out.data[o + 1] = Math.min(255, src.data[i + 1] * k);
    out.data[o + 2] = Math.min(255, src.data[i + 2] * k); out.data[o + 3] = src.data[i + 3];
  }
  y.putImageData(out, 0, 0);
  return { sign: c1, clean: c0 };
}

// thick diamond chain-link, one cell per tile
function chainLink() {
  const [c, x] = art.blank(64, 64);
  const path = () => { x.beginPath(); x.moveTo(-2, 32); x.lineTo(32, -2); x.lineTo(66, 32); x.lineTo(32, 66); x.closePath(); };
  x.lineJoin = 'round';
  x.strokeStyle = '#3e3a37'; x.lineWidth = 9; x.save(); x.translate(1, 2); path(); x.stroke(); x.restore();
  x.strokeStyle = '#a7a29a'; x.lineWidth = 7; path(); x.stroke();
  x.strokeStyle = '#d6d1c8'; x.lineWidth = 2; x.save(); x.translate(-1, -1); path(); x.stroke(); x.restore();
  return c;
}

export function buildShopfront({ W0, M, lam, imgs }) {
  const { cover, ttSign, logo, sulga, se7en, tips } = imgs;
  const mascots = tips.filter(Boolean);
  const shop = new THREE.Group();
  shop.position.set(-W0, 0, 0);
  const { z0, z1, depth: D, h: SH, half: HZ } = SHOP;
  const plane = (w, h, mat, x, y, z, ry = Math.PI / 2) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; shop.add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); shop.add(m); return m; };
  const CEIL = 3.45;

  // ---------- shell: upper storey, sides, back ----------
  const shell = lam({ color: '#161414' });
  box(D, SH - CEIL, 2 * HZ, shell, -D / 2, (SH + CEIL) / 2, 0);
  box(D, CEIL, 0.3, shell, -D / 2, CEIL / 2, HZ - 0.15);
  box(D, CEIL, 0.3, shell, -D / 2, CEIL / 2, -HZ + 0.15);
  box(0.3, CEIL, 2 * HZ, shell, -D - 0.15, CEIL / 2, 0);

  // ---------- facade: dark painted blocks with the storefront cut out ----------
  const PPM = 40, FW = 2 * HZ * PPM, FH = SH * PPM;
  const [fc, fx] = art.blank(FW, FH);
  fx.drawImage(art.blocks({ seed: 12, base: [40, 36, 35] }), 0, 0, FW, FH);
  fx.fillStyle = 'rgba(0,0,0,0.3)'; fx.fillRect(0, 0, FW, FH);
  const r = art.rng(31);
  for (let i = 0; i < 10; i++) art.tag(fx, 20 + r() * (FW - 40), FH - 30 - r() * 100, 16 + r() * 14, { colour: r() < 0.6 ? '#f1ece4' : '#c8191d', seed: 40 + i });
  for (let i = 0; i < 7; i++) art.sticker(fx, 10 + r() * 60 + (i % 2) * (FW - 90), FH - 60 - r() * 60, 24 + r() * 10, 14 + r() * 6, { text: ['CRASH//OUT', 'SE7EN', 'TT', '34', 'CO'][i % 5], bg: ['#f1ece4', '#c8191d', '#004fff', '#0c0b0b', '#f1ece4'][i % 5], fg: i % 5 === 3 ? '#f1ece4' : '#0c0b0b', seed: 60 + i });
  const U = (z) => (HZ - z) * PPM, V = (y) => (SH - y) * PPM;
  fx.clearRect(U(z1), V(3.1), U(z0) - U(z1), V(0) - V(3.1));
  const facade = plane(2 * HZ, SH, lam({ map: art.tex(fc, { wrap: false }), alphaTest: 0.5 }), 0.02, SH / 2, 0);
  facade.material.side = THREE.FrontSide;

  // ---------- the roundel: a blade sign standing out from the wall, readable from both sides ----------
  // Passing along the shop you see it side-on like a real shop sign; each face reads the right way.
  const { sign } = roundelCanvas();
  const SW = 3.9, SHh = SW * 400 / 768, SZ = z1 + 1.5, SY = 4.75;
  const signTex = art.tex(sign, { wrap: false, nearest: false });
  const blade = new THREE.Group();
  blade.position.set(0.25 + SW / 2, SY, SZ);
  const face = (zz, ry, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(SW, SHh), mat); m.position.z = zz; m.rotation.y = ry; blade.add(m); return m; };
  const faceMat = new THREE.MeshBasicMaterial({ map: signTex, alphaTest: 0.5, fog: false, toneMapped: false });
  face(0.09, 0, faceMat);                         // seen from +z
  face(-0.09, Math.PI, faceMat);                  // seen from -z, mirrored back so it reads right
  // thickness: dark layers between the faces, lit red along the bottom edge like the film
  const coreMat = new THREE.MeshBasicMaterial({ map: signTex, alphaTest: 0.5, color: '#2a0a08', side: THREE.DoubleSide });
  for (let k = -3; k <= 3; k++) { const m = face(k * 0.025, 0, coreMat); m.position.y = -0.015; }
  // bracket: a steel arm into the wall and two short rods
  const steelB = lam({ color: '#2b2827' });
  const arm = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.3, 0.07, 0.07), steelB); arm.position.set(-0.1, SHh / 2 + 0.25, 0);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.5), steelB); plate.position.set(-SW / 2 - 0.25, 0.3, 0);
  blade.add(arm, plate);
  for (const xx of [-0.9, 0.9]) { const rod = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), steelB); rod.position.set(xx, SHh / 2 + 0.05, 0); blade.add(rod); }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.tex(art.glow('255,42,26'), { wrap: false, nearest: false }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55, fog: false }));
  halo.scale.set(SW * 1.25, SW * 0.85, 1); halo.position.y = -0.25;
  blade.add(halo);
  shop.add(blade);

  // a lit fascia over the storefront carries the name flat on the wall
  const [fsc, fsx] = art.blank(512, 48);
  fsx.fillStyle = '#0c0b0b'; fsx.fillRect(0, 0, 512, 48);
  // name in the middle, the side lines only in the space it leaves (they used to run into it)
  const fitF = (txt, px, maxW, w = 800) => { let f = px; fsx.font = `${w} ${f}px ${FONT}`; const m = fsx.measureText(txt).width; if (m > maxW) { f = Math.floor(px * maxW / m); fsx.font = `${w} ${f}px ${FONT}`; } return fsx.measureText(txt).width; };
  fsx.textAlign = 'center'; fsx.textBaseline = 'middle'; fsx.fillStyle = '#f1ece4';
  const nameW = fitF('TABAK//TRAFİK', 26, 300);
  fsx.fillText('TABAK//TRAFİK', 256, 25);
  const side = (512 - nameW) / 2 - 28;                       // free width each side, with a gap
  if (side > 60) {
    fsx.fillStyle = '#c8191d'; fitF('PLAK · CD · MERCH', 11, side, 700);
    fsx.fillText('PLAK · CD · MERCH', side / 2 + 8, 25); fsx.fillText('PLAK · CD · MERCH', 512 - side / 2 - 8, 25);
  }
  plane(z1 - z0, (z1 - z0) * 48 / 512, new THREE.MeshBasicMaterial({ map: art.tex(fsc, { wrap: false, nearest: false }), fog: false, toneMapped: false }), 0.06, 3.95, (z0 + z1) / 2);

  // red awning over the storefront
  const awn = box(1.1, 0.12, z1 - z0 + 0.8, lam({ color: '#c8191d', emissive: '#3a0606' }), 0.5, 3.3, (z0 + z1) / 2);
  awn.rotation.z = -0.28;
  box(0.08, 0.05, z1 - z0 + 0.8, lam({ color: '#f1ece4', emissive: '#555' }), 1.02, 3.15, (z0 + z1) / 2);

  // ---------- inside ----------
  // floor tiles, ceiling, walls
  const [tc, tx] = art.blank(32, 32);
  tx.fillStyle = '#d9d3c8'; tx.fillRect(0, 0, 32, 32); tx.fillStyle = '#1a1817'; tx.fillRect(0, 0, 16, 16); tx.fillRect(16, 16, 16, 16);
  const floorTex = art.tex(tc, { repeat: [D / 0.8, (2 * HZ) / 0.8] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(D, 2 * HZ), lam({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(-D / 2, 0.015, 0); shop.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(D, 2 * HZ), lam({ color: '#2a2725' }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(-D / 2, CEIL - 0.01, 0); shop.add(ceil);
  const sideMat = lam({ map: art.tex(art.blocks({ seed: 14, base: [46, 42, 40] }), { repeat: [D / 4, CEIL / 4] }) });
  plane(D, CEIL, sideMat, -D / 2, CEIL / 2, HZ - 0.31, Math.PI);
  plane(D, CEIL, sideMat, -D / 2, CEIL / 2, -HZ + 0.31, 0);

  // back wall: posters, the cover, records on the wall, a neon
  const BP = 80, BW = (2 * HZ - 0.6) * BP, BH = CEIL * BP;
  const [bc, bx] = art.blank(BW, BH);
  bx.drawImage(art.blocks({ seed: 15, base: [44, 40, 38] }), 0, 0, BW, BH);
  bx.fillStyle = 'rgba(0,0,0,0.25)'; bx.fillRect(0, 0, BW, BH);
  const bu = (z) => (HZ - 0.3 - z) * BP, bv = (y) => (CEIL - y) * BP;
  const poster = (z, y, w, h, draw, paper = '#e6e1d6', tilt = 0) => {
    bx.save(); bx.translate(bu(z), bv(y)); bx.rotate(tilt);
    bx.fillStyle = 'rgba(0,0,0,0.45)'; bx.fillRect(-w * BP / 2 + 4, -h * BP / 2 + 5, w * BP, h * BP);
    bx.fillStyle = paper; bx.fillRect(-w * BP / 2, -h * BP / 2, w * BP, h * BP);
    draw(-w * BP / 2, -h * BP / 2, w * BP, h * BP);
    bx.restore();
  };
  const img = (im, pad = 0.08) => (x0, y0, w, h) => {
    if (!im) return;
    const s = Math.min((w * (1 - pad * 2)) / im.width, (h * (1 - pad * 2)) / im.height);
    bx.drawImage(im, x0 + (w - im.width * s) / 2, y0 + (h - im.height * s) / 2, im.width * s, im.height * s);
  };
  const words = (lines, colour = '#0c0b0b', size = 0.18) => (x0, y0, w, h) => {
    bx.fillStyle = colour; bx.textAlign = 'center'; bx.textBaseline = 'middle';
    lines.forEach((t, i) => {
      let f = Math.round(size * BP * (i ? 0.6 : 1)); bx.font = `800 ${f}px ${FONT}`;
      const m = bx.measureText(t).width; if (m > w * 0.86) { f = Math.floor(f * w * 0.86 / m); bx.font = `800 ${f}px ${FONT}`; }
      bx.fillText(t, x0 + w / 2, y0 + h * (0.3 + i * 0.22));
    });
  };
  const cz = (z0 + z1) / 2;
  poster(cz, 1.95, 1.9, 1.9, img(cover, 0.0), '#111');                                    // the CRASH//OUT cover, big
  poster(cz - 1.75, 2.15, 0.95, 1.35, (a, b, w, h) => { bx.fillStyle = '#0c0b0b'; bx.fillRect(a, b, w, h); img(sulga, 0.1)(a, b, w, h * 0.5); words(['SULGA'], '#f1ece4', 0.12)(a, b + h * 0.45, w, h * 0.5); }, '#0c0b0b', 0.02);
  poster(cz + 1.75, 2.15, 0.95, 1.35, (a, b, w, h) => { bx.fillStyle = '#004fff'; bx.fillRect(a, b, w, h); img(se7en, 0.1)(a, b, w, h * 0.5); words(['SE7EN', 'OF 34'], '#f1ece4', 0.12)(a, b + h * 0.45, w, h * 0.5); }, '#004fff', -0.03);
  poster(cz - 3.1, 1.85, 1.0, 1.4, (a, b, w, h) => { img(mascots[2], 0.1)(a, b, w, h * 0.7); words(['CRASH OUT', 'NIGHTS #3'], '#c8191d', 0.13)(a, b + h * 0.58, w, h * 0.45); }, '#e6e1d6', -0.02);
  poster(cz + 3.1, 1.85, 1.0, 1.4, (a, b, w, h) => { bx.fillStyle = '#0c0b0b'; bx.fillRect(a, b, w, h); img(ttSign, 0.06)(a, b, w, h * 0.7); words(['TABAK//TRAFİK', 'YAKINDA'], '#f1ece4', 0.1)(a, b + h * 0.58, w, h * 0.45); }, '#0c0b0b', 0.025);
  for (let i = 0; i < 6; i++) poster(cz + (i - 2.5) * 0.62 + (i > 2 ? 0.0 : 0), 0.95 + (i % 2) * 0.05, 0.42, 0.56, img(mascots[(i + 3) % mascots.length], 0.06), ['#e6e1d6', '#f1ece4', '#c8191d'][i % 3], (r() - 0.5) * 0.08);
  // records on the wall
  for (let i = 0; i < 7; i++) {
    const z = cz + (i - 3) * 0.9, y = 3.05;
    bx.fillStyle = '#0a0909'; bx.beginPath(); bx.arc(bu(z), bv(y), 0.17 * BP, 0, Math.PI * 2); bx.fill();
    bx.strokeStyle = '#262322'; bx.lineWidth = 1; for (let k = 6; k < 13; k += 2) { bx.beginPath(); bx.arc(bu(z), bv(y), k, 0, Math.PI * 2); bx.stroke(); }
    bx.fillStyle = ['#c8191d', '#f1ece4', '#004fff'][i % 3]; bx.beginPath(); bx.arc(bu(z), bv(y), 0.055 * BP, 0, Math.PI * 2); bx.fill();
  }
  // tags inside too
  for (let i = 0; i < 6; i++) art.tag(bx, r() * BW, BH - 20 - r() * 40, 12 + r() * 10, { colour: '#f1ece4', seed: 90 + i });
  plane(2 * HZ - 0.6, CEIL, lam({ map: art.tex(bc, { wrap: false }) }), -D + 0.01, CEIL / 2, 0);
  // neon CRASH//OUT over the cover
  const [nc, nx] = art.blank(512, 96);
  nx.font = `800 58px ${FONT}`; nx.textAlign = 'center'; nx.textBaseline = 'middle';
  { const m = nx.measureText('CRASH//OUT').width; if (m > 470) nx.font = `800 ${Math.floor(58 * 470 / m)}px ${FONT}`; }
  nx.shadowColor = '#ff2a1a'; nx.shadowBlur = 18; nx.fillStyle = '#ff8a70'; nx.fillText('CRASH//OUT', 256, 50); nx.fillText('CRASH//OUT', 256, 50);
  plane(2.6, 0.49, new THREE.MeshBasicMaterial({ map: art.tex(nc, { wrap: false, nearest: false }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), -D + 0.05, 3.05, cz);

  // sleeve / CD art from the roster
  const covers = [cover, ttSign, logo, sulga, se7en, ...mascots].filter(Boolean);
  const coverTex = covers.map((im, i) => {
    const [c, x] = art.blank(64, 64);
    x.fillStyle = ['#111', '#c8191d', '#e6e1d6', '#0c0b0b', '#004fff', '#f1ece4'][i % 6]; x.fillRect(0, 0, 64, 64);
    const s = Math.min(58 / im.width, 58 / im.height); x.drawImage(im, 32 - im.width * s / 2, 32 - im.height * s / 2, im.width * s, im.height * s);
    return art.tex(c, { wrap: false });
  });
  const sleeveMats = coverTex.map((t) => lam({ map: t }));
  const wood = lam({ map: art.tex(art.wood(4), { repeat: [1, 1] }) });

  // record bins: rows of sleeves leaning back
  const sleeveGeo = new THREE.BoxGeometry(0.012, 0.31, 0.31);
  for (const [bz0, bz1] of [[z0 + 0.6, cz - 0.9], [cz + 0.9, z1 - 0.4]]) {
    const len = bz1 - bz0, bzc = (bz0 + bz1) / 2;
    box(0.85, 0.75, len, wood, -2.9, 0.375, bzc);
    for (let row = 0; row < 2; row++) {
      let k = 0;
      for (let z = bz0 + 0.25; z < bz1 - 0.2; z += 0.36, k++) {
        for (let n = 0; n < 4; n++) {
          const s = new THREE.Mesh(sleeveGeo, sleeveMats[(k * 3 + row * 5 + n) % sleeveMats.length]);
          s.position.set(-2.62 - row * 0.4 - n * 0.06, 0.88, z);
          s.rotation.z = 0.38 - n * 0.04;
          shop.add(s);
        }
      }
    }
  }
  // CD racks by the back wall
  const [cdc, cdx] = art.blank(96, 160);
  cdx.fillStyle = '#1b1a1a'; cdx.fillRect(0, 0, 96, 160);
  for (let sy = 0; sy < 5; sy++) {
    cdx.fillStyle = '#5a5450'; cdx.fillRect(0, sy * 32 + 28, 96, 4);
    for (let sx = 0; sx < 6; sx++) {
      const im = covers[(sy * 6 + sx) % covers.length];
      cdx.fillStyle = '#d9d3c8'; cdx.fillRect(sx * 16 + 1, sy * 32 + 12, 14, 15);
      if (im) { const s = Math.min(13 / im.width, 13 / im.height); cdx.drawImage(im, sx * 16 + 8 - im.width * s / 2, sy * 32 + 19.5 - im.height * s / 2, im.width * s, im.height * s); }
    }
  }
  const rackMat = [lam({ map: art.tex(cdc, { wrap: false }) }), M.post, M.post, M.post, M.post, M.post];   // +x face is the front
  for (const z of [z0 + 0.3, z1 - 0.1]) box(0.4, 2.1, 1.3, rackMat, -D + 0.5, 1.05, z);

  // merch rail with tees behind the screen
  const teeShape = new THREE.Shape();
  teeShape.moveTo(-0.26, -0.36); teeShape.lineTo(0.26, -0.36); teeShape.lineTo(0.26, 0.12); teeShape.lineTo(0.38, 0.06); teeShape.lineTo(0.46, 0.22);
  teeShape.lineTo(0.24, 0.36); teeShape.lineTo(0.1, 0.36); teeShape.quadraticCurveTo(0, 0.28, -0.1, 0.36); teeShape.lineTo(-0.24, 0.36);
  teeShape.lineTo(-0.46, 0.22); teeShape.lineTo(-0.38, 0.06); teeShape.lineTo(-0.26, 0.12); teeShape.closePath();
  const teeGeo = new THREE.ShapeGeometry(teeShape);
  const uvT = teeGeo.attributes.uv; for (let i = 0; i < uvT.count; i++) uvT.setXY(i, uvT.getX(i) + 0.5, uvT.getY(i) + 0.5);
  const teeArt = (bg, ink, im) => {
    const [c, x] = art.blank(64, 64);
    x.fillStyle = bg; x.fillRect(0, 0, 64, 64);
    if (im) { const s = Math.min(26 / im.width, 22 / im.height); x.drawImage(im, 32 - im.width * s / 2, 30 - im.height * s / 2, im.width * s, im.height * s); }
    else { x.fillStyle = ink; x.font = `800 9px ${FONT}`; x.textAlign = 'center'; x.fillText('CRASH//OUT', 32, 33); }
    return lam({ map: art.tex(c, { wrap: false }), side: THREE.DoubleSide });
  };
  const railZ0 = z0 + 0.5, railZ1 = z0 + 3.2;
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, railZ1 - railZ0, 6), M.metal);
  rail.rotation.x = Math.PI / 2; rail.position.set(-1.3, 2.05, (railZ0 + railZ1) / 2); shop.add(rail);
  for (const z of [railZ0, railZ1]) box(0.04, 2.05, 0.04, M.metal, -1.3, 1.025, z);
  [['#0c0b0b', '#f1ece4', null], ['#e6e1d6', '#0c0b0b', mascots[0]], ['#c8191d', '#0c0b0b', null], ['#0c0b0b', '#f1ece4', cover], ['#2f4699', '#f1ece4', mascots[4]]]
    .forEach(([bg, ink, im], i) => {
      const t = new THREE.Mesh(teeGeo, teeArt(bg, ink, im));
      t.position.set(-1.28, 1.62, railZ0 + 0.3 + i * 0.52); t.rotation.y = Math.PI / 2 - 0.25; shop.add(t);
    });

  // easel with the cover just behind the screen
  box(0.05, 1.3, 0.05, M.post, -0.75, 0.65, z1 - 1.9);
  box(0.05, 1.3, 0.05, M.post, -0.75, 0.65, z1 - 0.9);
  const easel = plane(1.0, 1.0, lam({ map: art.tex((() => { const [c, x] = art.blank(128, 128); if (cover) x.drawImage(cover, 0, 0, 128, 128); return c; })(), { wrap: false }) }), -0.7, 1.55, z1 - 1.4);
  easel.rotation.z = 0; easel.rotation.y = Math.PI / 2 + 0.15;

  // counter with a turntable that spins
  box(0.8, 1.0, 2.2, lam({ color: '#1b1a1a' }), -4.4, 0.5, z1 - 1.2);
  box(0.5, 0.08, 0.5, M.post, -4.4, 1.04, z1 - 0.8);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 20), lam({ map: (() => { const [c, x] = art.blank(64, 64); x.fillStyle = '#0a0909'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#c8191d'; x.beginPath(); x.arc(32, 32, 11, 0, Math.PI * 2); x.fill(); x.fillStyle = '#f1ece4'; x.fillRect(30, 22, 4, 8); return art.tex(c, { wrap: false }); })() }));
  deck.position.set(-4.4, 1.09, z1 - 0.8); shop.add(deck);
  box(0.3, 0.25, 0.3, lam({ color: '#3a3634' }), -4.4, 1.12, z1 - 1.7);              // the till

  // tube lights
  const tubeMat = new THREE.MeshBasicMaterial({ color: '#fff3dc' });
  for (const z of [z0 + 1.5, cz, z1 - 1.5]) box(0.12, 0.05, 1.6, tubeMat, -2.6, CEIL - 0.05, z);

  // ---------- the chain-link screen ----------
  const mw = z1 - z0, mh = 3.05;
  const linkTex = art.tex(chainLink(), { repeat: [mw / 0.26, mh / 0.26], nearest: false });
  const mesh = plane(mw, mh, new THREE.MeshLambertMaterial({ map: linkTex, transparent: true, alphaTest: 0.04, depthWrite: false, side: THREE.DoubleSide }), 0.16, mh / 2 + 0.05, cz);
  mesh.renderOrder = 2;
  const steel = lam({ color: '#4a4643' });
  for (const z of [z0, z1, cz - 1.7, cz + 1.7]) box(0.09, 3.1, 0.09, steel, 0.18, 1.55, z);
  box(0.09, 0.09, mw, steel, 0.18, 3.1, cz);
  box(0.09, 0.09, mw, steel, 0.18, 0.07, cz);
  // chain and padlock in the middle, and a handwritten KAPALI card wired to the screen
  for (let i = 0; i < 6; i++) { const l = box(0.03, 0.09, 0.05, M.metal, 0.24, 1.1 + i * 0.07, cz + 0.02 * (i % 2)); l.rotation.x = i % 2 ? 0 : Math.PI / 2; }
  box(0.08, 0.14, 0.12, lam({ color: '#b08a3a', emissive: '#2a1c00' }), 0.26, 1.0, cz);
  const [kc, kx] = art.blank(96, 48);
  kx.fillStyle = '#e6e1d6'; kx.fillRect(0, 0, 96, 48); kx.fillStyle = '#c8191d'; kx.font = `800 20px ${FONT}`; kx.textAlign = 'center'; kx.textBaseline = 'middle'; kx.fillText('KAPALI', 48, 25);
  const card = plane(0.6, 0.3, lam({ map: art.tex(kc, { wrap: false }), emissive: '#222' }), 0.22, 1.75, cz + 2.6);
  card.rotation.x = 0.06;

  // ---------- light: warm inside, red from the sign ----------
  const inside = new THREE.PointLight(0xffe0b0, 28, 11, 1.2);
  inside.position.set(-W0 - 2.6, 2.9, cz);
  const red = new THREE.PointLight(0xff3020, 14, 10, 1.4);
  red.position.set(-W0 + 2.2, 4.0, SZ);
  deck.userData.dynamic = true;
  const spin = (dt) => { deck.rotation.y -= dt * 3.5; };
  return { shop, lights: [inside, red], spin, door: { x: -W0, z0, z1 } };
}
