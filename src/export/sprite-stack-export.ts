import type { SpriteStackManifest } from '../core/spritestack/sprite-stack-math';
import type { BakedSpriteStackResult } from '../rendering/spritestack/sprite-stack-baker';
import { createZipArchive, type ZipEntry } from './zip';

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('Falha ao codificar spritesheet PNG.'));
        return;
      }
      blob
        .arrayBuffer()
        .then(buffer => resolve(new Uint8Array(buffer)))
        .catch(reject);
    }, 'image/png');
  });
}

export function buildSpriteStackIntegrationReadme(manifest: SpriteStackManifest): string {
  return [
    `# Flora Gen — Sprite Stacking 2.5D Package (${manifest.assetName})`,
    '',
    `- Slices: \`${manifest.sliceCount}\` horizontal cross-sections (slice \`0\` = base/roots, slice \`${manifest.sliceCount - 1}\` = crown apex)`,
    `- Slice Resolution: \`${manifest.sliceResolution} x ${manifest.sliceResolution}\` px`,
    `- Sheet Layout: \`${manifest.sheetLayout}\` (\`${manifest.cols} x ${manifest.rows}\` → \`${manifest.sheetWidth} x ${manifest.sheetHeight}\` px)`,
    `- Recommended 2.5D Spacing: \`${manifest.recommendedSpacingPx} px\` @ \`${manifest.recommendedPitchDeg}°\` pitch`,
    `- World Dimensions (m): \`${manifest.worldDimensions.join(' x ')}\``,
    '',
    '## Included Files',
    `1. \`${manifest.assetName}-spritestack.png\` — Transparent RGBA spritesheet ready for nearest-neighbor 2.5D stacking`,
    `2. \`${manifest.assetName}-spritestack.manifest.json\` — Exact slice coordinates, UV bounds, and recommended spacing`,
    '3. `preview-spritestack.html` — Standalone zero-dependency HTML5 Canvas 2.5D turntable preview',
    '',
    '## Quick Engine Integration',
    '- **HTML5 Canvas / Phaser / PixiJS**: Loop `for (let i = 0; i < ' + manifest.sliceCount + '; i++)`, draw slice `i` at `(x, y - i * spacing)`, rotated by `angle` and scaled vertically by `sin(pitch)`.',
    '- **Godot 4 (2D)**: Instance `' + manifest.sliceCount + '` `Sprite2D` layers (or a single `_draw()` loop with `draw_texture_rect_region`), setting `texture_filter = NEAREST`, `rotation = yaw`, and `position.y = -i * spacing`.',
    '- **GameMaker (GML)**: Import as a `' + manifest.sliceCount + '`-frame sprite strip (`' + manifest.sliceResolution + 'x' + manifest.sliceResolution + '`), then in Draw: `for (var i = 0; i < image_number; i++) draw_sprite_ext(sprite_index, i, x, y - i * spacing, 1, 1, angle, c_white, 1);`.',
    '- **Unity (URP 2D)**: Slice by cell size `' + manifest.sliceResolution + ' x ' + manifest.sliceResolution + '`, set Filter Mode to `Point (no filter)`, and stack child `SpriteRenderer`s with `sortingOrder = i`.',
    '',
  ].join('\n');
}

export function buildSpriteStackStandaloneHtml(
  manifest: SpriteStackManifest,
  sheetDataUrl: string,
): string {
  const safeTitle = manifest.assetName.replace(/[<>&"]/g, '');
  const slicesJson = JSON.stringify(
    manifest.slices.map(s => [s.x, s.y, s.width, s.height]),
  );
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Flora Gen · Sprite Stacking · ${safeTitle}</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f172a;color:#e2e8f0;font-family:system-ui,sans-serif}
    main{display:flex;flex-direction:column;align-items:center;gap:12px;padding:16px}
    canvas{background:radial-gradient(circle at 50% 62%,#1e293b,#0b1120);border-radius:14px;border:1px solid #334155;cursor:grab;touch-action:none}
    .meta{font-size:13px;color:#94a3b8}
  </style>
</head>
<body>
  <main>
    <canvas id="c" width="420" height="420"></canvas>
    <div class="meta">${safeTitle} · ${manifest.sliceCount} fatias (${manifest.sliceResolution}×${manifest.sliceResolution} px) · Arraste para girar</div>
  </main>
  <script>
    const SLICES = ${slicesJson};
    const RES = ${manifest.sliceResolution};
    const PIXEL = ${manifest.pixelArtMode ? 'true' : 'false'};
    const SPACING = ${manifest.recommendedSpacingPx};
    const PITCH = (${manifest.recommendedPitchDeg} * Math.PI) / 180;
    const img = new Image();
    img.src = ${JSON.stringify(sheetDataUrl)};
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    let angle = 0.5, dragging = false, lastX = 0;
    canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!dragging) return; angle += (e.clientX - lastX) * 0.015; lastX = e.clientX; });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    function frame() {
      if (!dragging) angle += 0.012;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = !PIXEL;
      const scale = Math.min(canvas.width, canvas.height) / (RES * 1.9);
      const scaleY = Math.max(0.22, Math.sin(PITCH));
      const stepY = SPACING * scale * Math.max(0.3, Math.cos(PITCH));
      const baseX = canvas.width * 0.5;
      const baseY = canvas.height * 0.68;
      if (img.complete) {
        for (let i = 0; i < SLICES.length; i++) {
          const s = SLICES[i];
          ctx.save();
          ctx.translate(baseX, baseY - i * stepY);
          ctx.scale(scale, scale * scaleY);
          ctx.rotate(angle);
          ctx.drawImage(img, s[0], s[1], s[2], s[3], -RES * 0.5, -RES * 0.5, RES, RES);
          ctx.restore();
        }
      }
      requestAnimationFrame(frame);
    }
    frame();
  </script>
</body>
</html>
`;
}

/**
 * Packages the Sprite Stacking spritesheet PNG, JSON manifest, standalone HTML5 Canvas preview,
 * and integration guide into a single deterministic PKZIP archive.
 */
export async function buildSpriteStackZipBundle(baked: BakedSpriteStackResult): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const sheetPng = await canvasToPngBytes(baked.sheetCanvas);
  const base = baked.manifest.assetName;
  const manifestJson = `${JSON.stringify(baked.manifest, null, 2)}\n`;
  const readmeMd = buildSpriteStackIntegrationReadme(baked.manifest);
  const previewHtml = buildSpriteStackStandaloneHtml(
    baked.manifest,
    baked.sheetCanvas.toDataURL('image/png'),
  );

  const entries: ZipEntry[] = [
    { name: `${base}-spritestack.png`, data: sheetPng },
    { name: `${base}-spritestack.manifest.json`, data: encoder.encode(manifestJson) },
    { name: 'preview-spritestack.html', data: encoder.encode(previewHtml) },
    { name: 'README-SPRITESTACK.md', data: encoder.encode(readmeMd) },
  ];

  return createZipArchive(entries);
}
