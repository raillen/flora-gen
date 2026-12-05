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
  dotProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  smoothstep01,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, RockVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

export type PropMeshSlot = 'surface' | 'foliage' | 'petals' | 'soil';

interface FracturePlane {
  readonly normal: Vector3Tuple;
  readonly offset: number;
  readonly sharpness: number;
}

interface RockShapeConfig {
  readonly variant: RockVariant;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly radiusZ: number;
  readonly irregularity: number;
  readonly formFactor: number;
  readonly mossCoverage: number;
  readonly seedInt: number;
  readonly strataTiltX: number;
  readonly strataTiltZ: number;
  readonly strataFrequency: number;
  readonly fractures: readonly FracturePlane[];
  readonly baseFlatten: number;
}

interface RockSample {
  readonly point: Vector3Tuple;
  readonly crevice: number;
  readonly strataBand: number;
  readonly ridgeHighlight: number;
}

function hashLattice3D(x: number, y: number, z: number, seed: number): number {
  let hash = Math.imul(x + seed, 374761393)
    ^ Math.imul(y + seed * 3, 668265263)
    ^ Math.imul(z + seed * 7, 2147483647);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

function sampleNoise3D(x: number, y: number, z: number, seed: number): number {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const cellZ = Math.floor(z);
  const fx = smoothstep01(x - cellX);
  const fy = smoothstep01(y - cellY);
  const fz = smoothstep01(z - cellZ);

  const n000 = hashLattice3D(cellX, cellY, cellZ, seed);
  const n100 = hashLattice3D(cellX + 1, cellY, cellZ, seed);
  const n010 = hashLattice3D(cellX, cellY + 1, cellZ, seed);
  const n110 = hashLattice3D(cellX + 1, cellY + 1, cellZ, seed);
  const n001 = hashLattice3D(cellX, cellY, cellZ + 1, seed);
  const n101 = hashLattice3D(cellX + 1, cellY, cellZ + 1, seed);
  const n011 = hashLattice3D(cellX, cellY + 1, cellZ + 1, seed);
  const n111 = hashLattice3D(cellX + 1, cellY + 1, cellZ + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);
  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);
  return lerp(nxy0, nxy1, fz);
}

function sampleFbm3D(x: number, y: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.5;
  let totalAmplitude = 0;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += (sampleNoise3D(x * frequency, y * frequency, z * frequency, seed + octave * 53) * 2 - 1) * amplitude;
    totalAmplitude += amplitude;
    amplitude *= 0.5;
    frequency *= 2.07;
  }
  return totalAmplitude > 0 ? sum / totalAmplitude : 0;
}

function sampleRidged3D(x: number, y: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.55;
  let totalAmplitude = 0;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    const raw = sampleNoise3D(x * frequency, y * frequency, z * frequency, seed + octave * 97) * 2 - 1;
    const ridge = 1 - Math.abs(raw);
    sum += ridge * ridge * amplitude;
    totalAmplitude += amplitude;
    amplitude *= 0.48;
    frequency *= 2.15;
  }
  return totalAmplitude > 0 ? sum / totalAmplitude : 0;
}

function createFracturePlanes(
  variant: RockVariant,
  irregularity: number,
  formFactor: number,
  random: () => number,
): FracturePlane[] {
  const count = variant === 'pebble' || variant === 'river-stone'
    ? 2
    : variant === 'stratified'
      ? 6
      : 8;
  const planes: FracturePlane[] = [];
  for (let index = 0; index < count; index++) {
    const yaw = index * GOLDEN_ANGLE + random() * 0.9;
    const pitch = variant === 'stratified'
      ? (random() - 0.5) * 0.65
      : (random() - 0.32) * 1.45;
    const cosPitch = Math.cos(pitch);
    const normal = normalizeVector([
      Math.cos(yaw) * cosPitch,
      Math.sin(pitch),
      Math.sin(yaw) * cosPitch,
    ]);
    const softness = variant === 'pebble' || variant === 'river-stone' ? 0.12 : 1;
    const offset = lerp(0.84, 0.58, irregularity * softness) + random() * 0.22;
    const sharpness = variant === 'stratified'
      ? lerp(0.45, 0.85, irregularity)
      : variant === 'boulder' || variant === 'mossy-outcrop'
        ? lerp(0.32, 0.78, irregularity * (1 - formFactor * 0.35))
        : 0.14;
    planes.push({ normal, offset, sharpness });
  }
  return planes;
}

