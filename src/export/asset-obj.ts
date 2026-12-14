import * as THREE from 'three';
import type { Group } from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import type { AquaticRecipe } from '../model/assets/aquatic';
import type { NaturePropRecipe } from '../model/assets/nature-prop';
import type { ShrubRecipe } from '../model/assets/shrub';
import type { TreeRecipe } from '../model/assets/tree';
import { serializeAssetManifest, type FloraAssetManifest } from './asset-manifest';
import { createZipArchive, type ZipEntry } from './zip';

export interface SerializedObjWithMaterials {
  readonly obj: string;
  readonly mtl: string;
  readonly mtlFilename: string;
  readonly materialNames: readonly string[];
}

export interface ObjMtlBundleOptions {
  readonly manifest?: FloraAssetManifest;
  readonly extraEntries?: readonly ZipEntry[];
}

function sanitizeMtlName(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

function formatFloat(value: number): string {
  if (!Number.isFinite(value)) return '0.0000';
  return value.toFixed(4);
}

function extractColorChannels(material: THREE.Material): readonly [number, number, number] {
  const candidate = material as THREE.Material & { color?: THREE.Color };
  if (candidate.color && typeof candidate.color.r === 'number') {
    return [candidate.color.r, candidate.color.g, candidate.color.b];
  }
  return [0.75, 0.75, 0.75];
}

function extractRoughness(material: THREE.Material): number {
  const candidate = material as THREE.Material & { roughness?: number };
  if (typeof candidate.roughness === 'number' && Number.isFinite(candidate.roughness)) {
    return Math.min(1, Math.max(0.04, candidate.roughness));
  }
  return 0.78;
}

function extractMetalness(material: THREE.Material): number {
  const candidate = material as THREE.Material & { metalness?: number };
  if (typeof candidate.metalness === 'number' && Number.isFinite(candidate.metalness)) {
    return Math.min(1, Math.max(0, candidate.metalness));
  }
  return 0;
}

export function serializeAssetObject(group: Group): string {
  group.updateMatrixWorld(true);
  return new OBJExporter().parse(group);
}

/**
 * Serializes a Three.js Group into paired Wavefront OBJ + MTL files (FG-067).
 * Injects `mtllib` and per-object `usemtl` directives while preserving deterministic output.
 */
export function serializeAssetObjectWithMaterials(
  group: Group,
  baseName: string,
): SerializedObjWithMaterials {
  group.updateMatrixWorld(true);
  const safeBase = sanitizeMtlName(baseName, 'flora-gen-asset');
  const mtlFilename = `${safeBase}.mtl`;

  const meshMaterialByObjectName = new Map<string, string>();
  const uniqueMaterials = new Map<string, THREE.Material>();
  let meshIndex = 0;

  group.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const rawMat = Array.isArray(node.material) ? node.material[0] : node.material;
    const matName = sanitizeMtlName(
      rawMat?.name || node.name || `material_${meshIndex}`,
      `material_${meshIndex}`,
    );
    const objectKey = node.name || `mesh_${meshIndex}`;
    meshMaterialByObjectName.set(objectKey, matName);
    if (rawMat && !uniqueMaterials.has(matName)) {
      uniqueMaterials.set(matName, rawMat);
    }
    meshIndex += 1;
  });

  const rawObj = new OBJExporter().parse(group);
  const rawLines = rawObj.split('\n');
  const outputLines: string[] = [
    '# Flora Gen Wavefront OBJ',
    `mtllib ${mtlFilename}`,
  ];

  const orderedMaterials = Array.from(uniqueMaterials.keys());
  let fallbackCursor = 0;
  let injectedAnyUsemtl = false;

  for (const line of rawLines) {
    outputLines.push(line);
    if (line.startsWith('o ') || line.startsWith('g ')) {
      const objectName = line.slice(2).trim();
      const matched =
        meshMaterialByObjectName.get(objectName)
        ?? orderedMaterials[Math.min(fallbackCursor, Math.max(0, orderedMaterials.length - 1))];
      fallbackCursor += 1;
      if (matched) {
        outputLines.push(`usemtl ${matched}`);
        injectedAnyUsemtl = true;
      }
    }
  }

  if (!injectedAnyUsemtl && orderedMaterials.length > 0) {
    outputLines.splice(2, 0, `usemtl ${orderedMaterials[0]!}`);
  }

  const mtlLines: string[] = [
    '# Flora Gen Wavefront Material Library (OBJ+MTL PBR)',
    '',
  ];

  for (const [matName, material] of uniqueMaterials.entries()) {
    const [r, g, b] = extractColorChannels(material);
    const roughness = extractRoughness(material);
    const metalness = extractMetalness(material);
    const shininess = Math.max(4, Math.min(256, (1 - roughness) * (1 - roughness) * 200));
    const opacity =
      typeof material.opacity === 'number' && Number.isFinite(material.opacity)
        ? Math.min(1, Math.max(0, material.opacity))
        : 1;

    mtlLines.push(`newmtl ${matName}`);
    mtlLines.push(`Ka ${formatFloat(r * 0.25)} ${formatFloat(g * 0.25)} ${formatFloat(b * 0.25)}`);
    mtlLines.push(`Kd ${formatFloat(r)} ${formatFloat(g)} ${formatFloat(b)}`);
    mtlLines.push(`Ks ${formatFloat(0.18 * (1 - roughness))} ${formatFloat(0.18 * (1 - roughness))} ${formatFloat(0.18 * (1 - roughness))}`);
    mtlLines.push(`Ns ${formatFloat(shininess)}`);
    mtlLines.push(`d ${formatFloat(opacity)}`);
    mtlLines.push(`Pr ${formatFloat(roughness)}`);
    mtlLines.push(`Pm ${formatFloat(metalness)}`);
    mtlLines.push('illum 2');
    mtlLines.push('');
  }

  return {
    obj: `${outputLines.join('\n')}\n`,
    mtl: `${mtlLines.join('\n')}`,
    mtlFilename,
    materialNames: orderedMaterials,
  };
}

/**
 * Packages OBJ + MTL + optional FloraAssetManifest + extra texture entries into a single
 * deterministic ZIP archive (FG-067 + FG-068).
 */
export function buildObjMtlBundleZip(
  group: Group,
  baseName: string,
  options: ObjMtlBundleOptions = {},
): Uint8Array {
  const safeBase = sanitizeMtlName(baseName, 'flora-gen-asset');
  const encoder = new TextEncoder();
  const serialized = serializeAssetObjectWithMaterials(group, safeBase);

  const entries: ZipEntry[] = [
    { name: `${safeBase}.obj`, data: encoder.encode(serialized.obj) },
    { name: serialized.mtlFilename, data: encoder.encode(serialized.mtl) },
  ];

  if (options.manifest) {
    entries.push({
      name: `${safeBase}.manifest.json`,
      data: encoder.encode(serializeAssetManifest(options.manifest)),
    });
  }

  if (options.extraEntries) {
    entries.push(...options.extraEntries);
  }

  return createZipArchive(entries);
}

export function serializeAssetRecipe(recipe: TreeRecipe | ShrubRecipe | AquaticRecipe | NaturePropRecipe): string {
  return `${JSON.stringify(recipe, null, 2)}\n`;
}

export function serializeTreeRecipe(recipe: TreeRecipe): string {
  return serializeAssetRecipe(recipe);
}
