import { clamp } from '../../core/geometry/vector';
import { samplePeriodicNoise } from '../../core/noise';
import { createAssetRandom } from '../../model/assets/seed';
import type { TreeParameters } from '../../model/assets/tree';
import { createFoliageAtlas } from './botanical-textures';

function createSurface(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  return { canvas, ctx };
}

export interface BarkMapsV4 {
  albedo: HTMLCanvasElement;
  normal: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
}

/** Three correlated, tileable maps. No lighting is baked into the albedo. */
export function createBarkMapsV4(parameters: TreeParameters): BarkMapsV4 {
  const size = 1024;
  const base = parameters.ornamental
    ? [107, 100, 84]
    : parameters.species === 'birch'
      ? [196, 190, 169]
      : parameters.species === 'willow'
        ? [108, 87, 62]
        : parameters.species === 'maple'
          ? [120, 106, 91]
          : [114, 83, 59];
  const isBirch = !parameters.ornamental && parameters.species === 'birch';
  const relief = parameters.barkRelief ?? 0.8;
  const moss = parameters.moss ?? 0.15;
  const rng = createAssetRandom(`polycraft-bark-v4/${parameters.ornamental ? 'ipe' : parameters.species}`);
  const seed = Math.floor(rng() * 1e6);

  const albedo = createSurface(size);
  const normal = createSurface(size);
  const roughness = createSurface(size);
  const albedoData = albedo.ctx.createImageData(size, size);
  const normalData = normal.ctx.createImageData(size, size);
  const roughnessData = roughness.ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const cellIndex = y * size + x;
      const warp = (samplePeriodicNoise(u, v, 5, 8, seed) - 0.5) * 0.10 + (samplePeriodicNoise(u, v, 15, 19, seed + 2) - 0.5) * 0.025;
      const broad = samplePeriodicNoise(u + warp, v, 21, 5, seed + 11);
      const grain = samplePeriodicNoise(u + warp, v, 67, 21, seed + 37);
      const fine = samplePeriodicNoise(u, v, 180, 145, seed + 53);
      const plate = 1 - Math.pow(1 - clamp(Math.abs(broad - 0.47) * 7), 4);
      const crossCrack = Math.pow(Math.max(0, 1 - Math.abs(samplePeriodicNoise(u + warp, v, 27, 31, seed + 81) - 0.5) * 13), 6);
      const fleck = samplePeriodicNoise(u, v, 9, 15, seed + 71);
      const lenticel = isBirch ? Math.pow(Math.max(0, (samplePeriodicNoise(u, v, 32, 180, seed + 93) - 0.72) / 0.28), 0.7) : 0;

      const depth = isBirch ? 0.16 * grain + 0.035 * fine - 0.08 * lenticel : 0.54 * plate + 0.22 * grain + 0.065 * fine - crossCrack * 0.15;
      height[cellIndex] = depth * relief;

      const dark = (isBirch ? lenticel * 106 : (1 - plate) * 42 + crossCrack * 17) * relief;
      const tint = (fleck - 0.5) * 29 + (grain - 0.5) * 17 + (fine - 0.5) * 12 - dark;
      const mossMask = clamp((samplePeriodicNoise(u, v, 8, 7, seed + 101) * 0.65 + samplePeriodicNoise(u, v, 29, 23, seed + 111) * 0.35 - (1 - moss * 0.88)) * 4) * moss;
      const mossRgb = [58, 82, 43];

      for (let channel = 0; channel < 3; channel++) {
        albedoData.data[cellIndex * 4 + channel] = clamp((base[channel]! + tint) * (1 - mossMask) + mossRgb[channel]! * mossMask, 0, 255);
      }
      albedoData.data[cellIndex * 4 + 3] = 255;

      const rough = clamp(0.66 + (1 - plate) * 0.22 + fleck * 0.09 + mossMask * 0.09) * 255;
      roughnessData.data[cellIndex * 4] = roughnessData.data[cellIndex * 4 + 1] = roughnessData.data[cellIndex * 4 + 2] = rough;
      roughnessData.data[cellIndex * 4 + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellIndex = y * size + x;
      const dx = (height[y * size + ((x + 1) % size)]! - height[y * size + ((x + size - 1) % size)]!) * 10;
      const dy = (height[((y + 1) % size) * size + x]! - height[((y + size - 1) % size) * size + x]!) * 10;
      const length = Math.hypot(dx, dy, 1);
      normalData.data[cellIndex * 4] = 127.5 * (1 - dx / length);
      normalData.data[cellIndex * 4 + 1] = 127.5 * (1 + dy / length);
      normalData.data[cellIndex * 4 + 2] = 127.5 * (1 + 1 / length);
      normalData.data[cellIndex * 4 + 3] = 255;
    }
  }

  albedo.ctx.putImageData(albedoData, 0, 0);
  normal.ctx.putImageData(normalData, 0, 0);
  roughness.ctx.putImageData(roughnessData, 0, 0);
  return { albedo: albedo.canvas, normal: normal.canvas, roughness: roughness.canvas };
}

const flowerPalettes = {
  'ipe-yellow': ['#a76509', '#e4a81b', '#ffdb58', '#fff2a2'],
  'ipe-pink': ['#9d3863', '#d971a5', '#efa9cc', '#ffe2ee'],
  'ipe-purple': ['#692e75', '#ab58bd', '#d88ee2', '#f4c5ec'],
  'ipe-white': ['#a99b78', '#ddd3bc', '#f8f1df', '#fffdf6'],
} as const;

function drawFlowerSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  angle: number,
  palette: readonly string[],
  isBud: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (isBud) {
    const grad = ctx.createLinearGradient(-radius, 0, radius, 0);
    grad.addColorStop(0, palette[0]!);
    grad.addColorStop(0.55, palette[2]!);
    grad.addColorStop(1, palette[1]!);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.42, radius * 0.38, radius * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.fillStyle = palette[0]!;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.16, radius * 0.85);
  ctx.quadraticCurveTo(-radius * 0.25, 0, -radius * 0.46, -radius * 0.32);
  ctx.lineTo(radius * 0.46, -radius * 0.32);
  ctx.quadraticCurveTo(radius * 0.25, 0, radius * 0.14, radius * 0.85);
  ctx.fill();

  const gradient = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, radius);
  gradient.addColorStop(0, palette[0]!);
  gradient.addColorStop(0.40, palette[1]!);
  gradient.addColorStop(0.78, palette[2]!);
  gradient.addColorStop(1, palette[3]!);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  for (let i = 0; i <= 90; i++) {
    const t = (i / 90) * Math.PI * 2;
    const rr = radius * (0.80 + 0.18 * Math.cos(t * 5) + 0.025 * Math.sin(t * 11));
    const xx = Math.cos(t) * rr;
    const yy = Math.sin(t) * rr * 0.83 - radius * 0.22;
    if (i === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette[0]!;
  ctx.beginPath();
  ctx.ellipse(0, -radius * 0.18, radius * 0.22, radius * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette[1]!;
  ctx.lineWidth = Math.max(0.7, radius * 0.035);
  for (let i = 0; i < 5; i++) {
    const t = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(t) * radius * 0.25, Math.sin(t) * radius * 0.2 - radius * 0.22);
    ctx.quadraticCurveTo(
      Math.cos(t + 0.1) * radius * 0.48,
      Math.sin(t + 0.1) * radius * 0.43 - radius * 0.22,
      Math.cos(t) * radius * 0.70,
      Math.sin(t) * radius * 0.55 - radius * 0.22,
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function createFlowerAtlasV4(parameters: TreeParameters): HTMLCanvasElement {
  const { canvas, ctx } = createSurface(1024);
  const palette = flowerPalettes[parameters.ornamental ?? 'ipe-pink'];

  for (let tile = 0; tile < 4; tile++) {
    const rng = createAssetRandom(`polycraft-flower-v4/${tile}`);
    const isBuds = parameters.bloomStage === 'buds';
    ctx.save();
    ctx.translate((tile % 2) * 512, Math.floor(tile / 2) * 512);
    ctx.beginPath();
    ctx.rect(10, 10, 492, 492);
    ctx.clip();

    const spots: Array<{ x: number; y: number; r: number; angle: number }> = [];
    for (let j = 0; j < 23; j++) {
      const theta = j * Math.PI * (3 - Math.sqrt(5));
      const radius = 172 * Math.sqrt((j + 0.5) / 23);
      const x = 256 + Math.cos(theta) * radius * (0.9 + rng() * 0.16);
      const y = 220 + Math.sin(theta) * radius * 0.78;
      spots.push({ x, y, r: (isBuds ? 32 : 54) * (0.72 + rng() * 0.47), angle: (rng() - 0.5) * Math.PI });
    }

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#716044';
    for (const spot of spots) {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(256, 500);
      ctx.quadraticCurveTo(256 + (spot.x - 256) * 0.4, 320, spot.x, spot.y + spot.r * 0.4);
      ctx.stroke();
    }
    spots.sort((a, b) => a.y - b.y);
    for (const spot of spots) drawFlowerSprite(ctx, spot.x, spot.y, spot.r, spot.angle, palette, isBuds);
    ctx.restore();
  }
  return canvas;
}

/** Ipê leaf sprays use palmate groups rather than the oak silhouette. */
export function createFoliageAtlasV4(parameters: TreeParameters): HTMLCanvasElement {
  if (!parameters.ornamental) return createFoliageAtlas(parameters);
  const { canvas, ctx } = createSurface(1024);

  for (let tile = 0; tile < 4; tile++) {
    const rng = createAssetRandom(`polycraft-ipe-leaf/${tile}`);
    ctx.save();
    ctx.translate((tile % 2) * 512, Math.floor(tile / 2) * 512);
    ctx.beginPath();
    ctx.rect(10, 10, 492, 492);
    ctx.clip();

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#736548';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256, 500);
    ctx.quadraticCurveTo(240, 280, 256, 42);
    ctx.stroke();

    for (let j = 0; j < 9; j++) {
      const y = 448 - j * 44;
      const side = j % 2 ? 1 : -1;
      const x = 256 + side * (80 + rng() * 57);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(256, y + 22);
      ctx.lineTo(x, y);
      ctx.stroke();

      for (let k = 0; k < 5; k++) {
        const angle = (k - 2) * 0.58 + side * 0.32;
        const len = (58 + rng() * 30) * (k === 2 ? 1.17 : 0.90);
        const width = len * 0.24;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(-width, 0, width, -len);
        grad.addColorStop(0, '#315f35');
        grad.addColorStop(0.5, '#65994c');
        grad.addColorStop(1, '#a3b967');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-width * 1.3, -len * 0.3, -width, -len * 0.8, 0, -len);
        ctx.bezierCurveTo(width, -len * 0.8, width * 1.3, -len * 0.3, 0, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(218,228,158,.48)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -len * 0.92);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  return canvas;
}