function evaluateRockSurface(unitDirection: ReadonlyVector3Tuple, config: RockShapeConfig): RockSample {
  const [ux, uy, uz] = unitDirection;
  const { variant, irregularity, formFactor, seedInt } = config;

  // Base organic macro silhouette deformation
  const macroNoise = sampleFbm3D(ux * 1.45 + 3.1, uy * 1.45 - 1.7, uz * 1.45 + 2.3, seedInt, 3);
  const detailNoise = sampleFbm3D(ux * 3.4 - 4.2, uy * 3.4 + 2.1, uz * 3.4 - 0.8, seedInt + 199, 2);
  const ridged = sampleRidged3D(ux * 2.3 + 1.3, uy * 2.3 + 5.7, uz * 2.3 - 3.9, seedInt + 401, 3);

  let radialScale = 1;
  let crevice = 0;
  let strataBand = 0.5;
  let ridgeHighlight = 0;

  if (variant === 'pebble' || variant === 'river-stone') {
    // Water-rolled smooth river stone: soft rounded triaxial oval with natural stream asymmetry
    const smoothness = clamp(formFactor, 0.2, 1);
    const warpAmp = irregularity * (0.26 - smoothness * 0.08);
    radialScale += macroNoise * warpAmp + detailNoise * (irregularity * 0.032);
    // Gentle triaxial oval elongation + subtle flat-bellied river-stone profile
    const ovalAsymmetry = 1 + 0.14 * ux * ux - 0.08 * uz * uz + 0.07 * ux * uz;
    const equatorialBulge = 1 + (1 - Math.abs(uy)) * (0.06 + smoothness * 0.07);
    radialScale *= ovalAsymmetry * equatorialBulge;
    crevice = clamp((0.45 - ridged) * 0.28 + Math.max(0, -macroNoise) * 0.38, 0, 1);
    strataBand = 0.5 + 0.5 * Math.sin((uy * 3.5 + macroNoise * 0.6) * Math.PI);
  } else if (variant === 'stratified') {
    // Sedimentary rock: flat-topped layered ledges with stepped side strata and angular cliff fractures
    const tiltedY = uy + ux * config.strataTiltX + uz * config.strataTiltZ;
    const sideMask = smoothstep01(Math.hypot(ux, uz) / 0.55);
    const strataCoord = tiltedY * config.strataFrequency + macroNoise * 0.32;
    const layerIndex = Math.floor(strataCoord);
    const layerFrac = strataCoord - layerIndex;
    const stepEdge = smoothstep01(clamp((layerFrac - 0.14) / 0.26, 0, 1));
    const layerOffset = (hashLattice3D(layerIndex, 7, 13, seedInt + 613) * 2 - 1) * 0.17 * formFactor * sideMask;
    const ledgeNotch = (1 - stepEdge) * 0.095 * formFactor * sideMask;

    radialScale += macroNoise * (0.24 * irregularity)
      + (ridged - 0.5) * (0.16 * irregularity)
      + detailNoise * (0.06 * irregularity)
      + layerOffset
      - ledgeNotch;

    // Sedimentary formations have broader stepped bases and weathered plateau crowns
    const mesaProfile = 1 + (0.22 - uy * 0.22) * 0.34;
    radialScale *= mesaProfile;
    strataBand = clamp(0.5 + (layerOffset * 2.6 + (stepEdge - 0.5) * 0.42) * sideMask, 0.15, 0.92);
    crevice = clamp(ledgeNotch * 4.6 + Math.max(0, 0.52 - ridged) * 0.62, 0, 1);
    ridgeHighlight = clamp((ridged - 0.56) * 1.25, 0, 1);
  } else {
    // Boulder and mossy-outcrop: granitic faceted relief with craggy shoulders
    const erosion = clamp(formFactor, 0, 1);
    const cragFactor = irregularity * (1.14 - erosion * 0.36);
    radialScale += macroNoise * (0.28 * cragFactor)
      + (ridged - 0.5) * (0.28 * cragFactor)
      + detailNoise * (0.08 * irregularity);
    // Broader anchored base tapering subtly toward upper crest
    radialScale *= 1 + clamp(-uy, -0.5, 1) * 0.14;
    crevice = clamp((0.56 - ridged) * 1.18 + Math.max(0, -macroNoise) * 0.42, 0, 1);
    ridgeHighlight = clamp((ridged - 0.56) * 1.55, 0, 1);
    strataBand = 0.5 + detailNoise * 0.4;
  }

  // Apply geological fracture cleavage planes (shears soft facets without collapsing volume)
  for (const plane of config.fractures) {
    const projection = dotProduct(unitDirection, plane.normal) * radialScale;
    if (projection > plane.offset) {
      const excess = projection - plane.offset;
      radialScale -= excess * plane.sharpness;
      crevice = clamp(crevice + excess * 0.55, 0, 1);
    }
  }

  radialScale = clamp(radialScale, 0.42, 1.55);

  let x = ux * radialScale * config.radiusX;
  let y = uy * radialScale * config.radiusY;
  let z = uz * radialScale * config.radiusZ;

  // Gently level the top slab of stratified sedimentary rocks so they form natural mesa ledges
  if (variant === 'stratified') {
    const plateauY = config.radiusY * lerp(0.84, 0.66, formFactor);
    if (y > plateauY) {
      y = plateauY + (y - plateauY) * 0.24 + detailNoise * config.radiusY * 0.04;
    }
  }

  // Firmly ground the underside by softly compressing vertices below the burial threshold
  const flatY = -config.radiusY * config.baseFlatten;
  if (y < flatY) {
    const overshoot = flatY - y;
    y = flatY - overshoot * 0.12;
    // Slightly flare the ground contact skirt outward for stable natural seating
    const skirtFlare = 1 + clamp(overshoot / Math.max(0.08, config.radiusY), 0, 0.25) * 0.16;
    x *= skirtFlare;
    z *= skirtFlare;
  }

  return {
    point: [x, y, z],
    crevice: clamp(crevice, 0, 1),
    strataBand: clamp(strataBand, 0, 1),
    ridgeHighlight: clamp(ridgeHighlight, 0, 1),
  };
}

