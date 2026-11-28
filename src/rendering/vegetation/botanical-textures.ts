import { samplePeriodicNoise } from '../../core/noise';
import { createAssetRandom } from '../../model/assets/seed';
import type { TreeParameters } from '../../model/assets/tree';

function createCanvasSurface(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  return { canvas, ctx };
}

const seasonalLeafColors = {
  spring: ['#659b42', '#b5cf67', '#4b7735'],
  summer: ['#376d37', '#92b658', '#244e30'],
  autumn: ['#ad592c', '#e8b34c', '#783c26'],
  winter: ['#847343', '#b2a066', '#64513a'],
} as const;

function drawSpeciesLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  species: TreeParameters['species'],
  colors: readonly string[],
  random: () => number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(width, length);
  ctx.beginPath();
  ctx.moveTo(0, 0);

  if (species === 'oak') {
    ctx.bezierCurveTo(-0.32, -0.1, -0.65, -0.14, -0.4, -0.25);
    ctx.bezierCurveTo(-1, -0.28, -0.83, -0.49, -0.43, -0.49);
    ctx.bezierCurveTo(-0.89, -0.59, -0.56, -0.75, -0.26, -0.71);
    ctx.quadraticCurveTo(-0.32, -0.91, 0, -1);
    ctx.quadraticCurveTo(0.32, -0.91, 0.26, -0.71);
    ctx.bezierCurveTo(0.56, -0.75, 0.89, -0.59, 0.43, -0.49);
    ctx.bezierCurveTo(0.83, -0.49, 1, -0.28, 0.4, -0.25);
    ctx.bezierCurveTo(0.65, -0.14, 0.32, -0.1, 0, 0);
  } else if (species === 'maple') {
    const maplePoints = [
      [-0.27, -0.16], [-0.77, -0.22], [-0.52, -0.48], [-0.94, -0.63], [-0.29, -0.63], [-0.21, -0.91],
      [0, -1], [0.21, -0.91], [0.29, -0.63], [0.94, -0.63], [0.52, -0.48], [0.77, -0.22], [0.27, -0.16], [0, 0],
    ] as const;
    for (const [px, py] of maplePoints) ctx.lineTo(px, py);
  } else if (species === 'birch') {
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      ctx.lineTo(-Math.sin(Math.PI * t) * (i % 2 ? 0.85 : 0.69), -t);
    }
    for (let i = 13; i >= 0; i--) {
      const t = i / 14;
      ctx.lineTo(Math.sin(Math.PI * t) * (i % 2 ? 0.85 : 0.69), -t);
    }
  } else {
    ctx.bezierCurveTo(-0.83, -0.27, -0.68, -0.75, 0, -1);
    ctx.bezierCurveTo(0.51, -0.74, 0.65, -0.31, 0, 0);
  }
  ctx.closePath();

  const variation = random();
  const gradient = ctx.createLinearGradient(-0.8, 0, 0.7, -1);
  gradient.addColorStop(0, colors[2]!);
  gradient.addColorStop(0.40, colors[variation < 0.28 ? 2 : 0]!);
  gradient.addColorStop(0.72, colors[variation > 0.52 ? 1 : 0]!);
  gradient.addColorStop(1, colors[variation > 0.86 ? 1 : 0]!);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(221,235,164,.36)';
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-0.06, -0.46, 0, -0.95);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(209,228,149,.22)';
  ctx.lineWidth = 0.018;
  for (let i = 1; i <= 5; i++) {
    const t = i * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, -t);
    ctx.quadraticCurveTo(-0.26, -t - 0.035, -0.57, -t - 0.14);
    ctx.moveTo(0, -t);
    ctx.quadraticCurveTo(0.26, -t - 0.035, 0.57, -t - 0.14);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#f6e8ad';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(random() * 1.4 - 0.7, -random(), 0.028, 0.014);
  }
  ctx.restore();
  ctx.restore();
}

