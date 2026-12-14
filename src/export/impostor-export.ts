import type { ImpostorAtlasManifest } from '../core/impostor/octahedral-math';
import type { BakedImpostorResult } from '../rendering/impostor/impostor-baker';
import { createZipArchive, type ZipEntry } from './zip';

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('Falha ao codificar atlas PNG.'));
        return;
      }
      blob
        .arrayBuffer()
        .then(buffer => resolve(new Uint8Array(buffer)))
        .catch(reject);
    }, 'image/png');
  });
}

export function buildImpostorIntegrationReadme(manifest: ImpostorAtlasManifest): string {
  const isTurntable = manifest.mode === 'turntable-25d';
  return [
    `# Flora Gen — Impostor Atlas Package (${manifest.assetName})`,
    '',
    `- Mode: \`${manifest.mode}\``,
    `- Grid: \`${manifest.gridCols} x ${manifest.gridRows}\` (${manifest.frameCount} frames @ ${manifest.frameResolution}px each)`,
    `- Atlas Size: \`${manifest.atlasWidth} x ${manifest.atlasHeight}\` px`,
    `- World Bounds (m): \`${manifest.worldDimensions.join(' x ')}\` | Bounding Sphere Radius: \`${manifest.boundingSphereRadius} m\``,
    `- Pivot: Bottom-center grounded (\`[0.5, 0.0]\`, centerY = \`${manifest.worldCenterY} m\`)`,
    '',
    '## Included Files',
    `1. \`${manifest.channels.albedo}\` — RGBA Albedo + Alpha spritesheet (alpha-bled, mipmap-safe)`,
    `2. \`${manifest.channels.normal}\` — World-space Normal spritesheet (RGB = N * 0.5 + 0.5) for dynamic sun/rim relighting`,
    `3. \`${manifest.channels.depth}\` — Linear normalized Depth spritesheet (0 = back, 1 = front) for parallax & Z-offset`,
    `4. \`${manifest.assetName}-impostor.manifest.json\` — Engine-ready UV frame table, directions, bounds, and pivot metadata`,
    '',
    '## Quick Engine Integration',
    isTurntable
      ? [
          '- **Godot 4 (2.5D / HD-2D)**: Add a `Sprite3D`, assign `albedo` as Texture, set `hframes = ' + manifest.gridCols + '`, `vframes = ' + manifest.gridRows + '`, `billboard = Y-Billboard`, and select `frame` from camera azimuth.',
          '- **Unity (URP / 2.5D)**: Slice the texture as Grid By Cell Count (`' + manifest.gridCols + ' x ' + manifest.gridRows + '`), assign the Normal Map as Secondary Texture `_NormalMap` for 2D/2.5D dynamic lights.',
          '- **Three.js / WebGL**: Select `frameIndex = Math.round(((Math.atan2(dir.x, dir.z) / (2*PI)) % 1 + 1) % 1 * ' + manifest.frameCount + ') % ' + manifest.frameCount + '`.',
        ].join('\n')
      : [
          '- **Three.js / Unreal / Unity / Godot (LOD3 Octahedral Impostor)**:',
          '  1. Convert view direction `dir` (object space) into octahedral UV `[0..1]^2`.',
          '  2. Sample the 3 nearest cells using barycentric weights from `impostor-manifest.json` (or shader math).',
          '  3. Decode world normal `N = normalAtlas.rgb * 2.0 - 1.0` for real-time sun + hemisphere relighting.',
        ].join('\n'),
    '',
  ].join('\n');
}

/**
 * Packages the 3-channel impostor atlases (Albedo, Normal, Depth), JSON manifest, and integration guide
 * into a single deterministic PKZIP archive ready for Godot, Unity, Unreal, Phaser, or Three.js.
 */
export async function buildImpostorZipBundle(baked: BakedImpostorResult): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const [albedoPng, normalPng, depthPng] = await Promise.all([
    canvasToPngBytes(baked.albedoCanvas),
    canvasToPngBytes(baked.normalCanvas),
    canvasToPngBytes(baked.depthCanvas),
  ]);

  const base = baked.manifest.assetName;
  const manifestJson = `${JSON.stringify(baked.manifest, null, 2)}\n`;
  const readmeMd = buildImpostorIntegrationReadme(baked.manifest);

  const entries: ZipEntry[] = [
    { name: baked.manifest.channels.albedo, data: albedoPng },
    { name: baked.manifest.channels.normal, data: normalPng },
    { name: baked.manifest.channels.depth, data: depthPng },
    { name: `${base}-impostor.manifest.json`, data: encoder.encode(manifestJson) },
    { name: 'README-ENGINE-INTEGRATION.md', data: encoder.encode(readmeMd) },
  ];

  return createZipArchive(entries);
}