/**
 * Recomputes smooth area-weighted vertex normals for a UV-sphere grid appended with
 * appendQuadGridIndices, welding seam columns and pole rings so shading has zero seam lines.
 */
function recomputeSphereGridNormals(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  startVertex: number,
  startIndex: number,
  rows: number,
  columns: number,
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

  // Weld longitudinal seam (col 0 and col == columns share identical 3D coordinates)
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

  // Average poles so north/south apexes shade smoothly without pinching
  for (const poleRow of [0, rows]) {
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let col = 0; col <= columns; col++) {
      const idx = poleRow * (columns + 1) + col;
      px += accumX[idx]!;
      py += accumY[idx]!;
      pz += accumZ[idx]!;
    }
    for (let col = 0; col <= columns; col++) {
      const idx = poleRow * (columns + 1) + col;
      accumX[idx] = px;
      accumY[idx] = py;
      accumZ[idx] = pz;
    }
  }

  for (let local = 0; local < vertexCount; local++) {
    const nx = accumX[local]!;
    const ny = accumY[local]!;
    const nz = accumZ[local]!;
    const length = Math.hypot(nx, ny, nz);
    const globalOffset = (startVertex + local) * 3;
    if (length > 1e-8) {
      mesh.normals[globalOffset] = nx / length;
      mesh.normals[globalOffset + 1] = ny / length;
      mesh.normals[globalOffset + 2] = nz / length;
    } else {
      mesh.normals[globalOffset] = 0;
      mesh.normals[globalOffset + 1] = 1;
      mesh.normals[globalOffset + 2] = 0;
    }
  }
}

