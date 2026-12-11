import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import {
  alignMeshesToGround,
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { CropVariant, NaturePropRecipe } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

/**
 * Emits quad-grid indices with (+row) × (+col) outward winding (opposite of appendQuadGridIndices).
 * Required for FrontSide solids whose row parameter ascends (+Y / +Z / +axis) while col rotates +angle / +X.
 */
function appendQuadGridIndicesOutward(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  startVertex: number,
  rows: number,
  columns: number,
): void {
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const first = startVertex + row * (columns + 1) + col;
      const nextRow = first + columns + 1;
      mesh.indices.push(first, nextRow, first + 1, first + 1, nextRow, nextRow + 1);
    }
  }
}

/**
 * Computes area-weighted smooth vertex normals from appended triangles so FrontSide solids
 * shade smoothly with zero seam creases or flipped lighting.
 */
function recomputeGridNormals(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  startVertex: number,
  startIndex: number,
  rows: number,
  columns: number,
  weldPeriodicColumn: boolean,
): void {
  const vertexCount = (rows + 1) * (columns + 1);
  const accumX = new Float32Array(vertexCount);
  const accumY = new Float32Array(vertexCount);
  const accumZ = new Float32Array(vertexCount);

  for (let i = startIndex; i < mesh.indices.length; i += 3) {
    const ia = mesh.indices[i]!;
    const ib = mesh.indices[i + 1]!;
    const ic = mesh.indices[i + 2]!;
    const ax = mesh.positions[ia * 3]!;
    const ay = mesh.positions[ia * 3 + 1]!;
    const az = mesh.positions[ia * 3 + 2]!;
    const bx = mesh.positions[ib * 3]!;
    const by = mesh.positions[ib * 3 + 1]!;
    const bz = mesh.positions[ib * 3 + 2]!;
    const cx = mesh.positions[ic * 3]!;
    const cy = mesh.positions[ic * 3 + 1]!;
    const cz = mesh.positions[ic * 3 + 2]!;

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;

    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;

    const la = ia - startVertex;
    const lb = ib - startVertex;
    const lc = ic - startVertex;
    accumX[la] = accumX[la]! + nx;
    accumY[la] = accumY[la]! + ny;
    accumZ[la] = accumZ[la]! + nz;
    accumX[lb] = accumX[lb]! + nx;
    accumY[lb] = accumY[lb]! + ny;
    accumZ[lb] = accumZ[lb]! + nz;
    accumX[lc] = accumX[lc]! + nx;
    accumY[lc] = accumY[lc]! + ny;
    accumZ[lc] = accumZ[lc]! + nz;
  }

  if (weldPeriodicColumn) {
    for (let row = 0; row <= rows; row++) {
      const first = row * (columns + 1);
      const last = first + columns;
      const sx = accumX[first]! + accumX[last]!;
      const sy = accumY[first]! + accumY[last]!;
      const sz = accumZ[first]! + accumZ[last]!;
      accumX[first] = sx;
      accumY[first] = sy;
      accumZ[first] = sz;
      accumX[last] = sx;
      accumY[last] = sy;
      accumZ[last] = sz;
    }
  }

  for (let local = 0; local < vertexCount; local++) {
    const nx = accumX[local]!;
    const ny = accumY[local]!;
    const nz = accumZ[local]!;
    const len = Math.hypot(nx, ny, nz);
    const globalOffset = (startVertex + local) * 3;
    if (len > 1e-8) {
      mesh.normals[globalOffset] = nx / len;
      mesh.normals[globalOffset + 1] = ny / len;
      mesh.normals[globalOffset + 2] = nz / len;
    } else {
      mesh.normals[globalOffset] = 0;
      mesh.normals[globalOffset + 1] = 1;
      mesh.normals[globalOffset + 2] = 0;
    }
  }
}

function appendCurvedSweep(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  radiusStart: number,
  radiusEnd: number,
  rings: number,
  sides: number,
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  ribDepth = 0,
  ribCount = 0,
  windMax = 0,
): void {
  const start = mesh.positions.length / 3;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const baseRadius = lerp(radiusStart, radiusEnd, t);
    const color = mixVectors(baseColor, tipColor, t);
    const wind = t * t * windMax;

    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * (side % sides)) / sides;
      const rib = ribCount > 0 ? 1 + ribDepth * Math.cos(angle * ribCount) : 1;
      const radius = baseRadius * rib;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      const shade = ribCount > 0 ? 0.84 + 0.22 * (0.5 + 0.5 * Math.cos(angle * ribCount)) : 1;
      appendMeshVertex(
        mesh,
        addVectors(center, scaleVector(radial, radius)),
        radial,
        side / sides,
        t * 2,
        scaleVector(color, shade),
        wind,
      );
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

/**
 * Broad rounded obovate / lobed botanical leaf (cabbage, lettuce, pumpkin, or ribbon blade).
 * Supports rounded broad leafy silhouettes (`shape = 'rounded' | 'lobed' | 'ribbon'`).
 */
function appendBotanicalLeaf(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  yaw: number,
  pitch: number,
  length: number,
  maxWidth: number,
  cupping: number,
  ruffle: number,
  shape: 'rounded' | 'lobed' | 'ribbon',
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  segsL: number,
  segsW: number,
  windMax: number,
): void {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);

  const forward: Vector3Tuple = [cosYaw * cosPitch, sinPitch, sinYaw * cosPitch];
  const side: Vector3Tuple = [-sinYaw, 0, cosYaw];
  const up = normalizeVector(crossProduct(side, forward));
  const start = mesh.positions.length / 3;

  const widthProfile = (v: number): number => {
    if (shape === 'rounded') {
      // Broad obovate cabbage/lettuce leaf: narrow petiole expanding to a wide, softly rounded fan
      const petiole = smoothstepRange(v, 0, 0.24);
      const roundedTip = Math.sqrt(Math.max(0.14, 1 - Math.pow(Math.max(0, (v - 0.62) / 0.38), 2.8)));
      return clamp((0.20 + 0.80 * petiole) * roundedTip, 0.08, 1);
    }
    if (shape === 'lobed') {
      // Broad cordate-lobed pumpkin leaf silhouette
      const base = Math.sin(Math.pow(clamp(v, 0.01, 0.99), 0.58) * Math.PI);
      const lobes = 1 + 0.16 * Math.sin(v * Math.PI * 3.2);
      return clamp(base * lobes, 0.04, 1.12);
    }
    // Slender tapering crop/grass ribbon leaf
    return Math.sin(Math.pow(clamp(v, 0.01, 0.99), 0.62) * Math.PI * 0.95 + 0.08);
  };

  const evaluatePoint = (u: number, v: number): Vector3Tuple => {
    const lateralNorm = (u - 0.5) * 2;
    const halfWidth = maxWidth * 0.5 * widthProfile(v);
    const lateral = lateralNorm * halfWidth;
    const archFactor = shape === 'ribbon' ? 0.34 : shape === 'rounded' ? 0.14 : 0.22;
    const arch = length * (0.16 * Math.sin(v * Math.PI) - archFactor * v * v);
    const cupLift = cupping * maxWidth * (lateralNorm * lateralNorm - 0.24) * Math.sin(clamp(v, 0.04, 0.96) * Math.PI);
    const edgeRuffle = ruffle * maxWidth * Math.sin(v * Math.PI * 5.2 + lateralNorm * 3.6) * (lateralNorm * lateralNorm) * Math.pow(v, 0.75);
    return addVectors(
      origin,
      addVectors(
        scaleVector(forward, length * v),
        addVectors(scaleVector(side, lateral), scaleVector(up, arch + cupLift + edgeRuffle)),
      ),
    );
  };

  for (let row = 0; row <= segsL; row++) {
    const v = row / segsL;
    const rowColor = mixVectors(baseColor, tipColor, Math.pow(v, 0.82));
    const wind = v * v * windMax;
    for (let col = 0; col <= segsW; col++) {
      const u = col / segsW;
      const point = evaluatePoint(u, v);
      const pU0 = evaluatePoint(clamp(u - 0.05, 0, 1), v);
      const pU1 = evaluatePoint(clamp(u + 0.05, 0, 1), v);
      const pV0 = evaluatePoint(u, clamp(v - 0.05, 0, 1));
      const pV1 = evaluatePoint(u, clamp(v + 0.05, 0, 1));
      const normal = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));
      const midrib = 1 + 0.12 * Math.exp(-Math.pow((u - 0.5) * 7.5, 2)) * (1 - v * 0.45);
      appendMeshVertex(mesh, point, normal, u, v, scaleVector(rowColor, midrib), wind);
    }
  }
  appendQuadGridIndices(mesh, start, segsL, segsW);
}

function smoothstepRange(value: number, edge0: number, edge1: number): number {
  const t = clamp((value - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function appendBeveledBox(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  yaw: number,
  baseColor: ReadonlyVector3Tuple,
  topColor: ReadonlyVector3Tuple,
): void {
  const hx = sizeX * 0.5;
  const hy = sizeY * 0.5;
  const hz = sizeZ * 0.5;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const rotateLocal = (lx: number, ly: number, lz: number): Vector3Tuple => [
    center[0] + lx * cosY - lz * sinY,
    center[1] + ly,
    center[2] + lx * sinY + lz * cosY,
  ];
  const rotateNormal = (nx: number, ny: number, nz: number): Vector3Tuple => [
    nx * cosY - nz * sinY,
    ny,
    nx * sinY + nz * cosY,
  ];

  const faces: {
    normal: [number, number, number];
    corners: [number, number, number][];
    shade: number;
  }[] = [
    { normal: [0, 1, 0], corners: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]], shade: 1.05 },
    { normal: [0, -1, 0], corners: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]], shade: 0.72 },
    { normal: [0, 0, 1], corners: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]], shade: 0.96 },
    { normal: [0, 0, -1], corners: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]], shade: 0.88 },
    { normal: [1, 0, 0], corners: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]], shade: 0.92 },
    { normal: [-1, 0, 0], corners: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]], shade: 0.86 },
  ];

  const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const face of faces) {
    const start = mesh.positions.length / 3;
    const worldNormal = rotateNormal(...face.normal);
    for (let i = 0; i < 4; i++) {
      const corner = face.corners[i]!;
      const pos = rotateLocal(...corner);
      const tY = corner[1] > 0 ? 1 : 0;
      const col = scaleVector(mixVectors(baseColor, topColor, tY), face.shade);
      appendMeshVertex(mesh, pos, worldNormal, uvs[i]![0], uvs[i]![1], col, 0);
    }
    mesh.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
}

