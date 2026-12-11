import { appendHighResBotanicalLeaf } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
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
  dotProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  smoothstep01,
  srgbHexToLinear,
  subtractVectors,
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

function appendFacetedCrystalPrism(
  crystalMesh: PlantMeshBuffers<PropMeshSlot>,
  baseCenter: ReadonlyVector3Tuple,
  direction: ReadonlyVector3Tuple,
  yawTwist: number,
  totalLength: number,
  baseRadius: number,
  facetCount: number,
  rootColor: ReadonlyVector3Tuple,
  bodyColor: ReadonlyVector3Tuple,
  apexColor: ReadonlyVector3Tuple,
  asymmetry: number,
  random: () => number,
): void {
  const frame = createOrthonormalBasis(direction, yawTwist);
  const shaftLength = totalLength * lerp(0.68, 0.78, random());
  const shoulderCenter = addVectors(baseCenter, scaleVector(frame.forward, shaftLength));
  // Slight natural off-axis termination apex like real quartz points
  const apexJitterR = baseRadius * asymmetry * 0.22;
  const apexJitterAngle = random() * TAU;
  const apexPoint = addVectors(
    addVectors(baseCenter, scaleVector(frame.forward, totalLength)),
    addVectors(
      scaleVector(frame.right, Math.cos(apexJitterAngle) * apexJitterR),
      scaleVector(frame.up, Math.sin(apexJitterAngle) * apexJitterR),
    ),
  );

  const baseRing: Vector3Tuple[] = [];
  const midRing: Vector3Tuple[] = [];
  const shoulderRing: Vector3Tuple[] = [];
  const midCenter = addVectors(baseCenter, scaleVector(frame.forward, shaftLength * 0.48));

  for (let side = 0; side < facetCount; side++) {
    const angle = (side * TAU) / facetCount;
    // Controlled facet width variation so crystals look mineral-grown rather than uniform cylinders
    const radiusScale = 1 + (Math.sin(angle * 2 + yawTwist) * 0.12 + (random() - 0.5) * 0.08) * asymmetry;
    const r0 = baseRadius * radiusScale;
    const rMid = baseRadius * radiusScale * 0.96;
    const r1 = baseRadius * radiusScale * 0.90;
    const radial = addVectors(
      scaleVector(frame.right, Math.cos(angle)),
      scaleVector(frame.up, Math.sin(angle)),
    );
    baseRing.push(addVectors(baseCenter, scaleVector(radial, r0)));
    midRing.push(addVectors(midCenter, scaleVector(radial, rMid)));
    shoulderRing.push(addVectors(shoulderCenter, scaleVector(radial, r1)));
  }

  for (let side = 0; side < facetCount; side++) {
    const nextSide = (side + 1) % facetCount;
    const b0 = baseRing[side]!;
    const b1 = baseRing[nextSide]!;
    const m0 = midRing[side]!;
    const m1 = midRing[nextSide]!;
    const s0 = shoulderRing[side]!;
    const s1 = shoulderRing[nextSide]!;

    // Strong per-facet luminance variation makes hexagonal crystal faces gleam sharply under studio lighting
    const facetContrast = [0.72, 1.06, 0.84, 1.16, 0.78, 0.98][side % 6] ?? 0.95;
    const colBase = scaleVector(rootColor, facetContrast * 0.78);
    const colMid = scaleVector(bodyColor, facetContrast * 0.96);
    const colShoulder = scaleVector(mixVectors(bodyColor, apexColor, 0.42), facetContrast * 1.06);
    const colApex = scaleVector(apexColor, facetContrast * 1.16);

    // Lower shaft quad
    const shaftNormal = normalizeVector(
      crossProduct(subtractVectors(b1, b0), subtractVectors(s0, b0)),
    );
    const vStart = crystalMesh.positions.length / 3;
    appendMeshVertex(crystalMesh, b0, shaftNormal, 0, 0, colBase, 0);
    appendMeshVertex(crystalMesh, b1, shaftNormal, 1, 0, colBase, 0);
    appendMeshVertex(crystalMesh, m1, shaftNormal, 1, 0.5, colMid, 0);
    appendMeshVertex(crystalMesh, m0, shaftNormal, 0, 0.5, colMid, 0);
    appendMeshVertex(crystalMesh, s1, shaftNormal, 1, 0.82, colShoulder, 0);
    appendMeshVertex(crystalMesh, s0, shaftNormal, 0, 0.82, colShoulder, 0);
    crystalMesh.indices.push(
      vStart,
      vStart + 1,
      vStart + 2,
      vStart,
      vStart + 2,
      vStart + 3,
      vStart + 3,
      vStart + 2,
      vStart + 4,
      vStart + 3,
      vStart + 4,
      vStart + 5,
    );

    // Pyramidal termination facet triangle
    const tipNormal = normalizeVector(
      crossProduct(subtractVectors(s1, s0), subtractVectors(apexPoint, s0)),
    );
    const tipStart = crystalMesh.positions.length / 3;
    appendMeshVertex(crystalMesh, s0, tipNormal, 0, 0.82, colShoulder, 0);
    appendMeshVertex(crystalMesh, s1, tipNormal, 1, 0.82, colShoulder, 0);
    appendMeshVertex(crystalMesh, apexPoint, tipNormal, 0.5, 1, colApex, 0);
    crystalMesh.indices.push(tipStart, tipStart + 1, tipStart + 2);
  }
}