function appendRockBody(
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  mossMesh: PlantMeshBuffers<PropMeshSlot>,
  centerOffset: ReadonlyVector3Tuple,
  yawRotation: number,
  config: RockShapeConfig,
  primaryColor: ReadonlyVector3Tuple,
  secondaryColor: ReadonlyVector3Tuple,
  mossColor: ReadonlyVector3Tuple,
  rings: number,
  segments: number,
  emitMossCap: boolean,
): void {
  const cosYaw = Math.cos(yawRotation);
  const sinYaw = Math.sin(yawRotation);
  const startVertex = surfaceMesh.positions.length / 3;
  const startIndex = surfaceMesh.indices.length;

  const rockPoints: Vector3Tuple[] = [];
  const rockCrevices: number[] = [];

  for (let row = 0; row <= rings; row++) {
    const v = row / rings;
    // Close poles tightly so north/south apexes have zero pinhole while keeping finite tangents
    const phi = lerp(0.0005, Math.PI - 0.0005, v);
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let col = 0; col <= segments; col++) {
      const u = col / segments;
      const theta = u * TAU;
      const unitDir: Vector3Tuple = [Math.cos(theta) * sinPhi, cosPhi, Math.sin(theta) * sinPhi];
      const sample = evaluateRockSurface(unitDir, config);

      const rotatedX = sample.point[0] * cosYaw - sample.point[2] * sinYaw;
      const rotatedZ = sample.point[0] * sinYaw + sample.point[2] * cosYaw;
      const worldPoint: Vector3Tuple = [
        centerOffset[0] + rotatedX,
        centerOffset[1] + sample.point[1],
        centerOffset[2] + rotatedZ,
      ];

      rockPoints.push(worldPoint);
      rockCrevices.push(sample.crevice);

      // Blend base mineral color with dark crevices, strata variation, and subtle edge highlights
      let color = mixVectors(primaryColor, secondaryColor, clamp(sample.crevice * 0.78, 0, 0.85));
      if (config.variant === 'stratified') {
        const bandTint = mixVectors(secondaryColor, primaryColor, 0.35 + sample.strataBand * 0.65);
        color = mixVectors(color, bandTint, 0.58);
      }
      if (sample.ridgeHighlight > 0.02) {
        color = scaleVector(color, 1 + sample.ridgeHighlight * 0.14);
      }
      // Subtle ambient grounding occlusion near the rock's base
      const heightRatio = clamp((sample.point[1] + config.radiusY) / Math.max(0.05, config.radiusY * 2), 0, 1);
      color = scaleVector(color, lerp(0.76, 1.04, Math.pow(heightRatio, 0.65)));

      // Organic mossy/lichen patches directly on upward-facing rock shoulders
      const mossPatchNoise = sampleFbm3D(
        sample.point[0] * 2.6 + 1.4,
        sample.point[1] * 2.6,
        sample.point[2] * 2.6 - 0.9,
        config.seedInt + 911,
        3,
      );
      const upwardMask = smoothstep01((cosPhi - 0.18) / 0.58);
      const mossBlend = clamp(
        upwardMask * config.mossCoverage * (0.55 + mossPatchNoise * 0.75),
        0,
        0.78,
      );
      if (mossBlend > 0.06) {
        const mottledMoss = scaleVector(mossColor, 0.85 + mossPatchNoise * 0.28);
        color = mixVectors(color, mottledMoss, mossBlend * 0.72);
      }

      // World-space-aware UVs prevent pole pinching on tops of boulders and stratified slabs
      const uvScale = 1 / Math.max(0.35, Math.max(config.radiusX, config.radiusZ) * 1.4);
      const topWeight = smoothstep01((Math.abs(cosPhi) - 0.55) / 0.35);
      const texU = lerp(u * 2, (rotatedX + centerOffset[0]) * uvScale + 0.5, topWeight);
      const texV = lerp(
        (sample.point[1] / Math.max(0.2, config.radiusY)) * 0.65 + 0.5,
        (rotatedZ + centerOffset[2]) * uvScale + 0.5,
        topWeight,
      );

      // Placeholder normal replaced by exact area-weighted normals right after grid creation
      appendMeshVertex(surfaceMesh, worldPoint, unitDir, texU, texV, color, 0);
    }
  }

  appendQuadGridIndices(surfaceMesh, startVertex, rings, segments);
  recomputeSphereGridNormals(surfaceMesh, startVertex, startIndex, rings, segments);

  // Add a sculpted 3D velvet moss cushion cap hugging the top hemisphere when moss coverage is active
  if (emitMossCap && config.mossCoverage > 0.28) {
    appendConformalMossCap(
      mossMesh,
      surfaceMesh,
      startVertex,
      centerOffset,
      rockPoints,
      rockCrevices,
      rings,
      segments,
      config,
      mossColor,
    );
  }
}

