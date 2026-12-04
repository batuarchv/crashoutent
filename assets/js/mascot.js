// Shared by the hero and the skate game: the clay material and the mascot model.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const MODEL = 'assets/models/crashout_mascot.glb?v=10';   // Draco-compressed
const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';

// Matte clay surface: uneven tone, soft thumb-pressed lumps and fine grit in the normal, no shine.
// (Blender's micro-bump does not travel in glTF, so it is done here in the shader.)
export function addClay(material, { tone = 0.03, lumps = 0.003, grit = 0.0005, scale = 1 } = {}) {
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

// The bomb head in its ushanka (or the whole standing figure), every part re-skinned as matte clay.
export const RIDER = 'assets/models/crashout_rider.glb?v=1';    // the standing figure (tools/mascot/build_rider.py)

// studio: the hero's finish. Still unglazed clay, fully matte with no shine, but with a dry, dusty
// sheen at the grazing edges (how raw clay catches a rim light) and a bit more grain, so the studio
// light can model the form instead of everything reading as flat colour. The game keeps plain clay.
const DUST = { roughness: 1, clearcoat: 0, specularIntensity: 0.05, sheen: 0.35, sheenRoughness: 0.85 };
const STUDIO = {
  ink:       { ...DUST, sheen: 0.5, sheenColor: '#8a8380' },
  lid:       { ...DUST, sheen: 0.5, sheenColor: '#8a8380' },
  felt:      { ...DUST, sheenColor: '#8fa2e6' },
  cuff:      { ...DUST, sheenColor: '#f0a585' },
  eye:       { ...DUST, sheenColor: '#ffffff' },
  teeth:     { ...DUST, sheenColor: '#ffffff' },
  pupil:     { ...DUST, sheenColor: '#555050' },
  rope:      { ...DUST, sheenColor: '#ffffff' },
  rope_dark: { ...DUST, sheenColor: '#555050' },
};

export async function loadMascot(url = MODEL, { studio = false } = {}) {
  const gltf = await new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(DRACO)).loadAsync(url);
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
    if (studio && STUDIO[name]) {
      const { sheenColor, ...rest } = STUDIO[name];
      c.setValues(rest);
      if (sheenColor) c.sheenColor = new THREE.Color(sheenColor);
    }
    const opts = name === 'rope' || name === 'rope_dark' ? { tone: 0.06, scale: 2.5 } : name === 'ink' ? { tone: 0.05 } : {};
    // studio: a touch more grit and thumb-pressed lumps, so the matte surface reads as handmade
    addClay(c, studio ? { ...opts, lumps: 0.0045, grit: 0.0009 } : opts);
    return c;
  })());
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (o.name.startsWith('flame_core')) flameCore = o;
    else if (o.name.startsWith('flame')) flame = o;
    if (COLORS[m.name]) o.material = clayMat(m.name);
    if (m.name === 'flame') {
      const f = new THREE.MeshPhysicalMaterial({ name: 'flame', color: '#d4542c', emissive: studio ? '#d8360c' : '#c43a10',
        emissiveIntensity: studio ? 0.28 : 0.18, roughness: 1.0, specularIntensity: 0.08 });
      addClay(f, { tone: 0.03 });
      o.material = f;
    }
  });

  return { model, flame, flameCore };
}
