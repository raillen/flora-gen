import type { GameSpriteManifest } from '../core/sprites/game-sprite-math';
import type { BakedGameSpriteResult } from '../rendering/sprites/game-sprite-baker';
import { createZipArchive, type ZipEntry } from './zip';

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('Falha ao serializar PNG do spritesheet de game.'));
        return;
      }
      blob
        .arrayBuffer()
        .then(buf => resolve(new Uint8Array(buf)))
        .catch(reject);
    }, 'image/png');
  });
}

export function buildGameSpriteIntegrationReadme(manifest: GameSpriteManifest): string {
  return [
    `# Flora Gen · Game Sprite Pack — ${manifest.assetName}`,
    '',
    `- **Estilo de Projeção**: ${manifest.styleLabel} (\`${manifest.styleId}\`)`,
    `- **Câmera**: pitch ${manifest.pitchDeg}°, yaw base ${manifest.baseYawDeg}° (${manifest.projection}, tile ${manifest.tileRatio})`,
    `- **Grade**: ${manifest.animFrames} quadros de vento × ${manifest.directions} direções (${manifest.frameResolution}×${manifest.frameResolution} px cada)`,
    `- **Spritesheet**: ${manifest.sheetWidth}×${manifest.sheetHeight} px (padding ${manifest.paddingPx} px)`,
    `- **Pivô Y-Sort**: [${manifest.pivot[0]}, ${manifest.pivot[1]}]`,
    `- **Normal Map 2D**: ${manifest.includeNormalMap ? 'Incluído (*-normal.png)' : 'Desativado'}`,
    '',
    '## Godot 4 (AnimatedSprite2D + CanvasTexture)',
    '1. Importe `*-spritesheet.png` (e `*-normal.png`, se incluído) com **Filter = Nearest** para Pixel Art.',
    '2. Crie um `AnimatedSprite2D` → `SpriteFrames` → **Add Frames from Sprite Sheet** com:',
    `   - Horizontal: \`${manifest.animFrames}\` | Vertical: \`${manifest.directions}\``,
    `3. Ajuste \`offset.y\` para alinhar o pivô em \`${manifest.pivot[1]}\` para Y-Sort automático.`,
    '',
    '## Unity (URP 2D / Sprite Editor)',
    '1. Defina **Texture Type = Sprite (2D and UI)**, **Sprite Mode = Multiple**.',
    `2. No Sprite Editor → **Slice → Grid By Cell Size** (${manifest.frameResolution}×${manifest.frameResolution}, padding ${manifest.paddingPx}) e Pivot Custom \`(${manifest.pivot[0]}, ${(1 - manifest.pivot[1]).toFixed(2)})\`.`,
    '3. Se usar iluminação 2D, associe `*-normal.png` como Secondary Texture (`_NormalMap`).',
    '',
    '## RPG Maker / Phaser 3 / GameMaker / Tiled',
    `- Carregue o spritesheet usando \`frameWidth: ${manifest.frameResolution}\`, \`frameHeight: ${manifest.frameResolution}\` e consulte \`*-manifest.json\` para coordenadas exatas de cada direção e quadro de animação.`,
    '',
  ].join('\n');
}

export function buildGameSpriteStandaloneHtml(
  manifest: GameSpriteManifest,
  sheetDataUrl: string,
): string {
  const safeName = manifest.assetName.replace(/</g, '&lt;');
  const manifestJson = JSON.stringify(manifest);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Flora Gen · Game Sprites — ${safeName}</title>
<style>
  body{margin:0;background:#0f172a;color:#e2e8f0;font:14px/1.45 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}
  .card{background:#1e293b;border:1px solid #334155;border-radius:14px;padding:18px;max-width:560px;width:92vw;box-shadow:0 18px 40px rgba(0,0,0,.35)}
  canvas{display:block;width:100%;height:auto;border-radius:10px;background:#0b1318;image-rendering:pixelated}
  .row{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:12px;flex-wrap:wrap}
  button{background:#0f766e;color:#fff;border:0;border-radius:8px;padding:7px 12px;cursor:pointer;font-weight:600}
  small{color:#94a3b8}
</style>
</head>
<body>
<div class="card">
  <h3 style="margin:0 0 6px">${safeName} · ${manifest.styleLabel}</h3>
  <small>${manifest.directions} direções × ${manifest.animFrames} quadros (${manifest.frameResolution}px)</small>
  <canvas id="c" width="480" height="340"></canvas>
  <div class="row">
    <div>
      <button id="dir">Direção ▶</button>
      <button id="play">Pausar Vento</button>
    </div>
    <small id="meta"></small>
  </div>
</div>
<script>
const M=${manifestJson};
const img=new Image();img.src=${JSON.stringify(sheetDataUrl)};
const c=document.getElementById('c'),ctx=c.getContext('2d'),meta=document.getElementById('meta');
let dir=0,frm=0,playing=true,last=0;
document.getElementById('dir').onclick=()=>{dir=(dir+1)%M.directions;};
document.getElementById('play').onclick=(e)=>{playing=!playing;e.target.textContent=playing?'Pausar Vento':'Tocar Vento';};
function draw(ts){
  if(playing&&M.animFrames>1&&ts-last>150){frm=(frm+1)%M.animFrames;last=ts;}
  ctx.fillStyle='#0b1318';ctx.fillRect(0,0,c.width,c.height);
  const f=M.frames.find(x=>x.directionIndex===dir&&x.frameIndex===frm)||M.frames[0];
  if(img.complete&&f){
    ctx.imageSmoothingEnabled=!M.pixelArtMode;
    const s=240;
    ctx.drawImage(img,f.x,f.y,f.width,f.height,(c.width-s)/2,(c.height-s)/2,s,s);
    meta.textContent='Dir: '+f.directionLabel+' ('+Math.round(f.yawDeg)+'°) · Quadro '+(frm+1)+'/'+M.animFrames;
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
</script>
</body>
</html>`;
}

export async function buildGameSpriteZipBundle(
  baked: BakedGameSpriteResult,
): Promise<Uint8Array> {
  const { manifest } = baked;
  const slug = manifest.assetName.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
  const encoder = new TextEncoder();
  const albedoBytes = await canvasToPngBytes(baked.albedoCanvas);
  const sheetDataUrl = baked.albedoCanvas.toDataURL('image/png');

  const entries: ZipEntry[] = [
    { name: `${slug}-${manifest.styleId}-spritesheet.png`, data: albedoBytes },
    {
      name: `${slug}-${manifest.styleId}-manifest.json`,
      data: encoder.encode(JSON.stringify(manifest, null, 2)),
    },
    {
      name: 'preview-game-sprites.html',
      data: encoder.encode(buildGameSpriteStandaloneHtml(manifest, sheetDataUrl)),
    },
    {
      name: 'README-GAME-SPRITES.md',
      data: encoder.encode(buildGameSpriteIntegrationReadme(manifest)),
    },
  ];

  if (baked.normalCanvas) {
    const normalBytes = await canvasToPngBytes(baked.normalCanvas);
    entries.push({
      name: `${slug}-${manifest.styleId}-normal.png`,
      data: normalBytes,
    });
  }

  return createZipArchive(entries);
}
