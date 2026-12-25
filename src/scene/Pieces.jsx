import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DYE, U, keep } from './core.js';
import { KEYS, shapeOf, WINDOWS } from './shapes.js';
import { pieceCoat } from './shaders.js';
import { leaving, pieces, shown, stepPieces, trophies } from './pieces.js';

const ROOM = 34;                                                              // more than ever stand anywhere at once
export const finish = [new THREE.Vector2(.5, 0), new THREE.Vector2(.3, 0)];   // roughness and metalness of White's and Black's pieces

// All pieces of one shape, of both sides, on the board and beside it, in one go.
function Set({ shape, refs }) {
  const [geometry, look] = useMemo(() => { const g = shapeOf(shape).clone(), a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aLook', a); return [g, a]; }, [shape]);
  const material = useMemo(() => { const t = Math.abs(shape), m = new THREE.MeshStandardMaterial(); m.onBeforeCompile = pieceCoat({ noiseMap: U.noiseMap, uNight: U.night, uCoat: { value: DYE.coat }, uLamp: { value: DYE.lamp }, uTrim: { value: DYE.trim }, uFinish: { value: finish }, uWin: { value: new THREE.Vector4(...WINDOWS[t]) }, uSlit: { value: t === 3 ? 1 : 0 } }); m.customProgramCacheKey = () => 'piece'; return m; }, [shape]);
  return <instancedMesh ref={mesh => { if (mesh) { mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); refs[shape] = { mesh, look }; shown.changed = true; } else delete refs[shape]; }} args={[geometry, material, ROOM]} castShadow receiveShadow frustumCulled={false} />;
}
export default function Pieces() {
  const refs = useMemo(() => ({}), []);
  useFrame(() => {
    if (stepPieces()) keep(); if (!shown.changed) return; shown.changed = false; const n = {}; for (const k of KEYS) n[k] = 0;
    const put = q => { const r = refs[q.key]; if (q.hidden || !r || n[q.key] >= ROOM) return; const i = n[q.key]++; q.body.updateMatrix(); q.body.matrix.toArray(r.mesh.instanceMatrix.array, i * 16); r.look.array[i * 3] = q.aim; r.look.array[i * 3 + 1] = q.pick; r.look.array[i * 3 + 2] = q.side; };
    pieces.forEach(put); leaving.forEach(put); trophies.forEach(put);
    for (const k of KEYS) { const r = refs[k]; if (!r) continue; r.mesh.count = n[k]; r.mesh.visible = n[k] > 0; r.mesh.instanceMatrix.needsUpdate = r.look.needsUpdate = true; }
  }, 4);
  return KEYS.map(k => <Set key={k} shape={k} refs={refs} />);
}