/**
 * Braided golden wheat spike made of overlapping plump grain spikelets and delicate awns
 * along the upper arching culm.
 */
function appendWheatSpike(
  earMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  spikeRadius: number,
  grainColor: ReadonlyVector3Tuple,
  leafColor: ReadonlyVector3Tuple,
  maturation: number,
  windMax: number,
  lod: 0 | 1 | 2,
): void {
  const tiers = lod === 0 ? 9 : lod === 1 ? 6 : 4;
  const baseCol = mixVectors(leafColor, grainColor, clamp(0.35 + maturation * 0.65, 0, 1));
  const brightCol = scaleVector(grainColor, 1.12);
  const darkChaff = scaleVector(baseCol, 0.78);

  // Tapered central grain core (spindle profile, never a flat-bottomed cone)
  const coreStart = earMesh.positions.length / 3;
  const coreRings = lod === 0 ? 6 : 4;
  const coreSides = lod === 0 ? 6 : 5;
  for (let row = 0; row <= coreRings; row++) {
    const f = row / coreRings;
    const t = lerp(0.68, 0.99, f);
    const c = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const spindle = Math.sin(Math.pow(clamp(f, 0.02, 0.98), 0.72) * Math.PI);
    const r = spikeRadius * 0.55 * spindle;
    const col = mixVectors(darkChaff, baseCol, 0.35 + f * 0.55);
    const wind = t * t * windMax;
    for (let s = 0; s <= coreSides; s++) {
      const a = (TAU * (s % coreSides)) / coreSides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      appendMeshVertex(earMesh, addVectors(c, scaleVector(radial, r)), radial, s / coreSides, f, col, wind);
    }
  }
  appendQuadGridIndices(earMesh, coreStart, coreRings, coreSides);

  // Overlapping braided wheat spikelet glumes + fine golden awns
  for (let tier = 0; tier < tiers; tier++) {
    const progress = tier / Math.max(1, tiers - 1);
    const t = lerp(0.66, 0.97, progress);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.035));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.035));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const envelope = Math.sin(Math.pow(progress, 0.72) * Math.PI * 0.88 + 0.18);
    const kernelLen = spikeRadius * lerp(2.2, 3.6, envelope);
    const kernelHalfW = spikeRadius * lerp(0.45, 0.78, envelope);
    const wind = t * t * windMax;

    for (let pair = 0; pair < 2; pair++) {
      const azimuth = tier * GOLDEN_ANGLE + pair * Math.PI;
      const radial = addVectors(scaleVector(frame.right, Math.cos(azimuth)), scaleVector(frame.up, Math.sin(azimuth)));
      const dir = normalizeVector(addVectors(scaleVector(frame.forward, 0.86), scaleVector(radial, 0.52)));
      const side = normalizeVector(crossProduct(dir, radial));
      const normal = normalizeVector(crossProduct(side, dir));

      const start = earMesh.positions.length / 3;
      const midPos = addVectors(origin, scaleVector(dir, kernelLen * 0.52));
      const tipPos = addVectors(origin, scaleVector(dir, kernelLen));
      const awnTip = addVectors(tipPos, scaleVector(normalizeVector(addVectors(frame.forward, scaleVector(radial, 0.25))), kernelLen * 0.85));

      appendMeshVertex(earMesh, addVectors(origin, scaleVector(side, -kernelHalfW * 0.35)), normal, 0, 0, darkChaff, wind);
      appendMeshVertex(earMesh, addVectors(origin, scaleVector(side, kernelHalfW * 0.35)), normal, 1, 0, darkChaff, wind);
      appendMeshVertex(earMesh, addVectors(midPos, scaleVector(side, -kernelHalfW)), normal, 0, 0.45, baseCol, wind);
      appendMeshVertex(earMesh, addVectors(midPos, scaleVector(side, kernelHalfW)), normal, 1, 0.45, baseCol, wind);
      appendMeshVertex(earMesh, addVectors(tipPos, scaleVector(side, -kernelHalfW * 0.22)), normal, 0, 0.8, brightCol, wind);
      appendMeshVertex(earMesh, addVectors(tipPos, scaleVector(side, kernelHalfW * 0.22)), normal, 1, 0.8, brightCol, wind);
      appendMeshVertex(earMesh, addVectors(awnTip, scaleVector(side, -kernelHalfW * 0.04)), normal, 0, 1, brightCol, wind);
      appendMeshVertex(earMesh, addVectors(awnTip, scaleVector(side, kernelHalfW * 0.04)), normal, 1, 1, brightCol, wind);
      appendQuadGridIndices(earMesh, start, 3, 1);
    }
  }
}

/**
 * 1. P2 Plantações (crop-rows):
 * Parallel tilled soil ridges separated by clean walkable paths, with arching golden wheat sheaves
 * whose soil geometry remains invariant across height/maturation changes.
 */
