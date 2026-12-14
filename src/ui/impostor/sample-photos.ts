import type { PhotoRgbaSource } from '../../generators/photo3d/photo-3d-mesh';

export type SamplePhotoId = 'monstera-leaf' | 'amanita-mushroom' | 'sunflower-bloom' | 'pine-tree';

export interface SamplePhotoSpec {
  id: SamplePhotoId;
  label: string;
  subtitle: string;
  recommendedTechnique: 'depth-relief' | 'crossed-cards' | 'layered-slices' | 'axial-lathe' | 'voxel-sculpt';
}

export const SAMPLE_PHOTO_CATALOG: readonly SamplePhotoSpec[] = [
  {
    id: 'amanita-mushroom',
    label: 'Cogumelo Amanita',
    subtitle: 'Simétrico — ótimo para Revolução 360° e Relevo 2.5D',
    recommendedTechnique: 'axial-lathe',
  },
  {
    id: 'monstera-leaf',
    label: 'Costela-de-Adão',
    subtitle: 'Folha recortada — ótimo para Relevo 2.5D e Parallax',
    recommendedTechnique: 'depth-relief',
  },
  {
    id: 'sunflower-bloom',
    label: 'Girassol Botânico',
    subtitle: 'Pétalas e disco — ótimo para Camadas Parallax e Cartões',
    recommendedTechnique: 'layered-slices',
  },
  {
    id: 'pine-tree',
    label: 'Pinheiro Silvestre',
    subtitle: 'Copa em camadas — ótimo para Voxel 3D e Cartões Cruzados',
    recommendedTechnique: 'voxel-sculpt',
  },
];

