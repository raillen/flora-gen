import type { OrnamentalPreset, TreeParameters } from '../../model/assets/tree';

const singleFlowerPalettes: Record<OrnamentalPreset, readonly [string, string, string, string]> = {
  'ipe-yellow': ['#a76812', '#e8ad28', '#f7d453', '#fff3b1'],
  'ipe-pink': ['#a04464', '#d66c9c', '#f5aac9', '#ffe9f1'],
  'ipe-purple': ['#723778', '#ae5dbb', '#dc90df', '#f4d0f2'],
  'ipe-white': ['#aa9879', '#e6d8b5', '#fff3df', '#fffefa'],
  jacaranda: ['#3b2f8c', '#6e5ce6', '#9b8dff', '#dad4ff'],
  flamboyant: ['#b5250e', '#ea4316', '#ff7b24', '#ffd859'],
  cherry: ['#a8385a', '#f29cb8', '#ffd2e1', '#fff5f8'],
  quaresmeira: ['#47126e', '#7e25b8', '#b04ce6', '#e0a6ff'],
  manaca: ['#581f85', '#a158cf', '#e89cd1', '#fcf7ff'],
  magnolia: ['#8e3552', '#dfb6c2', '#f7e9ec', '#fffcf8'],
  paineira: ['#a67d2e', '#d63174', '#ff78ad', '#ffd2e4'],
  acacia: ['#9e5f08', '#e69f0e', '#ffd12b', '#fff08a'],
};

/** Four RGBA cells: two individual frontal flowers, one side profile, one closed bud. */
export function createSingleFlowerAtlasV5(parameters: TreeParameters): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível.');

  const palette = singleFlowerPalettes[parameters.ornamental ?? 'ipe-pink'];

  for (let tile = 0; tile < 4; tile++) {
    ctx.save();
    ctx.translate((tile % 2) * 512, Math.floor(tile / 2) * 512);
    if (tile < 2) {
      const center = 256;
      const radius = 230;
      const gradient = ctx.createRadialGradient(center, center, 12, center, center, radius);
      gradient.addColorStop(0, palette[0]);
      gradient.addColorStop(0.28, palette[1]);
      gradient.addColorStop(0.75, palette[2]);
      gradient.addColorStop(1, palette[3]);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const angle = (i / 160) * Math.PI * 2;
        const r = radius * (0.86 + 0.12 * Math.cos(angle * 5 + tile * 0.4) + 0.018 * Math.sin(angle * 19));
        const x = center + r * Math.cos(angle);
        const y = center + r * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (let j = 0; j < 5; j++) {
        const angleBase = (j * Math.PI * 2) / 5 - tile * 0.08;
        for (let k = -2; k <= 2; k++) {
          const angle = angleBase + k * 0.10;
          ctx.strokeStyle = k === 0 ? palette[1] : 'rgba(118,74,36,.13)';
          ctx.lineWidth = k === 0 ? 3 : 1.2;
          ctx.beginPath();
          ctx.moveTo(center + Math.cos(angle) * 25, center + Math.sin(angle) * 25);
          ctx.quadraticCurveTo(
            center + Math.cos(angle + 0.08) * 103,
            center + Math.sin(angle + 0.08) * 103,
            center + Math.cos(angle) * 208,
            center + Math.sin(angle) * 208,
          );
          ctx.stroke();
        }
      }
      const throat = ctx.createRadialGradient(center, center, 1, center, center, 68);
      throat.addColorStop(0, palette[0]);
      throat.addColorStop(1, 'rgba(100,50,25,0)');
      ctx.fillStyle = throat;
      ctx.beginPath();
      ctx.arc(center, center, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const isBud = tile === 3;
      const gradient = ctx.createLinearGradient(30, 0, 482, 0);
      gradient.addColorStop(0, palette[0]);
      gradient.addColorStop(0.27, palette[1]);
      gradient.addColorStop(0.52, palette[2]);
      gradient.addColorStop(0.77, palette[1]);
      gradient.addColorStop(1, palette[0]);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(235, 493);
      if (isBud) {
        ctx.bezierCurveTo(209, 374, 93, 219, 139, 110);
        ctx.bezierCurveTo(171, 34, 235, 20, 256, 18);
        ctx.bezierCurveTo(303, 27, 365, 66, 378, 138);
        ctx.bezierCurveTo(405, 236, 301, 383, 277, 493);
      } else {
        ctx.bezierCurveTo(219, 388, 210, 263, 134, 180);
        ctx.bezierCurveTo(91, 129, 47, 100, 27, 43);
        ctx.quadraticCurveTo(80, 5, 130, 39);
        ctx.quadraticCurveTo(178, 8, 228, 39);
        ctx.quadraticCurveTo(285, 5, 338, 38);
        ctx.quadraticCurveTo(408, 3, 485, 43);
        ctx.bezierCurveTo(462, 106, 396, 138, 358, 188);
        ctx.bezierCurveTo(293, 272, 286, 383, 277, 493);
      }
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = 'rgba(125,75,33,.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(256 + i * 7, 489);
        ctx.bezierCurveTo(256 + i * 16, 335, 256 + i * 36, 181, 256 + i * (isBud ? 47 : 91), 20);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  return canvas;
}
