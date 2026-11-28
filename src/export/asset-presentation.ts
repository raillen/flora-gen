import type { Group } from 'three';
import { presentationScript } from 'virtual:flora-presentation';
import viewerStyles from './presentation.css?raw';
import { serializeGlb } from './asset-glb';
import { encodeArrayBufferBase64, serializePresentationDocument } from './presentation-document';

export interface AssetPresentationOptions {
  title: string;
  triangles: number;
  meshes: number;
}

export async function serializeAssetPresentation(group: Group, options: AssetPresentationOptions): Promise<string> {
  const glb = await serializeGlb(group);
  return serializePresentationDocument({
    title: options.title,
    glb: encodeArrayBufferBase64(glb),
    triangles: options.triangles,
    meshes: options.meshes,
  }, presentationScript, viewerStyles);
}
