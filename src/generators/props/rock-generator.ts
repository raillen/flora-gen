import { createOrthonormalBasis } from '../../core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, appendQuadGridIndices, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import { samplePeriodicNoise } from '../../core/noise';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, RockVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

/**
 * Material slots used by nature-prop meshes.
 * A subtype of MaterialSlotId (src/rendering/vegetation/material-overrides.ts);
 * the literal union is repeated here because generators must not import from
 * /rendering/ (see tests/core-architecture.test.ts).
 */
export type PropMeshSlot = 'surface' | 'foliage' | 'petals' | 'soil';

interface RockShape {
  /** Center of the ellipsoid in local space. */
  center: Vector3Tuple;
  /** Radii along the local right/up/forward axes. */
  radii: Vector3Tuple;
  /** Local frame; identity for the main mass, surface-aligned for moss patches. */
  basis: { right: Vector3Tuple; up: Vector3Tuple; forward: Vector3Tuple };
  rings: number;
  sides: number;
  /** Numeric noise seed (derived from the recipe seed). */
  noiseSeed: number;
  /** Radial noise amplitude as a fraction of the local radius. */
  noiseAmp: number;
  noiseFreq: number;
  /** When set, the radius steps per stratum, carving horizontal sedimentary bands. */
  strata?: number;
  baseColor: Vector3Tuple;
  creviceColor: Vector3Tuple;
}

/** Noise-displaced ellipsoid with finite-difference normals and crevice shading. */
function appendDisplacedEllipsoid(mesh: PlantMeshBuffers<PropMeshSlot>, shape: RockShape): void {
  const { center, radii, basis, rings, sides, noiseSeed, noiseAmp, noiseFreq, strata } = shape;
  const start = mesh.positions.length / 3;

  // Radius scale for a point on the unit sphere, including noise and strata steps.
  const radiusScale = (u: number, v: number): { scale: number; noise: number } => {
    const noise = samplePeriodicNoise(u, v, noiseFreq, Math.max(2, Math.round(noiseFreq * 0.6)), noiseSeed);
    let scale = 1 + (noise - 0.5) * 2 * noiseAmp;
    if (strata !== undefined && strata > 1) {
      // v = 0 is the top pole, v = 1 the bottom pole.
      const stratum = Math.min(strata - 1, Math.floor(v * strata));
      const ledge = 1 + 0.055 * Math.sin(stratum * 1.93 + noiseSeed * 0.01) + (stratum % 2 === 0 ? 0.028 : -0.028);
      scale *= ledge;
    }
    return { scale, noise };
  };

  const evalLocal = (u: number, v: number): Vector3Tuple => {
    const phi = Math.PI * clamp(v, 0, 1);
    const theta = TAU * u;
    const dir: Vector3Tuple = [
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ];
    const { scale } = radiusScale(u, v);
    const local: Vector3Tuple = [dir[0] * radii[0] * scale, dir[1] * radii[1] * scale, dir[2] * radii[2] * scale];
    return addVectors(
      center,
      addVectors(
        addVectors(scaleVector(basis.right, local[0]), scaleVector(basis.up, local[1])),
        scaleVector(basis.forward, local[2]),
      ),
    );
  };

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    // Darken the underside slightly so the rock reads as grounded.
    const shadeY = 1 - 0.18 * v;
    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const p = evalLocal(u, v);
      const du = 1 / sides;
      const dv = 1 / rings;
      const pU0 = evalLocal(u - du < 0 ? u - du + 1 : u - du, v);
      const pU1 = evalLocal(u + du > 1 ? u + du - 1 : u + du, v);
      const pV0 = evalLocal(u, clamp(v - dv, 0, 1));
      const pV1 = evalLocal(u, clamp(v + dv, 0, 1));
      const n = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));
      const { noise } = radiusScale(u, v);
      // Valleys of the displacement read as darker crevices.
      const crevice = clamp(0.5 - noise, 0, 0.5) * 1.5;
      const col = scaleVector(mixVectors(shape.baseColor, shape.creviceColor, crevice), shadeY);
      appendMeshVertex(mesh, p, n, u, v, col, 0);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

