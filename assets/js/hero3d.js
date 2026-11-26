// First screen: the square CO icon read as what it draws — a rectangular prism seen slightly from
// above. The "C" at the top is a round opening in the prism's top face (perspective makes it look
// like a C); the "O" is a tilted elliptical opening through the front. Matte warm white (plaster /
// ceramic feel) on pure black: soft studio light, ambient occlusion, no reflections, no glare.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';

const canvas = document.querySelector('.hero__canvas');
const section = document.querySelector('.hero');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
window.__co3d = true;

// Proportions measured from CO_Ikon_01: front face ≈ 1.6:1, square footprint,
// O ≈ 2.0 × 0.93 (semi-axes 1.0 / 0.46 of half-width) tilted ~22°, centred on the front face.
const W = 2, D = 2, H = 1.3;
// Top opening: slightly oval and pushed back so it breaks through the back wall. That removes the
// back-top edge, leaving only the two side tips you see at the top of the icon.
const TOP_RX = 0.94, TOP_RZ = 1.12, TOP_BACK = 0.15;
const O_A = 0.98, O_B = 0.45, O_TILT = THREE.MathUtils.degToRad(22);
const O_FLARE = 1.18; // flare towards the back: covers the long-lens perspective, so no back wall shows inside the O
// camera looks ~5° down at the icon pose; the O tunnel is skewed along that line of sight
const ELEV = THREE.MathUtils.degToRad(5);

function buildPrism() {
  const ev = new Evaluator();
  ev.attributes = ['position', 'normal'];
  ev.useGroups = false;

  const box = new Brush(new RoundedBoxGeometry(W, H, D, 6, 0.055));

  // round opening in the top face, all the way down
  const wellGeo = new THREE.CylinderGeometry(1, 1, H * 2, 160);
  wellGeo.scale(TOP_RX, 1, TOP_RZ);
  wellGeo.translate(0, 0, -TOP_BACK);
  const well = new Brush(wellGeo);

  // tilted elliptical opening through the front. It runs along the camera's line of sight, so in the
  // icon pose you look straight through it and only the black background shows inside the O.
  const oGeo = new THREE.CylinderGeometry(1, O_FLARE, D + 0.4, 160);
  oGeo.rotateX(Math.PI / 2);      // axis along z (radius 1 at the front)
  oGeo.scale(O_A, O_B, 1);        // ellipse in the xy plane
  oGeo.rotateZ(O_TILT);           // rising to the right, like the icon
  const pos = oGeo.attributes.position, k = Math.tan(ELEV);
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (pos.getZ(i) - D / 2) * k); // skew about the front face, so the front ellipse stays put
  oGeo.computeVertexNormals();
  const tunnel = new Brush(oGeo);

  [box, well, tunnel].forEach((b) => b.updateMatrixWorld());
  const step = ev.evaluate(box, well, SUBTRACTION);
  step.updateMatrixWorld();
  const result = ev.evaluate(step, tunnel, SUBTRACTION);
  result.geometry.computeVertexNormals();
  return result.geometry;
}

function start() {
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
  renderer.toneMapping = THREE.NeutralToneMapping; // soft roll-off, no blown whites
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  // Long lens + ~5° from above: the top opening reads as the flat ellipse of the icon.
  const camera = new THREE.PerspectiveCamera(16, 1, 0.1, 200);
  let dist = 16;

  // Soft studio light: a diffuse room environment does most of the work (with roughness 1 it gives
  // gentle gradients, never a highlight); one soft key adds direction and shadows inside the openings.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  // Softbox above and in front: a gentle top-to-bottom falloff across the front face.
  RectAreaLightUniformsLib.init();
  const softbox = new THREE.RectAreaLight(0xffffff, 5.5, 7, 2.2);
  softbox.position.set(0, 5, 1.6);
  softbox.lookAt(0, 0, 0);
  scene.add(softbox);

  const key = new THREE.DirectionalLight(0xfff6ec, 0.85);
  key.position.set(-6, 6, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 20 });
  scene.add(key);

  // Matte warm white with a very fine, uneven grain, like cast plaster or unglazed ceramic.
  const mat = new THREE.MeshStandardMaterial({ color: 0xe9e6e1, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCoPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vCoPos;
float coHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float coNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(coHash(i), coHash(i + vec3(1,0,0)), f.x), mix(coHash(i + vec3(0,1,0)), coHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(coHash(i + vec3(0,0,1)), coHash(i + vec3(1,0,1)), f.x), mix(coHash(i + vec3(0,1,1)), coHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float coGrain = coNoise(vCoPos * 180.0) * 0.6 + coNoise(vCoPos * 22.0) * 0.4;
diffuseColor.rgb *= 0.94 + 0.1 * coGrain;`);
  };

  const mesh = new THREE.Mesh(buildPrism(), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const obj = new THREE.Group();
  obj.add(mesh);
  scene.add(obj);

  function place() {
    camera.position.set(0, Math.sin(ELEV) * dist, Math.cos(ELEV) * dist);
    camera.lookAt(0, 0, 0);
  }

  // Ambient occlusion: soft contact shading in the corners and inside the openings.
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.5, scale: 1.1, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  composer.addPass(ao);
  composer.addPass(new OutputPass());

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // keep the object about 80% of the width on narrow screens
    const visW = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    dist = Math.max(16, 3.3 / visW);
    camera.updateProjectionMatrix();
    place();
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

  function frame(now) {
    const t = (now - t0) / 1000;
    const k = reduced ? 1 : outQuint(Math.min(1, t / 2.6));
    tx += (px - tx) * 0.04; ty += (py - ty) * 0.04;
    // turns in, then rests in the icon's pose; the pointer tilts it a little
    obj.rotation.y = (1 - k) * -Math.PI * 2 + tx * 0.22;
    obj.rotation.x = ty * 0.08;
    obj.scale.setScalar(0.7 + 0.3 * k);
    obj.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.035;

    composer.render();
    raf = visible ? requestAnimationFrame(frame) : 0;
  }
  raf = requestAnimationFrame(frame);
  document.documentElement.classList.add('has-3d');
}

try { start(); } catch (_) { document.documentElement.classList.add('no-3d'); }