function generateCropRows(
  recipe: NaturePropRecipe,
  random: () => number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const soilMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const earMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const grainColor = srgbHexToLinear(recipe.parameters.primaryColor);
  const soilColor = srgbHexToLinear(recipe.parameters.secondaryColor);
  const leafColor = srgbHexToLinear(recipe.parameters.accentColor);

  const width = Math.max(0.4, recipe.parameters.width);
  const height = Math.max(0.2, recipe.parameters.height);
  const depth = Math.max(0.4, recipe.parameters.depth);
  const irregularity = clamp(recipe.parameters.irregularity, 0.05, 1);
  const formFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const maturation = clamp(recipe.parameters.accentFactor, 0, 1);
  const totalRequested = Math.round(clamp(recipe.parameters.detailCount, 3, 24));

  const rowCount = 3;
  const rowSpacing = width / rowCount;
  const ridgeWidth = rowSpacing * 0.62;
  const ridgeHeight = Math.min(0.14, rowSpacing * 0.20);
  const ridgeSegsZ = recipe.lod === 0 ? 12 : 6;
  const ridgeSegsX = recipe.lod === 0 ? 8 : 5;
  const darkFurrowColor = scaleVector(soilColor, 0.64);
  const crestSoilColor = scaleVector(soilColor, 1.14);

  for (let rowIdx = 0; rowIdx < rowCount; rowIdx++) {
    const rowCenterX = (rowIdx - (rowCount - 1) * 0.5) * rowSpacing;
    const startVertex = soilMesh.positions.length / 3;
    const startIndex = soilMesh.indices.length;

    for (let iz = 0; iz <= ridgeSegsZ; iz++) {
      const vz = iz / ridgeSegsZ;
      const z = (vz - 0.5) * depth;
      const endTaper = Math.sin(clamp(vz, 0.001, 0.999) * Math.PI);
      const endCapScale = Math.min(1, Math.pow(endTaper, 0.55) * 2.2);

      for (let ix = 0; ix <= ridgeSegsX; ix++) {
        const ux = ix / ridgeSegsX;
        const localX = (ux - 0.5) * ridgeWidth;
        const arch = Math.pow(Math.sin(ux * Math.PI), 0.85) * endCapScale;
        const clod = 1 + 0.08 * Math.sin(vz * 24 + ux * 9 + rowIdx * 2.1);
        const y = arch * ridgeHeight * clod;
        const col = mixVectors(darkFurrowColor, crestSoilColor, clamp(arch * clod, 0, 1));
        appendMeshVertex(soilMesh, [rowCenterX + localX, y, z], [0, 1, 0], ux * 2, vz * 3, col, 0);
      }
    }
    // (+row = +Z) × (+col = +X) = +Y upward!
    appendQuadGridIndicesOutward(soilMesh, startVertex, ridgeSegsZ, ridgeSegsX);
    recomputeGridNormals(soilMesh, startVertex, startIndex, ridgeSegsZ, ridgeSegsX, false);
  }

  // Distribute arching golden wheat sheaves strictly along the soil ridge crests
  const plantsPerRow = Math.max(
    2,
    Math.round((totalRequested / rowCount) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.75 : 0.55)),
  );
  const stalkColorBase = mixVectors(leafColor, grainColor, maturation * 0.36);
  const stalkColorTip = mixVectors(leafColor, grainColor, 0.38 + maturation * 0.56);
  const stalkRings = recipe.lod === 0 ? 7 : 4;
  const stalkSides = recipe.lod === 0 ? 5 : 4;
  const leafSegsL = recipe.lod === 0 ? 4 : 3;
  const stemsPerClump = recipe.lod === 0 ? 3 : recipe.lod === 1 ? 2 : 1;

  for (let rowIdx = 0; rowIdx < rowCount; rowIdx++) {
    const rowCenterX = (rowIdx - (rowCount - 1) * 0.5) * rowSpacing;
    for (let pIdx = 0; pIdx < plantsPerRow; pIdx++) {
      // Fixed random draw per plant slot keeps coordinates deterministic across maturation changes
      const rJitterX = random();
      const rJitterZ = random();
      const rLeanAngle = random();
      const rLeanAmp = random();
      const rHeightVar = random();
      const rYaw = random();

      const slotFraction = (pIdx + 0.5) / plantsPerRow;
      const plantX = rowCenterX + (rJitterX - 0.5) * ridgeWidth * 0.24;
      const plantZ = (slotFraction - 0.5) * depth * 0.84 + (rJitterZ - 0.5) * (depth / plantsPerRow) * 0.26;
      const baseHeight = height * lerp(0.84, 1.14, rHeightVar * irregularity + (1 - irregularity) * 0.5);

      for (let stemIdx = 0; stemIdx < stemsPerClump; stemIdx++) {
        const subAngle = rLeanAngle * TAU + stemIdx * GOLDEN_ANGLE;
        const offsetR = stemIdx === 0 ? 0 : ridgeWidth * 0.09;
        const sx = plantX + Math.cos(subAngle) * offsetR;
        const sz = plantZ + Math.sin(subAngle) * offsetR;
        const culmH = baseHeight * (stemIdx === 0 ? 1.0 : lerp(0.82, 0.96, stemIdx / stemsPerClump));
        const archReach = culmH * (0.16 + formFactor * 0.16 + irregularity * 0.12) * (0.65 + rLeanAmp * 0.55);
        const lx = Math.cos(subAngle) * archReach;
        const lz = Math.sin(subAngle) * archReach;
        const nodDrop = culmH * lerp(0.04, 0.16, maturation * formFactor);

        const basePos: Vector3Tuple = [sx, ridgeHeight * 0.72, sz];
        const stalkCurve: CubicBezierCurve = [
          basePos,
          [sx + lx * 0.18, basePos[1] + culmH * 0.44, sz + lz * 0.18],
          [sx + lx * 0.66, basePos[1] + culmH * 0.96, sz + lz * 0.66],
          [sx + lx, Math.max(ridgeHeight + 0.08, basePos[1] + culmH - nodDrop), sz + lz],
        ];

        const stemR = clamp(height * 0.0085, 0.005, 0.013);
        appendCurvedSweep(
          foliageMesh,
          stalkCurve,
          stemR,
          stemR * 0.42,
          stalkRings,
          stalkSides,
          stalkColorBase,
          stalkColorTip,
          0,
          0,
          0.85,
        );

        // Graceful arching ribbon leaves on the primary culm
        if (stemIdx === 0) {
          const leafCount = recipe.lod === 2 ? 2 : 4;
          for (let l = 0; l < leafCount; l++) {
            const attachT = 0.14 + (l / leafCount) * 0.44;
            const attachPos = sampleCubicBezier(stalkCurve, attachT);
            const leafYaw = rYaw * TAU + l * GOLDEN_ANGLE;
            const leafLen = culmH * lerp(0.32, 0.48, formFactor) * (1 - attachT * 0.3);
            const leafW = stemR * 3.4;
            appendBotanicalLeaf(
              foliageMesh,
              attachPos,
              leafYaw,
              0.45,
              leafLen,
              leafW,
              0.24,
              0.04,
              'ribbon',
              stalkColorBase,
              leafColor,
              leafSegsL,
              2,
              0.9,
            );
          }
        }

        // Sculpted braided wheat spike at top of every culm
        if (maturation > 0.08) {
          const spikeRadius = clamp(stemR * lerp(2.1, 3.0, formFactor) * lerp(0.65, 1.08, maturation), 0.012, 0.032);
          appendWheatSpike(
            earMesh,
            stalkCurve,
            spikeRadius,
            grainColor,
            leafColor,
            maturation,
            0.95,
            recipe.lod,
          );
        }
      }
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [soilMesh, foliageMesh];
  if (earMesh.positions.length > 0) meshes.push(earMesh);
  alignMeshesToGround(meshes, [soilMesh]);
  return meshes;
}

/**
 * Lush layered cabbage / lettuce rosette with broad rounded cupped leaves and pale inner heart.
 */
function appendLeafyHeadRosette(
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  radius: number,
  height: number,
  compactness: number,
  leafColor: ReadonlyVector3Tuple,
  heartColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const leafCount = lod === 0 ? 20 : lod === 1 ? 13 : 8;
  const segsL = lod === 0 ? 6 : 3;
  const segsW = lod === 0 ? 4 : 2;
  const deepLeaf = scaleVector(leafColor, 0.62);
  const midLeaf = scaleVector(leafColor, 0.92);
  const brightLeaf = scaleVector(leafColor, 1.08);
  const softHeart = mixVectors(leafColor, heartColor, 0.45);

  for (let i = 0; i < leafCount; i++) {
    const rank = i / Math.max(1, leafCount - 1); // 0 = tight upright inner heart, 1 = spreading outer rosette
    const azimuth = i * GOLDEN_ANGLE + (random() - 0.5) * 0.20;
    const pitch = lerp(1.18, 0.26, Math.pow(rank, 0.78)) * lerp(1.06, 0.84, 1 - compactness);
    const bladeLen = lerp(height * 0.50, radius * 1.04, Math.pow(rank, 0.74)) * lerp(0.92, 1.06, random());
    const bladeWidth = bladeLen * lerp(0.92, 1.18, compactness);
    const innerBlend = smoothstepRange(rank, 0.08, 0.48);
    const baseCol = mixVectors(softHeart, deepLeaf, innerBlend);
    const tipCol = mixVectors(softHeart, rank > 0.65 ? brightLeaf : midLeaf, clamp(0.28 + rank * 0.72, 0, 1));
    const origin: Vector3Tuple = [
      center[0] + Math.cos(azimuth) * radius * 0.09 * rank,
      center[1],
      center[2] + Math.sin(azimuth) * radius * 0.09 * rank,
    ];

    appendBotanicalLeaf(
      foliageMesh,
      origin,
      azimuth,
      pitch,
      bladeLen,
      bladeWidth,
      0.26,
      0.13 * (1 - compactness * 0.30),
      'rounded',
      baseCol,
      tipCol,
      segsL,
      segsW,
      0.30,
    );
  }
}

/**
 * Seamless conical half-emerged carrot root with organic horizontal root rings, rounded shoulder dome,
 * and feathery pinnate carrot foliage.
 */
function appendRootCarrot(
  rootMesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  shoulderRadius: number,
  height: number,
  rootColor: ReadonlyVector3Tuple,
  leafColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const rings = lod === 0 ? 11 : 7;
  const sides = lod === 0 ? 14 : 9;
  const rootH = height * 0.44;
  const leanX = (random() - 0.5) * shoulderRadius * 0.38;
  const leanZ = (random() - 0.5) * shoulderRadius * 0.38;
  const startVertex = rootMesh.positions.length / 3;
  const startIndex = rootMesh.indices.length;

  const darkRoot = scaleVector(rootColor, 0.72);
  const brightRoot = scaleVector(rootColor, 1.08);
  const crownGreen = mixVectors(rootColor, leafColor, 0.52);

  for (let row = 0; row <= rings; row++) {
    const v = row / rings; // 0 = buried lower waist, 0.72 = wide shoulder, 1.0 = closed rounded crown apex
    let r: number;
    let y: number;
    if (v <= 0.72) {
      const k = v / 0.72;
      r = shoulderRadius * lerp(0.56, 1.0, Math.pow(k, 0.75));
      y = center[1] - 0.02 + k * rootH;
    } else {
      const k = (v - 0.72) / 0.28;
      const domeAngle = k * Math.PI * 0.5;
      r = Math.max(0.001, shoulderRadius * Math.cos(domeAngle));
      y = center[1] - 0.02 + rootH + Math.sin(domeAngle) * shoulderRadius * 0.48;
    }

    const cx = center[0] + leanX * v;
    const cz = center[2] + leanZ * v;
    // Subtle horizontal root growth rings characteristic of carrots
    const ringBand = 0.90 + 0.12 * Math.sin(v * Math.PI * 11);
    const baseCol = v > 0.84
      ? mixVectors(brightRoot, crownGreen, (v - 0.84) / 0.16)
      : scaleVector(mixVectors(darkRoot, brightRoot, clamp(v / 0.75, 0, 1)), ringBand);

    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const a = u * TAU;
      const organic = 1 + 0.04 * Math.sin(a * 3 + v * 5);
      const px = cx + Math.cos(a) * r * organic;
      const pz = cz + Math.sin(a) * r * organic;
      appendMeshVertex(rootMesh, [px, y, pz], [Math.cos(a), 0.2, Math.sin(a)], u * 2, v * 2, baseCol, 0);
    }
  }
  appendQuadGridIndicesOutward(rootMesh, startVertex, rings, sides);
  recomputeGridNormals(rootMesh, startVertex, startIndex, rings, sides, true);

  // Delicate arching feathery carrot foliage petioles + side pinnae leaflets
  const stemCount = lod === 0 ? 6 : 4;
  const crownPos: Vector3Tuple = [
    center[0] + leanX,
    center[1] - 0.02 + rootH + shoulderRadius * 0.42,
    center[2] + leanZ,
  ];
  const deepGreen = scaleVector(leafColor, 0.72);
  const brightGreen = scaleVector(leafColor, 1.15);

  for (let i = 0; i < stemCount; i++) {
    const yaw = i * GOLDEN_ANGLE + random() * 0.35;
    const stemLen = height * lerp(0.54, 0.80, random());
    const reach = stemLen * lerp(0.32, 0.56, random());
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const stemCurve: CubicBezierCurve = [
      crownPos,
      [crownPos[0] + dx * reach * 0.22, crownPos[1] + stemLen * 0.48, crownPos[2] + dz * reach * 0.22],
      [crownPos[0] + dx * reach * 0.68, crownPos[1] + stemLen * 0.86, crownPos[2] + dz * reach * 0.68],
      [crownPos[0] + dx * reach, crownPos[1] + stemLen * 0.78, crownPos[2] + dz * reach],
    ];
    appendCurvedSweep(foliageMesh, stemCurve, shoulderRadius * 0.11, shoulderRadius * 0.035, 4, 4, deepGreen, leafColor, 0, 0, 0.55);

    // Paired feathery leaflets along upper half of each petiole
    const leafletPairs = lod === 0 ? 4 : 2;
    for (let p = 0; p < leafletPairs; p++) {
      const t = lerp(0.38, 0.92, p / Math.max(1, leafletPairs - 1));
      const attach = sampleCubicBezier(stemCurve, t);
      const pinnaLen = stemLen * lerp(0.24, 0.14, p / leafletPairs);
      for (const sideSign of [-1, 1]) {
        appendBotanicalLeaf(
          foliageMesh,
          attach,
          yaw + sideSign * 0.85,
          0.25,
          pinnaLen,
          pinnaLen * 0.44,
          0.16,
          0.18,
          'rounded',
          deepGreen,
          brightGreen,
          2,
          2,
          0.65,
        );
      }
    }
  }
}

/**
 * 2. P2 Hortaliças (vegetables):
 * Smooth cultivated garden loam mound with lush cabbage/lettuce rosettes and conical carrots.
 */
