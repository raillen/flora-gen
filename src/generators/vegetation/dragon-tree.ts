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
  normalizeVector,
  polarPoint,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { vegetationDefaults, woodDefaultsV7 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { appendOrganicWood } from './wood-v7';

export type DragonTreeMesh = PlantMeshBuffers<'bark' | 'foliage'>;

export interface DragonTreeBuildResult {
  meshes: DragonTreeMesh[];
  flowerStats: { flowerCount: number; clusterCount: number; corollaCount: number; bakedClusters: number };
  flowerAnchors: never[];
  flowerFocus: undefined;
}

interface ForkTip {
  readonly position: Vector3Tuple;
  readonly direction: Vector3Tuple;
  readonly radius: number;
  readonly level: number;
}

/** Curved radiating sword-leaf rosette card for Dracaena draco umbrella crowns. */
function appendDragonRosetteCard(
  mesh: DragonTreeMesh,
  base: Vector3Tuple,
  direction: Vector3Tuple,
  width: number,
  length: number,
  roll: number,
  tile: number,
  canopyCenter: Vector3Tuple,
  shade: number,
  windBase: number,
  subdivisions: number,
): void {
  const forward = normalizeVector(direction, 1e-10);
  const refAxis: Vector3Tuple = Math.abs(forward[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0];
  const side = normalizeVector(crossProduct(forward, refAxis), 1e-10);
  const up = normalizeVector(crossProduct(side, forward), 1e-10);
  const axis = addVectors(scaleVector(side, Math.cos(roll)), scaleVector(up, Math.sin(roll)));
  const cardNormal = normalizeVector(crossProduct(axis, forward), 1e-10);
  const start = mesh.positions.length / 3;
  const col = tile % 2;
  const row = Math.floor(tile / 2);

  for (let i = 0; i <= subdivisions; i++) {
    for (let j = 0; j <= subdivisions; j++) {
      const u = j / subdivisions;
      const v = i / subdivisions;
      // Gentle outward arch mimicking stiff radiating sword-leaf fans
      const arch = length * 0.16 * Math.sin(Math.PI * v) * (1 - 0.55 * Math.abs(2 * u - 1));
      const point = addVectors(
        addVectors(base, scaleVector(forward, length * v)),
        addVectors(scaleVector(axis, width * (u - 0.5)), scaleVector(cardNormal, arch)),
      );
      const outward = normalizeVector(addVectors(subtractVectors(point, canopyCenter), [0, length * 0.55, 0]), 1e-10);
      const normal = normalizeVector(addVectors(scaleVector(outward, 0.80), scaleVector(cardNormal, 0.20)), 1e-10);
      const localShade = clamp(shade * (0.84 + 0.24 * v), 0.55, 1.08);
      appendMeshVertex(
        mesh,
        point,
        normal,
        (col + 0.025 + u * 0.95) / 2,
        1 - (row + 0.975 - v * 0.95) / 2,
        [localShade, localShade, localShade],
        clamp(windBase + v * v * 0.30, 0, 1),
      );
    }
  }
  appendQuadGridIndices(mesh, start, subdivisions, subdivisions);
}

/** Hemispherical starburst rosette of stiff sword-shaped leaves crowning each dichotomous branch tip. */
function appendDragonRosette(
  mesh: DragonTreeMesh,
  tip: Vector3Tuple,
  rosetteRadius: number,
  canopyCenter: Vector3Tuple,
  shade: number,
  windBase: number,
  lod: 0 | 1 | 2,
  rng: () => number,
): void {
  const subs = lod === 0 ? 2 : 1;
  const outerCards = lod === 0 ? 11 : lod === 1 ? 7 : 4;
  const phase = rng() * TAU;

  // Outer spiky horizontal-upturned ring
  for (let i = 0; i < outerCards; i++) {
    const angle = phase + (i * TAU) / outerCards + (rng() - 0.5) * 0.26;
    const elev = 0.22 + rng() * 0.36;
    const len = rosetteRadius * (0.94 + rng() * 0.22);
    const origin = addVectors(tip, polarPoint(angle, rosetteRadius * 0.08, -rosetteRadius * 0.04));
    appendDragonRosetteCard(
      mesh,
      origin,
      polarPoint(angle, 1, elev),
      len * 0.88,
      len,
      (rng() - 0.5) * 0.32,
      Math.floor(rng() * 4),
      canopyCenter,
      clamp(shade * (0.90 + rng() * 0.14), 0.58, 1.06),
      windBase,
      subs,
    );
  }

  // Upper domed crown blades closing the umbrella silhouette seamlessly
  const upperCards = lod === 0 ? 7 : lod === 1 ? 4 : 2;
  for (let i = 0; i < upperCards; i++) {
    const angle = phase + 0.45 + (i * TAU) / upperCards + (rng() - 0.5) * 0.32;
    const elev = 0.72 + rng() * 0.48;
    const len = rosetteRadius * (0.78 + rng() * 0.18);
    const origin = addVectors(tip, polarPoint(angle, rosetteRadius * 0.06, rosetteRadius * 0.12));
    appendDragonRosetteCard(
      mesh,
      origin,
      polarPoint(angle, 0.80, elev),
      len * 0.86,
      len,
      (i % 2 === 0 ? 0.28 : -0.28) + (rng() - 0.5) * 0.25,
      Math.floor(rng() * 4),
      canopyCenter,
      clamp(shade * 1.06, 0.65, 1.08),
      windBase + 0.05,
      subs,
    );
  }
}

/**
 * Generates an authentic Dracaena draco (Dragon Tree / Árvore-do-Dragão):
 * thick smooth pale-grey column dividing through recursive upturned dichotomous forks
 * into a tight domed umbrella of spiky blue-green sword-leaf rosettes.
 */
export function generateDragonTree(recipe: TreeRecipe): DragonTreeBuildResult {
  const parameters = recipe.parameters;
  const isJoshua = parameters.species === 'joshua-tree';
  const options = { ...vegetationDefaults, ...parameters };
  const wood = { ...woodDefaultsV7, ...parameters };
  const lod = recipe.lod;
  const ageScale = parameters.age === 'young' ? 0.74 : parameters.age === 'old' ? 1.14 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * (parameters.age === 'young' ? 0.72 : parameters.age === 'old' ? 1.18 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, isJoshua ? `joshua-${id}` : id));
  const phase = random('dragon-phase')() * TAU;

  const bark = createPlantMeshBuffers<'bark' | 'foliage'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage'>('foliage');

  const shape = options.crownShape;
  const widthFactor =
    shape === 'columnar' ? 0.70 : shape === 'spreading' ? 1.16 : shape === 'open' ? 1.06 : 1;
  const spreadScale = clamp(parameters.crownWidth * options.branchSpread * widthFactor * (isJoshua ? 0.74 : 0.80), 0.65, 1.24);
  const leafScale = options.leafScale * (lod === 2 ? 1.24 : lod === 1 ? 1.08 : 1);

  const forkHeight = height * clamp(options.branchStart > 0.36 ? options.branchStart : (isJoshua ? 0.36 : 0.44), 0.30, 0.54);
  const lean = parameters.curvature * height * (isJoshua ? 0.16 : 0.10);
  const trunkTop: Vector3Tuple = [Math.cos(phase) * lean, forkHeight, Math.sin(phase) * lean];
  const trunkCurve: CubicBezierCurve = [
    [0, 0, 0],
    [Math.cos(phase + 0.4) * lean * 0.3, forkHeight * 0.35, Math.sin(phase + 0.4) * lean * 0.3],
    [Math.cos(phase - 0.3) * lean * 0.72, forkHeight * 0.72, Math.sin(phase - 0.3) * lean * 0.72],
    trunkTop,
  ];

  appendOrganicWood(
    bark,
    trunkCurve,
    radius * (isJoshua ? 1.06 : 1.12),
    radius * (isJoshua ? 0.72 : 0.78),
    lod === 0 ? 22 : lod === 1 ? 14 : 8,
    lod === 0 ? 22 : lod === 1 ? 14 : 8,
    {
      phase,
      twist: wood.woodTwist * (isJoshua ? 0.36 : 0.22),
      barkScale: wood.barkScale,
      flare: wood.rootFlare * 0.78,
      rootExposure: parameters.rootExposure * 0.65,
      rootCount: wood.rootCount,
      bulge: 0.14,
    },
  );

  const canopyCenter: Vector3Tuple = [trunkTop[0], height * 0.76, trunkTop[2]];
  const terminalTips: ForkTip[] = [];

  const maxDepth = lod === 2 ? 2 : isJoshua ? 2 : 3;
  const primaryArms = Math.max(
    isJoshua ? 3 : 4,
    Math.min(6, Math.round((isJoshua ? 3.2 : 4.0) + parameters.density * (isJoshua ? 1.6 : 2.0))),
  );
  const domeTopY = height * (isJoshua ? 0.88 : 0.86);

  const growFork = (
    origin: Vector3Tuple,
    baseRadius: number,
    azimuth: number,
    radialBias: number,
    depth: number,
    branchId: string,
    isInterior = false,
  ): void => {
    const rng = random(`dragon-fork-${branchId}`);
    const levelFrac = depth / maxDepth;
    const stepReach =
      height * (isJoshua ? (depth === 1 ? 0.22 : 0.14) : depth === 1 ? 0.19 : depth === 2 ? 0.14 : 0.10) * spreadScale * (0.86 + rng() * 0.28);
    const targetTopY = isInterior ? domeTopY + height * 0.05 : domeTopY;
    const remainingLift = Math.max(height * 0.08, (targetTopY - origin[1]) / (maxDepth - depth + 1));
    const stepLift = remainingLift * (depth === 1 ? 0.94 : 1.0 + (rng() - 0.5) * (isJoshua ? 0.28 : 0.12));

    const endX = origin[0] + Math.cos(azimuth) * stepReach * radialBias;
    const endZ = origin[2] + Math.sin(azimuth) * stepReach * radialBias;
    const rimDist = Math.hypot(endX - trunkTop[0], endZ - trunkTop[2]);
    const domeDrop = isInterior || isJoshua
      ? 0
      : Math.min(height * 0.085, rimDist * rimDist * 0.028 / Math.max(0.8, height * 0.25));
    const endY = Math.min(height * 0.94, origin[1] + stepLift - domeDrop * (depth === maxDepth ? 1 : 0.35));
    const end: Vector3Tuple = [endX, endY, endZ];

    const kink = isJoshua ? (rng() - 0.5) * stepReach * 0.34 : 0;
    const mid1: Vector3Tuple = [
      origin[0] + (endX - origin[0]) * 0.42 + Math.sin(azimuth) * kink,
      origin[1] + (endY - origin[1]) * (isJoshua ? 0.20 : 0.28),
      origin[2] + (endZ - origin[2]) * 0.42 - Math.cos(azimuth) * kink,
    ];
    const mid2: Vector3Tuple = [
      origin[0] + (endX - origin[0]) * 0.82 - Math.sin(azimuth) * kink * 0.6,
      origin[1] + (endY - origin[1]) * (isJoshua ? 0.60 : 0.68),
      origin[2] + (endZ - origin[2]) * 0.82 + Math.cos(azimuth) * kink * 0.6,
    ];

    const tipRadius = Math.max(0.024, baseRadius * (depth === maxDepth ? 0.64 : 0.70));
    appendOrganicWood(
      bark,
      [origin, mid1, mid2, end],
      baseRadius,
      tipRadius,
      lod === 0 ? 10 : lod === 1 ? 6 : 4,
      lod === 0 ? 10 : lod === 1 ? 7 : 5,
      {
        phase: azimuth,
        twist: isJoshua ? 0.28 : 0.15,
        barkScale: wood.barkScale,
        flare: 0.22,
        rootExposure: 0,
        rootCount: 0,
      },
    );

    if (depth >= maxDepth) {
      terminalTips.push({
        position: end,
        direction: normalizeVector(subtractVectors(end, mid2), 1e-9),
        radius: tipRadius,
        level: depth,
      });
      return;
    }

    const splitCount = !isInterior && depth === 1 && lod === 0 && !isJoshua ? 3 : 2;
    const spreadAngle = isInterior ? 1.15 : isJoshua ? 0.92 : depth === 1 ? 0.62 : 0.56;
    for (let child = 0; child < splitCount; child++) {
      const isCenterFiller = !isInterior && splitCount === 3 && child === 1;
      const offset = splitCount === 2 ? (child === 0 ? -0.5 : 0.5) : child - 1;
      const childAzimuth = isCenterFiller
        ? azimuth + Math.PI + (rng() - 0.5) * 0.45
        : azimuth + offset * spreadAngle + (rng() - 0.5) * (isJoshua ? 0.42 : 0.22);
      const childRadial = isInterior
        ? 0.34 + 0.14 * rng()
        : isCenterFiller
          ? 0.32
          : 0.90 + levelFrac * 0.10;
      growFork(
        end,
        tipRadius * 0.92,
        childAzimuth,
        childRadial,
        depth + 1,
        `${branchId}-${child}`,
        isInterior || isCenterFiller,
      );
    }
  };

  for (let i = 0; i < primaryArms; i++) {
    const rng = random(`dragon-prim-${i}`);
    const azimuth = phase + (i * TAU) / primaryArms + (rng() - 0.5) * (isJoshua ? 0.45 : 0.22);
    growFork(
      addVectors(trunkTop, [0, -radius * 0.22, 0]),
      radius * (isJoshua ? 0.54 : 0.46),
      azimuth,
      isJoshua ? 1.05 : 0.95,
      1,
      `p${i}`,
      false,
    );
  }
  const coreCount = isJoshua ? (lod === 2 ? 1 : 2) : lod === 2 ? 2 : 3;
  for (let c = 0; c < coreCount; c++) {
    const coreAzimuth = phase + GOLDEN_ANGLE + (c * TAU) / coreCount;
    growFork(
      addVectors(trunkTop, [0, -radius * 0.14, 0]),
      radius * 0.40,
      coreAzimuth,
      0.28,
      1,
      `core-${c}`,
      true,
    );
  }

  const stage = parameters.bloomStage ?? 'foliage';
  const hasLeaves = parameters.health !== 'dead' && stage !== 'bare' && options.leafDensity > 0.01;
  if (hasLeaves) {
    const baseRosetteR = height * (lod === 2 ? 0.19 : isJoshua ? 0.18 : 0.162) * spreadScale * leafScale;
    terminalTips.forEach((tip, index) => {
      const rng = random(`dragon-ros-${index}`);
      if (parameters.health === 'dry' && rng() < 0.18) return;
      if (rng() > Math.min(1, options.leafDensity * 1.18)) return;
      const heightFrac = clamp((tip.position[1] - forkHeight) / Math.max(0.5, height * 0.5), 0, 1);
      const shade = clamp(0.76 + 0.26 * heightFrac + (rng() - 0.5) * 0.08, 0.65, 1.06);
      const windBase = clamp(0.28 + heightFrac * 0.48, 0.15, 0.85);
      appendDragonRosette(
        foliage,
        addVectors(tip.position, [0, tip.radius * 0.45, 0]),
        baseRosetteR * (0.92 + rng() * 0.22),
        canopyCenter,
        shade,
        windBase,
        lod,
        rng,
      );
    });
  }

  const meshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes, [bark]);
  return {
    meshes,
    flowerStats: { flowerCount: 0, clusterCount: 0, corollaCount: 0, bakedClusters: 0 },
    flowerAnchors: [],
    flowerFocus: undefined,
  };
}