function generateCrystalClusterBuffers(
  recipe: NaturePropRecipe,
  random: () => number,
  seedInt: number,
): PlantMeshBuffers<PropMeshSlot>[] {
  const crystalMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const matrixMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const unusedMoss = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const crystalColor = srgbHexToLinear(recipe.parameters.primaryColor);
  const matrixColor = srgbHexToLinear(recipe.parameters.secondaryColor);
  const apexAccent = srgbHexToLinear(recipe.parameters.accentColor);

  const width = Math.max(0.2, recipe.parameters.width);
  const height = Math.max(0.18, recipe.parameters.height);
  const depth = Math.max(0.2, recipe.parameters.depth);
  const irregularity = clamp(recipe.parameters.irregularity, 0.05, 1);
  const formFactor = clamp(recipe.parameters.formFactor, 0, 1);
  const tipGlow = clamp(recipe.parameters.accentFactor, 0, 1);
  const requestedPrisms = Math.round(clamp(recipe.parameters.detailCount, 1, 14));

  // 1. Craggy, fractured dark mineral host rock matrix at the base (two interlocking rock masses)
  const matrixRings = recipe.lod === 0 ? 15 : recipe.lod === 1 ? 10 : 7;
  const matrixSegments = recipe.lod === 0 ? 22 : recipe.lod === 1 ? 14 : 10;
  const matrixHeight = height * 0.25;
  const matrixConfig: RockShapeConfig = {
    variant: 'boulder',
    radiusX: width * 0.45,
    radiusY: matrixHeight,
    radiusZ: depth * 0.45,
    irregularity: clamp(0.76 + irregularity * 0.22, 0.72, 0.98),
    formFactor: 0.14,
    mossCoverage: 0,
    seedInt,
    strataTiltX: 0,
    strataTiltZ: 0,
    strataFrequency: 3.5,
    fractures: createFracturePlanes('boulder', 0.92, 0.12, random),
    baseFlatten: 0.62,
  };

  appendRockBody(
    matrixMesh,
    unusedMoss,
    [0, 0, 0],
    random() * TAU,
    matrixConfig,
    scaleVector(matrixColor, 0.96),
    scaleVector(matrixColor, 0.48),
    apexAccent,
    matrixRings,
    matrixSegments,
    false,
  );

  // Interlocking craggy bedrock shoulder so the mineral base looks like fractured geode matrix
  const shoulderAngle = random() * TAU;
  const shoulderConfig: RockShapeConfig = {
    ...matrixConfig,
    radiusX: width * 0.30,
    radiusY: matrixHeight * 0.82,
    radiusZ: depth * 0.28,
    seedInt: seedInt + 557,
    fractures: createFracturePlanes('boulder', 0.92, 0.12, random),
  };
  appendRockBody(
    matrixMesh,
    unusedMoss,
    [Math.cos(shoulderAngle) * width * 0.22, -matrixHeight * 0.08, Math.sin(shoulderAngle) * depth * 0.22],
    random() * TAU,
    shoulderConfig,
    scaleVector(matrixColor, 0.84),
    scaleVector(matrixColor, 0.44),
    apexAccent,
    Math.max(6, matrixRings - 4),
    Math.max(8, matrixSegments - 6),
    false,
  );

  // 2. Radial druse of faceted hexagonal crystal prisms with deep gemstone-to-luminous-apex gradient
  const prismCount = recipe.lod === 2
    ? Math.max(3, Math.round(requestedPrisms * 0.55))
    : recipe.lod === 1
      ? Math.max(4, Math.round(requestedPrisms * 0.78))
      : Math.max(5, requestedPrisms + 2);

  const facetCount = formFactor > 0.35 ? 6 : 5;
  const rootColor = scaleVector(mixVectors(matrixColor, crystalColor, 0.58), 0.56);
  const bodyColor = scaleVector(crystalColor, 0.86);
  const tipColor = mixVectors(crystalColor, apexAccent, clamp(0.16 + tipGlow * 0.28, 0, 0.48));
  const baseSpan = Math.min(width, depth);

  for (let index = 0; index < prismCount; index++) {
    const isHero = index === 0;
    const rank = index / Math.max(1, prismCount - 1);
    const azimuth = index * GOLDEN_ANGLE + (random() - 0.5) * 0.34;
    const radialOffset = isHero
      ? baseSpan * 0.03
      : baseSpan * lerp(0.08, 0.26, Math.sqrt(rank)) * lerp(0.86, 1.14, random());

    const splayTilt = isHero
      ? lerp(0.04, 0.14, irregularity)
      : lerp(0.20, 0.78, Math.pow(rank, 0.75)) * lerp(0.84, 1.16, random());

    const dir: Vector3Tuple = normalizeVector([
      Math.cos(azimuth) * Math.sin(splayTilt),
      Math.cos(splayTilt),
      Math.sin(azimuth) * Math.sin(splayTilt),
    ]);

    const lengthScale = isHero
      ? 0.96
      : lerp(0.84, 0.36, Math.pow(rank, 0.82)) * lerp(0.84, 1.16, random());
    const prismLength = Math.max(0.14, height * lengthScale);
    const prismRadius = Math.max(
      0.024,
      baseSpan * (isHero ? 0.14 : lerp(0.11, 0.052, rank)) * lerp(0.85, 1.15, random()),
    );

    const anchorPos: Vector3Tuple = [
      Math.cos(azimuth) * radialOffset,
      -matrixHeight * 0.14 + (1 - rank) * matrixHeight * 0.22,
      Math.sin(azimuth) * radialOffset,
    ];

    appendFacetedCrystalPrism(
      crystalMesh,
      anchorPos,
      dir,
      random() * TAU,
      prismLength,
      prismRadius,
      facetCount,
      rootColor,
      bodyColor,
      tipColor,
      irregularity,
      random,
    );
  }

  // Secondary & tertiary collar of sharp crystal druse points emerging around the base matrix
  const babyCount = recipe.lod === 0 ? Math.max(8, Math.round(prismCount * 1.05)) : recipe.lod === 1 ? 5 : 0;
  for (let i = 0; i < babyCount; i++) {
    const azimuth = (i + 0.5) * GOLDEN_ANGLE + 1.1;
    const isOuterRing = i % 2 === 1;
    const tilt = isOuterRing ? lerp(0.72, 1.14, random()) : lerp(0.36, 0.72, random());
    const dir = normalizeVector([
      Math.cos(azimuth) * Math.sin(tilt),
      Math.cos(tilt),
      Math.sin(azimuth) * Math.sin(tilt),
    ]);
    const rOff = baseSpan * (isOuterRing ? lerp(0.22, 0.36, random()) : lerp(0.11, 0.22, random()));
    const anchor: Vector3Tuple = [Math.cos(azimuth) * rOff, matrixHeight * (isOuterRing ? -0.02 : 0.08), Math.sin(azimuth) * rOff];
    appendFacetedCrystalPrism(
      crystalMesh,
      anchor,
      dir,
      random() * TAU,
      height * (isOuterRing ? lerp(0.14, 0.26, random()) : lerp(0.24, 0.38, random())),
      baseSpan * (isOuterRing ? lerp(0.026, 0.044, random()) : lerp(0.036, 0.056, random())),
      facetCount,
      rootColor,
      mixVectors(bodyColor, tipColor, 0.28),
      tipColor,
      irregularity,
      random,
    );
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [crystalMesh, matrixMesh];
  alignMeshesToGround(meshes, [matrixMesh]);
  return meshes;
}

export function generateRockPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as RockVariant;
  const seed = deriveAssetSeed(recipe.seed, `rock:${variant}`);
  const random = createAssetRandom(seed);
  const seedInt = Math.floor(random() * 100000);

  if (variant === 'crystal-cluster') {
    return generateCrystalClusterBuffers(recipe, random, seedInt);
  }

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

    // Delicate rock-crevice fern micro-tufts sprouting from the mossy cleft between lobes
    if (mossCoverage > 0.32 && recipe.lod < 2) {
      const tuftOrigin: Vector3Tuple = [
        lobeOffset[0] * 0.48,
        height * 0.14,
        lobeOffset[2] * 0.48,
      ];
      const bladeCount = recipe.lod === 0 ? 7 : 4;
      const tipCol = mixVectors(mossColor, [0.76, 0.90, 0.34], 0.32);
      for (let b = 0; b < bladeCount; b++) {
        const ba = b * GOLDEN_ANGLE + lobeAngle;
        const bLen = Math.min(width, height) * (0.20 + random() * 0.14);
        appendHighResBotanicalLeaf(mossMesh, {
          origin: tuftOrigin,
          direction: normalizeVector([Math.cos(ba) * 0.72, 0.68, Math.sin(ba) * 0.72]),
          length: bLen,
          width: bLen * 0.26,
          shape: 'serrated',
          rows: recipe.lod === 0 ? 5 : 3,
          cols: recipe.lod === 0 ? 4 : 2,
          arch: 0.18,
          droop: 0.34,
          cup: 0.06,
          vFold: 0.08,
          colorBase: scaleVector(mossColor, 0.82),
          colorTip: tipCol,
          windBase: 0.05,
          windTip: 0.22,
          splitSeed: b * 2.1,
        });
      }
    }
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
