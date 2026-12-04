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

export async function buildSky(scene) {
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

  // start a flyer on a line across the camera's view, 45-60 m ahead
  function launch(f, camera) {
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
    t += dt;
    for (const f of flyers) {
      if (!f.on) { f.wait -= dt; if (f.wait <= 0) launch(f, camera); continue; }
      f.t += dt;
      f.obj.position.copy(f.from).addScaledVector(f.dir, f.speed * f.t);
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
  const force = (i) => { const f = flyers[i % flyers.length]; f.on = false; f.wait = 0; };
  return { update, force };
}
