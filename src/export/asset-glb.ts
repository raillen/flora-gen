import type { DataTexture, Group } from 'three';
import * as Three from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { CapsuleCollider } from '../core/botany/colliders';
import { validateGlbBuffer } from './glb-validator';

export interface SerializeGlbOptions {
  readonly animations?: readonly Three.AnimationClip[];
  readonly colliders?: readonly CapsuleCollider[];
}

export function serializeGlb(group: Group, options?: SerializeGlbOptions): Promise<ArrayBuffer> {
  group.updateMatrixWorld(true);
  ensureUv2Attributes(group);
  const restoreTextures = prepareGlbTextures(group);
  const hadColliders = Object.prototype.hasOwnProperty.call(group.userData, 'floraGenColliders');
  const previousColliders = group.userData.floraGenColliders;
  if (options?.colliders && options.colliders.length > 0) {
    group.userData.floraGenColliders = options.colliders;
  }
  const exporterOptions: { binary: boolean; onlyVisible: boolean; animations?: Three.AnimationClip[] } = {
    binary: true,
    onlyVisible: true,
    ...(options?.animations && options.animations.length > 0 ? { animations: [...options.animations] } : {}),
  };
  return new Promise<ArrayBuffer>((resolve, reject) => {
    try {
      new GLTFExporter().parse(group, result => {
        if (!(result instanceof ArrayBuffer)) {
          reject(new Error('O exportador não retornou um arquivo GLB.'));
          return;
        }
        const report = validateGlbBuffer(result);
        if (!report.valid) {
          reject(new Error(`GLB inválido: ${report.errors[0] ?? 'estrutura glTF inconsistente.'}`));
          return;
        }
        resolve(result);
      }, exporterOptions);
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Falha ao exportar GLB.'));
    }
  }).finally(() => {
    restoreTextures();
    if (options?.colliders && options.colliders.length > 0) {
      if (hadColliders) {
        group.userData.floraGenColliders = previousColliders;
      } else {
        delete group.userData.floraGenColliders;
      }
    }
  });
}

function ensureUv2Attributes(group: Group): void {
  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    const geometry = object.geometry as Three.BufferGeometry | undefined;
    if (!geometry) return;
    const uv = geometry.getAttribute('uv');
    if (uv && !geometry.getAttribute('uv2')) {
      geometry.setAttribute('uv2', uv);
    }
  });
}

/** GLTFExporter r128 exige Uint8ClampedArray para rasterizar DataTexture via ImageData. */
function prepareGlbTextures(group: Group): () => void {
  const originals: { texture: DataTexture; image: DataTexture['image'] }[] = [];
  const prepared = new Set<DataTexture>();
  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (!(value instanceof Three.DataTexture) || prepared.has(value)) continue;
        const image = value.image as { data?: unknown } | undefined;
        if (!image || !(image.data instanceof Uint8Array) || image.data instanceof Uint8ClampedArray) continue;
        originals.push({ texture: value, image: value.image });
        value.image = { ...image, data: new Uint8ClampedArray(image.data) } as DataTexture['image'];
        value.needsUpdate = true;
        prepared.add(value);
      }
    }
  });
  return () => {
    for (const { texture, image } of originals) {
      texture.image = image;
      texture.needsUpdate = true;
    }
  };
}