/** Four original RGBA branch sprays. Transparent pixels are produced by Canvas, not a background-removal heuristic. */
export function createFoliageAtlas(parameters: TreeParameters): HTMLCanvasElement {
  const { canvas: atlas, ctx } = createCanvasSurface(1024);
  const tileSize = 512;
  const colors = parameters.health === 'dry' ? ['#89774a', '#c5b477', '#5b4c31'] : seasonalLeafColors[parameters.season];

  for (let tile = 0; tile < 4; tile++) {
    const rng = createAssetRandom(`polycraft-botany-v3/${parameters.species}/${tile}`);
    ctx.save();
    ctx.translate((tile % 2) * tileSize, Math.floor(tile / 2) * tileSize);
    ctx.beginPath();
    ctx.rect(9, 9, 494, 494);
    ctx.clip();

    const isHanging = parameters.species === 'willow';
    const leafWidth = isHanging ? 10.0 : parameters.species === 'maple' ? 26 : parameters.species === 'birch' ? 20 : 23;
    const stemX = 256 + (rng() - 0.5) * 38;
    const stemY = 493;

    ctx.strokeStyle = '#766449';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(stemX, stemY);
    ctx.quadraticCurveTo(256, 250, 256, 34);
    ctx.stroke();

    const sprays = 8;
    for (let i = 0; i < sprays; i++) {
      const fraction = (i + 1) / (sprays + 1);
      const baseY = stemY - 420 * fraction;
      const side = i % 2 === 0 ? -1 : 1;
      const reach = (130 + 64 * Math.sin(fraction * Math.PI)) * (0.81 + rng() * 0.21);
      const tipX = 256 + side * reach;
      const tipY = baseY - 70 - rng() * 24;

      ctx.strokeStyle = i % 3 === 0 ? '#817550' : '#756943';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(256, baseY);
      ctx.quadraticCurveTo(256 + side * reach * 0.42, baseY - 53, tipX, tipY);
      ctx.stroke();

      for (let j = 0; j < 7; j++) {
        const f = (j + 0.7) / 7;
        const xx = 256 + side * reach * f;
        const yy = baseY - (baseY - tipY) * f;
        const angle = side * (0.8 + (j % 2 ? 0.65 : -0.63)) + (rng() - 0.5) * 0.75;
        const length = (isHanging ? 86 : 67) * (0.74 + rng() * 0.55) * (1 - 0.17 * f);
        drawSpeciesLeaf(ctx, xx, yy, angle, length, leafWidth * (0.76 + rng() * 0.5), parameters.species, colors, rng);
      }
    }

    for (let i = 0; i < 14; i++) {
      const f = (i + 0.7) / 14;
      drawSpeciesLeaf(
        ctx,
        256 + (rng() - 0.5) * 32,
        stemY - 430 * f,
        (i % 2 === 0 ? 1 : -1) * (0.35 + rng() * 0.65),
        47 + rng() * 26,
        leafWidth,
        parameters.species,
        colors,
        rng,
      );
    }
    ctx.restore();
  }
  return atlas;
}

/** Tileable bark relief: elongated plates, irregular fissures, fine grain and birch lenticels. */
export function createBarkTexture(parameters: TreeParameters): HTMLCanvasElement {
  const { canvas: texture, ctx } = createCanvasSurface(512);
  const size = texture.width;
  const random = createAssetRandom(`polycraft-bark-v3/${parameters.species}`);
  const isBirch = parameters.species === 'birch';
  const base = isBirch ? [189, 184, 163] : parameters.species === 'willow' ? [110, 89, 63] : [113, 81, 55];
  const image = ctx.createImageData(size, size);
  const seed = Math.floor(random() * 100000);
  const relief = new Float32Array(size * size);
  const tones = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const warp = (samplePeriodicNoise(u, v, 5, 7, seed) - 0.5) * 0.075;
      const plates = samplePeriodicNoise(u + warp, v, 19, 4, seed + 11);
      const grain = samplePeriodicNoise(u + warp, v, 58, 13, seed + 37);
      const fine = samplePeriodicNoise(u, v, 145, 90, seed + 53);
      const cracks = Math.pow(Math.max(0, 1 - Math.abs(plates - 0.38) * 10), 5);
      const patch = samplePeriodicNoise(u, v, 9, 11, seed + 71);
      const cellIndex = y * size + x;
      relief[cellIndex] = isBirch ? 0.22 * plates + 0.09 * grain + 0.05 * fine : 0.49 * plates + 0.2 * grain + 0.09 * fine - 0.3 * cracks;
      tones[cellIndex] = isBirch ? (patch - 0.5) * 20 + (fine - 0.5) * 10 : (patch - 0.5) * 27 + (grain - 0.5) * 20 - cracks * 25;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellIndex = y * size + x;
      const dx = relief[y * size + ((x + 1) % size)]! - relief[y * size + ((x + size - 1) % size)]!;
      const dy = relief[((y + 1) % size) * size + x]! - relief[((y + size - 1) % size) * size + x]!;
      const shade = Math.max(-32, Math.min(32, -dx * 110 - dy * 35));
      const value = tones[cellIndex]! + shade;
      for (let channel = 0; channel < 3; channel++) {
        image.data[cellIndex * 4 + channel] = Math.max(0, Math.min(255, base[channel]! + value));
      }
      image.data[cellIndex * 4 + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  if (isBirch) {
    for (let i = 0; i < 118; i++) {
      const x = random() * size;
      const y = random() * size;
      const width = 4 + random() * 46;
      const height = 1 + random() * 5;
      ctx.fillStyle = i % 5 === 0 ? '#817767' : '#544b40';
      for (const offset of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(x + offset, y, width / 2, height / 2, (random() - 0.5) * 0.10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return texture;
}
