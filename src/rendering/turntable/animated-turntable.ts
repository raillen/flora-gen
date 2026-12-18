import * as THREE from 'three';
import {
  computeTurntableBlendWeights,
  directionToOctahedralFullUv,
  directionToOctahedralHemiUv,
} from '../../core/impostor/octahedral-math';
import { createZipArchive, type ZipEntry } from '../../export/zip';
import type { BakedImpostorResult } from '../impostor/impostor-baker';

export interface AnimatedTurntableManifest {
  readonly schemaVersion: 1;
  readonly generator: 'flora-gen-turntable';
  readonly assetName: string;
  readonly frameCount: number;
  readonly frameResolution: number;
  readonly cols: number;
  readonly rows: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly elevationDeg: number;
  readonly fps: number;
}

export interface CapturedTurntableSheet {
  readonly sheetCanvas: HTMLCanvasElement;
  readonly frameCanvases: readonly HTMLCanvasElement[];
  readonly manifest: AnimatedTurntableManifest;
}

function flipRgbaRowsVertical(src: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOffset = (height - 1 - y) * rowBytes;
    const dstOffset = y * rowBytes;
    out.set(src.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
  }
  return out;
}

/**
 * Draws the shared interactive 2.5D studio backdrop grid on any preview canvas.
 */
function drawInteractiveStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  darkBackdrop: boolean,
): void {
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.58,
    width * 0.05,
    width * 0.5,
    height * 0.55,
    Math.max(width, height) * 0.72,
  );
  if (darkBackdrop) {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#0b1220');
  } else {
    grad.addColorStop(0, '#f4f8fb');
    grad.addColorStop(1, '#dce7f2');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = darkBackdrop ? 'rgba(148,163,184,0.12)' : 'rgba(51,65,85,0.09)';
  ctx.lineWidth = 1;
  const step = 36;
  for (let gx = step; gx < width; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = step; gy < height; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders the baked Impostor atlas live on an interactive 2.5D HTML5 Canvas viewport
 * (supports octahedral hemisphere/full-sphere and turntable-25d modes with drag-to-spin + pitch tilt).
 */
export function renderImpostorViewportPreview(
  canvas: HTMLCanvasElement,
  baked: BakedImpostorResult,
  options: {
    yawRad: number;
    pitchDeg: number;
    zoom: number;
    darkBackdrop: boolean;
  },
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  drawInteractiveStudioBackdrop(ctx, width, height, options.darkBackdrop);

  const { config, albedoCanvas } = baked;
  const cols = config.gridCols;
  const rows = config.gridRows;
  const cellW = albedoCanvas.width / cols;
  const cellH = albedoCanvas.height / rows;

  const pitchRad = (Math.max(0, Math.min(82, options.pitchDeg)) * Math.PI) / 180;
  const dir: [number, number, number] = [
    Math.cos(pitchRad) * Math.sin(options.yawRad),
    Math.sin(pitchRad),
    Math.cos(pitchRad) * Math.cos(options.yawRad),
  ];

  let samples: { col: number; row: number; weight: number }[] = [];
  if (config.mode === 'turntable-25d') {
    const [a, b] = computeTurntableBlendWeights(dir, cols, rows, config.blendFrames);
    samples = [a, b].filter(s => s.weight > 0.01);
  } else {
    const [u, v] =
      config.mode === 'octahedral-full'
        ? directionToOctahedralFullUv(dir)
        : directionToOctahedralHemiUv(dir);
    const fx = Math.max(0, Math.min(cols - 1, u * (cols - 1)));
    const fy = Math.max(0, Math.min(rows - 1, v * (rows - 1)));
    const col = Math.round(fx);
    const row = Math.round(fy);
    samples = [{ col, row, weight: 1 }];
  }

  const drawSize = Math.min(width, height) * 0.68 * Math.max(0.45, Math.min(2.4, options.zoom));
  const cx = width * 0.5;
  const cy = height * 0.52;

  // Ground contact ellipse
  ctx.save();
  ctx.translate(cx, cy + drawSize * 0.36);
  ctx.scale(1, Math.max(0.22, Math.sin(Math.max(0.25, pitchRad))));
  ctx.beginPath();
  ctx.arc(0, 0, drawSize * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = options.darkBackdrop ? 'rgba(2,6,23,0.45)' : 'rgba(15,23,42,0.16)';
  ctx.fill();
  ctx.restore();

  ctx.imageSmoothingEnabled = !config.pixelArtMode;
  for (const s of samples) {
    // WebGL atlas row 0 is at the bottom of the texture, while 2D canvas y=0 is at the top
    const canvasRow = rows - 1 - s.row;
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, s.weight));
    ctx.drawImage(
      albedoCanvas,
      s.col * cellW,
      canvasRow * cellH,
      cellW,
      cellH,
      cx - drawSize * 0.5,
      cy - drawSize * 0.5,
      drawSize,
      drawSize,
    );
    ctx.restore();
  }
}

/**
 * Captures a crisp 360° animated turntable spritesheet from any Three.js 3D Object3D
 * (used both for interactive 2.5D viewport previews and ZIP turntable sheet exports).
 */
export function capture3dTurntableSpritesheet(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  options: {
    frameCount?: number;
    frameResolution?: number;
    elevationDeg?: number;
    windSwayStrength?: number;
    assetName?: string;
  } = {},
): CapturedTurntableSheet {
  const frameCount = Math.max(8, Math.min(36, Math.round(options.frameCount ?? 24)));
  const res = Math.max(96, Math.min(512, Math.round(options.frameResolution ?? 256)));
  const elevationDeg = Math.max(5, Math.min(65, options.elevationDeg ?? 22));
  const windStrength = Math.max(0, Math.min(1, options.windSwayStrength ?? 0.22));
  const assetName = options.assetName ?? 'flora-asset';

  sourceGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(sourceGroup);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.25, Math.hypot(size.x, size.y, size.z) * 0.5);

  const captureScene = new THREE.Scene();
  const pivotRoot = new THREE.Group();
  const swayPivot = new THREE.Group();
  const cloned = sourceGroup.clone(true);
  cloned.position.set(-center.x, -box.min.y, -center.z);
  swayPivot.add(cloned);
  pivotRoot.add(swayPivot);
  captureScene.add(pivotRoot);

  const hemi = new THREE.HemisphereLight(0xf6fbff, 0x8ea08d, 1.04);
  const ambient = new THREE.AmbientLight(0xffffff, 0.36);
  const key = new THREE.DirectionalLight(0xfff7e8, 1.45);
  key.position.set(-10, 18, 14);
  const rim = new THREE.DirectionalLight(0xcbe4ff, 0.48);
  rim.position.set(12, 10, -10);
  captureScene.add(hemi, ambient, key, rim);

  const elevRad = (elevationDeg * Math.PI) / 180;
  const halfExtent = radius * 1.15;
  const targetY = size.y * 0.48;
  const camDist = radius * 5.0;
  const cam = new THREE.OrthographicCamera(-halfExtent, halfExtent, halfExtent, -halfExtent, 0.1, camDist * 4);
  cam.position.set(0, targetY + Math.sin(elevRad) * camDist, Math.cos(elevRad) * camDist);
  cam.lookAt(0, targetY, 0);
  cam.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(res, res, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  rt.texture.colorSpace = THREE.SRGBColorSpace;

  const cols = Math.ceil(Math.sqrt(frameCount));
  const rows = Math.ceil(frameCount / cols);
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = cols * res;
  sheetCanvas.height = rows * res;
  const sheetCtx = sheetCanvas.getContext('2d')!;
  sheetCtx.clearRect(0, 0, sheetCanvas.width, sheetCanvas.height);

  const frameCanvases: HTMLCanvasElement[] = [];
  const readBuffer = new Uint8Array(res * res * 4);

  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  renderer.autoClear = true;

  try {
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    for (let i = 0; i < frameCount; i++) {
      const t = i / frameCount;
      pivotRoot.rotation.set(0, t * Math.PI * 2, 0);
      if (windStrength > 0.001) {
        const phase = t * Math.PI * 4;
        swayPivot.rotation.set(Math.cos(phase) * 0.02 * windStrength, 0, Math.sin(phase) * 0.045 * windStrength);
      }
      pivotRoot.updateMatrixWorld(true);

      renderer.clear(true, true, false);
      renderer.render(captureScene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, res, res, readBuffer);

      const flipped = flipRgbaRowsVertical(readBuffer, res, res);
      const fCanvas = document.createElement('canvas');
      fCanvas.width = res;
      fCanvas.height = res;
      fCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(flipped), res, res), 0, 0);
      frameCanvases.push(fCanvas);

      const col = i % cols;
      const row = Math.floor(i / cols);
      sheetCtx.drawImage(fCanvas, col * res, row * res);
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    rt.dispose();
  }

  const manifest: AnimatedTurntableManifest = {
    schemaVersion: 1,
    generator: 'flora-gen-turntable',
    assetName,
    frameCount,
    frameResolution: res,
    cols,
    rows,
    sheetWidth: sheetCanvas.width,
    sheetHeight: sheetCanvas.height,
    elevationDeg,
    fps: 12,
  };

  return { sheetCanvas, frameCanvases, manifest };
}

/**
 * Renders a captured 360° turntable frame sequence interactively on a 2D preview viewport canvas.
 */
