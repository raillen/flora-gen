import { createNoise2D, createNoise3D } from 'simplex-noise';
import { lerp, smoothstep01 } from './geometry/vector';
import { createSeededRandom } from './random';

export function wrapGridIndex(index: number, size: number): number {
  return ((index % size) + size) % size;
}

export function hashLattice2D(x: number, y: number, seed: number): number {
  let hash = Math.imul(x + seed, 374761393) ^ Math.imul(y + seed, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

export function samplePeriodicNoise(u: number, v: number, columns: number, rows: number, seed: number): number {
  const scaledX = u * columns;
  const scaledY = v * rows;
  const cellX = Math.floor(scaledX);
  const cellY = Math.floor(scaledY);
  const fractionX = smoothstep01(scaledX - cellX);
  const fractionY = smoothstep01(scaledY - cellY);

  const sample00 = hashLattice2D(wrapGridIndex(cellX, columns), wrapGridIndex(cellY, rows), seed);
  const sample10 = hashLattice2D(wrapGridIndex(cellX + 1, columns), wrapGridIndex(cellY, rows), seed);
  const sample01 = hashLattice2D(wrapGridIndex(cellX, columns), wrapGridIndex(cellY + 1, rows), seed);
  const sample11 = hashLattice2D(wrapGridIndex(cellX + 1, columns), wrapGridIndex(cellY + 1, rows), seed);

  return lerp(lerp(sample00, sample10, fractionX), lerp(sample01, sample11, fractionX), fractionY);
}

export type Noise2D = (x: number, y: number) => number;
export type Noise3D = (x: number, y: number, z: number) => number;

export interface FractalNoiseOptions {
  readonly octaves?: number;
  readonly lacunarity?: number;
  readonly persistence?: number;
  readonly frequency?: number;
}

function normalizeSeed(seed: number | string): string {
  return typeof seed === 'string' ? seed : `noise:${seed}`;
}

/** Deterministic 2D Simplex noise in [-1, 1] seeded via Flora Gen's PRNG. */
export function createSeededSimplex2D(seed: number | string): Noise2D {
  const random = createSeededRandom(normalizeSeed(seed));
  return createNoise2D(random);
}

/** Deterministic 3D Simplex noise in [-1, 1] seeded via Flora Gen's PRNG. */
export function createSeededSimplex3D(seed: number | string): Noise3D {
  const random = createSeededRandom(normalizeSeed(seed));
  return createNoise3D(random);
}

function normalizeFractalOptions(options?: number | FractalNoiseOptions): FractalNoiseOptions {
  return typeof options === 'number' ? { octaves: options } : (options ?? {});
}

/** Multi-octave fractional Brownian motion in [-1, 1] over 2D Simplex noise. */
export function sampleFbm2D(
  noise: Noise2D,
  x: number,
  y: number,
  options: number | FractalNoiseOptions = {},
): number {
  const opts = normalizeFractalOptions(options);
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.0;
  const persistence = opts.persistence ?? 0.5;
  let freq = opts.frequency ?? 1.0;
  let amp = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    freq *= lacunarity;
    amp *= persistence;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Multi-octave fractional Brownian motion in [-1, 1] over 3D Simplex noise. */
export function sampleFbm3D(
  noise: Noise3D,
  x: number,
  y: number,
  z: number,
  options: number | FractalNoiseOptions = {},
): number {
  const opts = normalizeFractalOptions(options);
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.0;
  const persistence = opts.persistence ?? 0.5;
  let freq = opts.frequency ?? 1.0;
  let amp = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise(x * freq, y * freq, z * freq) * amp;
    norm += amp;
    freq *= lacunarity;
    amp *= persistence;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Ridged multifractal noise in [0, 1] suited for bark fissures, leaf veins, and wood grain. */
export function sampleRidgedFbm2D(
  noise: Noise2D,
  x: number,
  y: number,
  options: number | FractalNoiseOptions = {},
): number {
  const opts = normalizeFractalOptions(options);
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)));
  const lacunarity = opts.lacunarity ?? 2.05;
  const persistence = opts.persistence ?? 0.48;
  let freq = opts.frequency ?? 1.0;
  let amp = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    const ridge = 1 - Math.abs(noise(x * freq, y * freq));
    sum += ridge * ridge * amp;
    norm += amp;
    freq *= lacunarity;
    amp *= persistence;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Domain-warped 2D fBm for natural organic irregularity (bark plates, lichen, moss, petal marbling). */
export function sampleDomainWarpedFbm2D(
  noise: Noise2D,
  x: number,
  y: number,
  warpStrength = 0.35,
  options: number | FractalNoiseOptions = {},
): number {
  const opts = normalizeFractalOptions(options);
  const wx = sampleFbm2D(noise, x + 5.2, y + 1.3, { ...opts, octaves: Math.min(3, opts.octaves ?? 3) });
  const wy = sampleFbm2D(noise, x - 9.1, y + 4.7, { ...opts, octaves: Math.min(3, opts.octaves ?? 3) });
  return sampleFbm2D(noise, x + wx * warpStrength, y + wy * warpStrength, opts);
}