function generateVegetablesPatch(
  recipe: NaturePropRecipe,
  random: () => number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const soilMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const rootMesh = createPlantMeshBuffers<PropMeshSlot>('surface');

  const leafColor = srgbHexToLinear(recipe.parameters.primaryColor);
  const soilColor = srgbHexToLinear(recipe.parameters.secondaryColor);
  const rootColor = srgbHexToLinear(recipe.parameters.accentColor);
  const heartColor = mixVectors(leafColor, [0.84, 0.92, 0.66], 0.42);

  const width = Math.max(0.3, recipe.parameters.width);
  const height = Math.max(0.16, recipe.parameters.height);
  const depth = Math.max(0.3, recipe.parameters.depth);
  const formFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const rootRatio = clamp(recipe.parameters.accentFactor, 0, 1);
  const itemCount = Math.max(
    2,
    Math.round(clamp(recipe.parameters.detailCount, 2, 18) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.75 : 0.55)),
  );

  // Smooth organic cultivated garden mound (closed cleanly at y = 0)
  const soilRings = recipe.lod === 0 ? 9 : 5;
  const soilSides = recipe.lod === 0 ? 28 : 16;
  const moundH = Math.min(0.10, height * 0.22);
  const rx = width * 0.48;
  const rz = depth * 0.48;
  const soilStartVertex = soilMesh.positions.length / 3;
  const soilStartIndex = soilMesh.indices.length;

  for (let r = 0; r <= soilRings; r++) {
    const t = r / soilRings;
    const radialScale = Math.sin(t * Math.PI * 0.5);
    const y = moundH * Math.cos(t * Math.PI * 0.5);
    for (let s = 0; s <= soilSides; s++) {
      const a = (TAU * (s % soilSides)) / soilSides;
      const wobble = 1 + 0.04 * Math.sin(a * 3 + 0.6) * t + 0.025 * Math.cos(a * 5) * t;
      const clod = 1 + 0.08 * Math.sin(a * 7 + t * 9) * (1 - t);
      const px = Math.cos(a) * rx * radialScale * wobble;
      const pz = Math.sin(a) * rz * radialScale * wobble;
      const col = mixVectors(scaleVector(soilColor, 1.12), scaleVector(soilColor, 0.68), clamp(t * 0.85 + (1 - clod) * 0.3, 0, 1));
      appendMeshVertex(
        soilMesh,
        [px, y * clod, pz],
        [0, 1, 0],
        0.5 + 0.5 * radialScale * Math.cos(a),
        0.5 + 0.5 * radialScale * Math.sin(a),
        col,
        0,
      );
    }
  }
  // (+col = +Z) × (+row = +X) = +Y UPWARD!
  appendQuadGridIndices(soilMesh, soilStartVertex, soilRings, soilSides);
  recomputeGridNormals(soilMesh, soilStartVertex, soilStartIndex, soilRings, soilSides, true);

  // Non-overlapping placement of leafy heads and root carrots across the mound
  const placed: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < itemCount; i++) {
    const isCarrot = rootRatio > 0.2 && (i % 3 === 1 || (rootRatio > 0.78 && i % 2 === 1));
    const footprintR = isCarrot
      ? clamp(Math.min(width, depth) * 0.085, 0.045, 0.11)
      : clamp(Math.min(width, depth) * lerp(0.22, 0.15, i / itemCount), 0.10, 0.26);

    let px = 0;
    let pz = 0;
    let found = false;
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = i * GOLDEN_ANGLE + attempt * 0.72;
      const radFrac = i === 0 && attempt === 0 ? 0.06 : Math.sqrt(((i + 0.35 + attempt * 0.06) % itemCount) / itemCount) * 0.74;
      const candX = Math.cos(angle) * rx * radFrac;
      const candZ = Math.sin(angle) * rz * radFrac;
      const collides = placed.some(p => Math.hypot(p.x - candX, p.z - candZ) < p.r + footprintR * 0.85);
      if (!collides) {
        px = candX;
        pz = candZ;
        found = true;
        break;
      }
    }
    if (!found) continue;
    placed.push({ x: px, z: pz, r: footprintR });

    const normR = clamp(Math.hypot(px / rx, pz / rz), 0, 0.95);
    const py = moundH * Math.cos(normR * Math.PI * 0.5) * 0.88;

    if (isCarrot) {
      const carrotR = clamp(Math.min(width, depth) * 0.044, 0.024, 0.062) * lerp(0.88, 1.14, random());
      const carrotH = height * lerp(0.76, 1.04, random());
      appendRootCarrot(rootMesh, foliageMesh, [px, py, pz], carrotR, carrotH, rootColor, leafColor, recipe.lod, random);
    } else {
      appendLeafyHeadRosette(
        foliageMesh,
        [px, py, pz],
        footprintR,
        height * lerp(0.76, 0.58, i / itemCount),
        formFactor,
        leafColor,
        heartColor,
        recipe.lod,
        random,
      );
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [soilMesh, foliageMesh];
  if (rootMesh.positions.length > 0) meshes.push(rootMesh);
  alignMeshesToGround(meshes, [soilMesh]);
  return meshes;
}

/**
 * Outward-facing solid sculpted apple, pear, or orange with recomputed smooth normals,
 * curved woody stem, and optional small fresh leaf.
 */
function appendRevolutionFruit(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  leafMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  radius: number,
  height: number,
  kind: 'apple' | 'pear' | 'orange',
  baseColor: ReadonlyVector3Tuple,
  blushColor: ReadonlyVector3Tuple,
  stemColor: ReadonlyVector3Tuple,
  leafColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  yaw: number,
): void {
  const rings = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const v = row / rings; // 0 = base resting on basket, 1 = top apex
    const theta = lerp(0.002, Math.PI - 0.002, v);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    let profileR = sinTheta;
    let yOffset = (1 - cosTheta) * 0.5 * height;

    if (kind === 'apple') {
      // Classic apple silhouette: broader upper shoulder + concave apical stem dimple + flat bottom base
      profileR = sinTheta * (0.90 + 0.16 * Math.sin(v * Math.PI * 0.85));
      const topDimple = v > 0.82 ? Math.pow((v - 0.82) / 0.18, 2) * height * 0.16 : 0;
      const baseDimple = v < 0.15 ? Math.pow((0.15 - v) / 0.15, 2) * height * 0.06 : 0;
      yOffset = yOffset - topDimple + baseDimple;
    } else if (kind === 'pear') {
      // Pyriform pear: rounded full lower belly tapering smoothly into slender neck
      const neckProfile = v < 0.48
        ? Math.sin((v / 0.48) * Math.PI * 0.5) * 1.04
        : lerp(1.04, 0.44, Math.pow((v - 0.48) / 0.52, 0.82)) * Math.sin(theta);
      profileR = v < 0.48 ? neckProfile : Math.max(0.002, neckProfile);
      yOffset = Math.pow(v, 0.92) * height * 1.15;
    }

    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const a = u * TAU + yaw;
      const lobe = kind === 'apple' ? 1 + 0.04 * Math.cos(u * TAU * 5) * sinTheta : 1;
      const r = radius * profileR * lobe;
      const px = center[0] + Math.cos(a) * r;
      const py = center[1] + yOffset;
      const pz = center[2] + Math.sin(a) * r;

      const blushFactor = clamp(0.2 + 0.55 * v + 0.25 * Math.cos(u * TAU), 0, 1);
      const col = scaleVector(mixVectors(baseColor, blushColor, blushFactor), 0.84 + 0.2 * v);
      appendMeshVertex(mesh, [px, py, pz], [Math.cos(a), 0, Math.sin(a)], u, v, col, 0);
    }
  }
  // (+row = +Y) × (+col = +Z) -> outward via flipped quad indices!
  appendQuadGridIndicesOutward(mesh, startVertex, rings, sides);
  recomputeGridNormals(mesh, startVertex, startIndex, rings, sides, true);

  // Curved woody peduncle stem at apex
  const topY = center[1] + (kind === 'pear' ? height * 1.12 : height * 0.86);
  const dx = Math.cos(yaw) * radius * 0.24;
  const dz = Math.sin(yaw) * radius * 0.24;
  const stemCurve: CubicBezierCurve = [
    [center[0], topY, center[2]],
    [center[0] + dx * 0.25, topY + radius * 0.22, center[2] + dz * 0.25],
    [center[0] + dx * 0.72, topY + radius * 0.36, center[2] + dz * 0.72],
    [center[0] + dx, topY + radius * 0.42, center[2] + dz],
  ];
  appendCurvedSweep(stemMesh, stemCurve, radius * 0.068, radius * 0.042, 3, 5, stemColor, scaleVector(stemColor, 1.15), 0, 0, 0);

  // Fresh green accent leaf on apples and pears
  if (kind !== 'orange' && lod < 2) {
    appendBotanicalLeaf(
      leafMesh,
      [center[0] + dx * 0.3, topY + radius * 0.22, center[2] + dz * 0.3],
      yaw + 1.4,
      0.32,
      radius * 0.85,
      radius * 0.45,
      0.22,
      0.04,
      'rounded',
      scaleVector(leafColor, 0.82),
      scaleVector(leafColor, 1.15),
      3,
      2,
      0.2,
    );
  }
}

function appendBananaBunch(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  yaw: number,
  scale: number,
  yellowColor: ReadonlyVector3Tuple,
  stemColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const count = lod === 2 ? 3 : 4;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const crownPos: Vector3Tuple = [
    center[0] - cosY * scale * 0.46,
    center[1] + scale * 0.44,
    center[2] - sinY * scale * 0.46,
  ];

  // Woody banana hand crown collar
  const crownCurve: CubicBezierCurve = [
    [crownPos[0] - cosY * scale * 0.14, crownPos[1] + scale * 0.12, crownPos[2] - sinY * scale * 0.14],
    [crownPos[0] - cosY * scale * 0.08, crownPos[1] + scale * 0.08, crownPos[2] - sinY * scale * 0.08],
    crownPos,
    [crownPos[0] + cosY * scale * 0.04, crownPos[1] - scale * 0.02, crownPos[2] + sinY * scale * 0.04],
  ];
  appendCurvedSweep(mesh, crownCurve, scale * 0.11, scale * 0.14, 3, 6, stemColor, mixVectors(stemColor, yellowColor, 0.35), 0, 0, 0);

  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) * 0.5) * 0.30;
    const bYaw = yaw + spread;
    const dx = Math.cos(bYaw);
    const dz = Math.sin(bYaw);
    const len = scale * (1.18 - Math.abs(spread) * 0.22);

    const curve: CubicBezierCurve = [
      crownPos,
      [crownPos[0] + dx * len * 0.24, center[1] + scale * 0.10, crownPos[2] + dz * len * 0.24],
      [crownPos[0] + dx * len * 0.72, center[1] + scale * 0.08, crownPos[2] + dz * len * 0.72],
      [crownPos[0] + dx * len, center[1] + scale * 0.36, crownPos[2] + dz * len],
    ];

    const start = mesh.positions.length / 3;
    const rings = lod === 0 ? 8 : 5;
    const sides = 5;
    const maxR = scale * 0.15;

    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const c = sampleCubicBezier(curve, t);
      const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.04));
      const behind = sampleCubicBezier(curve, Math.max(0, t - 0.04));
      const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
      const profile = Math.sin(Math.pow(clamp(t, 0.02, 0.98), 0.75) * Math.PI);
      const rad = maxR * (0.18 + 0.82 * profile);
      const isTip = t < 0.10 || t > 0.90;
      const col = isTip ? mixVectors(yellowColor, stemColor, 0.72) : scaleVector(yellowColor, 0.92 + 0.12 * profile);

      for (let s = 0; s <= sides; s++) {
        const a = (TAU * (s % sides)) / sides;
        const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
        appendMeshVertex(mesh, addVectors(c, scaleVector(radial, rad)), radial, s / sides, t, col, 0);
      }
    }
    appendQuadGridIndices(mesh, start, rings, sides);
  }
}