function drawAmanita(ctx: CanvasRenderingContext2D, s: number): void {
  // Subtle cream stem with shading
  const stemGrad = ctx.createLinearGradient(s * 0.42, s * 0.45, s * 0.58, s * 0.45);
  stemGrad.addColorStop(0, '#cdc0a6');
  stemGrad.addColorStop(0.45, '#f8f2e4');
  stemGrad.addColorStop(1, '#b5a68c');
  ctx.fillStyle = stemGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.44, s * 0.42);
  ctx.quadraticCurveTo(s * 0.42, s * 0.72, s * 0.38, s * 0.89);
  ctx.quadraticCurveTo(s * 0.5, s * 0.96, s * 0.62, s * 0.89);
  ctx.quadraticCurveTo(s * 0.58, s * 0.72, s * 0.56, s * 0.42);
  ctx.closePath();
  ctx.fill();

  // Stem skirt ring
  ctx.fillStyle = '#efe7d2';
  ctx.beginPath();
  ctx.ellipse(s * 0.5, s * 0.54, s * 0.1, s * 0.032, 0, 0, Math.PI * 2);
  ctx.fill();

  // Underside gills
  ctx.fillStyle = '#dcd0b4';
  ctx.beginPath();
  ctx.ellipse(s * 0.5, s * 0.44, s * 0.34, s * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();

  // Vibrant crimson dome cap
  const capGrad = ctx.createRadialGradient(s * 0.43, s * 0.24, s * 0.04, s * 0.5, s * 0.34, s * 0.39);
  capGrad.addColorStop(0, '#ff5d42');
  capGrad.addColorStop(0.45, '#d6281c');
  capGrad.addColorStop(1, '#7e120d');
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.14, s * 0.43);
  ctx.bezierCurveTo(s * 0.14, s * 0.06, s * 0.86, s * 0.06, s * 0.86, s * 0.43);
  ctx.quadraticCurveTo(s * 0.5, s * 0.5, s * 0.14, s * 0.43);
  ctx.closePath();
  ctx.fill();

  // Velar cream spots
  const spots: readonly [number, number, number, number][] = [
    [0.5, 0.19, 0.045, 0.028],
    [0.36, 0.24, 0.042, 0.026],
    [0.64, 0.25, 0.04, 0.025],
    [0.26, 0.34, 0.036, 0.022],
    [0.44, 0.33, 0.044, 0.027],
    [0.58, 0.35, 0.042, 0.026],
    [0.74, 0.34, 0.035, 0.022],
    [0.35, 0.40, 0.03, 0.018],
    [0.66, 0.40, 0.03, 0.018],
  ];
  for (const [cx, cy, rx, ry] of spots) {
    ctx.fillStyle = '#f8f0dc';
    ctx.beginPath();
    ctx.ellipse(s * cx, s * cy, s * rx, s * ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMonstera(ctx: CanvasRenderingContext2D, s: number): void {
  // Petiole stem
  ctx.strokeStyle = '#2d6332';
  ctx.lineWidth = s * 0.036;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.94);
  ctx.quadraticCurveTo(s * 0.48, s * 0.72, s * 0.5, s * 0.54);
  ctx.stroke();

  // Heart-shaped tropical leaf silhouette
  const leafGrad = ctx.createRadialGradient(s * 0.44, s * 0.34, s * 0.05, s * 0.5, s * 0.44, s * 0.42);
  leafGrad.addColorStop(0, '#58a84b');
  leafGrad.addColorStop(0.55, '#2b7834');
  leafGrad.addColorStop(1, '#194a21');
  ctx.fillStyle = leafGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.1);
  ctx.bezierCurveTo(s * 0.86, s * 0.18, s * 0.91, s * 0.58, s * 0.68, s * 0.72);
  ctx.quadraticCurveTo(s * 0.56, s * 0.76, s * 0.5, s * 0.64);
  ctx.quadraticCurveTo(s * 0.44, s * 0.76, s * 0.32, s * 0.72);
  ctx.bezierCurveTo(s * 0.09, s * 0.58, s * 0.14, s * 0.18, s * 0.5, s * 0.1);
  ctx.closePath();
  ctx.fill();

  // Cut real transparent fenestration splits
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const cuts: readonly [number, number, number, number, number][] = [
    [0.24, 0.31, 0.12, 0.025, 0.28],
    [0.21, 0.44, 0.14, 0.028, 0.12],
    [0.26, 0.57, 0.12, 0.025, -0.15],
    [0.76, 0.31, 0.12, 0.025, -0.28],
    [0.79, 0.44, 0.14, 0.028, -0.12],
    [0.74, 0.57, 0.12, 0.025, 0.15],
  ];
  for (const [cx, cy, rx, ry, rot] of cuts) {
    ctx.beginPath();
    ctx.ellipse(s * cx, s * cy, s * rx, s * ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Bright midrib & lateral veins (provides rich shape-from-shading depth!)
  ctx.strokeStyle = '#7bd164';
  ctx.lineWidth = s * 0.018;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.64);
  ctx.lineTo(s * 0.5, s * 0.15);
  ctx.stroke();

  ctx.lineWidth = s * 0.011;
  for (const [y0, y1] of [[0.52, 0.51], [0.40, 0.37], [0.28, 0.24]]) {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * y0!);
    ctx.lineTo(s * 0.25, s * y1!);
    ctx.moveTo(s * 0.5, s * y0!);
    ctx.lineTo(s * 0.75, s * y1!);
    ctx.stroke();
  }
}

