import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { run } from './core.js';
import { sands } from './pieces.js';
import { GRIT } from './shaders.js';

// The clouds of sand that captured pieces turn into. They wait unseen until they are needed.
function Cloud({ c }) {
  const points = useRef(null), seen = useRef(0), [geometry, material] = useMemo(() => { const g = new THREE.BufferGeometry(), v = value => ({ value }); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(c.rnd, 4));
    return [g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: v(0), tall: v(1), wind: v(c.wind), col: v(c.color), lit: v(1), px: v(1) }, vertexShader: GRIT.vertex, fragmentShader: GRIT.fragment })]; }, [c]);
  useFrame(() => { const p = points.current, u = material.uniforms; p.visible = c.live; if (!c.live) return; if (seen.current !== c.version) { seen.current = c.version; geometry.attributes.position.needsUpdate = geometry.attributes.rnd.needsUpdate = true; p.matrix.copy(c.matrix); p.matrixWorldNeedsUpdate = true; u.tall.value = c.tall; u.lit.value = c.lit; } u.t.value = c.t; u.px.value = run.px; }, 5);
  return <points ref={points} geometry={geometry} material={material} matrixAutoUpdate={false} frustumCulled={false} visible={false} layers-mask={2} />;
}
export default function Dust() { return sands.map((c, i) => <Cloud key={i} c={c} />); }