/**
 * 3. P2 Frutas (fruit-harvest):
 * Solid double-walled woven harvest platter with non-overlapping apples, pears, oranges, and bananas.
 */
function generateFruitHarvest(
  recipe: NaturePropRecipe,
  random: () => number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const trayMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const fruitMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const bananaMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const primaryFruitCol = srgbHexToLinear(recipe.parameters.primaryColor);
  const trayCol = srgbHexToLinear(recipe.parameters.secondaryColor);
  const goldenFruitCol = srgbHexToLinear(recipe.parameters.accentColor);
  const leafGreen: Vector3Tuple = [0.14, 0.44, 0.10];
  const pearGreen = mixVectors(goldenFruitCol, [0.36, 0.62, 0.14], 0.52);
  const orangeCol = mixVectors(primaryFruitCol, goldenFruitCol, 0.48);

  const width = Math.max(0.35, recipe.parameters.width);
  const height = Math.max(0.18, recipe.parameters.height);
  const depth = Math.max(0.35, recipe.parameters.depth);
  const requestedCount = Math.max(
    4,
    Math.round(clamp(recipe.parameters.detailCount, 4, 18) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.78 : 0.58)),
  );

  // Solid double-walled woven reed basket/platter (inner floor -> thick braided rim -> outer wall -> flat base)
  const trayRx = width * 0.48;
  const trayRz = depth * 0.48;
  const trayH = Math.min(0.12, height * 0.28);
  const floorY = 0.024;
  // Cross-section profile points [radiusFactor, yHeight] going from inner center -> rim -> outer wall -> outer base
  const profile: readonly [number, number][] = [
    [0.002, floorY],
    [0.45, floorY],
    [0.82, floorY + 0.006],
    [0.92, trayH * 0.85],
    [0.97, trayH],
    [1.02, trayH * 0.94],
    [0.98, trayH * 0.45],
    [0.88, 0.004],
    [0.002, 0.0],
  ];
  const traySides = recipe.lod === 0 ? 28 : 16;
  const trayStartVertex = trayMesh.positions.length / 3;
  const trayStartIndex = trayMesh.indices.length;

  for (let row = 0; row < profile.length; row++) {
    const [radFrac, py] = profile[row]!;
    const v = row / (profile.length - 1);
    const shade = row >= 3 && row <= 5 ? 1.06 : row <= 2 ? 0.86 : 0.74;
    for (let s = 0; s <= traySides; s++) {
      const u = s / traySides;
      const a = u * TAU;
      const weave = 1 + 0.018 * Math.sin(a * 16 + row * 2.5) * (radFrac > 0.2 ? 1 : 0);
      const px = Math.cos(a) * trayRx * radFrac * weave;
      const pz = Math.sin(a) * trayRz * radFrac * weave;
      const weaveShade = shade * (0.92 + 0.14 * Math.sin(a * 16 + row * 2.2));
      appendMeshVertex(trayMesh, [px, py, pz], [0, 1, 0], u * 3, v * 2, scaleVector(trayCol, weaveShade), 0);
    }
  }
  // Profile walks inner-center -> outward -> rim -> down outer wall -> back to bottom center:
  // (+col = +Z) × (+row = +X on floor, +Y on inner wall, -Y on outer wall) => outward everywhere!
  appendQuadGridIndices(trayMesh, trayStartVertex, profile.length - 1, traySides);
  recomputeGridNormals(trayMesh, trayStartVertex, trayStartIndex, profile.length - 1, traySides, true);

  // Reserve a clean back-left zone for the banana bunch so zero fruits clip through it
  const fruitScale = Math.min(width, depth) * 0.104;
  const bananaCenter: Vector3Tuple = [-trayRx * 0.34, floorY + 0.008, -trayRz * 0.26];
  appendBananaBunch(
    bananaMesh,
    bananaCenter,
    0.42,
    fruitScale * 1.72,
    goldenFruitCol,
    scaleVector(trayCol, 0.45),
    recipe.lod,
  );

  // Non-overlapping circle packing for abundant apples, pears, and oranges filling the basket
  const placed: { x: number; z: number; r: number }[] = [
    // Banana bunch exclusion discs
    { x: bananaCenter[0], z: bananaCenter[2], r: fruitScale * 1.05 },
    { x: bananaCenter[0] + fruitScale * 0.85, z: bananaCenter[2] + fruitScale * 0.32, r: fruitScale * 0.92 },
  ];
  const kinds: ('apple' | 'pear' | 'orange')[] = ['apple', 'pear', 'orange'];
  const maxInnerRx = trayRx * 0.78;
  const maxInnerRz = trayRz * 0.78;

  for (let i = 0; i < requestedCount; i++) {
    const kind = kinds[i % 3]!;
    const fRadius = fruitScale * lerp(0.84, 1.02, random());
    const fHeight = fRadius * (kind === 'pear' ? 1.84 : kind === 'apple' ? 1.56 : 1.52);

    let px = 0;
    let pz = 0;
    let found = false;
    for (let attempt = 0; attempt < 96; attempt++) {
      const a = i * GOLDEN_ANGLE + attempt * 0.41;
      const ringT = (attempt % 12) / 11;
      const frac = 0.16 + ringT * 0.84;
      const candX = Math.cos(a) * (maxInnerRx - fRadius * 0.62) * frac;
      const candZ = Math.sin(a) * (maxInnerRz - fRadius * 0.62) * frac;
      const collides = placed.some(p => Math.hypot(p.x - candX, p.z - candZ) < p.r + fRadius + 0.008);
      if (!collides) {
        px = candX;
        pz = candZ;
        found = true;
        break;
      }
    }
    if (!found) continue;
    placed.push({ x: px, z: pz, r: fRadius });

    const baseCol = kind === 'apple'
      ? scaleVector(primaryFruitCol, 0.74)
      : kind === 'pear'
        ? scaleVector(pearGreen, 0.86)
        : scaleVector(orangeCol, 0.84);
    const blushCol = kind === 'apple'
      ? mixVectors(primaryFruitCol, [0.95, 0.38, 0.12], 0.25)
      : kind === 'pear'
        ? mixVectors(pearGreen, primaryFruitCol, 0.32)
        : scaleVector(orangeCol, 1.12);

    appendRevolutionFruit(
      fruitMesh,
      trayMesh,
      foliageMesh,
      [px, floorY + 0.002, pz],
      fRadius,
      fHeight,
      kind,
      baseCol,
      blushCol,
      scaleVector(trayCol, 0.42),
      leafGreen,
      recipe.lod,
      random() * TAU,
    );
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [trayMesh, fruitMesh, bananaMesh];
  if (foliageMesh.positions.length > 0) meshes.push(foliageMesh);
  alignMeshesToGround(meshes, [trayMesh]);
  return meshes;
}

/**
 * Outward-facing radially ribbed pumpkin with depressed top/bottom navels, recomputed smooth normals,
 * and gnarled curved 5-ribbed woody peduncle stem.
 */
function appendRibbedPumpkin(
  bodyMesh: PlantMeshBuffers<PropMeshSlot>,
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  radiusX: number,
  height: number,
  radiusZ: number,
  ribDepthFactor: number,
  irregularity: number,
  rindColor: ReadonlyVector3Tuple,
  grooveColor: ReadonlyVector3Tuple,
  stemColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const rings = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const sides = lod === 0 ? 36 : lod === 1 ? 22 : 14;
  const ribCount = Math.round(lerp(9, 14, ribDepthFactor));
  const ribAmp = lerp(0.06, 0.16, ribDepthFactor);
  const yaw = random() * TAU;
  const startVertex = bodyMesh.positions.length / 3;
  const startIndex = bodyMesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const v = row / rings; // 0 = base navel, 1 = top navel
    const theta = lerp(0.003, Math.PI - 0.003, v);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    // Oblate squash profile with recessed top and bottom navels
    const crownDip = Math.pow(Math.max(0, Math.abs(v - 0.5) * 2 - 0.62) / 0.38, 2) * 0.18;
    const yNorm = (1 - cosTheta) * 0.5 * (1 - crownDip);
    const bellyProfile = Math.pow(sinTheta, 0.80);

    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const a = u * TAU + yaw;
      const ribWave = Math.cos(u * TAU * ribCount);
      const lobeShape = 1 + ribAmp * (ribWave > 0 ? Math.pow(ribWave, 0.65) : ribWave * 1.15) * sinTheta;
      const organicWarp = 1 + (Math.sin(a * 2 + yaw) * 0.06 + Math.cos(a * 3) * 0.04) * irregularity;

      const px = center[0] + Math.cos(a) * radiusX * bellyProfile * lobeShape * organicWarp;
      const py = center[1] + height * yNorm;
      const pz = center[2] + Math.sin(a) * radiusZ * bellyProfile * lobeShape * organicWarp;

      const grooveBlend = clamp((0.5 - ribWave * 0.5) * (0.48 + ribDepthFactor * 0.42), 0, 0.82);
      const navelShade = 1 - crownDip * 1.55;
      const heightShade = lerp(0.76, 1.03, Math.pow(clamp(yNorm, 0, 1), 0.7)) * navelShade;
      const col = scaleVector(mixVectors(rindColor, grooveColor, clamp(grooveBlend + crownDip * 2.2, 0, 0.9)), heightShade);
      appendMeshVertex(bodyMesh, [px, py, pz], [Math.cos(a), 0, Math.sin(a)], u * 2, v, col, 0);
    }
  }
  // (+row = +Y) × (+col = +Z) -> outward via flipped quad indices!
  appendQuadGridIndicesOutward(bodyMesh, startVertex, rings, sides);
  recomputeGridNormals(bodyMesh, startVertex, startIndex, rings, sides, true);

  // Curved gnarled 5-ribbed woody peduncle stem emerging from the recessed top navel
  const navelY = center[1] + height * 0.78;
  const stemH = height * 0.36;
  const stemDir = random() * TAU;
  const sx = Math.cos(stemDir) * radiusX * 0.28;
  const sz = Math.sin(stemDir) * radiusZ * 0.28;
  const stemCurve: CubicBezierCurve = [
    [center[0], navelY, center[2]],
    [center[0] + sx * 0.2, navelY + stemH * 0.48, center[2] + sz * 0.2],
    [center[0] + sx * 0.66, navelY + stemH * 0.88, center[2] + sz * 0.66],
    [center[0] + sx, navelY + stemH * 0.92, center[2] + sz],
  ];
  const baseStemR = Math.min(radiusX, radiusZ) * 0.165;
  appendCurvedSweep(
    stemMesh,
    stemCurve,
    baseStemR,
    baseStemR * 0.46,
    lod === 0 ? 6 : 4,
    6,
    scaleVector(stemColor, 0.78),
    stemColor,
    0.20,
    5,
    0,
  );
}