function drawSunflower(ctx: CanvasRenderingContext2D, s: number): void {
  // Stem & leaves
  ctx.strokeStyle = '#3b7430';
  ctx.lineWidth = s * 0.044;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.94);
  ctx.quadraticCurveTo(s * 0.47, s * 0.68, s * 0.5, s * 0.42);
  ctx.stroke();

  // Two side heart leaves
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 0.5, s * (side < 0 ? 0.74 : 0.66));
    ctx.rotate(side * 0.65);
    const lg = ctx.createLinearGradient(0, 0, side * s * 0.24, 0);
    lg.addColorStop(0, '#4c8e39');
    lg.addColorStop(1, '#265821');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(side * s * 0.14, 0, s * 0.14, s * 0.085, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Golden double ring of petals
  const cx = s * 0.5;
  const cy = s * 0.34;
  for (let layer = 0; layer < 2; layer++) {
    const count = 18;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + layer * 0.17;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      const pg = ctx.createLinearGradient(s * 0.1, 0, s * 0.3, 0);
      pg.addColorStop(0, layer === 0 ? '#d98200' : '#f29f05');
      pg.addColorStop(0.55, '#ffcc24');
      pg.addColorStop(1, '#ffe568');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(s * 0.19, 0, s * 0.115, s * 0.036, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Textured chocolate floret disc
  const discGrad = ctx.createRadialGradient(cx - s * 0.03, cy - s * 0.03, s * 0.01, cx, cy, s * 0.14);
  discGrad.addColorStop(0, '#6a4021');
  discGrad.addColorStop(0.6, '#3e210e');
  discGrad.addColorStop(1, '#241106');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.135, 0, Math.PI * 2);
  ctx.fill();

  // Golden pollen ring
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = s * 0.018;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.105, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPineTree(ctx: CanvasRenderingContext2D, s: number): void {
  // Woody trunk
  const trunkGrad = ctx.createLinearGradient(s * 0.45, 0, s * 0.56, 0);
  trunkGrad.addColorStop(0, '#4f3320');
  trunkGrad.addColorStop(0.5, '#7c5335');
  trunkGrad.addColorStop(1, '#3d2515');
  ctx.fillStyle = trunkGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.46, s * 0.72);
  ctx.lineTo(s * 0.42, s * 0.94);
  ctx.lineTo(s * 0.58, s * 0.94);
  ctx.lineTo(s * 0.54, s * 0.72);
  ctx.closePath();
  ctx.fill();

  // 5 layered conifer bough tiers
  const tiers: readonly [number, number, number, string, string][] = [
    [0.77, 0.34, 0.22, '#2d6a3e', '#173f24'],
    [0.64, 0.30, 0.21, '#337846', '#1a4728'],
    [0.51, 0.25, 0.19, '#3c884f', '#1e522d'],
    [0.38, 0.19, 0.17, '#49985a', '#245f35'],
    [0.25, 0.12, 0.16, '#5aad67', '#2c6d3e'],
  ];
  for (const [baseY, halfW, tierH, lightHex, darkHex] of tiers) {
    const g = ctx.createLinearGradient(s * (0.5 - halfW), s * (baseY - tierH), s * (0.5 + halfW), s * baseY);
    g.addColorStop(0, lightHex);
    g.addColorStop(0.55, lightHex);
    g.addColorStop(1, darkHex);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * (baseY - tierH));
    ctx.quadraticCurveTo(s * (0.5 + halfW * 0.72), s * (baseY - tierH * 0.25), s * (0.5 + halfW), s * baseY);
    ctx.quadraticCurveTo(s * 0.5, s * (baseY + 0.05), s * (0.5 - halfW), s * baseY);
    ctx.quadraticCurveTo(s * (0.5 - halfW * 0.72), s * (baseY - tierH * 0.25), s * 0.5, s * (baseY - tierH));
    ctx.closePath();
    ctx.fill();
  }
}

export function createSampleBotanicalPhoto(id: SamplePhotoId, size = 256): PhotoRgbaSource {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível.');

  ctx.clearRect(0, 0, size, size);
  if (id === 'amanita-mushroom') drawAmanita(ctx, size);
  else if (id === 'monstera-leaf') drawMonstera(ctx, size);
  else if (id === 'sunflower-bloom') drawSunflower(ctx, size);
  else drawPineTree(ctx, size);

  const imageData = ctx.getImageData(0, 0, size, size);
  return {
    name: id,
    width: size,
    height: size,
    rgba: imageData.data,
  };
}

/**
 * Loads a user-uploaded image File (PNG/JPG/WebP) and scales it cleanly within maxDimension for fast 3D reconstruction.
 */
export async function loadImageFileToPhotoSource(file: File, maxDimension = 384): Promise<PhotoRgbaSource> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível decodificar a imagem enviada.'));
      el.src = url;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const width = Math.max(32, Math.round(img.naturalWidth * scale));
    const height = Math.max(32, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível.');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'foto';
    return {
      name: cleanName,
      width,
      height,
      rgba: imageData.data,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
