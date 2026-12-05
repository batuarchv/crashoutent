// The skater: the approved clay ushanka head (crashout_mascot.glb) on a soft clay body in black,
// built from the standing reference (round sweater, long arms with mitt hands, thick trousers,
// round shoes). Every limb is a two-bone chain solved by IK each frame, so the feet stay on the
// board and the hands can reach it for grabs. The game drives it with a small pose description.
import * as THREE from 'three';
import { loadMascot, addClay } from '../mascot.js?v=2';

const TAU = Math.PI * 2;
const ease = (t) => t * t * (3 - 2 * t);
const lerp = THREE.MathUtils.lerp;
const Y = new THREE.Vector3(0, 1, 0);

// body measurements (m), taken from the standing render with the head radius set to 0.27
const HEAD_R = 0.27, NECK = 0.6, HEAD_UP = 0.24;
const THIGH = 0.33, SHIN = 0.33, UPPER = 0.27, FORE = 0.33;   // forearm includes the mitt
const HIP_W = 0.12, SHOULDER_W = 0.27, SHOULDER_UP = 0.5;
const DECK = 0.17, ANKLE = 0.11;                              // deck top above the ground, ankle above the sole

export async function buildRider(deckArt) {
  const { model, flame, flameCore } = await loadMascot();
  let ink = null;
  model.traverse((o) => { if (o.isMesh && o.material.name === 'ink' && !ink) ink = o.material; });
  // the export carries a small tilt on the root; stand the head up straight, ink sphere at the origin
  const mroot = model.getObjectByName('mascot') || model;
  mroot.position.set(0, 0, 0); mroot.quaternion.identity(); mroot.scale.setScalar(1);
  model.updateMatrixWorld(true);
  const inkHead = model.getObjectByName('head');
  inkHead.geometry.computeBoundingSphere();
  const hs = inkHead.geometry.boundingSphere;
  const k = HEAD_R / (hs.center.length() + hs.radius * 0.98);
  model.scale.setScalar(k);

  const root = new THREE.Group();
  // the body is black clay like the head, in its own material so the shop can dye the clothes
  const cloth = new THREE.MeshPhysicalMaterial({ name: 'cloth', color: ink.color.clone(), roughness: 1.0, metalness: 0, specularIntensity: 0.22 });
  addClay(cloth, { tone: 0.05 });
  const hat = {};
  model.traverse((o) => { if (o.isMesh && (o.material.name === 'felt' || o.material.name === 'cuff')) hat[o.material.name] = o.material; });
  const capsule = (r, len) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), cloth);

  // ---------- body ----------
  const pelvis = new THREE.Group();                            // faces +X of the rig (toes to the toe edge)
  const chest = new THREE.Group();
  pelvis.add(chest);
  root.add(pelvis);
  {
    // sweater: a squashed lathe, wider at the hem, round shoulders
    const prof = [[0, -0.1], [0.27, -0.1], [0.3, -0.04], [0.3, 0.2], [0.29, 0.38], [0.25, 0.52], [0.16, 0.6], [0.06, 0.63], [0, 0.635]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), cloth);
    torso.scale.set(1, 1, 0.74);
    chest.add(torso);
    const seat = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), cloth);
    seat.scale.set(1.18, 0.62, 0.86);
    seat.position.y = -0.06;
    pelvis.add(seat);
  }
  const neck = new THREE.Group();
  neck.position.y = NECK;
  chest.add(neck);
  const head = new THREE.Group();
  head.position.y = HEAD_UP;
  head.add(model);
  neck.add(head);
  const anchor = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
  const shL = anchor(chest, SHOULDER_W, SHOULDER_UP, 0), shR = anchor(chest, -SHOULDER_W, SHOULDER_UP, 0);
  const hipL = anchor(pelvis, HIP_W, -0.02, 0), hipR = anchor(pelvis, -HIP_W, -0.02, 0);

  // limbs live in root space and are re-placed from the IK every frame
  const limb = (r0, r1, a, b) => {
    const u = capsule(r0, a), l = capsule(r1, b);
    root.add(u, l);
    return { u, l, a, b };
  };
  const legs = { l: limb(0.118, 0.11, THIGH, SHIN), r: limb(0.118, 0.11, THIGH, SHIN) };
  const arms = { l: limb(0.088, 0.082, UPPER, FORE - 0.1), r: limb(0.088, 0.082, UPPER, FORE - 0.1) };
  for (const s of ['l', 'r']) { arms[s].b = FORE; arms[s].lenL = FORE - 0.1; }
  const mitt = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), cloth); m.scale.set(0.95, 1.2, 0.85); root.add(m); return m; };
  const hands = { l: mitt(), r: mitt() };
  const shoeGeo = (() => {
    const g = new THREE.SphereGeometry(1, 14, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * 0.12, y = p.getY(i) * 0.09, z = p.getZ(i) * 0.2;
      if (y < -0.04) y = -0.04 - (y + 0.04) * 0.15;              // flat sole
      if (z > 0) y += 0.16 * z * (y + 0.09);                      // fuller toe
      p.setXYZ(i, x, y + 0.04, z + 0.05);                         // origin on the ankle line, sole at -0.0
    }
    g.computeVertexNormals();
    return g;
  })();
  const shoes = { l: new THREE.Mesh(shoeGeo, cloth), r: new THREE.Mesh(shoeGeo, cloth) };
  root.add(shoes.l, shoes.r);

  // ---------- board ----------
  let under = null;
  const boardPos = new THREE.Group();                         // follows the pose (lift, pivot)
  const board = new THREE.Group();                            // flips spin this
  boardPos.add(board);
  root.add(boardPos);
  {
    const s = new THREE.Shape();
    const w = 0.27, l = 1.0, r = 0.135;
    s.moveTo(-w / 2, -l / 2 + r);
    s.absarc(0, -l / 2 + r, w / 2, Math.PI, TAU, false);
    s.lineTo(w / 2, l / 2 - r);
    s.absarc(0, l / 2 - r, w / 2, 0, Math.PI, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {                      // kicked nose and tail
      const z = p.getZ(i), e = Math.abs(z) - 0.33;
      if (e > 0) p.setY(i, p.getY(i) + e * 0.55);
    }
    g.translate(0, -0.026, 0);
    g.computeVertexNormals();
    // grip on top, the Crash Out graphic underneath
    const grip = new THREE.MeshLambertMaterial({ color: '#1b1a1a' });
    const gt = new THREE.CanvasTexture(deckArt); gt.colorSpace = THREE.SRGBColorSpace; gt.magFilter = THREE.NearestFilter;
    under = new THREE.MeshLambertMaterial({ map: gt });
    // ExtrudeGeometry UVs on the caps are the shape coordinates; map them onto the deck graphic
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / l + 0.5);
    const deckTop = new THREE.Mesh(g, [grip, new THREE.MeshLambertMaterial({ color: '#e2ddd3' })]);
    const deckBot = new THREE.Mesh(g, under);
    deckBot.scale.set(0.98, 0.3, 0.98); deckBot.position.y = -0.021;
    board.add(deckTop, deckBot);
    const metal = new THREE.MeshLambertMaterial({ color: '#77736f' }), cream = new THREE.MeshLambertMaterial({ color: '#e2ddd3' });
    const wheelGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8).rotateZ(Math.PI / 2);
    for (const z of [-0.31, 0.31]) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), metal);
      truck.position.set(0, -0.06, z);
      board.add(truck);
      for (const x of [-0.12, 0.12]) { const wh = new THREE.Mesh(wheelGeo, cream); wh.position.set(x, -0.125, z); board.add(wh); }
    }
  }

  // ---------- IK ----------
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q = new THREE.Quaternion();
  const rootInv = new THREE.Matrix4();
  const posOf = (o, out) => out.setFromMatrixPosition(o.matrixWorld).applyMatrix4(rootInv);
  // two-bone chain from A towards T, bending towards pole; returns the middle joint in J and the reached end in E
  function solve(A, T, a, b, pole, J, E) {
    const d = v1.subVectors(T, A);
    let dist = d.length();
    const dir = d.normalize();
    dist = Math.min(dist, (a + b) * 0.999);
    E.copy(A).addScaledVector(dir, dist);
    const ca = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
    const bend = v2.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    J.copy(A).addScaledVector(dir, a * ca).addScaledVector(bend, a * Math.sqrt(1 - ca * ca));
  }
  function bone(mesh, P0, P1) {
    const d = v3.subVectors(P1, P0);
    const L = d.length();
    mesh.position.addVectors(P0, P1).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(Y, d.divideScalar(L || 1));
  }

  // ---------- pose ----------
  // smoothed channels; the game sets the targets through update()
  const C = {
    yaw: Math.PI / 2, pelvisY: 0.82, pelvisX: 0, pelvisZ: 0, pitch: 0.15, twist: -0.3, headYaw: -0.9, headPitch: 0,
    lift: 0, bPitch: 0, bRoll: 0, bYaw: 0, bY: 0, bPivot: 0,
    footLift: 0, push: 0, armsUp: 0, swing: 0, walk: 0, carry: 0,
    look: 0.1, style: 0,                                       // face pitch (down at the landing), free arm thrown out on a grab
  };
  const hand = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  const handGoal = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  const handW = { l: 0, r: 0 };                                   // 1 = hand locked onto the board
  const grabPt = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  const J = new THREE.Vector3(), E = new THREE.Vector3(), A = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3();
  const boardQ = new THREE.Quaternion(), shoeQ = new THREE.Quaternion(), eul = new THREE.Euler();
  // walking: the board stands on its tail under the right arm, wheels out, held by its edge
  const carryQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.12, -Math.PI / 2, 0, 'YXZ'));
  const carryGrip = new THREE.Vector3(0.11, 0.02, 0.05), pole = new THREE.Vector3(), idQ = new THREE.Quaternion();
  const walkKnee = new THREE.Vector3(0, 0, 1), walkElbow = { l: new THREE.Vector3(0.4, -0.5, -0.8).normalize(), r: new THREE.Vector3(-0.6, -0.4, -0.7).normalize() };
  const poleKnee = { l: new THREE.Vector3(1, 0, -0.5).normalize(), r: new THREE.Vector3(1, 0, 0.5).normalize() };
  // elbows point down, back and out to their own side, so an arm never folds across the chest
  const poleElbow = { l: new THREE.Vector3(-0.5, -0.6, -0.6).normalize(), r: new THREE.Vector3(-0.5, -0.6, 0.6).normalize() };
  // keep a point (root space) outside the sweater: torso radius by height in chest space, plus a margin
  const chestM = new THREE.Matrix4(), chestInv = new THREE.Matrix4(), P = new THREE.Vector3();
  const torsoR = (y) => (y < 0.2 ? 0.3 : y < 0.38 ? lerp(0.3, 0.29, (y - 0.2) / 0.18) : y < 0.52 ? lerp(0.29, 0.25, (y - 0.38) / 0.14) : lerp(0.25, 0.16, Math.min(1, (y - 0.52) / 0.08)));
  function outsideTorso(pt, margin, side) {
    P.copy(pt).applyMatrix4(chestInv);
    if (P.y < -0.2 || P.y > 0.68) return;
    const R = torsoR(Math.max(0, P.y)) + margin, Rz = torsoR(Math.max(0, P.y)) * 0.74 + margin;
    const d = Math.hypot(P.x / R, P.z / Rz);
    if (d >= 1) return;
    if (d < 1e-3) { P.x = side === 'l' ? R : -R; }
    else { P.x /= d; P.z /= d; }
    pt.copy(P.applyMatrix4(chestM));
  }
  // where the grabs take the hands, in board space (toe edge is +x, nose +z)
  const GRABS = {
    Indy: { l: [0.14, 0.02, -0.06] }, Melon: { r: [-0.14, 0.02, 0.04] }, Method: { r: [-0.14, 0.02, 0.02] },
    Nosegrab: { r: [0, 0.03, 0.46] }, Tailgrab: { l: [0, 0.03, -0.46] }, 'Crash Out': {},
  };
  let t = 0;

  /*
    s = {
      mode: 'ground'|'air'|'grind'|'manual'|'bail', crouch 0..1, steer -1..1, speed,
      push 0..1 (push phase while pushing, or -1), grab: name|null, grabK 0..1,
      flip: { kind, t 0..1 } | null, grind: kind|null, balance -1..1, land 0..1 (squash), bail 0..,
      special: 0..1, nose: bool (nose manual), airT, vy, toLand (s), spin (rad/s), grabT (s)
    }
  */
  function update(dt, s) {
    t += dt;
    const k = (r) => 1 - Math.exp(-dt * r);
    const tgt = {
      yaw: Math.PI / 2, pelvisY: 0.84 - 0.24 * s.crouch - 0.12 * s.land, pelvisX: 0.02, pelvisZ: 0,
      pitch: 0.12 + 0.35 * s.crouch, twist: -0.3 - 0.15 * s.steer, headYaw: -0.95 + 0.2 * s.steer, headPitch: 0.05 + 0.15 * s.crouch,
      lift: 0, bPitch: 0, bRoll: 0, bYaw: 0, bY: 0, bPivot: 0, footLift: 0, push: 0, armsUp: 0, swing: s.steer, walk: 0, carry: 0,
      look: 0.12 + 0.12 * s.crouch, style: 0,
    };
    // carving: lean over the toes into a toeside turn, sit back on the heels into a heelside one
    if (s.mode === 'ground') {
      const st = s.steer * Math.min(1, (s.speed || 0) / 8);
      tgt.pitch += 0.16 * st; tgt.pelvisX += 0.07 * st; tgt.pelvisY -= 0.05 * Math.abs(st); tgt.headPitch += 0.08 * st;
    }
    if (s.mode === 'walk') {                           // on foot, facing where we go
      const st = Math.min(1, Math.abs(s.walkSp || 0) / 3);
      tgt.walk = 1; tgt.carry = 1; tgt.yaw = 0; tgt.twist = 0; tgt.headYaw = 0; tgt.headPitch = 0.05; tgt.pitch = 0.06 + 0.06 * st;
      tgt.pelvisX = 0; tgt.pelvisZ = 0; tgt.pelvisY = 0.88 - Math.abs(Math.sin((s.walkPhase || 0) * Math.PI)) * 0.03 * st; tgt.swing = 0;
    }
    const air = s.mode === 'air';
    if (s.mode === 'ground' && s.push) {               // turned to face the nose, back foot down to push
      tgt.push = 1; tgt.yaw = 0.5; tgt.twist = 0.1; tgt.headYaw = -0.15; tgt.pitch = 0.3; tgt.pelvisY = 0.74; tgt.pelvisZ = 0.12; tgt.pelvisX = 0.08;
    }
    if (air) {
      const a = s.airT || 0, toLand = s.toLand ?? 1;
      // the pop: the body springs up off the tail, then the knees come up to the chest
      const tuck = s.grab ? 1.15 : s.flip ? 0.85 : 0.45;
      const up = Math.min(1, Math.max(0, (a - 0.04) / 0.16));
      tgt.lift = (0.14 + 0.38 * tuck * (s.grab ? s.grabK : 1)) * up;
      tgt.pelvisY = 0.88 + 0.02 * tuck + (a < 0.1 ? 0.07 : 0); tgt.pitch = 0.22 + 0.36 * tuck; tgt.armsUp = s.grab ? 0 : 0.85;
      tgt.swing = Math.sin(a * 5.5) * 0.35 + s.steer * 0.5;              // arms keep the balance in the air
      tgt.look = (s.vy ?? 0) < 0 ? 0.42 : 0.12;                          // eyes on the landing on the way down
      if (s.flip) {
        // knees snap up so the board can turn under the feet, then the feet stomp back down on it: the catch
        const ft = Math.min(1, s.flip.t);
        tgt.footLift = ft < 0.12 ? (ft / 0.12) * 0.2 : ft < 0.6 ? 0.2 : Math.max(0, 0.2 * (1 - (ft - 0.6) / 0.18));
        tgt.lift += 0.08; tgt.armsUp = 0.95; tgt.look = 0.55;                 // watching the board spin
      }
      if (s.grab) {
        const tw = Math.min(1, Math.max(0, ((s.grabT || 0) - 0.12) / 0.3));   // the tweak comes in as the grab is held
        tgt.style = 1; tgt.look = 0.3;
        if (s.grab === 'Indy') { tgt.bRoll = 0.3 * tw; tgt.twist = -0.55 - 0.2 * tw; tgt.headYaw = -0.6; }
        if (s.grab === 'Melon') { tgt.bRoll = -0.35 * tw; tgt.twist = -0.15; tgt.headYaw = -1.2; }
        if (s.grab === 'Method') { tgt.bRoll = -0.9 - 0.35 * tw; tgt.bPitch = 0.1; tgt.twist = -0.6 - 0.25 * tw; tgt.pitch = 0.42 - 0.12 * tw; tgt.look = 0.05; }
        if (s.grab === 'Nosegrab') { tgt.bPitch = -0.35 - 0.25 * tw; tgt.pelvisZ = 0.08; }
        if (s.grab === 'Tailgrab') { tgt.bPitch = 0.35 + 0.25 * tw; tgt.pelvisZ = -0.08; }
      }
      if (s.grab === 'Crash Out') { tgt.armsUp = 1.6; tgt.pitch = -0.1; tgt.headPitch = -0.35; tgt.lift = 0.2; tgt.style = 0; tgt.look = -0.2; }
      // spotting the landing: legs reach for the ground, arms come down
      if (toLand < 0.24 && !s.flip) { const r = Math.max(0, toLand / 0.24); tgt.lift *= r; tgt.armsUp = Math.min(tgt.armsUp, 0.4 + 0.7 * r); tgt.style *= r; }
      // spins lead with the shoulders and the head
      const sp = s.spin || 0;
      tgt.twist += THREE.MathUtils.clamp(sp * 0.13, -0.7, 0.7);
      tgt.headYaw += THREE.MathUtils.clamp(sp * 0.2, -0.9, 0.9);
    }
    // the landing: absorb it in the knees, chest over the board
    if (s.mode === 'ground' && s.land > 0.02) { tgt.pelvisY -= 0.1 * s.land; tgt.pitch += 0.2 * s.land; tgt.armsUp += 0.25 * s.land; tgt.look += 0.15 * s.land; }
    if (s.mode === 'manual') {
      const n = s.nose ? 1 : -1;
      tgt.bPitch = n * 0.27; tgt.bPivot = n * 0.31; tgt.pitch = 0.05 - n * 0.12; tgt.armsUp = 0.6; tgt.swing = s.balance * 1.5;
      tgt.pelvisZ = n * 0.1;
    }
    if (s.mode === 'grind') {
      const g = s.grind;
      tgt.crouch = 0.5; tgt.pelvisY = 0.72; tgt.pitch = 0.35; tgt.armsUp = 0.7; tgt.swing = s.balance * 1.6;
      tgt.bY = g === 'Boardslide' || g === 'Lipslide' ? -0.02 : -0.07;
      if (g === '5-0') { tgt.bPitch = -0.25; tgt.bPivot = -0.31; tgt.pelvisZ = -0.12; }
      if (g === 'Nosegrind') { tgt.bPitch = 0.25; tgt.bPivot = 0.31; tgt.pelvisZ = 0.12; }
      if (g === 'Crooked') { tgt.bPitch = 0.22; tgt.bPivot = 0.31; tgt.bYaw = 0.35; tgt.pelvisZ = 0.1; }
      if (g === 'Smith') { tgt.bPitch = -0.2; tgt.bPivot = -0.31; tgt.bRoll = 0.3; }
    }
    if (s.mode === 'bail') {
      const b = Math.min(1, s.bail * 2.5);
      tgt.pelvisY = lerp(0.6, 0.25, b); tgt.pitch = -0.4; tgt.armsUp = 1.2; tgt.headPitch = -0.4; tgt.headYaw = -0.4;
    }
    const rate = s.mode === 'manual' || s.mode === 'grind' ? 14 : air ? 13 : s.land > 0.05 ? 16 : 9;
    for (const key in C) C[key] += (tgt[key] - C[key]) * k(key === 'footLift' ? 22 : rate);
    // the special burns the fuse
    if (flame) {
      const f = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 21.7) * 0.08 + Math.sin(t * 5.3) * 0.06;
      flame.material.emissiveIntensity = 0.18 * f + s.special * 1.2;
      flame.scale.setScalar(1 + s.special * 0.8 + (s.special ? Math.sin(t * 30) * 0.1 : 0));
      if (flameCore) flameCore.material.emissiveIntensity = 2 - f + s.special * 2;
    }

    // ----- board transform -----
    const flip = s.flip, fe = flip ? ease(Math.min(1, flip.t)) : 0;
    let fx = 0, fy = 0, fz = 0;
    // the flick: the front foot slides off the nose corner (heel side for a kickflip, toes for a heelflip),
    // the back foot scoops for the shove-its and the back-foot flips
    let flickF = 0, scoopB = 0;
    if (flip) {
      const ft = Math.min(1, flip.t), fk = ft < 0.18 ? Math.sin((ft / 0.18) * Math.PI / 2) : Math.max(0, 1 - (ft - 0.18) / 0.3);
      if (/Kickflip|360/.test(flip.kind)) flickF = -0.17 * fk;
      else if (flip.kind === 'Heelflip') flickF = 0.17 * fk;
      if (/Shove|360|Impossible|Hardflip/.test(flip.kind)) scoopB = -0.14 * fk;
    }
    if (flip) {
      if (flip.kind === 'Kickflip') fz = TAU * fe;
      else if (flip.kind === 'Heelflip') fz = -TAU * fe;
      else if (flip.kind === 'Pop Shove-it') fy = Math.PI * fe;
      else if (flip.kind === '360 Flip') { fz = TAU * fe; fy = TAU * fe; }
      else if (flip.kind === 'Impossible') fx = TAU * fe;
      else if (flip.kind === 'Hardflip') { fz = TAU * fe; fx = -Math.PI * fe; fy = Math.PI * fe; }
      else if (flip.kind === 'Double Kickflip') fz = 2 * TAU * fe;
    }
    // the ollie: the tail snaps down (nose up hard), the front foot drags up the grip to level it out
    const a = s.airT || 0;
    const pop = s.mode === 'air' && a < 0.26 ? (a < 0.05 ? a / 0.05 : Math.max(0, 1 - (a - 0.05) / 0.21) ** 1.5) * 0.62 : 0;
    const slide = s.mode === 'air' && a < 0.3 ? Math.sin((a / 0.3) * Math.PI) : 0;
    eul.set(C.bPitch - pop + fx, C.bYaw + fy, C.bRoll + fz, 'YXZ');
    boardQ.setFromEuler(eul);
    board.quaternion.copy(boardQ);
    // rotate about a truck (manuals, 5-0s) by moving the board opposite to its pivot
    const piv = v1.set(0, 0, C.bPivot), rp = v2.copy(piv).applyQuaternion(boardQ);
    boardPos.position.set(0, DECK + C.lift + C.bY, 0).add(piv).sub(rp);
    if (s.mode === 'bail') {
      boardPos.position.z += Math.min(2.6, s.bail * 5);
      boardPos.position.y = Math.max(0.05, DECK + Math.sin(Math.min(1, s.bail * 2) * Math.PI) * 0.6);
      board.rotation.set(s.bail * 9, 0, s.bail * 6);
    }

    // ----- body transform -----
    pelvis.position.set(C.pelvisX, C.pelvisY + C.lift, C.pelvisZ);
    pelvis.rotation.set(0, C.yaw, 0);
    chest.rotation.set(C.pitch, C.twist, 0, 'YXZ');
    neck.rotation.set(C.headPitch, 0, 0);
    head.rotation.set(C.look, C.headYaw - C.twist, 0, 'YXZ');
    root.updateMatrixWorld(true);
    rootInv.copy(root.matrixWorld).invert();
    if (C.carry > 0.002) {
      posOf(shR, W);
      v1.set(W.x * 1.55, 0.62, 0.04);
      boardPos.position.lerp(v1, C.carry);
      board.quaternion.slerp(carryQ, C.carry);
    }
    boardPos.updateMatrixWorld(true);
    chestM.copy(rootInv).multiply(chest.matrixWorld); chestInv.copy(chestM).invert();

    // ----- legs -----
    const onBoard = s.mode !== 'bail';
    for (const [side, bz] of [['r', 0.27], ['l', -0.29]]) {
      const lg = legs[side];
      posOf(side === 'l' ? hipL : hipR, A);
      let footBoard = true;
      if (C.push > 0.05 && side === 'l') {                     // the push foot leaves the board
        const ph = (s.pushPhase % 1 + 1) % 1;
        const contact = ph < 0.6;
        const zz = contact ? lerp(0.2, -0.75, ph / 0.6) : lerp(-0.75, 0.2, (ph - 0.6) / 0.4);
        const yy = contact ? ANKLE - 0.02 : ANKLE + Math.sin(((ph - 0.6) / 0.4) * Math.PI) * 0.18;
        W.set(0.3, yy, zz);
        T.copy(v1.set(0, DECK + ANKLE, bz).applyMatrix4(board.matrixWorld).applyMatrix4(rootInv)).lerp(W, C.push);
        footBoard = false;
      } else {
        T.set(0, ANKLE + C.footLift, side === 'r' ? bz + C.push * 0.04 : bz);
        if (side === 'r') { T.x += flickF; T.z += 0.15 * slide; T.y += 0.07 * slide; }
        else T.x += scoopB;
        if (C.footLift > 0.01) T.add(v2.set(0, DECK + C.lift, 0));
        else T.applyMatrix4(board.matrixWorld).applyMatrix4(rootInv);
        footBoard = C.footLift <= 0.01;
      }
      if (!onBoard) T.set(side === 'r' ? 0.35 : -0.1, 0.12, bz * 1.3);
      if (C.walk > 0.002) {                                     // a simple gait: feet under the hips, striding
        const ph = (s.walkPhase || 0) * Math.PI + (side === 'l' ? Math.PI : 0);
        const st = Math.min(1, Math.abs(s.walkSp || 0) / 3) * Math.sign(s.walkSp || 1);
        W.set(A.x * 0.9, ANKLE + Math.max(0, Math.cos(ph)) * 0.1 * Math.abs(st), A.z + Math.sin(ph) * 0.26 * st);
        T.lerp(W, C.walk);
        footBoard = footBoard && C.walk < 0.5;
      }
      pole.copy(poleKnee[side]).lerp(walkKnee, C.walk).normalize();
      solve(A, T, lg.a, lg.b, pole, J, E);
      bone(lg.u, A, J); bone(lg.l, J, E);
      shoes[side].position.copy(E).y -= ANKLE;
      // shoes lie across the deck (toes to the toe edge); the front one turns forward to push
      const turn = side === 'r' ? C.push * 1.3 : C.push * 0.6;
      shoeQ.setFromAxisAngle(Y, Math.PI / 2 - turn);
      if (footBoard && onBoard) shoes[side].quaternion.copy(boardQ).multiply(shoeQ);
      else shoes[side].quaternion.copy(shoeQ);
      if (C.walk > 0.002) shoes[side].quaternion.slerp(idQ, C.walk);
    }

    // ----- arms -----
    for (const side of ['l', 'r']) {
      const ar = arms[side];
      posOf(side === 'l' ? shL : shR, A);
      const front = side === 'r' ? 1 : -1;                   // the right arm points to the nose
      // free arms: out along the board for balance, swinging with the steering / balance; up in the air
      const up = C.armsUp;
      handGoal[side].set(
        0.08 + 0.05 * up - 0.1 * C.push,
        A.y - 0.42 + 0.34 * Math.min(1, up) + (up > 1 ? (up - 1) * 0.9 : 0) + front * C.swing * 0.12,
        A.z + front * (0.34 + 0.12 * Math.min(1, up)) - (C.push > 0.5 ? front * 0.2 : 0),
      );
      if (C.push > 0.05) handGoal[side].z += Math.sin(s.pushPhase * TAU + (side === 'l' ? 0 : Math.PI)) * 0.2 * C.push;
      // on a grab the free arm is thrown up and out behind: the styled one
      if (C.style > 0.01 && !(s.grab && GRABS[s.grab] && GRABS[s.grab][side])) {
        W.set(-0.16, A.y + 0.22, A.z + front * 0.58);
        handGoal[side].lerp(W, C.style);
      }
      // grabs lock a hand onto the deck
      const gp = s.grab && GRABS[s.grab] && GRABS[s.grab][side];
      const wGoal = gp && s.mode === 'air' ? Math.min(1, s.grabK * 1.4) : 0;
      handW[side] += (wGoal - handW[side]) * k(16);
      if (gp) grabPt[side].fromArray(gp);
      if (handW[side] > 0.001) {
        T.copy(grabPt[side]).applyMatrix4(board.matrixWorld).applyMatrix4(rootInv);
        hand[side].copy(handGoal[side]).lerp(T, handW[side]);
      } else hand[side].copy(handGoal[side]);
      if (C.walk > 0.002) {                                     // left arm swings, right hand holds the board
        if (side === 'r') T.copy(carryGrip).applyMatrix4(board.matrixWorld).applyMatrix4(rootInv);
        else T.set(A.x * 1.15, A.y - 0.5, A.z - Math.sin((s.walkPhase || 0) * Math.PI) * 0.22 * Math.min(1, Math.abs(s.walkSp || 0) / 3));
        hand[side].lerp(T, side === 'r' ? C.carry : C.walk);
      }
      if (handW[side] < 0.5) outsideTorso(hand[side], 0.11, side);
      pole.copy(poleElbow[side]).lerp(walkElbow[side], C.walk).normalize();
      solve(A, hand[side], ar.a, ar.b, pole, J, E);
      outsideTorso(J, 0.08, side);
      bone(ar.u, A, J);
      // forearm stops at the wrist, the mitt sits on the end
      const dir = v3.subVectors(E, J).normalize();
      W.copy(J).addScaledVector(dir, ar.lenL);
      bone(ar.l, J, W);
      hands[side].position.copy(J).addScaledVector(dir, ar.b - 0.05);
      hands[side].quaternion.setFromUnitVectors(Y, dir);
    }
  }

  // shop items: ushanka colours, clothes colour, deck graphic
  function setLook({ felt, cuff, cloth: cc, deck } = {}) {
    if (felt && hat.felt) hat.felt.color.set(felt);
    if (cuff && hat.cuff) hat.cuff.color.set(cuff);
    if (cc) cloth.color.set(cc);
    if (deck) { under.map.image = deck; under.map.needsUpdate = true; }
  }
  return { root, board, boardPos, update, flame, head, setLook };
}