interface RockBuildContext {
  params: NaturePropRecipe['parameters'];
  lod: 0 | 1 | 2;
  rng: () => number;
  noiseSeed: number;
  baseColor: Vector3Tuple;
  creviceColor: Vector3Tuple;
  mossColor: Vector3Tuple;
}

function lodGrid(lod: 0 | 1 | 2): { rings: number; sides: number } {
  return lod === 0 ? { rings: 16, sides: 20 } : lod === 1 ? { rings: 11, sides: 14 } : { rings: 8, sides: 10 };
}

function identityBasis(): { right: Vector3Tuple; up: Vector3Tuple; forward: Vector3Tuple } {
  return { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] };
}

/** Small satellite stones ringing the base of the main mass. */
function appendSatelliteStones(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  ctx: RockBuildContext,
  mainRadii: Vector3Tuple,
  count: number,
  scaleMin: number,
  scaleMax: number,
): void {
  const grid = lodGrid(ctx.lod);
  const spread = Math.max(mainRadii[0], mainRadii[2]) * 0.78;
  for (let i = 0; i < count; i++) {
    const angle = i * GOLDEN_ANGLE + ctx.rng() * 0.5;
    const dist = spread * (0.55 + ctx.rng() * 0.5);
    const s = scaleMin + ctx.rng() * (scaleMax - scaleMin);
    const radii: Vector3Tuple = [
      mainRadii[0] * s * (0.8 + ctx.rng() * 0.4),
      mainRadii[1] * s * (0.55 + ctx.rng() * 0.3),
      mainRadii[2] * s * (0.8 + ctx.rng() * 0.4),
    ];
    appendDisplacedEllipsoid(mesh, {
      center: [Math.cos(angle) * dist, radii[1] * 0.55, Math.sin(angle) * dist],
      radii,
      basis: identityBasis(),
      rings: Math.max(5, grid.rings - 4),
      sides: Math.max(6, grid.sides - 6),
      noiseSeed: ctx.noiseSeed + i * 17 + 3,
      noiseAmp: 0.07 + ctx.params.irregularity * 0.08,
      noiseFreq: 3,
      baseColor: scaleVector(ctx.baseColor, 0.92 + ctx.rng() * 0.16),
      creviceColor: ctx.creviceColor,
    });
  }
}

/** Moss patches hugging the upper surface, in the foliage slot. */
function appendMossPatches(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  ctx: RockBuildContext,
  mainRadii: Vector3Tuple,
  count: number,
): void {
  const grid = lodGrid(ctx.lod);
  for (let i = 0; i < count; i++) {
    // Random direction over the upper hemisphere of the main ellipsoid.
    const theta = ctx.rng() * TAU;
    const phi = ctx.rng() * Math.PI * 0.42;
    const dir: Vector3Tuple = [
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ];
    const surfacePoint: Vector3Tuple = [
      dir[0] * mainRadii[0] * 0.98,
      mainRadii[1] + dir[1] * mainRadii[1] * 0.98,
      dir[2] * mainRadii[2] * 0.98,
    ];
    const normal = normalizeVector([
      surfacePoint[0] / (mainRadii[0] * mainRadii[0]),
      (surfacePoint[1] - mainRadii[1]) / (mainRadii[1] * mainRadii[1]),
      surfacePoint[2] / (mainRadii[2] * mainRadii[2]),
    ]);
    const frame = createOrthonormalBasis(normal);
    const patchR = Math.max(mainRadii[0], mainRadii[2]) * (0.16 + ctx.rng() * 0.14);
    const center = addVectors(surfacePoint, scaleVector(normal, -patchR * 0.08));
    appendDisplacedEllipsoid(mesh, {
      center,
      radii: [patchR, patchR, patchR * 0.30],
      basis: { right: frame.right, up: frame.up, forward: frame.forward },
      rings: Math.max(4, grid.rings - 8),
      sides: Math.max(6, grid.sides - 10),
      noiseSeed: ctx.noiseSeed + i * 29 + 7,
      noiseAmp: 0.16,
      noiseFreq: 4,
      baseColor: scaleVector(mixVectors(ctx.mossColor, ctx.baseColor, 0.22), 0.9 + ctx.rng() * 0.2),
      creviceColor: scaleVector(ctx.mossColor, 0.55),
    });
  }
}