/**
 * 4. P2 Abóboras (pumpkin):
 * Non-overlapping cluster of ribbed pumpkins connected by trailing curved vines and lobed pumpkin leaves.
 */
function generatePumpkinPatch(
  recipe: NaturePropRecipe,
  random: () => number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const pumpkinMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const rindColor = srgbHexToLinear(recipe.parameters.primaryColor);
  const stemColor = srgbHexToLinear(recipe.parameters.secondaryColor);
  const vineColor = srgbHexToLinear(recipe.parameters.accentColor);
  const grooveColor = mixVectors(rindColor, stemColor, 0.56);

  const width = Math.max(0.3, recipe.parameters.width);
  const height = Math.max(0.18, recipe.parameters.height);
  const depth = Math.max(0.3, recipe.parameters.depth);
  const irregularity = clamp(recipe.parameters.irregularity, 0.05, 1);
  const ribFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const foliageDensity = clamp(recipe.parameters.accentFactor, 0, 1);
  const requestedCount = Math.round(clamp(recipe.parameters.detailCount, 1, 10));
  const count = recipe.lod === 2 ? Math.min(requestedCount, 3) : requestedCount;

  // Hero central pumpkin grounded cleanly at y = 0
  const heroRx = width * (count > 1 ? 0.30 : 0.44);
  const heroRz = depth * (count > 1 ? 0.30 : 0.44);
  appendRibbedPumpkin(
    pumpkinMesh,
    stemMesh,
    [0, 0, 0],
    heroRx,
    height,
    heroRz,
    ribFactor,
    irregularity,
    rindColor,
    grooveColor,
    stemColor,
    recipe.lod,
    random,
  );

  // Non-overlapping satellite pumpkins spaced cleanly around the hero pumpkin
  const placed: { x: number; z: number; r: number }[] = [
    { x: 0, z: 0, r: Math.max(heroRx, heroRz) * 1.12 },
  ];
  const startAngle = random() * TAU;

  for (let i = 1; i < count; i++) {
    const scale = lerp(0.42, 0.64, random());
    const subRx = heroRx * scale * lerp(0.90, 1.12, random());
    const subRz = heroRz * scale * lerp(0.90, 1.12, random());
    const subH = height * scale * lerp(0.84, 1.12, random());
    const subFootprint = Math.max(subRx, subRz) * 1.12;

    let px = 0;
    let pz = 0;
    let placedOk = false;
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = startAngle + (i - 1) * GOLDEN_ANGLE + attempt * 0.45;
      const dist = placed[0]!.r + subFootprint + 0.03 + attempt * 0.025;
      const candX = Math.cos(angle) * dist;
      const candZ = Math.sin(angle) * dist;
      const overlaps = placed.some(p => Math.hypot(p.x - candX, p.z - candZ) < p.r + subFootprint + 0.02);
      if (!overlaps) {
        px = candX;
        pz = candZ;
        placedOk = true;
        break;
      }
    }
    if (!placedOk) continue;
    placed.push({ x: px, z: pz, r: subFootprint });

    const subRind = scaleVector(rindColor, lerp(0.86, 1.14, random()));
    appendRibbedPumpkin(
      pumpkinMesh,
      stemMesh,
      [px, 0, pz],
      subRx,
      subH,
      subRz,
      ribFactor,
      irregularity,
      subRind,
      grooveColor,
      stemColor,
      recipe.lod,
      random,
    );
  }

  // Trailing ground vines + lobed pumpkin leaves attached to the vine stems (zero floating triangles!)
  if (foliageDensity > 0.1) {
    const vineCount = Math.max(2, Math.round(lerp(2, 5, foliageDensity)));
    const darkVine = scaleVector(vineColor, 0.68);
    const brightLeaf = scaleVector(vineColor, 1.12);

    for (let vIdx = 0; vIdx < vineCount; vIdx++) {
      const baseAngle = startAngle + 0.8 + (vIdx * TAU) / vineCount + (random() - 0.5) * 0.35;
      const vineLen = Math.min(width, depth) * lerp(0.42, 0.68, foliageDensity);
      const dx = Math.cos(baseAngle);
      const dz = Math.sin(baseAngle);
      const sideX = -dz;
      const sideZ = dx;
      const sway = (vIdx % 2 === 0 ? 1 : -1) * vineLen * 0.24;

      const vineCurve: CubicBezierCurve = [
        [dx * heroRx * 0.62, 0.022, dz * heroRz * 0.62],
        [dx * (heroRx + vineLen * 0.30) + sideX * sway, 0.032, dz * (heroRz + vineLen * 0.30) + sideZ * sway],
        [dx * (heroRx + vineLen * 0.70) - sideX * sway * 0.7, 0.026, dz * (heroRz + vineLen * 0.70) - sideZ * sway * 0.7],
        [dx * (heroRx + vineLen), 0.018, dz * (heroRz + vineLen)],
      ];
      appendCurvedSweep(foliageMesh, vineCurve, 0.014, 0.006, 7, 5, darkVine, vineColor, 0, 0, 0.1);

      // Attach broad lobed pumpkin leaves along the vine where they do not clip pumpkins
      const leavesPerVine = recipe.lod === 0 ? 2 : 1;
      for (let l = 0; l < leavesPerVine; l++) {
        const t = lerp(0.45, 0.88, (l + 0.5) / leavesPerVine);
        const anchor = sampleCubicBezier(vineCurve, t);
        const insidePumpkin = placed.some(p => Math.hypot(p.x - anchor[0], p.z - anchor[2]) < p.r * 0.92);
        if (insidePumpkin) continue;
        const leafLen = Math.min(width, depth) * lerp(0.18, 0.26, random());
        appendBotanicalLeaf(
          foliageMesh,
          [anchor[0], anchor[1] + 0.015, anchor[2]],
          baseAngle + (l % 2 === 0 ? 0.55 : -0.55),
          0.22,
          leafLen,
          leafLen * 0.96,
          0.20,
          0.10,
          'lobed',
          darkVine,
          brightLeaf,
          recipe.lod === 0 ? 5 : 3,
          3,
          0.25,
        );
      }
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [pumpkinMesh, stemMesh];
  if (foliageMesh.positions.length > 0) meshes.push(foliageMesh);
  alignMeshesToGround(meshes, [pumpkinMesh]);
  return meshes;
}

/**
 * Multi-petal marigold / garden flower bloom atop a short green stem for cultivated garden beds.
 */
function appendGardenBloom(
  flowerMesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: ReadonlyVector3Tuple,
  stemHeight: number,
  bloomRadius: number,
  bloomColor: ReadonlyVector3Tuple,
  stemColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const top: Vector3Tuple = [basePos[0], basePos[1] + stemHeight, basePos[2]];
  const stemCurve: CubicBezierCurve = [
    [basePos[0], basePos[1], basePos[2]],
    [basePos[0], basePos[1] + stemHeight * 0.35, basePos[2]],
    [basePos[0], basePos[1] + stemHeight * 0.72, basePos[2]],
    top,
  ];
  appendCurvedSweep(foliageMesh, stemCurve, bloomRadius * 0.14, bloomRadius * 0.09, 3, 4, scaleVector(stemColor, 0.8), stemColor, 0, 0, 0.35);

  const outerCount = lod === 0 ? 9 : 6;
  const deepBloom = scaleVector(bloomColor, 0.72);
  const brightBloom = scaleVector(bloomColor, 1.14);
  for (let p = 0; p < outerCount; p++) {
    const yaw = (p * TAU) / outerCount;
    appendBotanicalLeaf(
      flowerMesh,
      top,
      yaw,
      0.22,
      bloomRadius,
      bloomRadius * 0.72,
      0.34,
      0.08,
      'rounded',
      deepBloom,
      brightBloom,
      2,
      2,
      0.45,
    );
  }
  if (lod < 2) {
    const innerCount = lod === 0 ? 7 : 5;
    for (let p = 0; p < innerCount; p++) {
      const yaw = (p * TAU) / innerCount + 0.36;
      appendBotanicalLeaf(
        flowerMesh,
        [top[0], top[1] + bloomRadius * 0.08, top[2]],
        yaw,
        0.62,
        bloomRadius * 0.72,
        bloomRadius * 0.54,
        0.24,
        0.10,
        'rounded',
        brightBloom,
        mixVectors(brightBloom, [1.0, 0.88, 0.25], 0.35),
        2,
        2,
        0.45,
      );
    }
  }
  // Golden-amber domed marigold floret cushion in the center
  const centerR = bloomRadius * 0.34;
  const centerH = bloomRadius * 0.26;
  const centerSides = lod === 0 ? 8 : 5;
  const cStart = flowerMesh.positions.length / 3;
  const cBase: Vector3Tuple = [0.76, 0.38, 0.04];
  const cTop: Vector3Tuple = [0.98, 0.76, 0.14];
  for (let r = 0; r <= 2; r++) {
    const v = r / 2;
    const rad = centerR * Math.cos(v * Math.PI * 0.48);
    const y = top[1] + centerH * Math.sin(v * Math.PI * 0.5);
    const col = mixVectors(cBase, cTop, v);
    for (let s = 0; s <= centerSides; s++) {
      const a = (TAU * (s % centerSides)) / centerSides;
      const n = normalizeVector([Math.cos(a) * (1 - v * 0.7), 0.35 + v * 0.65, Math.sin(a) * (1 - v * 0.7)], 1e-9);
      appendMeshVertex(flowerMesh, [top[0] + Math.cos(a) * rad, y, top[2] + Math.sin(a) * rad], n, s / centerSides, v, col, 0.45);
    }
  }
  appendQuadGridIndicesOutward(flowerMesh, cStart, 2, centerSides);
}

/**
 * 5. P2 Canteiros (garden-bed):
 * Crafted raised timber planter bed filled with outward-facing furrowed dark loam soil,
 * lush rounded cabbage/lettuce rosettes, and delicate flowering marigold companions.
 */
function generateGardenBed(
  recipe: NaturePropRecipe,
  random: () => number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const frameMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const soilMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const flowerMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const plantColor = srgbHexToLinear(recipe.parameters.primaryColor);
  const borderColor = srgbHexToLinear(recipe.parameters.secondaryColor);
  const bloomColor = srgbHexToLinear(recipe.parameters.accentColor);
  const soilColor = scaleVector(borderColor, 0.44);

  const width = Math.max(0.45, recipe.parameters.width);
  const height = Math.max(0.18, recipe.parameters.height);
  const depth = Math.max(0.45, recipe.parameters.depth);
  const formFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const bloomFactor = clamp(recipe.parameters.accentFactor, 0, 1);
  const requestedPlants = Math.round(clamp(recipe.parameters.detailCount, 2, 24));

  const wallThickness = clamp(Math.min(width, depth) * 0.062, 0.045, 0.10);
  const wallHeight = height * 0.44;
  const plankHeight = wallHeight * 0.47;
  const borderTopColor = scaleVector(borderColor, 1.10);
  const borderBaseColor = scaleVector(borderColor, 0.76);

  // Two-tier horizontal timber planks on all 4 walls for crafted joinery detail
  const innerW = width - wallThickness * 2;
  const innerD = depth - wallThickness * 2;
  for (let tier = 0; tier < 2; tier++) {
    const centerY = tier === 0 ? plankHeight * 0.5 : wallHeight - plankHeight * 0.5;
    const tierBase = scaleVector(borderBaseColor, tier === 0 ? 0.92 : 1.0);
    const tierTop = scaleVector(borderTopColor, tier === 0 ? 0.96 : 1.04);
    appendBeveledBox(frameMesh, [0, centerY, (depth - wallThickness) * 0.5], innerW, plankHeight, wallThickness, 0, tierBase, tierTop);
    appendBeveledBox(frameMesh, [0, centerY, -(depth - wallThickness) * 0.5], innerW, plankHeight, wallThickness, 0, tierBase, tierTop);
    appendBeveledBox(frameMesh, [(width - wallThickness) * 0.5, centerY, 0], wallThickness, plankHeight, innerD, 0, tierBase, tierTop);
    appendBeveledBox(frameMesh, [-(width - wallThickness) * 0.5, centerY, 0], wallThickness, plankHeight, innerD, 0, tierBase, tierTop);
  }

  // Four sturdy timber corner posts
  const postSize = wallThickness * 1.24;
  const postHeight = wallHeight * 1.12;
  const cornerX = (width - wallThickness) * 0.5;
  const cornerZ = (depth - wallThickness) * 0.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      appendBeveledBox(
        frameMesh,
        [sx * cornerX, postHeight * 0.5, sz * cornerZ],
        postSize,
        postHeight,
        postSize,
        0,
        scaleVector(borderBaseColor, 0.88),
        scaleVector(borderTopColor, 1.02),
      );
    }
  }

  // Visible dark furrowed cultivated soil strictly inside the wooden walls (+Y UPWARD winding!)
  const soilSegsX = recipe.lod === 0 ? 12 : 6;
  const soilSegsZ = recipe.lod === 0 ? 10 : 6;
  const soilBaseY = wallHeight * 0.80;
  const furrowAmp = wallHeight * 0.12;
  const soilStartVertex = soilMesh.positions.length / 3;
  const soilStartIndex = soilMesh.indices.length;

  for (let iz = 0; iz <= soilSegsZ; iz++) {
    const vz = iz / soilSegsZ;
    const z = (vz - 0.5) * innerD * 0.99;
    const furrow = Math.sin(vz * Math.PI * 5) * 0.5 + 0.5;
    const edgeZ = Math.sin(clamp(vz, 0.02, 0.98) * Math.PI);

    for (let ix = 0; ix <= soilSegsX; ix++) {
      const ux = ix / soilSegsX;
      const x = (ux - 0.5) * innerW * 0.99;
      const edgeX = Math.sin(clamp(ux, 0.02, 0.98) * Math.PI);
      const mound = (furrow * 0.65 + 0.35) * Math.pow(edgeX * edgeZ, 0.4) * furrowAmp;
      const y = soilBaseY + mound;
      const col = mixVectors(scaleVector(soilColor, 0.68), scaleVector(soilColor, 1.18), furrow * edgeX * edgeZ);
      appendMeshVertex(soilMesh, [x, y, z], [0, 1, 0], ux * 2.5, vz * 2.5, col, 0);
    }
  }
  appendQuadGridIndicesOutward(soilMesh, soilStartVertex, soilSegsZ, soilSegsX);
  recomputeGridNormals(soilMesh, soilStartVertex, soilStartIndex, soilSegsZ, soilSegsX, false);

  // Structured planting grid of lush rounded rosettes and optional marigold companion flowers
  const cols = Math.max(2, Math.round(Math.sqrt(requestedPlants * (innerW / Math.max(0.2, innerD)))));
  const rows = Math.max(1, Math.round(requestedPlants / cols));
  const plantScaleH = height * 0.52;
  const heartColor = mixVectors(plantColor, [0.86, 0.94, 0.68], 0.42);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ux = (c + 0.5) / cols;
      const vz = (r + 0.5) / rows;
      const px = (ux - 0.5) * innerW * 0.80 + (random() - 0.5) * 0.03;
      const pz = (vz - 0.5) * innerD * 0.78 + (random() - 0.5) * 0.03;
      const py = soilBaseY + furrowAmp * 0.52;
      const cellRadius = Math.min(innerW / cols, innerD / rows) * 0.40;

      appendLeafyHeadRosette(
        foliageMesh,
        [px, py, pz],
        cellRadius,
        plantScaleH * lerp(0.76, 1.02, random()),
        formFactor,
        plantColor,
        heartColor,
        recipe.lod,
        random,
      );

      // Delicate flowering marigolds tucked beside alternating rosettes (never giant orange cones!)
      if (bloomFactor > 0.25 && ((r + c) % 2 === 0 || bloomFactor > 0.78)) {
        const bloomOffset = cellRadius * 0.52;
        const bAngle = (r * 3 + c) * GOLDEN_ANGLE;
        const bx = clamp(px + Math.cos(bAngle) * bloomOffset, -innerW * 0.44, innerW * 0.44);
        const bz = clamp(pz + Math.sin(bAngle) * bloomOffset, -innerD * 0.44, innerD * 0.44);
        appendGardenBloom(
          flowerMesh,
          foliageMesh,
          [bx, py, bz],
          plantScaleH * lerp(0.54, 0.72, bloomFactor),
          clamp(cellRadius * 0.28, 0.032, 0.065),
          bloomColor,
          plantColor,
          recipe.lod,
        );
      }
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [frameMesh, soilMesh, foliageMesh];
  if (flowerMesh.positions.length > 0) meshes.push(flowerMesh);
  alignMeshesToGround(meshes, [frameMesh]);
  return meshes;
}

