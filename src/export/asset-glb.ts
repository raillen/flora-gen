import type { DataTexture, Group } from 'three';
import * as Three from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { CapsuleCollider } from '../core/botany/colliders';
import { validateGlbBuffer } from './glb-validator';
import { optimizeGlbBuffer } from './gltf-pipeline';
import type { GlbOptimizationOptions } from './gltf-pipeline';

export interface SerializeGlbOptions {
  readonly animations?: readonly Three.AnimationClip[];
  readonly colliders?: readonly CapsuleCollider[];
  /** Optional glTF-Transform post-processing pipeline (`dedup`, `prune`, `weld`, `quantize`, `meshopt`). */
  readonly optimization?: GlbOptimizationOptions;
}

/** Minimal FileReader polyfill for Three.js r187 GLTFExporter in headless Node.js. */
class HeadlessFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;
  onerror: ((error: unknown) => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    void blob
      .arrayBuffer()
      .then(result => {
        this.result = result;
        this.onloadend?.();
      })
      .catch(error => {
        this.onerror?.(error);
      });
  }

  readAsDataURL(blob: Blob): void {
    void blob
      .arrayBuffer()
      .then(buffer => {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]!);
        }
        const mime = blob.type || 'application/octet-stream';
        this.result = `data:${mime};base64,${btoa(binary)}`;
        this.onloadend?.();
      })
      .catch(error => {
        this.onerror?.(error);
      });
  }
}

function ensureGlobalFileReader(): () => void {
  if (typeof globalThis.FileReader === 'function') {
    return () => {};
  }
  const previous = (globalThis as Record<string, unknown>).FileReader;
  const hadProp = Object.prototype.hasOwnProperty.call(globalThis, 'FileReader');
  Object.defineProperty(globalThis, 'FileReader', {
    configurable: true,
    writable: true,
    value: HeadlessFileReader,
  });
  return () => {
    if (hadProp) {
      Object.defineProperty(globalThis, 'FileReader', {
        configurable: true,
        writable: true,
        value: previous,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'FileReader');
    }
  };
}

export function serializeGlb(group: Group, options?: SerializeGlbOptions): Promise<ArrayBuffer> {
  group.updateMatrixWorld(true);
  ensureUv2Attributes(group);
  const restoreTextures = prepareGlbTextures(group);
  const restoreFileReader = ensureGlobalFileReader();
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
      new GLTFExporter().parse(
        group,
        result => {
          if (!(result instanceof ArrayBuffer)) {
            reject(new Error('O exportador não retornou um arquivo GLB.'));
            return;
          }
          const report = validateGlbBuffer(result);
          if (!report.valid) {
            reject(new Error(`GLB inválido: ${report.errors[0] ?? 'estrutura glTF inconsistente.'}`));
            return;
          }
          if (options?.optimization) {
            void optimizeGlbBuffer(result, options.optimization)
              .then(opt => resolve(opt.buffer))
              .catch(err =>
                reject(err instanceof Error ? err : new Error('Falha ao otimizar GLB via glTF-Transform.')),
              );
            return;
          }
          resolve(result);
        },
        error => {
          reject(error instanceof Error ? error : new Error('Falha ao exportar GLB.'));
        },
        exporterOptions,
      );
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Falha ao exportar GLB.'));
    }
  }).finally(() => {
    restoreFileReader();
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
    if (uv && !geometry.getAttribute('uv1')) {
      geometry.setAttribute('uv1', uv);
    }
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
