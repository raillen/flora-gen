import type { ReconstructedOrthoScanAsset } from '../generators/orthoscan/ortho-mesh-asset';
import type { CapturedOrthoPhotoSet } from '../rendering/orthoscan/ortho-photo-rig';
import { serializeAssetObjectWithMaterials } from './asset-obj';
import { createZipArchive, type ZipEntry } from './zip';

async function canvasToPngUint8(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('Falha ao gerar PNG do atlas Orto-Scan.'));
        return;
      }
      blob
        .arrayBuffer()
        .then(buf => resolve(new Uint8Array(buf)))
        .catch(reject);
    }, 'image/png');
  });
}

function sanitizeBase(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.length > 0 ? cleaned : 'flora-orthoscan';
}

/**
 * Packages the reconstructed Orto-Scan 3D mesh (OBJ + MTL with PBR texture links),
 * baked multi-view projected PBR textures (Albedo, Normal, Roughness),
 * all captured orthogonal photographs, and a structured JSON manifest into a single ZIP.
 */
export async function buildOrthoScanZipBundle(
  photoSet: CapturedOrthoPhotoSet,
  asset: ReconstructedOrthoScanAsset,
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const base = sanitizeBase(`${photoSet.assetName}-${asset.config.method}`);
  const serialized = serializeAssetObjectWithMaterials(asset.group, base);

  let mtlContent = serialized.mtl;
  const entries: ZipEntry[] = [];

  if (asset.albedoCanvas && asset.normalCanvas && asset.roughnessCanvas) {
    const albedoName = `${base}-albedo.png`;
    const normalName = `${base}-normal.png`;
    const roughnessName = `${base}-roughness.png`;

    // Link baked PBR textures directly in the MTL so Blender / Maya / Unity / Godot auto-load them
    mtlContent = mtlContent.replace(
      /illum 2\n/g,
      `map_Kd ${albedoName}\nmap_Bump -bm 0.55 ${normalName}\nmap_Pr ${roughnessName}\nillum 2\n`,
    );

    const [albedoPng, normalPng, roughnessPng] = await Promise.all([
      canvasToPngUint8(asset.albedoCanvas),
      canvasToPngUint8(asset.normalCanvas),
      canvasToPngUint8(asset.roughnessCanvas),
    ]);

    entries.push(
      { name: albedoName, data: albedoPng },
      { name: normalName, data: normalPng },
      { name: roughnessName, data: roughnessPng },
    );
  }

  entries.unshift(
    { name: `${base}.obj`, data: encoder.encode(serialized.obj) },
    { name: serialized.mtlFilename, data: encoder.encode(mtlContent) },
  );

  // Include all captured orthogonal studio photographs so users can inspect or reuse them in external photogrammetry tools
  const photoPngs = await Promise.all(
    photoSet.shots.map(async shot => ({
      name: `photos/${base}-${shot.id}.png`,
      data: await canvasToPngUint8(shot.colorCanvas),
    })),
  );
  entries.push(...photoPngs);

  const manifest = {
    generator: 'Flora Gen — Orto-Scan 3D',
    assetName: photoSet.assetName,
    method: asset.config.method,
    viewSet: asset.config.viewSet,
    depthSource: asset.config.depthSource,
    photoResolution: asset.config.photoResolution,
    volumeResolution: asset.config.volumeResolution,
    atlasResolution: asset.maps ? asset.maps.width : 0,
    triangles: asset.triangles,
    dimensionsMeters: asset.dimensions.map(v => Number(v.toFixed(3))),
    views: photoSet.shots.map(shot => ({
      id: shot.id,
      label: shot.label,
      direction: shot.direction,
      file: `photos/${base}-${shot.id}.png`,
      customUpload: shot.isCustomUpload,
    })),
  };

  entries.push({
    name: `${base}-orthoscan.manifest.json`,
    data: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
  });

  return createZipArchive(entries);
}