/**
 * Outward-facing solid cylindrical rolled hay bale with spiral straw end-caps, recomputed normals,
 * and thick non-z-fighting binding twine straps.
 */
function appendCylindricalHayBale(
  strawMesh: PlantMeshBuffers<PropMeshSlot>,
  strapMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  radius: number,
  length: number,
  yaw: number,
  strawLight: ReadonlyVector3Tuple,
  strawDark: ReadonlyVector3Tuple,
  strapColor: ReadonlyVector3Tuple,
  strapWeight: number,
  lod: 0 | 1 | 2,
): void {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const axisX = cosY;
  const axisZ = sinY;
  const perpX = -sinY;
  const perpZ = cosY;

  const toWorld = (along: number, radialAngle: number, r: number): Vector3Tuple => {
    const ry = Math.sin(radialAngle) * r;
    const rp = Math.cos(radialAngle) * r;
    return [
      center[0] + axisX * along + perpX * rp,
      center[1] + radius + ry,
      center[2] + axisZ * along + perpZ * rp,
    ];
  };

  // Explicit profile: left cap (0..3), barrel (3..9), right cap (9..12)
  const capSteps = 3;
  const barrelSteps = lod === 0 ? 8 : 5;
  const totalRows = capSteps + barrelSteps + capSteps;
  const sides = lod === 0 ? 28 : 16;
  const startVertex = strawMesh.positions.length / 3;
  const startIndex = strawMesh.indices.length;

  const barrelRadiusAt = (k: number, a: number): number => {
    const bulge = 1 + 0.032 * Math.sin(clamp(k, 0, 1) * Math.PI);
    const vApprox = (capSteps + k * barrelSteps) / totalRows;
    const strawBump = radius * 0.014 * Math.sin(a * 11 + vApprox * 14);
    return radius * bulge + strawBump;
  };

  for (let row = 0; row <= totalRows; row++) {
    let along: number;
    let rScale: number;
    let isCap = false;
    let capSign = 0;
    let barrelK = 0;

    if (row <= capSteps) {
      isCap = true;
      capSign = -1;
      const f = row / capSteps;
      along = -length * 0.5;
      rScale = Math.max(0.002, f);
    } else if (row >= capSteps + barrelSteps) {
      isCap = true;
      capSign = 1;
      const f = (totalRows - row) / capSteps;
      along = length * 0.5;
      rScale = Math.max(0.002, f);
    } else {
      barrelK = (row - capSteps) / barrelSteps;
      along = (barrelK - 0.5) * length;
      rScale = 1 + 0.032 * Math.sin(barrelK * Math.PI);
    }

    const v = row / totalRows;
    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const a = u * TAU;
      const capBump = radius * 0.014 * Math.sin(rScale * 20 + a * 3) * rScale;
      const finalR = isCap ? radius * rScale : barrelRadiusAt(barrelK, a);
      const pos = toWorld(along + (isCap ? capSign * capBump : 0), a, finalR);
      const spiralShade = isCap
        ? 0.5 + 0.5 * Math.sin(rScale * Math.PI * 8 + a * 1.5)
        : 0.5 + 0.5 * Math.sin(a * 8 + v * 12);
      const groundAO = lerp(0.74, 1.06, clamp((Math.sin(a) + 1) * 0.5, 0, 1));
      const col = scaleVector(mixVectors(strawDark, strawLight, clamp(0.30 + spiralShade * 0.62, 0, 1)), groundAO);
      appendMeshVertex(strawMesh, pos, [0, 1, 0], u * 2.5, v * 2.5, col, 0);
    }
  }
  // (+row = +axis) × (+col = +Y) = +perp OUTWARD on barrel AND outward on both caps!
  appendQuadGridIndicesOutward(strawMesh, startVertex, totalRows, sides);
  recomputeGridNormals(strawMesh, startVertex, startIndex, totalRows, sides, true);

  // Raised 3D binding twine straps hugging the exact barrel contour with clean proud clearance
  if (strapWeight > 0.08) {
    const strapFractions = [0.22, 0.5, 0.78];
    const strapHalfW = length * 0.020 * (0.7 + strapWeight * 0.45);

    for (const kFrac of strapFractions) {
      const offset = (kFrac - 0.5) * length;
      const sStartVertex = strapMesh.positions.length / 3;
      const sStartIndex = strapMesh.indices.length;
      const ringSpecs: readonly [number, number][] = [
        [offset - strapHalfW, radius * 0.004],
        [offset - strapHalfW * 0.72, radius * 0.026],
        [offset, radius * 0.036],
        [offset + strapHalfW * 0.72, radius * 0.026],
        [offset + strapHalfW, radius * 0.004],
      ];
      for (let r = 0; r < ringSpecs.length; r++) {
        const [along, proudOffset] = ringSpecs[r]!;
        const localK = clamp(along / length + 0.5, 0.02, 0.98);
        const shade = r === 2 ? 1.08 : r === 1 || r === 3 ? 0.94 : 0.72;
        for (let s = 0; s <= sides; s++) {
          const a = (s / sides) * TAU;
          const pos = toWorld(along, a, barrelRadiusAt(localK, a) + proudOffset);
          appendMeshVertex(strapMesh, pos, [0, 1, 0], s / sides, r / (ringSpecs.length - 1), scaleVector(strapColor, shade), 0);
        }
      }
      appendQuadGridIndicesOutward(strapMesh, sStartVertex, ringSpecs.length - 1, sides);
      recomputeGridNormals(strapMesh, sStartVertex, sStartIndex, ringSpecs.length - 1, sides, true);
    }
  }
}

