import * as Three from 'three';
import type { ShaderMode } from '../../model/settings';
import { createPondUniforms, pondVertexFunctions, pondFragmentFunctions, stillPondBend } from './pond-effects';
import type { PondBend, PondUniforms } from './pond-effects';

function findBend(object: Three.Object3D): PondBend {
  let current: Three.Object3D | null = object;
  while (current) {
    if (current.userData.pondBend) return current.userData.pondBend as PondBend;
    current = current.parent;
  }
  return stillPondBend;
}

/** Preview materials share source maps but never modify the export material or geometry. */
export function createAquaticComposition(pondUniforms: PondUniforms = createPondUniforms()) {
  const entries: { mesh: Three.Mesh; original: Three.MeshStandardMaterial; preview: Three.MeshStandardMaterial }[] = [];

  function clear(): void {
    for (const entry of entries) {
      entry.mesh.material = entry.original;
      entry.preview.dispose();
    }
    entries.length = 0;
  }

  function configure(group: Three.Group | undefined, next: ShaderMode): void {
    clear();
    if (!group) return;
    const isCartoon = next === 'cartoon';
    group.traverse(object => {
      if (!(object instanceof Three.Mesh) || !(object.material instanceof Three.MeshStandardMaterial)) return;
      const original = object.material;
      const bend = findBend(object);
      const effectsUniforms = {
        ...pondUniforms,
        uPondBend: { value: new Three.Vector4(bend.bottom, bend.top, bend.span, bend.habit) },
        uPondPhase: { value: bend.phase },
      };
      const preview = original.clone();
      if (isCartoon) {
        preview.map = null;
        preview.normalMap = null;
        preview.roughnessMap = null;
        preview.aoMap = null;
        preview.bumpMap = null;
        preview.roughness = 0.78;
        preview.metalness = 0;
        preview.envMapIntensity = 0.12;
        preview.flatShading = false;
      } else {
        preview.envMapIntensity = Math.min(original.envMapIntensity, 0.11);
      }
      preview.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, effectsUniforms);
        shader.vertexShader =
          pondVertexFunctions
          + shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\ntransformed=pondDeform(transformed);vPondWorld=(modelMatrix*vec4(transformed,1.0)).xyz;',
          );
        shader.fragmentShader =
          pondFragmentFunctions
          + shader.fragmentShader.replace(
            '#include <tonemapping_fragment>',
            'gl_FragColor.rgb+=pondCausticColor()*pondCaustic(vPondWorld)*.60;\n#include <tonemapping_fragment>',
          );
      };
      preview.customProgramCacheKey = () => (isCartoon ? 'flora-aquatic-cartoon-v1' : 'flora-aquatic-effects-v1');
      entries.push({ mesh: object, original, preview });
    });
  }

  return {
    configure,
    clear,
    setNight(_value: boolean) {},
    update(_delta: number) {},
    isAnimated() {
      return false;
    },
    draw(render: () => void) {
      try {
        for (const entry of entries) {
          entry.preview.wireframe = entry.original.wireframe;
          entry.mesh.material = entry.preview;
        }
        render();
      } finally {
        for (const entry of entries) entry.mesh.material = entry.original;
      }
    },
    dispose() {
      clear();
    },
  };
}
