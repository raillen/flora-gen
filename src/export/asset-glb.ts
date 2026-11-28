import type { DataTexture, Group } from 'three';
import * as Three from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export function serializeGlb(group: Group): Promise<ArrayBuffer> {
  group.updateMatrixWorld(true);
  const restoreTextures = prepareGlbTextures(group);
  return new Promise<ArrayBuffer>((resolve, reject) => {
    try {
      new GLTFExporter().parse(group, result => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error('O exportador não retornou um arquivo GLB.'));
      }, { binary: true, onlyVisible: true });
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Falha ao exportar GLB.'));
    }
  }).finally(restoreTextures);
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