function appendConformalMossCap(
  mossMesh: PlantMeshBuffers<PropMeshSlot>,
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  surfaceStartVertex: number,
  centerOffset: ReadonlyVector3Tuple,
  rockPoints: readonly Vector3Tuple[],
  rockCrevices: readonly number[],
  rockRings: number,
  rockSegments: number,
  config: RockShapeConfig,
  mossColor: ReadonlyVector3Tuple,
): void {
  const capRows = Math.max(4, Math.floor(rockRings * lerp(0.30, 0.52, config.mossCoverage)));
  const mossStartVertex = mossMesh.positions.length / 3;
  const mossStartIndex = mossMesh.indices.length;
  const maxThickness = Math.min(config.radiusY, Math.max(config.radiusX, config.radiusZ))
    * lerp(0.038, 0.085, config.mossCoverage);
  const brightMoss = scaleVector(mossColor, 1.12);
  const deepMoss = scaleVector(mossColor, 0.56);
  const uvScale = 1 / Math.max(0.28, Math.max(config.radiusX, config.radiusZ) * 0.9);

  for (let row = 0; row <= capRows; row++) {
    const rimRatio = row / capRows;

    for (let col = 0; col <= rockSegments; col++) {
      const rockLocal = row * (rockSegments + 1) + col;
      const basePoint = rockPoints[rockLocal]!;
      const crevice = rockCrevices[rockLocal]!;
      const normalOffset = (surfaceStartVertex + rockLocal) * 3;
      const normal: Vector3Tuple = [
        surfaceMesh.normals[normalOffset]!,
        surfaceMesh.normals[normalOffset + 1]!,
        surfaceMesh.normals[normalOffset + 2]!,
      ];

      // Organic irregular border driven by multi-scale 3D noise so moss forms natural patches
      const borderNoise = sampleFbm3D(
        (basePoint[0] - centerOffset[0]) * 2.4 + 2.7,
        (basePoint[1] - centerOffset[1]) * 2.4,
        (basePoint[2] - centerOffset[2]) * 2.4 - 1.9,
        config.seedInt + 1237,
        3,
      );
      const tuftNoise = sampleFbm3D(
        basePoint[0] * 6.5,
        basePoint[1] * 6.5,
        basePoint[2] * 6.5,
        config.seedInt + 1423,
        2,
      );

      // Irregular rim threshold makes moss recede cleanly inside the rock in jagged organic lobes
      const effectiveRim = rimRatio + borderNoise * 0.34;
      const edgeMask = 1 - smoothstep01(clamp((effectiveRim - 0.56) / 0.28, 0, 1));
      const slopeMask = smoothstep01((normal[1] - 0.22) / 0.52);
      const mossMask = edgeMask * slopeMask;

      // Where mossMask drops near 0 (or at the outer grid ring), tuck beneath rock surface cleanly
      const tuckDepth = Math.min(0.025, maxThickness * 0.75);
      const signedLift = rimRatio >= 0.95 || mossMask < 0.08
        ? -tuckDepth
        : lerp(-tuckDepth * 0.4, maxThickness * clamp(0.65 + tuftNoise * 0.6 + crevice * 0.3, 0.15, 1.35), mossMask);

      const mossPoint = addVectors(basePoint, scaleVector(normal, signedLift));
      const colorFactor = clamp(0.38 + tuftNoise * 0.42 + borderNoise * 0.22 + mossMask * 0.24 - crevice * 0.28, 0, 1);
      const color = mixVectors(deepMoss, brightMoss, colorFactor);

      // Planar top-down UVs eliminate any radial pinwheel/umbrella stripes on the moss blanket
      const planarU = (basePoint[0] - centerOffset[0]) * uvScale + 0.5;
      const planarV = (basePoint[2] - centerOffset[2]) * uvScale + 0.5;

      appendMeshVertex(
        mossMesh,
        mossPoint,
        normal,
        planarU,
        planarV,
        color,
        0,
      );
    }
  }

  appendQuadGridIndices(mossMesh, mossStartVertex, capRows, rockSegments);
  recomputeSphereGridNormals(mossMesh, mossStartVertex, mossStartIndex, capRows, rockSegments);
}

