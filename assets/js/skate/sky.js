// Things that pass over the park all the time: a glider towing the GRR.ABBITY banner, the
// Crash Out blimp and a hot air balloon shaped like the bomb head. One at a time, a few seconds
// apart, each crossing the sky in front of the camera so it is always seen. They ignore the
// fog and glow a little so they read at a distance in the night sky.
import * as THREE from 'three';
import * as art from './art.js?v=2';
import { loadMascot } from '../mascot.js?v=2';

const FONT = '"owners-xwide", "Arial Black", sans-serif';
const noFog = (root) => root.traverse((o) => {
  if (!o.material) return;
  for (const m of [].concat(o.material)) m.fog = false;
});

export async function buildSky(scene, { city = [] } = {}) {
  const grabbity = await art.loadImg('assets/img/grabbity.png');
  const lam = (o) => new THREE.MeshLambertMaterial(o);

  // ---------- glider + banner ----------
  const glider = new THREE.Group();
  {
    const white = lam({ color: '#e9e4dc', emissive: '#3a3836' }), dark = lam({ color: '#1b1a1a' }), red = lam({ color: '#cc3300', emissive: '#3a0e00' });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 5, 4, 8).rotateX(Math.PI / 2), white);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), dark); canopy.scale.set(0.8, 0.7, 1.6); canopy.position.set(0, 0.35, 1.6);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 1.3), white); wing.position.set(0, 0.25, 0.6);
    const tips = [-1, 1].map((s) => { const t = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 1.32), red); t.position.set(s * 7.6, 0.25, 0.6); return t; });
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 1.0), red); fin.position.set(0, 0.9, -2.7);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.8), white); tail.position.set(0, 1.6, -2.8);
    glider.add(body, canopy, wing, ...tips, fin, tail);
  }
  // the banner is a strip of cloth with a travelling wave, towed on a rope
  const bannerC = (() => {
    const [c, x] = art.blank(512, 96);
    x.fillStyle = '#121212'; x.fillRect(0, 0, 512, 96);
    if (grabbity) { const s = Math.min(470 / grabbity.width, 70 / grabbity.height); x.drawImage(grabbity, 256 - grabbity.width * s / 2, 48 - grabbity.height * s / 2, grabbity.width * s, grabbity.height * s); }
    else { x.font = `800 54px ${FONT}`; x.fillStyle = '#9be33b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GRR.ABBITY', 256, 50); }
    x.strokeStyle = '#9be33b'; x.lineWidth = 4; x.strokeRect(2, 2, 508, 92);
    return c;
  })();
  const bannerTex = new THREE.CanvasTexture(bannerC); bannerTex.colorSpace = THREE.SRGBColorSpace;
  const bannerGeo = new THREE.PlaneGeometry(16, 3, 24, 1);
  const bannerBase = bannerGeo.attributes.position.array.slice();
  const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide });
  // the back of the cloth shows the logo the right way round too
  bannerMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
      'vec4 sampledDiffuseColor = texture2D( map, gl_FrontFacing ? vMapUv : vec2( 1.0 - vMapUv.x, vMapUv.y ) );\ndiffuseColor *= sampledDiffuseColor;');
  };
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.rotation.y = Math.PI / 2;                       // the strip runs along the flight line
  const towGroup = new THREE.Group();
  towGroup.add(glider);
  towGroup.scale.setScalar(1.35);
  const bannerHold = new THREE.Group(); bannerHold.position.set(0, -1.2, -24); bannerHold.add(banner);
  banner.position.z = 0;
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -3), new THREE.Vector3(0, -1.2, -16)]), new THREE.LineBasicMaterial({ color: '#8d8984' }));
  towGroup.add(bannerHold, rope);
  noFog(towGroup);

  // ---------- blimp ----------
  const blimp = new THREE.Group();
  {
    const [c, x] = art.blank(1024, 256);
    x.fillStyle = '#1c1a1a'; x.fillRect(0, 0, 1024, 256);
    x.fillStyle = '#cc3300'; x.fillRect(0, 168, 1024, 14);
    x.fillStyle = '#2f2c2b'; for (let i = 0; i < 1024; i += 64) x.fillRect(i, 0, 2, 256);
    const side = (cx) => {
      x.save(); x.translate(cx, 128); x.scale(0.34, 1);
      x.font = `800 64px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = 10; x.strokeStyle = '#0c0b0b'; x.strokeText('CRASH//OUT', 0, 0);
      x.fillStyle = '#f1ece4'; x.fillText('CRASH//OUT', 0, 0);
      x.font = `800 24px ${FONT}`; x.fillStyle = '#cc3300'; x.fillText('ENTERTAINMENT', 0, 50);
      x.restore();
    };
    side(512); side(0); side(1024);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), lam({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.45 }));
    hull.scale.set(4.2, 4.2, 13);
    const finM = lam({ color: '#cc3300', emissive: '#4a1200' });
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 3.4), finM);
      const g = new THREE.Group(); g.rotation.z = (i * Math.PI) / 2; f.position.set(0, 3.0, -10.6); g.add(f); blimp.add(g);
    }
    const gondola = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 4), lam({ color: '#2b2727', emissive: '#ffb45c', emissiveIntensity: 0.15 }));
    gondola.position.set(0, -4.5, 1.5);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2a1a' }));
    beacon.position.set(0, -5.1, 1.5); blimp.userData.beacon = beacon;
    blimp.add(hull, gondola, beacon);
  }
  noFog(blimp);

  // ---------- hot air balloon: the bomb head in its ushanka ----------
  const balloon = new THREE.Group();
  let balloonFlame = null;
  {
    const { model, flame } = await loadMascot();
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    model.position.sub(centre);
    const head = new THREE.Group(); head.add(model);
    head.scale.setScalar(11 / size.y);
    head.position.y = 5.5;
    model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = o.material.color.clone().multiplyScalar(0.35); } });
    balloonFlame = flame;
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), lam({ color: '#7a5a3a', emissive: '#2a1a0a' }));
    basket.position.y = -2.2;
    const ropes = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
      [-0.75, -1.6, -0.75], [-1.6, 1.2, -1.6], [0.75, -1.6, -0.75], [1.6, 1.2, -1.6], [-0.75, -1.6, 0.75], [-1.6, 1.2, 1.6], [0.75, -1.6, 0.75], [1.6, 1.2, 1.6],
    ].map((v) => new THREE.Vector3(...v))), new THREE.LineBasicMaterial({ color: '#8d8984' }));
    const burner = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(art.glow('255,150,60')), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    burner.position.y = -0.8; burner.scale.setScalar(2.6); balloon.userData.burner = burner;
    balloon.add(head, basket, ropes, burner);
  }
  noFog(balloon);

  // each flyer runs its own loop, so there is nearly always something in the sky
  const flyers = [
    { name: 'glider', obj: towGroup, speed: 13, y: 16, wait: 2 },
    { name: 'blimp', obj: blimp, speed: 6, y: 17, wait: 7 },
    { name: 'balloon', obj: balloon, speed: 4.5, y: 10, wait: 12 },
  ];
  flyers.forEach((f) => { f.obj.visible = false; f.on = false; f.t = 0; f.dur = 0; f.from = new THREE.Vector3(); f.dir = new THREE.Vector3(); scene.add(f.obj); });
  let t = 0;
  const fwd = new THREE.Vector3();

  // ---------- now and then something goes wrong up there: fire, smoke, a fireball, falling bits ----------
  const fireTex = new THREE.CanvasTexture(art.glow('255,140,50')), smokeTex = new THREE.CanvasTexture(art.glow('70,64,60'));
  const parts = [], emitters = [], debris = [];
  const pool = { fire: [], smoke: [] };
  function sprite(kind) {
    let sp = pool[kind].pop();
    if (!sp) {
      sp = new THREE.Sprite(new THREE.SpriteMaterial(kind === 'fire'
        ? { map: fireTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }
        : { map: smokeTex, transparent: true, depthWrite: false, fog: false }));
      sp.userData.kind = kind; scene.add(sp);
    }
    sp.visible = true;
    return sp;
  }
  function puff(kind, pos, vel, size, grow, life) {
    const sp = sprite(kind);
    sp.position.copy(pos); sp.scale.setScalar(size);
    parts.push({ sp, vel: vel.clone(), size, grow, life, t: 0, op: kind === 'fire' ? 1 : 0.75 });
  }
  const rv = (k) => new THREE.Vector3((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
  let onBoom = null;
  function explode(pos, k = 1) {
    puff('fire', pos, new THREE.Vector3(), 6 * k, 30 * k, 0.35);                 // the flash
    for (let i = 0; i < 26; i++) puff('fire', pos.clone().add(rv(2 * k)), rv(14 * k).add(new THREE.Vector3(0, 3, 0)), (2 + Math.random() * 2.5) * k, 4 * k, 0.7 + Math.random() * 0.8);
    for (let i = 0; i < 16; i++) puff('smoke', pos.clone().add(rv(3 * k)), rv(4 * k).add(new THREE.Vector3(0, 2.5, 0)), (3 + Math.random() * 2) * k, 3 * k, 3 + Math.random() * 2);
    onBoom?.(pos, k);
  }
  // a fire that keeps burning (on a roof, or on a blimp's tail while it goes down)
  function burn(at, life, k = 1) { emitters.push({ at, life, k, acc: 0 }); }
  function shard(pos, mat, size) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.4, size * 1.6), mat);
    m.position.copy(pos); scene.add(m);
    debris.push({ m, vel: rv(10).add(new THREE.Vector3(0, 4, 0)), spin: rv(8), life: 4, fire: Math.random() < 0.5 });
  }
  const shardMat = [lam({ color: '#1c1a1a' }), lam({ color: '#cc3300', emissive: '#4a1200' }), lam({ color: '#e9e4dc', emissive: '#3a3836' })];
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function stepFx(dt) {
    for (const e of emitters) {
      e.life -= dt; e.acc += dt;
      const p = typeof e.at === 'function' ? e.at(tmp2) : e.at;
      while (e.acc > 0.05) {
        e.acc -= 0.05;
        puff('fire', tmp.copy(p).add(rv(1.2 * e.k)), rv(1.5).add(new THREE.Vector3(0, 3 * e.k, 0)), (1.2 + Math.random()) * e.k, 1.5, 0.5 + Math.random() * 0.4);
        if (Math.random() < 0.5) puff('smoke', tmp.copy(p).add(rv(e.k)), rv(1).add(new THREE.Vector3(0.6, 3.5, 0)), 2 * e.k, 2.5 * e.k, 3.5);
      }
    }
    for (let i = emitters.length - 1; i >= 0; i--) if (emitters[i].life <= 0) emitters.splice(i, 1);
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.t += dt;
      const a = q.t / q.life;
      if (a >= 1) { q.sp.visible = false; pool[q.sp.userData.kind].push(q.sp); parts.splice(i, 1); continue; }
      q.vel.multiplyScalar(1 - dt * 1.5);
      q.sp.position.addScaledVector(q.vel, dt);
      q.sp.scale.setScalar(q.size + q.grow * a);
      q.sp.material.opacity = q.op * (1 - a) * (q.sp.userData.kind === 'fire' ? 1 : Math.min(1, a * 6));
      if (q.sp.userData.kind === 'fire') q.sp.material.color.setRGB(1, 1 - a * 0.5, 1 - a * 0.8);
    }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt; d.vel.y -= 9.8 * dt;
      d.m.position.addScaledVector(d.vel, dt);
      d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt;
      if (d.fire && Math.random() < 0.4) puff('fire', d.m.position, new THREE.Vector3(), 0.9, 0.5, 0.35);
      if (d.life <= 0 || d.m.position.y < 0) { scene.remove(d.m); d.m.geometry.dispose(); debris.splice(i, 1); }
    }
  }
  // a building in front of the camera, for the glider to fly into
  function targetBuilding(camera) {
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const ok = city.filter((b) => {
      tmp.set(b.x - camera.position.x, 0, b.z - camera.position.z);
      const d = tmp.length();
      return d > 26 && d < 90 && tmp.dot(fwd) / d > 0.88;              // near the middle of the view
    });
    return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
  }

  // start a flyer on a line across the camera's view, 45-60 m ahead
  function launch(f, camera, want) {
    f.ev = null; f.stage = 0; f.travel = 0;
    f.obj.rotation.set(0, 0, 0); if (f.name === 'blimp') f.obj.scale.setScalar(1);
    // crashes are rare treats: none in the first ~1.5 minutes, then at most one every 2.5-4 minutes
    const canEv = evClock <= 0 && (f.name === 'glider' || f.name === 'blimp');
    const ev = want ?? (canEv && Math.random() < 0.5 ? true : null);
    if (ev) evClock = 150 + Math.random() * 90;
    if (ev && f.name === 'glider') {
      const b = targetBuilding(camera);
      if (b) {                                    // dive from high up, across the view, into the roof
        f.ev = 'crash';
        // the facade facing the camera, low enough to be in view
        const cx = THREE.MathUtils.clamp(camera.position.x, b.x - b.w / 2, b.x + b.w / 2), cz = THREE.MathUtils.clamp(camera.position.z, b.z - b.d / 2, b.z + b.d / 2);
        // no higher than ~7 degrees above the camera, so it lands in the open middle of the screen, not under the HUD
        const dd = Math.hypot(cx - camera.position.x, cz - camera.position.z);
        f.hitAt = new THREE.Vector3(cx, THREE.MathUtils.clamp(camera.position.y + dd * Math.tan(0.12), 3, b.h - 1), cz);
        tmp.set(camera.position.x - cx, 0, camera.position.z - cz).normalize(); f.hitAt.addScaledVector(tmp, 1.2);   // just off the wall, so the fire shows
        camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
        const side = new THREE.Vector3(-fwd.z, 0, fwd.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
        f.from.copy(f.hitAt).addScaledVector(side, -60).addScaledVector(fwd, -14); f.from.y = f.hitAt.y + 16;
        f.dir.subVectors(f.hitAt, f.from);
        f.dur = f.dir.length() / 18; f.dir.normalize(); f.t = 0; f.on = true; f.fly = 18;
        f.obj.position.copy(f.from); f.obj.lookAt(f.hitAt); f.obj.visible = true;
        return;
      }
    }
    if (ev && f.name === 'blimp') f.ev = 'burn';
    f.fly = f.speed;
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const dist = 45 + Math.random() * 15;
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    // stagger the heights so two flyers never sit on top of each other
    const span = Math.min(70, f.speed * (f.name === 'glider' ? 9 : 12));   // half the crossing length
    f.from.copy(camera.position).addScaledVector(fwd, dist).addScaledVector(side, -span);
    f.from.y = f.y + Math.random() * 3;
    f.dir.copy(side);
    f.t = 0; f.dur = (2 * span) / f.speed; f.on = true;
    f.obj.position.copy(f.from);
    f.obj.rotation.set(0, Math.atan2(side.x, side.z), 0);
    f.obj.visible = true;
  }

  function update(dt, camera) {
    evClock -= dt;
    t += dt;
    stepFx(dt);
    for (const f of flyers) {
      if (!f.on) { f.wait -= dt; if (f.wait <= 0) { launch(f, camera, f.force); f.force = undefined; } continue; }
      f.t += dt;
      if (f.ev === 'crash') {
        f.obj.position.copy(f.from).addScaledVector(f.dir, f.fly * f.t);
        f.obj.rotateZ(dt * 1.6);                               // spinning in
        if (f.t >= f.dur) { explode(f.hitAt, 1.3); burn(f.hitAt.clone(), 10, 1.2); for (let i = 0; i < 8; i++) shard(f.hitAt, shardMat[i % 3], 0.5 + Math.random() * 0.6); f.obj.visible = false; f.on = false; f.wait = 8 + Math.random() * 6; }
        continue;
      }
      if (f.ev === 'burn') {                                   // the blimp catches fire, sags, blows up
        if (f.stage === 0 && f.t > Math.min(f.dur * 0.3, 5)) { f.stage = 1; f.burnT = 0; burn((o) => o.set(0, 1.5, -9).applyMatrix4(f.obj.matrixWorld), 2.6, 1.4); }
        if (f.stage === 1) {
          f.burnT += dt; f.fly = Math.max(1.5, f.fly - dt * 2);
          f.obj.rotation.x = Math.min(0.35, f.burnT * 0.14);
          f.from.y -= dt * 1.2;
          if (f.burnT > 2.6) {
            f.obj.updateMatrixWorld(true);
            for (const z of [-7, 0, 7]) explode(tmp.set(0, 0, z).applyMatrix4(f.obj.matrixWorld).clone(), z === 0 ? 2 : 1.3);
            for (let i = 0; i < 14; i++) shard(tmp.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 22).applyMatrix4(f.obj.matrixWorld), shardMat[i % 3], 0.6 + Math.random());
            f.obj.visible = false; f.on = false; f.wait = 10 + Math.random() * 8;
            continue;
          }
        }
      }
      f.travel += f.fly * dt;
      f.obj.position.copy(f.from).addScaledVector(f.dir, f.travel);
      if (f.name === 'balloon') {
        f.obj.position.y += Math.sin(t * 0.5) * 0.8;
        f.obj.rotation.y += dt * 0.08;
        const b = f.obj.userData.burner; b.material.opacity = 0.5 + Math.abs(Math.sin(t * 7)) * 0.5;
        if (balloonFlame) balloonFlame.material.emissiveIntensity = 1.2 + Math.sin(t * 11) * 0.3;
      } else if (f.name === 'blimp') {
        f.obj.position.y += Math.sin(t * 0.3) * 0.5;
        f.obj.userData.beacon.visible = Math.sin(t * 5) > 0;
      } else {
        f.obj.rotation.z = Math.sin(t * 0.4) * 0.05;
        const p = bannerGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x0 = bannerBase[i * 3];
          p.setZ(i, Math.sin(x0 * 0.7 - t * 9) * 0.35 * ((x0 + 8) / 16));
        }
        p.needsUpdate = true;
      }
      if (f.t > f.dur) { f.obj.visible = false; f.on = false; f.wait = 3 + Math.random() * 5; }
    }
  }
  let evClock = 90 + Math.random() * 40;
  const force = (i, ev) => { const f = flyers[i % flyers.length]; f.on = false; f.obj.visible = false; f.wait = 0; f.force = ev ? true : undefined; };
  const state = () => flyers.map((f) => [f.name, f.on, f.ev, f.stage, +f.t.toFixed(1), +f.dur.toFixed(1)]);
  return { update, force, state, set onBoom(fn) { onBoom = fn; } };
}