export function renderCapturedTurntablePreview(
  canvas: HTMLCanvasElement,
  frames: readonly HTMLCanvasElement[],
  yawRad: number,
  options: {
    zoom?: number;
    darkBackdrop?: boolean;
    pixelCrisp?: boolean;
  } = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || frames.length === 0) return;
  const width = canvas.width;
  const height = canvas.height;
  drawInteractiveStudioBackdrop(ctx, width, height, Boolean(options.darkBackdrop));

  const norm = (((yawRad / (Math.PI * 2)) % 1) + 1) % 1;
  const index = Math.floor(norm * frames.length) % frames.length;
  const frame = frames[index]!;

  const drawSize = Math.min(width, height) * 0.72 * Math.max(0.45, Math.min(2.4, options.zoom ?? 1));
  const cx = width * 0.5;
  const cy = height * 0.5;

  // Ground contact shadow anchored directly under the subject base
  ctx.save();
  ctx.translate(cx, cy + drawSize * 0.27);
  ctx.scale(1, 0.3);
  const shadowRadius = drawSize * 0.24;
  const shadowGrad = ctx.createRadialGradient(0, 0, shadowRadius * 0.1, 0, 0, shadowRadius);
  if (options.darkBackdrop) {
    shadowGrad.addColorStop(0, 'rgba(2,6,23,0.48)');
    shadowGrad.addColorStop(1, 'rgba(2,6,23,0)');
  } else {
    shadowGrad.addColorStop(0, 'rgba(15,23,42,0.22)');
    shadowGrad.addColorStop(1, 'rgba(15,23,42,0)');
  }
  ctx.beginPath();
  ctx.arc(0, 0, shadowRadius, 0, Math.PI * 2);
  ctx.fillStyle = shadowGrad;
  ctx.fill();
  ctx.restore();

  ctx.imageSmoothingEnabled = !options.pixelCrisp;
  ctx.drawImage(frame, cx - drawSize * 0.5, cy - drawSize * 0.5, drawSize, drawSize);
}

/**
 * Builds a deterministic PKZIP archive containing the 360° animated turntable PNG spritesheet,
 * JSON manifest, and a standalone interactive HTML5 viewer.
 */
export async function buildTurntableZipBundle(
  captured: CapturedTurntableSheet,
): Promise<Uint8Array> {
  const { manifest, sheetCanvas } = captured;
  const slug = manifest.assetName.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
  const encoder = new TextEncoder();
  const pngBytes = await new Promise<Uint8Array>((resolve, reject) => {
    sheetCanvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('Falha ao codificar PNG do turntable animado.'));
        return;
      }
      blob
        .arrayBuffer()
        .then(buf => resolve(new Uint8Array(buf)))
        .catch(reject);
    }, 'image/png');
  });
  const dataUrl = sheetCanvas.toDataURL('image/png');
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /><title>Flora Gen · Turntable 360° — ${manifest.assetName.replace(/</g, '&lt;')}</title>
<style>body{margin:0;background:#0f172a;color:#e2e8f0;font:14px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}canvas{border-radius:12px;background:#1e293b;cursor:grab;max-width:92vw}</style></head>
<body><canvas id="c" width="420" height="420"></canvas>
<script>
const M=${JSON.stringify(manifest)},img=new Image();img.src=${JSON.stringify(dataUrl)};
const c=document.getElementById('c'),ctx=c.getContext('2d');let f=0,drag=false,lx=0,last=0;
c.onpointerdown=e=>{drag=true;lx=e.clientX;};window.onpointerup=()=>{drag=false;};
window.onpointermove=e=>{if(!drag)return;f=(f+(e.clientX-lx)*0.08+M.frameCount*10)%M.frameCount;lx=e.clientX;};
function loop(t){if(!drag&&t-last>1000/M.fps){f=(f+1)%M.frameCount;last=t;}
ctx.fillStyle='#1e293b';ctx.fillRect(0,0,c.width,c.height);
const idx=Math.floor(f)%M.frameCount,col=idx%M.cols,row=Math.floor(idx/M.cols);
if(img.complete)ctx.drawImage(img,col*M.frameResolution,row*M.frameResolution,M.frameResolution,M.frameResolution,30,30,360,360);
requestAnimationFrame(loop);}requestAnimationFrame(loop);
</script></body></html>`;

  const entries: ZipEntry[] = [
    { name: `${slug}-turntable-360.png`, data: pngBytes },
    { name: `${slug}-turntable-manifest.json`, data: encoder.encode(JSON.stringify(manifest, null, 2)) },
    { name: 'preview-turntable-360.html', data: encoder.encode(html) },
  ];
  return createZipArchive(entries);
}

/**
 * Records a smooth 360° WebM video directly from a live WebGL or 2D Canvas using MediaRecorder.
 * Returns null gracefully if MediaRecorder or canvas.captureStream is unsupported.
 */
export async function recordCanvasTurntableWebm(
  canvas: HTMLCanvasElement,
  options: {
    durationMs?: number;
    fps?: number;
    onProgress?: (progress01: number) => void;
    onFrameStep: (progress01: number) => void;
  },
): Promise<Blob | null> {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    return null;
  }
  const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) ?? '';
  if (!mimeType) return null;

  const fps = Math.max(15, Math.min(60, options.fps ?? 30));
  const durationMs = Math.max(1200, Math.min(10000, options.durationMs ?? 4000));
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob | null>(resolve => {
    recorder.onstop = () => {
      for (const track of stream.getTracks()) track.stop();
      resolve(chunks.length > 0 ? new Blob(chunks, { type: mimeType }) : null);
    };
    recorder.onerror = () => {
      for (const track of stream.getTracks()) track.stop();
      resolve(null);
    };

    recorder.start(100);
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      options.onFrameStep(p);
      options.onProgress?.(p);
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, 80);
      }
    };
    requestAnimationFrame(tick);
  });
}
