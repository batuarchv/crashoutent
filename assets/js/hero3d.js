// First screen: the Crash Out mascot (bomb head in an ear-flap beanie), modelled in Blender
// (tools/mascot/build_mascot.py) and lit like a studio product shot on pure black.
// Matte surfaces with a very fine grain, rim light to separate the black body from the background.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadMascot } from './mascot.js?v=3';

const canvas = document.querySelector('.hero__canvas');
const section = document.querySelector('.hero');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
window.__co3d = true;

// rest pose: three-quarter view like the branding render
const REST_Y = -0.42, REST_X = 0.06;

async function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (_) {
    document.documentElement.classList.add('no-3d');
    return;
  }
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);

  // Studio light, built like a product shoot: the environment is a black room with a few softboxes
  // in it (a big key overhead-left, a tall strip on each side behind, a low warm bounce), so the
  // glossy bomb shows long soft reflections instead of a flat grey. Direct lights add the shape:
  // a warm key, a cool blue rim and a warm flame-coloured rim to cut the black head out of the page.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x000000);
  const softbox = (w, h, pos, look, color, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); studio.add(m);
  };
  softbox(6, 4, [-4, 6, 5], [0, 0, 0], 0xfff1e4, 6);      // key softbox
  softbox(1.2, 8, [-6, 1, -4], [0, 0, 0], 0xffd9c2, 7);   // warm strip, back left
  softbox(1.2, 8, [6, 1, -3], [0, 0, 0], 0xc8d6ff, 6);    // cool strip, back right
  softbox(8, 2, [0, -5, 3], [0, 0, 0], 0x402018, 2);      // low warm bounce
  softbox(3, 3, [5, 2, 5], [0, 0, 0], 0xffffff, 1.2);     // weak fill
  scene.environment = pmrem.fromScene(studio, 0.02).texture;
  scene.environmentIntensity = 0.85;
  const light = (color, intensity, pos) => { const l = new THREE.DirectionalLight(color, intensity); l.position.set(...pos); scene.add(l); return l; };
  light(0xfff0e2, 2.6, [-3.5, 4.5, 4.5]);   // key
  light(0xffffff, 0.35, [4.5, 0.5, 3.0]);   // fill
  light(0xffb27a, 3.6, [-4.0, 2.0, -3.5]);  // warm rim left (the flame side)
  light(0x8fb0ff, 3.4, [4.0, 1.5, -3.0]);   // cool rim right
  light(0xffffff, 1.0, [0.0, 6.0, 0.5]);    // top

  const { model, flame, flameCore } = await loadMascot(undefined, { studio: true });

  // centre the figure (head + fuse) and size it
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  model.position.sub(centre);
  const pivot = new THREE.Group();
  pivot.add(model);
  scene.add(pivot);
  const H = size.y;

  // Ambient occlusion: soft contact shading under the beanie, in the eye sockets and the mouth.
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1.5, thickness: 1.2, scale: 1.25, samples: 16 });
  composer.addPass(ao);
  composer.addPass(new OutputPass());

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // fit the figure's height in ~62% of the screen, and its width on narrow screens
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const byH = (H / 0.62) / (2 * Math.tan(fov / 2));
    const byW = (size.x * 1.35) / (2 * Math.tan(fov / 2) * camera.aspect);
    const dist = Math.max(byH, byW);
    camera.position.set(0, dist * 0.06, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let px = 0, py = 0, tx = 0, ty = 0;
  addEventListener('pointermove', (e) => { px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1; });

  let visible = true, raf = 0;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  }, { threshold: 0.01 }).observe(section);

  const outQuint = (t) => 1 - Math.pow(1 - t, 5);
  const t0 = performance.now();
  const flameBase = { outer: flame ? flame.material.emissiveIntensity : 1, core: flameCore ? flameCore.material.emissiveIntensity : 1 };

  function frame(now) {
    const t = (now - t0) / 1000;
    const k = reduced ? 1 : outQuint(Math.min(1, t / 2.4));
    tx += (px - tx) * 0.04; ty += (py - ty) * 0.04;

    // turns in, then settles in the three-quarter pose; a slow breath and the pointer keep it alive
    pivot.rotation.y = REST_Y + (1 - k) * -Math.PI * 1.5 + (reduced ? 0 : Math.sin(t * 0.4) * 0.06 * k) + tx * 0.3;
    pivot.rotation.x = REST_X + ty * 0.1;
    pivot.rotation.z = reduced ? 0 : Math.sin(t * 0.7) * 0.015;
    pivot.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.03;
    pivot.scale.setScalar(0.75 + 0.25 * k);

    // the fuse is lit: a small, irregular flicker
    if (flame && !reduced) {
      const f = 1 + Math.sin(t * 13.0) * 0.12 + Math.sin(t * 21.7) * 0.08 + Math.sin(t * 5.3) * 0.06;
      flame.material.emissiveIntensity = flameBase.outer * f;
      if (flameCore) flameCore.material.emissiveIntensity = flameBase.core * (2 - f);
    }

    composer.render();
    raf = visible ? requestAnimationFrame(frame) : 0;
  }
  raf = requestAnimationFrame(frame);
  document.documentElement.classList.add('has-3d');
}

start().catch((e) => { console.error(e); document.documentElement.classList.add('no-3d'); });