export function generateRockPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as RockVariant;
  const surfaceMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const baseColor = srgbHexToLinear(params.primaryColor);
  const creviceColor = srgbHexToLinear(params.secondaryColor);
  const mossColor = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `rock-${variant}`));
  // Integer noise seed derived from the same stream, so geometry is fully seeded.
  const noiseSeed = Math.floor(rng() * 100000);
  const ctx: RockBuildContext = { params, lod: recipe.lod, rng, noiseSeed, baseColor, creviceColor, mossColor };
  const grid = lodGrid(recipe.lod);
  const irregularity = params.irregularity;

  const mainRadii: Vector3Tuple = [params.width * 0.5, params.height * 0.5, params.depth * 0.5];
  // Center the mass so its base rests near y = 0; alignMeshesToGround settles it exactly.
  const mainCenter: Vector3Tuple = [0, mainRadii[1], 0];
  const satelliteCount = recipe.lod === 2 ? Math.ceil(params.detailCount * 0.5) : params.detailCount;

  if (variant === 'pebble') {
    // A cluster of small water-worn stones instead of one main mass.
    const stoneCount = 2 + params.detailCount;
    const clusterR = params.width * 0.30;
    for (let i = 0; i < stoneCount; i++) {
      const angle = i * GOLDEN_ANGLE + rng() * 0.4;
      const dist = Math.sqrt((i + 0.5) / stoneCount) * clusterR;
      const s = 0.72 + rng() * 0.45;
      const radii: Vector3Tuple = [
        params.width * 0.30 * s,
        params.height * 0.72 * (0.7 + rng() * 0.5),
        params.depth * 0.30 * s,
      ];
      appendDisplacedEllipsoid(surfaceMesh, {
        center: [Math.cos(angle) * dist, radii[1] * 0.72, Math.sin(angle) * dist],
        radii,
        basis: identityBasis(),
        rings: grid.rings,
        sides: grid.sides,
        noiseSeed: noiseSeed + i * 13 + 1,
        noiseAmp: 0.03 + irregularity * 0.05,
        noiseFreq: 2,
        baseColor: scaleVector(baseColor, 0.94 + rng() * 0.12),
        creviceColor,
      });
    }
    alignMeshesToGround([surfaceMesh]);
    return [surfaceMesh];
  }

  if (variant === 'stratified') {
    const strata = 5 + Math.round(params.formFactor * 3);
    appendDisplacedEllipsoid(surfaceMesh, {
      center: mainCenter,
      radii: mainRadii,
      basis: identityBasis(),
      rings: grid.rings,
      sides: grid.sides,
      noiseSeed,
      noiseAmp: 0.05 + irregularity * 0.06,
      noiseFreq: 4,
      strata,
      baseColor,
      creviceColor,
    });
  } else if (variant === 'river-stone') {
    appendDisplacedEllipsoid(surfaceMesh, {
      center: [0, mainRadii[1] * 0.92, 0],
      radii: [mainRadii[0], mainRadii[1] * 0.88, mainRadii[2]],
      basis: identityBasis(),
      rings: grid.rings,
      sides: grid.sides,
      noiseSeed,
      noiseAmp: 0.02 + irregularity * 0.03,
      noiseFreq: 2,
      baseColor,
      creviceColor,
    });
  } else {
    // Boulder and mossy outcrop share the same faceted main mass.
    appendDisplacedEllipsoid(surfaceMesh, {
      center: mainCenter,
      radii: mainRadii,
      basis: identityBasis(),
      rings: grid.rings,
      sides: grid.sides,
      noiseSeed,
      noiseAmp: 0.06 + irregularity * 0.12,
      noiseFreq: 3,
      baseColor,
      creviceColor,
    });
  }

  if (variant === 'mossy-outcrop') {
    const patchCount = recipe.lod === 2
      ? Math.max(2, Math.round((2 + params.accentFactor * 6) * 0.5))
      : 2 + Math.round(params.accentFactor * 6);
    appendMossPatches(foliageMesh, ctx, mainRadii, patchCount);
  }

  appendSatelliteStones(surfaceMesh, ctx, mainRadii, satelliteCount, 0.14, 0.30);

  alignMeshesToGround([surfaceMesh, foliageMesh]);
  return foliageMesh.positions.length > 0 ? [surfaceMesh, foliageMesh] : [surfaceMesh];
}