export function generateRockPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as RockVariant;
  const seed = deriveAssetSeed(recipe.seed, `rock:${variant}`);
  const random = createAssetRandom(seed);
  const seedInt = Math.floor(random() * 100000);

  const surfaceMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const primaryColor = srgbHexToLinear(recipe.parameters.primaryColor);
  const secondaryColor = srgbHexToLinear(recipe.parameters.secondaryColor);
  const mossColor = srgbHexToLinear(recipe.parameters.accentColor);

  const width = Math.max(0.18, recipe.parameters.width);
  const height = Math.max(0.1, recipe.parameters.height);
  const depth = Math.max(0.18, recipe.parameters.depth);
  const irregularity = clamp(recipe.parameters.irregularity, 0.05, 1);
  const formFactor = clamp(recipe.parameters.formFactor, 0, 1);
  const mossCoverage = clamp(recipe.parameters.accentFactor, 0, 1);
  const satelliteRequested = Math.round(clamp(recipe.parameters.detailCount, 0, 8));

  const mainRings = recipe.lod === 0 ? 22 : recipe.lod === 1 ? 14 : 9;
  const mainSegments = recipe.lod === 0 ? 32 : recipe.lod === 1 ? 20 : 13;
  const subRings = recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 6;
  const subSegments = recipe.lod === 0 ? 16 : recipe.lod === 1 ? 11 : 8;

  const baseFlatten = variant === 'pebble' || variant === 'river-stone' ? 0.72 : 0.62;
  const mainConfig: RockShapeConfig = {
    variant,
    radiusX: width * (variant === 'pebble' ? 0.44 : 0.5),
    radiusY: height * (variant === 'stratified' ? 0.52 : 0.56),
    radiusZ: depth * (variant === 'pebble' ? 0.36 : 0.5),
    irregularity,
    formFactor,
    mossCoverage,
    seedInt,
    strataTiltX: (random() - 0.5) * 0.22,
    strataTiltZ: (random() - 0.5) * 0.22,
    strataFrequency: lerp(3.0, 5.2, formFactor),
    fractures: createFracturePlanes(variant, irregularity, formFactor, random),
    baseFlatten,
  };

  // Primary rock body
  appendRockBody(
    surfaceMesh,
    mossMesh,
    [0, 0, 0],
    random() * TAU,
    mainConfig,
    primaryColor,
    secondaryColor,
    mossColor,
    mainRings,
    mainSegments,
    mossCoverage > 0.28,
  );

  // Mossy outcrops gain an interlocking secondary shoulder mass for sculptural realism
  if (variant === 'mossy-outcrop') {
    const lobeAngle = random() * TAU;
    const lobeScale = 0.62 + random() * 0.16;
    const lobeConfig: RockShapeConfig = {
      ...mainConfig,
      radiusX: width * 0.5 * lobeScale,
      radiusY: height * 0.52 * (lobeScale * 0.92),
      radiusZ: depth * 0.5 * lobeScale,
      seedInt: seedInt + 733,
      fractures: createFracturePlanes(variant, irregularity, formFactor, random),
    };
    const lobeOffset: Vector3Tuple = [
      Math.cos(lobeAngle) * width * 0.28,
      -height * 0.08,
      Math.sin(lobeAngle) * depth * 0.26,
    ];
    appendRockBody(
      surfaceMesh,
      mossMesh,
      lobeOffset,
      random() * TAU,
      lobeConfig,
      scaleVector(primaryColor, 0.94),
      secondaryColor,
      mossColor,
      subRings + 3,
      subSegments + 4,
      mossCoverage > 0.32,
    );
  }

  // Satellite stones / garden pebble cluster
  const satelliteCount = recipe.lod === 2
    ? Math.min(satelliteRequested, 2)
    : recipe.lod === 1
      ? Math.min(satelliteRequested, 4)
      : satelliteRequested;

  const mainGroundY = -mainConfig.radiusY * mainConfig.baseFlatten;
  const startAngle = random() * TAU;

  for (let index = 0; index < satelliteCount; index++) {
    const angle = startAngle + index * GOLDEN_ANGLE + (random() - 0.5) * 0.45;
    const isClusterStyle = variant === 'pebble' || variant === 'river-stone';
    const scaleFactor = isClusterStyle
      ? lerp(0.36, 0.78, random())
      : lerp(0.18, 0.42, random());

    const subRx = width * 0.44 * scaleFactor * lerp(0.84, 1.24, random());
    const subRy = height * 0.50 * scaleFactor * lerp(0.72, 1.12, random());
    const subRz = depth * 0.38 * scaleFactor * lerp(0.78, 1.18, random());

    const radialDistance = Math.hypot(
      Math.cos(angle) * (mainConfig.radiusX + subRx * (isClusterStyle ? 0.62 : 0.58)),
      Math.sin(angle) * (mainConfig.radiusZ + subRz * (isClusterStyle ? 0.62 : 0.58)),
    ) * lerp(0.78, 1.08, random());

    const subFlatten = isClusterStyle ? 0.72 : 0.62;
    const subCenterY = mainGroundY + subRy * subFlatten * 0.92;
    const shadeShift = lerp(0.82, 1.14, random());
    const subPrimary = mixVectors(scaleVector(primaryColor, shadeShift), secondaryColor, random() * 0.28);

    const subConfig: RockShapeConfig = {
      variant,
      radiusX: subRx,
      radiusY: subRy,
      radiusZ: subRz,
      irregularity: clamp(irregularity * lerp(0.82, 1.12, random()), 0.05, 1),
      formFactor,
      mossCoverage: mossCoverage * 0.74,
      seedInt: seedInt + 1009 * (index + 1),
      strataTiltX: mainConfig.strataTiltX * 0.8,
      strataTiltZ: mainConfig.strataTiltZ * 0.8,
      strataFrequency: mainConfig.strataFrequency * 0.85,
      fractures: createFracturePlanes(variant, irregularity, formFactor, random),
      baseFlatten: subFlatten,
    };

    appendRockBody(
      surfaceMesh,
      mossMesh,
      [Math.cos(angle) * radialDistance, subCenterY, Math.sin(angle) * radialDistance],
      random() * TAU,
      subConfig,
      subPrimary,
      secondaryColor,
      mossColor,
      subRings,
      subSegments,
      variant === 'mossy-outcrop' && mossCoverage > 0.48 && index < 2,
    );
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [surfaceMesh];
  if (mossMesh.positions.length > 0 && mossMesh.indices.length > 0) {
    meshes.push(mossMesh);
  }

  // Ground cleanly against the primary rock/stone contact plane
  alignMeshesToGround(meshes, [surfaceMesh]);
  return meshes;
}
