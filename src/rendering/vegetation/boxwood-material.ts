import * as Three from 'three';
import { clamp } from '../../core/geometry/vector';

export interface BoxwoodLeafPixels {
  size: number;
  albedo: Uint8Array<ArrayBuffer>;
  normal: Uint8Array<ArrayBuffer>;
  roughness: Uint8Array<ArrayBuffer>;
}

/** Neutral pigment multiplier; the leaf's base hue comes from vertex color.
 * The midrib and paired lateral veins follow the longitudinal UV of each actual leaf.
 */
export function generateBoxwoodLeafPixels(size = 128): BoxwoodLeafPixels {
  if (!Number.isInteger(size) || size < 32 || size > 512) {
    throw new Error('Resolução foliar inválida.');
  }

  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(albedo.length);
  const roughness = new Uint8Array(albedo.length);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const center = Math.abs(u - 0.5);
      const cellIndex = y * size + x;
      const pixel = cellIndex * 4;
      const midrib = Math.exp(-Math.pow((u - 0.5) / 0.022, 2));
      const lateral =
        Math.exp(-Math.pow(Math.sin(Math.PI * (v * 8 - center * 3.6)) / 0.17, 2)) * (1 - Math.min(1, center * 1.7));
      const grain = 0.5 + 0.25 * Math.sin(u * 83 + Math.sin(v * 47) * 2) + 0.25 * Math.sin(v * 117 + u * 63);
      const vein = Math.max(midrib, lateral * 0.45) * Math.sin(Math.PI * v) ** 0.45;
      height[cellIndex] = vein * 0.027 + grain * 0.002;
      const tone = clamp(0.83 + 0.11 * grain + 0.08 * vein - 0.07 * center);
      const rough = clamp(0.54 + 0.20 * grain + 0.13 * vein);
      for (let channel = 0; channel < 3; channel++) {
        albedo[pixel + channel] = Math.round(tone * 255);
        roughness[pixel + channel] = Math.round(rough * 255);
      }
      albedo[pixel + 3] = roughness[pixel + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pixel = (y * size + x) * 4;
      const dx = (height[y * size + Math.min(size - 1, x + 1)]! - height[y * size + Math.max(0, x - 1)]!) * size * 0.18;
      const dy = (height[Math.min(size - 1, y + 1) * size + x]! - height[Math.max(0, y - 1) * size + x]!) * size * 0.18;
      const length = Math.hypot(dx, dy, 1);
      normal[pixel] = Math.round(127.5 * (1 - dx / length));
      normal[pixel + 1] = Math.round(127.5 * (1 - dy / length));
      normal[pixel + 2] = Math.round(127.5 * (1 + 1 / length));
      normal[pixel + 3] = 255;
    }
  }

  return { size, albedo, normal, roughness };
}

function createLeafDataTexture(data: Uint8Array<ArrayBuffer>, size: number): Three.DataTexture {
  const texture = new Three.DataTexture(data, size, size, Three.RGBAFormat);
  texture.magFilter = Three.LinearFilter;
  texture.minFilter = Three.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

let cachedPixels: BoxwoodLeafPixels | undefined;

export function configureBoxwoodLeafMaterial(material: Three.MeshStandardMaterial, gloss: number): void {
  const pixels = (cachedPixels ??= generateBoxwoodLeafPixels());
  material.map = createLeafDataTexture(pixels.albedo, pixels.size);
  // Neutral multiplier is authored in linear space, not a photographic sRGB color.
  material.normalMap = createLeafDataTexture(pixels.normal, pixels.size);
  material.normalScale.set(0.55, 0.55);
  material.roughnessMap = createLeafDataTexture(pixels.roughness, pixels.size);
  material.roughness = 1 - clamp(gloss) * 0.65;
  material.emissive.set('#2c451c');
  material.emissiveIntensity = 0.07;
  material.needsUpdate = true;
}
