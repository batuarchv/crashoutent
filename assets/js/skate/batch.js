// Fewer draw calls: the park, the yard, the metro and the shop are built from hundreds of small
// meshes that never move. Bake each one into world space and merge those that share a material
// (and render order), so the GPU gets a few dozen draws instead of several hundred.
// Anything hidden at build time (the train) or marked userData.dynamic stays as it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function batchStatic(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const skip = (o) => { for (let a = o; a; a = a.parent) { if (!a.visible || a.userData.dynamic) return true; } return false; };
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.morphTargetInfluences || skip(o)) return;
    const g = o.geometry;
    const sig = Object.keys(g.attributes).sort().join(',') + (g.index ? ':i' : ':n');
    const key = o.material.uuid + '|' + o.renderOrder + '|' + sig + '|' + o.frustumCulled;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  let before = 0, after = 0;
  for (const list of groups.values()) {
    before += list.length;
    if (list.length < 2) { after += list.length; continue; }
    const geos = list.map((o) => {
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) { after += list.length; continue; }
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, list[0].material);
    m.renderOrder = list[0].renderOrder; m.frustumCulled = list[0].frustumCulled;
    m.matrixAutoUpdate = false;
    root.add(m);
    for (const o of list) o.removeFromParent();
    after++;
  }
  return { before, after };
}