function appendRectangularHayBale(
  strawMesh: PlantMeshBuffers<PropMeshSlot>,
  strapMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  yaw: number,
  strawLight: ReadonlyVector3Tuple,
  strawDark: ReadonlyVector3Tuple,
  strapColor: ReadonlyVector3Tuple,
  strapWeight: number,
): void {
  appendBeveledBox(
    strawMesh,
    [center[0], center[1] + sizeY * 0.5, center[2]],
    sizeX,
    sizeY,
    sizeZ,
    yaw,
    strawDark,
    strawLight,
  );

  // Two binding twine straps wrapped cleanly around the rectangular bale perimeter
  if (strapWeight > 0.08) {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const strapW = sizeX * 0.036;
    for (const sideSign of [-0.28, 0.28]) {
      const localX = sizeX * sideSign;
      const worldX = center[0] + localX * cosY;
      const worldZ = center[2] + localX * sinY;
      appendBeveledBox(
        strapMesh,
        [worldX, center[1] + sizeY * 0.5, worldZ],
        strapW,
        sizeY * 1.032,
        sizeZ * 1.032,
        yaw,
        scaleVector(strapColor, 0.84),
        strapColor,
      );
    }
  }
}

/**
 * 6. P2 Fardos de feno (hay-bale):
 * Non-overlapping farmyard arrangement of solid rolled cylindrical and rectangular hay bales
 * with raised binding twine straps and loose golden straw wisps on the ground.
 */
function generateHayBales(
  recipe: NaturePropRecipe,
  random: () => number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const strawMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const strapMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const wispMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const strawLight = srgbHexToLinear(recipe.parameters.primaryColor);
  const strawDark = srgbHexToLinear(recipe.parameters.secondaryColor);
  const strapColor = srgbHexToLinear(recipe.parameters.accentColor);

  const width = Math.max(0.35, recipe.parameters.width);
  const height = Math.max(0.25, recipe.parameters.height);
  const depth = Math.max(0.35, recipe.parameters.depth);
  const formFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const strapWeight = clamp(recipe.parameters.accentFactor, 0, 1);
  const baleCount = Math.round(clamp(recipe.parameters.detailCount, 1, 8));

  const useCylindricalPrimary = formFactor >= 0.42;
  const mainRadius = Math.min(height * 0.44, depth * 0.34);
  const mainLength = width * 0.54;

  // Deterministic non-overlapping placement footprint tracker
  const placed: { x: number; z: number; r: number }[] = [];

  if (useCylindricalPrimary) {
    const primaryYaw = 0.22;
    const primaryFootprint = Math.hypot(mainLength * 0.5, mainRadius);
    placed.push({ x: -width * 0.14, z: 0, r: primaryFootprint });
    appendCylindricalHayBale(
      strawMesh,
      strapMesh,
      [-width * 0.14, 0, 0],
      mainRadius,
      mainLength,
      primaryYaw,
      strawLight,
      strawDark,
      strapColor,
      strapWeight,
      recipe.lod,
    );
  } else {
    const bx = width * 0.58;
    const by = height * 0.48;
    const bz = depth * 0.42;
    placed.push({ x: 0, z: 0, r: Math.hypot(bx * 0.5, bz * 0.5) });
    appendRectangularHayBale(
      strawMesh,
      strapMesh,
      [0, 0, 0],
      bx,
      by,
      bz,
      0.12,
      strawLight,
      strawDark,
      strapColor,
      strapWeight,
    );
  }

  // Companion bales positioned cleanly with zero collision/overlap
  for (let i = 1; i < baleCount; i++) {
    const isRect = !useCylindricalPrimary || i % 2 === 1;
    if (isRect) {
      const bx = width * 0.44;
      const by = height * 0.36;
      const bz = depth * 0.32;
      const isStackedOnRect = !useCylindricalPrimary && i === 1;
      if (isStackedOnRect) {
        appendRectangularHayBale(
          strawMesh,
          strapMesh,
          [width * 0.02, height * 0.48, -depth * 0.02],
          bx,
          by,
          bz,
          -0.18,
          scaleVector(strawLight, 1.04),
          strawDark,
          strapColor,
          strapWeight,
        );
        continue;
      }

      const subFootprint = Math.hypot(bx * 0.5, bz * 0.5);
      let pos: Vector3Tuple | undefined;
      for (let attempt = 0; attempt < 28; attempt++) {
        const a = 0.6 + i * 2.1 + attempt * 0.42;
        const dist = placed[0]!.r + subFootprint + 0.08 + attempt * 0.04;
        const cx = placed[0]!.x + Math.cos(a) * dist;
        const cz = placed[0]!.z + Math.sin(a) * dist;
        if (!placed.some(p => Math.hypot(p.x - cx, p.z - cz) < p.r + subFootprint + 0.04)) {
          pos = [cx, 0, cz];
          placed.push({ x: cx, z: cz, r: subFootprint });
          break;
        }
      }
      if (pos) {
        appendRectangularHayBale(
          strawMesh,
          strapMesh,
          pos,
          bx,
          by,
          bz,
          0.35 + i * 0.7,
          scaleVector(strawLight, lerp(0.92, 1.06, random())),
          strawDark,
          strapColor,
          strapWeight,
        );
      }
    } else {
      const subR = mainRadius * 0.86;
      const subLen = mainLength * 0.88;
      const subFootprint = Math.hypot(subLen * 0.5, subR);
      let pos: Vector3Tuple | undefined;
      for (let attempt = 0; attempt < 36; attempt++) {
        // Place companion round bales clearly to the right/front-right so silhouettes separate cleanly in 3/4 view
        const a = -0.55 + (i - 2) * 1.45 + attempt * 0.36;
        const dist = placed[0]!.r + subFootprint + 0.14 + attempt * 0.04;
        const cx = placed[0]!.x + Math.cos(a) * dist;
        const cz = placed[0]!.z + Math.sin(a) * dist;
        if (!placed.some(p => Math.hypot(p.x - cx, p.z - cz) < p.r + subFootprint + 0.08)) {
          pos = [cx, 0, cz];
          placed.push({ x: cx, z: cz, r: subFootprint });
          break;
        }
      }
      if (pos) {
        appendCylindricalHayBale(
          strawMesh,
          strapMesh,
          pos,
          subR,
          subLen,
          -0.68 + i * 0.52,
          scaleVector(strawLight, 0.96),
          strawDark,
          strapColor,
          strapWeight,
          recipe.lod,
        );
      }
    }
  }

  // Loose golden straw wisps scattered gently around the ground contact skirt
  const wispCount = recipe.lod === 2 ? 6 : 14;
  const outerRing = Math.max(width, depth) * 0.52;
  for (let i = 0; i < wispCount; i++) {
    const a = i * GOLDEN_ANGLE + random() * 0.35;
    const r = outerRing * lerp(0.55, 1.02, random());
    const origin: Vector3Tuple = [Math.cos(a) * r, 0.012, Math.sin(a) * r];
    appendBotanicalLeaf(
      wispMesh,
      origin,
      a + (random() - 0.5) * 0.9,
      0.16,
      height * lerp(0.20, 0.34, random()),
      0.018,
      0.06,
      0,
      'ribbon',
      strawDark,
      strawLight,
      3,
      1,
      0.35,
    );
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [strawMesh];
  if (strapMesh.positions.length > 0) meshes.push(strapMesh);
  if (wispMesh.positions.length > 0) meshes.push(wispMesh);
  alignMeshesToGround(meshes, [strawMesh, strapMesh]);
  return meshes;
}

export function generateCropPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as CropVariant;
  const seed = deriveAssetSeed(recipe.seed, `crop:${variant}`);
  const random = createAssetRandom(seed);

  switch (variant) {
    case 'crop-rows':
      return generateCropRows(recipe, random);
    case 'vegetables':
      return generateVegetablesPatch(recipe, random);
    case 'fruit-harvest':
      return generateFruitHarvest(recipe, random);
    case 'pumpkin':
      return generatePumpkinPatch(recipe, random);
    case 'garden-bed':
      return generateGardenBed(recipe, random);
    case 'hay-bale':
      return generateHayBales(recipe, random);
  }
}
