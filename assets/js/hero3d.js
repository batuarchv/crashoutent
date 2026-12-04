// First screen: the Crash Out mascot (bomb head in an ear-flap beanie), modelled in Blender
// (tools/mascot/build_mascot.py) and lit like a studio product shot on pure black.
// Matte surfaces with a very fine grain, rim light to separate the black body from the background.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const canvas = document.querySelector('.hero__canvas');
const section = document.querySelector('.hero');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
window.__co3d = true;

const MODEL = 'assets/models/crashout_mascot.glb?v=10';   // Draco-compressed
const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
// rest pose: three-quarter view like the branding render
const REST_Y = -0.42, REST_X = 0.06;

// Matte clay surface: uneven tone, soft thumb-pressed lumps and fine grit in the normal, no shine.
// (Blender's micro-bump does not travel in glTF, so it is done here in the shader.)
function addClay(material, { tone = 0.03, lumps = 0.003, grit = 0.0005, scale = 1 } = {}) {
  material.onBeforeCompile = (shader) => {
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
}
vec3 coBump(vec3 pos, vec3 n, float h) {
  vec3 dpx = dFdx(pos), dpy = dFdy(pos);
  float dhx = dFdx(h), dhy = dFdy(h);
  vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dhx * r1 + dhy * r2);
  return normalize(abs(det) * n - g);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float coTone = coNoise(vCoPos * ${(9 * scale).toFixed(2)}) * 0.6 + coNoise(vCoPos * ${(60 * scale).toFixed(2)}) * 0.4;
diffuseColor.rgb *= ${(1 - tone).toFixed(3)} + ${(tone * 2).toFixed(3)} * coTone;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float coH = (coNoise(vCoPos * ${(7 * scale).toFixed(2)}) + 0.5 * coNoise(vCoPos * ${(15 * scale).toFixed(2)})) * ${lumps.toFixed(5)}
          + coNoise(vCoPos * ${(240 * scale).toFixed(2)}) * ${grit.toFixed(5)};
normal = coBump(-vViewPosition, normal, coH);`);
  };
  material.customProgramCacheKey = () => 'clay' + tone + lumps + grit + scale;
  material.needsUpdate = true;
}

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

  // Studio light: soft key from the front left, weak fill, and two rims from behind so the
  // black head reads against the black page. A dim room environment keeps the blacks from going flat.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;
  const light = (color, intensity, pos) => { const l = new THREE.DirectionalLight(color, intensity); l.position.set(...pos); scene.add(l); return l; };
  light(0xfff4ea, 2.2, [-3.5, 4.0, 4.5]);   // key
  light(0xffffff, 0.45, [4.5, 0.5, 3.0]);   // fill
  light(0xfff2e6, 3.2, [-4.0, 2.0, -3.5]);  // rim left
  light(0xffffff, 2.4, [4.0, 1.5, -3.0]);   // rim right
  light(0xffffff, 0.8, [0.0, 6.0, 0.5]);    // top

  const gltf = await new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(DRACO)).loadAsync(MODEL);
  const model = gltf.scene;
  let flame = null, flameCore = null;
  // Everything is matte clay: fully rough, almost no specular, so light rolls off softly with no hot spots.
  const COLORS = { ink: '#2b2727', felt: '#2f4699', cuff: '#cf5530', eye: '#e2ddd3', teeth: '#dcd6cb',
                   pupil: '#0e0d0d', rope: '#ddd6c9', rope_dark: '#161414', lid: '#2b2727' };
  const made = {};
  const clayMat = (name) => made[name] || (made[name] = (() => {
    // black clay still shows its form: a dark grey body and a faint grazing rim, never a highlight
    const c = new THREE.MeshPhysicalMaterial({ name, color: COLORS[name], roughness: 1.0, metalness: 0,
      specularIntensity: name === 'ink' || name === 'lid' ? 0.22 : 0.08 });
    addClay(c, name === 'rope' || name === 'rope_dark' ? { tone: 0.06, scale: 2.5 } : name === 'ink' ? { tone: 0.05 } : {});
    return c;
  })());
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (o.name.startsWith('flame_core')) flameCore = o;
    else if (o.name.startsWith('flame')) flame = o;
    if (COLORS[m.name]) o.material = clayMat(m.name);
    if (m.name === 'flame') {
      const f = new THREE.MeshPhysicalMaterial({ name: 'flame', color: '#d4542c', emissive: '#c43a10', emissiveIntensity: 0.18,
        roughness: 1.0, specularIntensity: 0.08 });
      addClay(f, { tone: 0.03 });
      o.material = f;
    }
  });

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
  ao.updateGtaoMaterial({ radius: 0.25, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 16 });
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
  const flameBase = { outer: flame ? 0.18 : 1, core: flameCore ? flameCore.material.emissiveIntensity : 1 };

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
