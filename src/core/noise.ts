import { lerp, smoothstep01 } from './geometry/vector';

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
