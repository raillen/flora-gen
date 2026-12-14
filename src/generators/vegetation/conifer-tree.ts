import { sampleCubicBezier } from '../../core/geometry/curve';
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
import type { ConiferSpecies, TreeRecipe } from '../../model/assets/tree';
import { appendOrganicWood } from './wood-v7';

export type ConiferMesh = PlantMeshBuffers<'bark' | 'foliage'>;

interface ConiferBuildResult {
  meshes: ConiferMesh[];
  flowerStats: { flowerCount: number; clusterCount: number; corollaCount: number; bakedClusters: number };
  flowerAnchors: never[];
  flowerFocus: undefined;
}

/** Curved botanical needle bough card (2x2 or 1x1 grid) mapped onto a 2x2 conifer needle atlas. */
function appendNeedleCard(
  mesh: ConiferMesh,
  base: Vector3Tuple,
  direction: Vector3Tuple,
  width: number,
  length: number,
  roll: number,
  cupArch: number,
  tile: number,
  canopyCenter: Vector3Tuple,
  shade: number,
  windBase: number,
  subdivisions: number,
): void {
  const forward = normalizeVector(direction, 1e-10);
  const side = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]), 1e-10);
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
      const taper = 0.72 + 0.28 * Math.sin(Math.PI * clamp(v * 0.9 + 0.05));
      const arch = length * cupArch * Math.sin(Math.PI * v) * (1 - 0.55 * Math.abs(2 * u - 1));
      const point = addVectors(
        addVectors(base, scaleVector(forward, length * v)),
        addVectors(scaleVector(axis, width * (u - 0.5) * taper), scaleVector(cardNormal, arch)),
      );
      const outward = normalizeVector(addVectors(subtractVectors(point, canopyCenter), [0, length * 0.55, 0]), 1e-10);
      const editedNormal = normalizeVector(addVectors(scaleVector(outward, 0.82), scaleVector(cardNormal, 0.18)), 1e-10);
      const localShade = clamp(shade * (0.86 + 0.18 * v), 0.52, 1.06);
      appendMeshVertex(
        mesh,
        point,
        editedNormal,
        (col + 0.02 + u * 0.96) / 2,
        1 - (row + 0.98 - v * 0.96) / 2,
        [localShade, localShade, localShade],
        clamp(windBase + v * v * 0.52, 0, 1),
      );
    }
  }
  appendQuadGridIndices(mesh, start, subdivisions, subdivisions);
}

/** Layered flat-rounded needle cushion used on Araucaria candelabras and Pine bough crowns. */
function appendNeedleCushion(
  mesh: ConiferMesh,
  center: Vector3Tuple,
  radius: number,
  thickness: number,
  canopyCenter: Vector3Tuple,
  baseShade: number,
  windBase: number,
  lod: 0 | 1 | 2,
  rng: () => number,
  spikyUpward = false,
): void {
  const subs = lod === 0 ? 2 : 1;
  const ringCount = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const phase = rng() * TAU;

  // Outer fanning skirt of horizontal/upturned needle sprays forming the umbrella disk
  for (let i = 0; i < ringCount; i++) {
    const angle = phase + (i * TAU) / ringCount + (rng() - 0.5) * 0.32;
    const elev = spikyUpward ? 0.18 + rng() * 0.24 : -0.05 + rng() * 0.28;
    const dir = polarPoint(angle, 1, elev);
    const base = addVectors(center, polarPoint(angle, radius * 0.12, -thickness * 0.12));
    const cardLen = radius * (0.95 + rng() * 0.28);
    const cardWid = cardLen * (spikyUpward ? 0.88 : 0.96);
    const tile = Math.floor(rng() * 4);
    const shade = clamp(baseShade * (0.90 + rng() * 0.15), 0.58, 1.06);
    appendNeedleCard(
      mesh,
      base,
      dir,
      cardWid,
      cardLen,
      (rng() - 0.5) * 0.42,
      spikyUpward ? 0.14 : 0.10,
      tile,
      canopyCenter,
      shade,
      windBase,
      subs,
    );
  }

  // Upper domed crown tufts closing the top of the cushion
  const topCount = lod === 0 ? 4 : lod === 1 ? 2 : 1;
  for (let i = 0; i < topCount; i++) {
    const angle = phase + 0.5 + (i * TAU) / topCount + (rng() - 0.5) * 0.4;
    const elev = spikyUpward ? 0.48 + rng() * 0.35 : 0.34 + rng() * 0.38;
    const dir = polarPoint(angle, 1, elev);
    const base = addVectors(center, polarPoint(angle, radius * 0.14, thickness * 0.14));
    const cardLen = radius * (0.76 + rng() * 0.24);
    const tile = Math.floor(rng() * 4);
    appendNeedleCard(
      mesh,
      base,
      dir,
      cardLen * 0.94,
      cardLen,
      (i % 2 === 0 ? 0.35 : -0.35) + (rng() - 0.5) * 0.3,
      0.14,
      tile,
      canopyCenter,
      clamp(baseShade * 1.06, 0.65, 1.06),
      windBase + 0.08,
      subs,
    );
  }
}

export function generateConiferTree(recipe: TreeRecipe): ConiferBuildResult {
  const parameters = recipe.parameters;
  const species = parameters.species as ConiferSpecies;
  const options = { ...vegetationDefaults, ...parameters };
  const wood = { ...woodDefaultsV7, ...parameters };
  const lod = recipe.lod;
  const ageScale = parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * (parameters.age === 'young' ? 0.64 : parameters.age === 'old' ? 1.22 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('conifer-trunk')() * TAU;

  const bark = createPlantMeshBuffers<'bark' | 'foliage'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage'>('foliage');

  const stage = parameters.bloomStage ?? 'foliage';
  const hasNeedles = parameters.health !== 'dead' && stage !== 'bare' && options.leafDensity > 0.01;
  const shape = options.crownShape;
  const widthFactor =
    shape === 'columnar' ? 0.64 : shape === 'spreading' ? 1.28 : shape === 'open' ? 1.08 : shape === 'rounded' ? 1.04 : 1;
  const spreadScale = parameters.crownWidth * options.branchSpread * widthFactor;
  const leafScale = options.leafScale * (lod === 2 ? 1.26 : lod === 1 ? 1.10 : 1);
  const subs = lod === 0 ? 2 : 1;

  // Trunk curvature is naturally subtle on conifers (especially Araucaria, Spruce, Cypress, Sequoia)
  const leanFactor =
    species === 'pine'
      ? 0.13
      : species === 'cedar'
        ? 0.09
        : species === 'araucaria'
          ? 0.05
          : species === 'sequoia'
            ? 0.04
            : 0.07;
  const lean = parameters.curvature * height * leanFactor;
  const trunkTopFrac =
    species === 'cypress'
      ? 0.94
      : species === 'cedar'
        ? 0.92
        : species === 'araucaria'
          ? 0.985
          : species === 'sequoia'
            ? 0.97
            : 0.98;
  const trunkHeight = height * trunkTopFrac;
  const trunk: CubicBezierCurve = [
    [0, 0, 0],
    polarPoint(phase + 0.5, lean * 0.24, trunkHeight * 0.30),
    polarPoint(phase - 0.4, lean * 0.68, trunkHeight * 0.70),
    polarPoint(phase, lean, trunkHeight),
  ];

  const trunkTipRadius =
    species === 'araucaria'
      ? radius * 0.26
      : species === 'cedar'
        ? radius * 0.22
        : species === 'sequoia'
          ? radius * 0.18
          : species === 'pine'
            ? radius * 0.12
            : radius * 0.05;

  appendOrganicWood(
    bark,
    trunk,
    radius,
    trunkTipRadius,
    lod === 0 ? 28 : lod === 1 ? 16 : 9,
    lod === 0 ? 24 : lod === 1 ? 14 : 8,
    {
      phase,
      twist: wood.woodTwist * (species === 'sequoia' ? 0.25 : species === 'cedar' ? 0.55 : 0.45),
      barkScale: wood.barkScale * (species === 'sequoia' ? 1.35 : 1),
      flare: wood.rootFlare * (species === 'cypress' ? 0.55 : species === 'sequoia' ? 0.46 : 0.85),
      rootExposure: parameters.rootExposure * (species === 'cypress' ? 0.5 : species === 'sequoia' ? 0.40 : 0.85),
      rootCount: species === 'sequoia' ? Math.max(wood.rootCount, 6) : wood.rootCount,
    },
  );

  const canopyCenter: Vector3Tuple = [
    lean * 0.5,
    height
      * (species === 'araucaria'
        ? 0.84
        : species === 'cedar'
          ? 0.74
          : species === 'pine'
            ? 0.72
            : species === 'sequoia'
              ? 0.68
              : 0.56),
    0,
  ];

  const addBranchTube = (
    curve: CubicBezierCurve,
    r0: number,
    r1: number,
    angle: number,
    rings: number,
    sides: number,
  ): void => {
    appendOrganicWood(bark, curve, r0, r1, rings, sides, {
      phase: angle,
      twist: wood.woodTwist * 0.35,
      barkScale: wood.barkScale,
      flare: 0.18,
      rootExposure: 0,
      rootCount: 0,
    });
  };

  /* ---------------------------------------------------------------------- */
  /*  1. SPRUCE (Abeto) — Symmetrical low-starting alpine conical spire     */
  /* ---------------------------------------------------------------------- */
  if (species === 'spruce') {
    const startT = parameters.branchStart !== undefined ? clamp(parameters.branchStart * 0.75, 0.10, 0.45) : 0.13;
    const endT = 0.95;
    const baseTiers = lod === 0 ? 13 : lod === 1 ? 9 : 6;
    const tiers = Math.max(4, Math.round(baseTiers * (0.72 + 0.36 * parameters.density)));

    for (let tier = 0; tier < tiers; tier++) {
      const frac = tier / Math.max(1, tiers - 1);
      const t = startT + (endT - startT) * frac;
      const tierRng = random(`spruce-tier-${tier}`);
      const coneEnv = Math.pow(1 - frac, 0.86);
      const whorlRadius = height * 0.31 * spreadScale * (0.14 + 0.86 * coneEnv);
      const limbsInWhorl = Math.max(
        3,
        Math.round((lod === 0 ? 6 : lod === 1 ? 5 : 4) * (0.55 + 0.55 * (1 - frac * 0.5))),
      );
      const tierPhase = phase + tier * GOLDEN_ANGLE;

      for (let b = 0; b < limbsInWhorl; b++) {
        const rng = random(`spruce-limb-${tier}-${b}`);
        const angle = tierPhase + (b * TAU) / limbsInWhorl + (rng() - 0.5) * 0.35;
        const asym = 1 + options.asymmetry * 0.25 * Math.sin(angle - phase);
        const start = sampleCubicBezier(trunk, clamp(t + (rng() - 0.5) * 0.018, 0.08, 0.96));
        const len = whorlRadius * asym * (0.86 + rng() * 0.28);
        // Classic drooping alpine spruce bough with gently upturned needle tips
        const droop = len * (0.28 * (1 - frac * 0.55));
        const midDrop = len * (0.34 * (1 - frac * 0.45));
        const tipLift = len * (0.04 + 0.18 * frac);
        const end = addVectors(start, polarPoint(angle, len, tipLift - droop));
        const limb: CubicBezierCurve = [
          start,
          addVectors(start, polarPoint(angle, len * 0.32, -midDrop * 0.65)),
          addVectors(start, polarPoint(angle, len * 0.72, -midDrop + tipLift * 0.3)),
          end,
        ];
        const bRad = Math.max(0.008, radius * (0.24 - 0.16 * frac));
        addBranchTube(limb, bRad, bRad * 0.12, angle, lod === 0 ? 6 : 3, lod === 0 ? 6 : 4);

        if (!hasNeedles) continue;
        if (parameters.health === 'dry' && rng() < 0.28) continue;

        const boughSteps = lod === 0 ? 3 : lod === 1 ? 2 : 1;
        for (let s = 0; s < boughSteps; s++) {
          if (rng() > options.leafDensity * 1.15) continue;
          const st = boughSteps === 1 ? 0.62 : 0.30 + (0.64 * s) / (boughSteps - 1);
          const pos = sampleCubicBezier(limb, st);
          const spraySize = (0.36 + 0.64 * coneEnv) * height * 0.115 * leafScale * (0.85 + rng() * 0.3);
          const shade = clamp(0.68 + 0.26 * frac + 0.12 * st, 0.58, 1.04);
          const windW = clamp(t * 0.65 + st * 0.35, 0, 1);

          // Pair of feathered lateral spruce boughs + central tip shoot
          const sideCount = lod === 0 ? 3 : 2;
          for (let side = 0; side < sideCount; side++) {
            const sideOffset = sideCount === 3 ? (side - 1) * 0.52 : (side === 0 ? -0.42 : 0.42);
            const cardAngle = angle + sideOffset + (rng() - 0.5) * 0.18;
            const tilt = -0.18 + 0.36 * frac + (side === 1 ? 0.12 : 0);
            appendNeedleCard(
              foliage,
              pos,
              polarPoint(cardAngle, 1, tilt),
              spraySize * 0.96,
              spraySize * 1.25,
              sideOffset * 0.45 + (rng() - 0.5) * 0.25,
              0.12,
              Math.floor(rng() * 4),
              canopyCenter,
              shade,
              windW,
              subs,
            );
          }
        }
      }
      void tierRng;
    }

    // Pointed conical apical leader spire blended seamlessly from upper whorls
    if (hasNeedles) {
      const topLevels: readonly [number, number, number, number][] = [
        [0.86, 0.088, 0.52, 0.86],
        [0.92, 0.072, 0.34, 0.90],
        [0.96, 0.056, 0.18, 0.94],
      ];
      const cardsPerRing = lod === 0 ? 5 : lod === 1 ? 3 : 2;
      for (const [levelT, sizeScale, radialSpread, shadeVal] of topLevels) {
        const ringPos = sampleCubicBezier(trunk, levelT);
        const spireSize = height * sizeScale * leafScale;
        for (let i = 0; i < cardsPerRing; i++) {
          const angle = phase + levelT * 9 + (i * TAU) / cardsPerRing;
          appendNeedleCard(
            foliage,
            ringPos,
            polarPoint(angle, radialSpread, 1 - radialSpread * 0.45),
            spireSize * 0.78,
            spireSize * 1.24,
            0,
            0.06,
            (i + Math.round(levelT * 10)) % 4,
            canopyCenter,
            shadeVal,
            0.94,
            subs,
          );
        }
      }
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  2. PINE (Pinheiro) — Bare reddish trunk + irregular layered cushions  */
  /* ---------------------------------------------------------------------- */
  else if (species === 'pine') {
    const startT = parameters.branchStart !== undefined ? clamp(parameters.branchStart, 0.26, 0.66) : 0.44;
    const endT = 0.95;
    const baseTiers = lod === 0 ? 7 : lod === 1 ? 5 : 4;
    const tiers = Math.max(3, Math.round(baseTiers * (0.75 + 0.35 * parameters.density)));

    for (let tier = 0; tier < tiers; tier++) {
      const frac = tier / Math.max(1, tiers - 1);
      const t = startT + (endT - startT) * frac;
      // Stone-pine / Scots-pine profile: broad mid-upper tiers, rounded dome apex
      const domeEnv = 0.56 + 0.52 * Math.sin(Math.PI * (0.18 + 0.76 * frac));
      const limbsInWhorl = Math.max(3, Math.round((lod === 0 ? 5 : lod === 1 ? 4 : 3) * (0.85 + 0.25 * (1 - frac))));
      const tierPhase = phase + tier * GOLDEN_ANGLE;

      for (let b = 0; b < limbsInWhorl; b++) {
        const rng = random(`pine-limb-${tier}-${b}`);
        const angle = tierPhase + (b * TAU) / limbsInWhorl + (rng() - 0.5) * 0.55;
        const asym = 1 + options.asymmetry * 0.38 * Math.sin(angle - phase);
        const start = sampleCubicBezier(trunk, clamp(t + (rng() - 0.5) * 0.04, 0.25, 0.96));
        const len = height * 0.30 * spreadScale * domeEnv * asym * (0.82 + rng() * 0.38);
        const rise = height * (0.06 + 0.08 * frac) * (0.7 + rng() * 0.5);
        const end = addVectors(start, polarPoint(angle, len, rise));
        const limb: CubicBezierCurve = [
          start,
          addVectors(start, polarPoint(angle - 0.16, len * 0.34, rise * 0.18 - len * 0.07)),
          addVectors(start, polarPoint(angle + 0.14, len * 0.72, rise * 0.85)),
          end,
        ];
        const bRad = Math.max(0.012, radius * (0.34 - 0.18 * frac));
        addBranchTube(limb, bRad, bRad * 0.18, angle, lod === 0 ? 8 : 4, lod === 0 ? 7 : 5);

        const cushionRadius = height * 0.145 * leafScale * (0.80 + 0.32 * domeEnv) * (0.85 + rng() * 0.26);
        const shade = clamp(0.74 + 0.24 * frac, 0.62, 1.04);
        if (hasNeedles && (parameters.health !== 'dry' || rng() > 0.26) && rng() < options.leafDensity * 1.15) {
          appendNeedleCushion(
            foliage,
            end,
            cushionRadius,
            cushionRadius * 0.45,
            canopyCenter,
            shade,
            clamp(t * 0.75 + 0.2, 0, 1),
            lod,
            rng,
          );
        }

        // Forked secondary pine limbs carrying layered sub-cushions
        const subCount = lod === 0 ? 2 : 1;
        for (let s = 0; s < subCount; s++) {
          const srng = random(`pine-sub-${tier}-${b}-${s}`);
          const subStart = sampleCubicBezier(limb, 0.46 + s * 0.24);
          const subAngle = angle + (s === 0 ? -1 : 1) * (0.52 + srng() * 0.42);
          const subLen = len * (0.44 + srng() * 0.22);
          const subEnd = addVectors(subStart, polarPoint(subAngle, subLen, rise * 0.55 + subLen * 0.12));
          addBranchTube(
            [
              subStart,
              addVectors(subStart, polarPoint(subAngle, subLen * 0.35, rise * 0.2)),
              addVectors(subStart, polarPoint(subAngle, subLen * 0.72, rise * 0.48)),
              subEnd,
            ],
            bRad * 0.48,
            bRad * 0.10,
            subAngle,
            lod === 0 ? 5 : 3,
            lod === 0 ? 5 : 4,
          );
          if (hasNeedles && (parameters.health !== 'dry' || srng() > 0.28) && srng() < options.leafDensity * 1.1) {
            appendNeedleCushion(
              foliage,
              subEnd,
              cushionRadius * 0.82,
              cushionRadius * 0.38,
              canopyCenter,
              clamp(shade * 0.94, 0.6, 1.02),
              clamp(t * 0.75 + 0.15, 0, 1),
              lod,
              srng,
            );
          }
        }
      }
    }

    // Lush domed pine crown cap at the apex
    if (hasNeedles) {
      const capRng = random('pine-apex');
      const apex = sampleCubicBezier(trunk, 0.98);
      appendNeedleCushion(
        foliage,
        addVectors(apex, [0, height * 0.03, 0]),
        height * 0.19 * spreadScale * leafScale,
        height * 0.08,
        canopyCenter,
        1.02,
        0.92,
        lod,
        capRng,
      );
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  3. CYPRESS (Cipreste) — Tall narrow Tuscan flame / columnar spire     */
  /* ---------------------------------------------------------------------- */
  else if (species === 'cypress') {
    const startT = parameters.branchStart !== undefined ? clamp(parameters.branchStart * 0.55, 0.08, 0.35) : 0.11;
    const endT = 0.96;
    const baseTiers = lod === 0 ? 18 : lod === 1 ? 12 : 7;
    const tiers = Math.max(5, Math.round(baseTiers * (0.75 + 0.32 * parameters.density)));

    for (let tier = 0; tier < tiers; tier++) {
      const frac = tier / Math.max(1, tiers - 1);
      const t = startT + (endT - startT) * frac;
      // Classic Tuscan cypress flame curve: gently rounded base, widest around 30%, tapering to needle flame
      const flameEnv =
        Math.pow(Math.sin(Math.PI * Math.pow(clamp(frac * 0.96 + 0.04), 0.76)), 0.72) * (1 - 0.15 * frac);
      const colRadius = height * 0.135 * spreadScale * (0.14 + 0.86 * flameEnv);
      const shoots = Math.max(4, Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 4) * (0.55 + 0.5 * flameEnv)));
      const tierPhase = phase + tier * GOLDEN_ANGLE;

      for (let b = 0; b < shoots; b++) {
        const rng = random(`cypress-shoot-${tier}-${b}`);
        const angle = tierPhase + (b * TAU) / shoots + (rng() - 0.5) * 0.32;
        const start = sampleCubicBezier(trunk, clamp(t, 0.06, 0.96));
        const out = colRadius * (0.84 + rng() * 0.30);
        const rise = height * (0.08 + 0.06 * flameEnv);
        const tip = addVectors(start, polarPoint(angle, out, rise));

        if (lod === 0 && b % 2 === 0) {
          addBranchTube(
            [
              start,
              addVectors(start, polarPoint(angle, out * 0.45, rise * 0.35)),
              addVectors(start, polarPoint(angle, out * 0.85, rise * 0.75)),
              tip,
            ],
            Math.max(0.006, radius * 0.12),
            Math.max(0.003, radius * 0.03),
            angle,
            3,
            4,
          );
        }

        if (!hasNeedles) continue;
        if (parameters.health === 'dry' && rng() < 0.25) continue;
        if (rng() > options.leafDensity * 1.15) continue;

        const cardLen = height * (0.095 + 0.075 * flameEnv) * leafScale * (0.85 + rng() * 0.3);
        const cardWid = cardLen * 0.72;
        const shade = clamp(0.68 + 0.28 * frac + 0.08 * rng(), 0.56, 1.04);
        // Steeply ascending cupped scale-leaf plume hugging the cypress flame silhouette
        appendNeedleCard(
          foliage,
          addVectors(start, polarPoint(angle, out * 0.48, -cardLen * 0.10)),
          polarPoint(angle, 0.34 + 0.16 * flameEnv, 0.92),
          cardWid,
          cardLen,
          (rng() - 0.5) * 0.45,
          0.14,
          Math.floor(rng() * 4),
          canopyCenter,
          shade,
          clamp(t * 0.8, 0, 1),
          subs,
        );
      }
    }

    // Crisp upright flame tip at apex
    if (hasNeedles) {
      const topPos = sampleCubicBezier(trunk, 0.94);
      const tipLen = height * 0.12 * leafScale;
      for (let i = 0; i < (lod === 0 ? 4 : 2); i++) {
        const angle = phase + (i * TAU) / (lod === 0 ? 4 : 2);
        appendNeedleCard(
          foliage,
          topPos,
          polarPoint(angle, 0.16, 0.98),
          tipLen * 0.52,
          tipLen,
          0,
          0.08,
          i % 4,
          canopyCenter,
          1.0,
          0.94,
          subs,
        );
      }
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  4. ARAUCÁRIA (Pinheiro-do-Paraná) — Bare trunk + candelabra crown     */
  /* ---------------------------------------------------------------------- */
  else if (species === 'araucaria') {
    const startT = parameters.branchStart !== undefined ? clamp(parameters.branchStart, 0.46, 0.72) : 0.62;
    const endT = 0.975;
    const whorls = lod === 0 ? 4 : 3;

    for (let whorl = 0; whorl < whorls; whorl++) {
      const frac = whorl / Math.max(1, whorls - 1);
      const t = startT + (endT - startT) * frac;
      // Iconic chalice/candelabra silhouette: lower whorls span widest, upper whorls tighten into flat umbrella
      const spanEnv = 1.06 - 0.36 * frac;
      const limbCount = Math.max(
        4,
        Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 4) * (0.78 + 0.32 * parameters.density) * (1 - 0.16 * frac)),
      );
      const whorlPhase = phase + whorl * 0.78;

      for (let b = 0; b < limbCount; b++) {
        const rng = random(`araucaria-limb-${whorl}-${b}`);
        const angle = whorlPhase + (b * TAU) / limbCount + (rng() - 0.5) * 0.24;
        const asym = 1 + options.asymmetry * 0.22 * Math.sin(angle - phase);
        const start = sampleCubicBezier(trunk, clamp(t + (rng() - 0.5) * 0.015, 0.45, 0.985));
        const reach = height * 0.32 * spreadScale * spanEnv * asym * (0.88 + rng() * 0.22);
        // Classic Paraná pine candelabra curve: sweeps outward & slightly downward at base, then curves boldly UPWARD!
        const lift = height * (0.14 - 0.05 * frac) * (0.85 + rng() * 0.25);
        const dip = reach * 0.10 * (1 - frac * 0.5);
        const end = addVectors(start, polarPoint(angle, reach, lift));
        const limb: CubicBezierCurve = [
          start,
          addVectors(start, polarPoint(angle, reach * 0.36, -dip)),
          addVectors(start, polarPoint(angle, reach * 0.84, lift * 0.18)),
          end,
        ];
        const bRad = Math.max(0.015, radius * (0.30 - 0.10 * frac));
        addBranchTube(limb, bRad, bRad * 0.22, angle, lod === 0 ? 10 : lod === 1 ? 6 : 4, lod === 0 ? 8 : 5);

        const cushionRadius = height * 0.125 * leafScale * (0.90 + rng() * 0.24);
        const shade = clamp(0.76 + 0.24 * frac, 0.66, 1.04);
        if (hasNeedles && (parameters.health !== 'dry' || rng() > 0.25) && rng() < options.leafDensity * 1.18) {
          appendNeedleCushion(
            foliage,
            end,
            cushionRadius,
            cushionRadius * 0.36,
            canopyCenter,
            shade,
            clamp(t * 0.7 + 0.22, 0, 1),
            lod,
            rng,
            true,
          );
        }

        // Iconic upturned candelabra sub-branches sprouting from the outer third of each limb
        const candCount = lod === 0 ? 2 : lod === 1 ? 1 : 0;
        for (let c = 0; c < candCount; c++) {
          const crng = random(`araucaria-cand-${whorl}-${b}-${c}`);
          const cStart = sampleCubicBezier(limb, 0.56 + c * 0.20);
          const cAngle = angle + (c === 0 ? -0.46 : 0.46) + (crng() - 0.5) * 0.2;
          const cReach = reach * (0.30 + crng() * 0.12);
          const cLift = lift * (0.58 + crng() * 0.25);
          const cEnd = addVectors(cStart, polarPoint(cAngle, cReach, cLift));
          addBranchTube(
            [
              cStart,
              addVectors(cStart, polarPoint(cAngle, cReach * 0.5, cLift * 0.12)),
              addVectors(cStart, polarPoint(cAngle, cReach * 0.88, cLift * 0.55)),
              cEnd,
            ],
            bRad * 0.42,
            bRad * 0.14,
            cAngle,
            lod === 0 ? 5 : 3,
            5,
          );
          if (hasNeedles && (parameters.health !== 'dry' || crng() > 0.28) && crng() < options.leafDensity * 1.15) {
            appendNeedleCushion(
              foliage,
              cEnd,
              cushionRadius * 0.82,
              cushionRadius * 0.30,
              canopyCenter,
              clamp(shade * 0.96, 0.64, 1.03),
              clamp(t * 0.7 + 0.2, 0, 1),
              lod,
              crng,
              true,
            );
          }
        }
      }
    }

    // Broad flat-rounded apical tuft crowning the Araucária center
    if (hasNeedles) {
      const capRng = random('araucaria-apex');
      const apex = sampleCubicBezier(trunk, 0.99);
      appendNeedleCushion(
        foliage,
        addVectors(apex, [0, height * 0.04, 0]),
        height * 0.17 * spreadScale * leafScale,
        height * 0.06,
        canopyCenter,
        1.02,
        0.92,
        lod,
        capRng,
        true,
      );
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  5. SEQUOIA (Sequoia-gigante) — Massive fluted cinnamon trunk +        */
  /*     towering dense columnar-pyramidal redwood bough tiers              */
  /* ---------------------------------------------------------------------- */
  else if (species === 'sequoia') {
    const startT = parameters.branchStart !== undefined ? clamp(parameters.branchStart, 0.28, 0.58) : 0.42;
    const endT = 0.96;
    const baseTiers = lod === 0 ? 15 : lod === 1 ? 10 : 6;
    const tiers = Math.max(5, Math.round(baseTiers * (0.76 + 0.34 * parameters.density)));

    for (let tier = 0; tier < tiers; tier++) {
      const frac = tier / Math.max(1, tiers - 1);
      const t = startT + (endT - startT) * frac;
      // Grand giant-sequoia dome-pyramidal envelope: bold lower boughs, full columnar middle, rounded-pointed summit
      const env = (0.24 + 0.76 * Math.pow(1 - frac, 0.64)) * (0.82 + 0.24 * Math.sin(Math.PI * frac));
      const whorlRadius = height * 0.24 * spreadScale * env;
      const limbsInWhorl = Math.max(
        4,
        Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 4) * (0.68 + 0.42 * (1 - frac * 0.45))),
      );
      const tierPhase = phase + tier * GOLDEN_ANGLE;

      for (let b = 0; b < limbsInWhorl; b++) {
        const rng = random(`sequoia-limb-${tier}-${b}`);
        const angle = tierPhase + (b * TAU) / limbsInWhorl + (rng() - 0.5) * 0.34;
        const asym = 1 + options.asymmetry * 0.24 * Math.sin(angle - phase);
        const start = sampleCubicBezier(trunk, clamp(t + (rng() - 0.5) * 0.018, 0.22, 0.96));
        const len = whorlRadius * asym * (0.84 + rng() * 0.30);
        // Stout redwood limbs sweep slightly down then gently lift at the foliage tips
        const droop = len * (0.20 * (1 - frac * 0.65));
        const tipLift = len * (0.06 + 0.16 * frac);
        const end = addVectors(start, polarPoint(angle, len, tipLift - droop));
        const limb: CubicBezierCurve = [
          start,
          addVectors(start, polarPoint(angle, len * 0.34, -droop * 0.72)),
          addVectors(start, polarPoint(angle, len * 0.74, -droop * 0.48 + tipLift * 0.45)),
          end,
        ];
        const bRad = Math.max(0.014, radius * (0.26 - 0.16 * frac));
        addBranchTube(limb, bRad, bRad * 0.16, angle, lod === 0 ? 7 : 4, lod === 0 ? 7 : 4);

        if (!hasNeedles) continue;
        if (parameters.health === 'dry' && rng() < 0.25) continue;

        const boughSteps = lod === 0 ? 3 : lod === 1 ? 2 : 1;
        for (let s = 0; s < boughSteps; s++) {
          if (rng() > options.leafDensity * 1.18) continue;
          const st = boughSteps === 1 ? 0.65 : 0.34 + (0.62 * s) / (boughSteps - 1);
          const pos = sampleCubicBezier(limb, st);
          const spraySize = (0.42 + 0.58 * env) * height * 0.105 * leafScale * (0.86 + rng() * 0.28);
          const shade = clamp(0.68 + 0.26 * frac + 0.12 * st, 0.58, 1.04);
          const windW = clamp(t * 0.60 + st * 0.32, 0, 1);

          const sideCount = lod === 0 ? 3 : 2;
          for (let side = 0; side < sideCount; side++) {
            const sideOffset = sideCount === 3 ? (side - 1) * 0.50 : (side === 0 ? -0.40 : 0.40);
            const cardAngle = angle + sideOffset + (rng() - 0.5) * 0.18;
            const tilt = -0.10 + 0.30 * frac + (side === 1 ? 0.14 : 0);
            appendNeedleCard(
              foliage,
              pos,
              polarPoint(cardAngle, 1, tilt),
              spraySize * 0.98,
              spraySize * 1.22,
              sideOffset * 0.40 + (rng() - 0.5) * 0.24,
              0.12,
              Math.floor(rng() * 4),
              canopyCenter,
              shade,
              windW,
              subs,
            );
          }
        }
      }
    }

    // Lush rounded-conical redwood summit cap
    if (hasNeedles) {
      const capRng = random('sequoia-apex');
      const apex = sampleCubicBezier(trunk, 0.97);
      appendNeedleCushion(
        foliage,
        addVectors(apex, [0, height * 0.03, 0]),
        height * 0.13 * spreadScale * leafScale,
        height * 0.07,
        canopyCenter,
        1.0,
        0.90,
        lod,
        capRng,
        false,
      );
    }
  }
  // =========================================================================
  // 6. CEDAR OF LEBANON (Cedrus libani) — grand sweeping horizontal tabular
  //    boughs with distinct air gaps, visible lower trunk and flat needle shelves
  // =========================================================================
  else if (species === 'cedar') {
    const cedarSpread = clamp(spreadScale * 0.62, 0.78, 1.32);
    const startFrac = clamp(Math.max(0.38, options.branchStart), 0.36, 0.52);
    const tierCount = lod === 0 ? 5 : lod === 1 ? 4 : 3;

    const appendFlatCedarShelf = (
      center: Vector3Tuple,
      shelfRadius: number,
      baseShade: number,
      windBase: number,
      rng: () => number,
    ): void => {
      const fanCount = lod === 0 ? 6 : lod === 1 ? 4 : 3;
      const fanPhase = rng() * TAU;
      for (let i = 0; i < fanCount; i++) {
        const a = fanPhase + (i * TAU) / fanCount + (rng() - 0.5) * 0.30;
        const elev = 0.02 + rng() * 0.09;
        const len = shelfRadius * (0.90 + rng() * 0.24);
        const origin = addVectors(center, polarPoint(a, shelfRadius * 0.10, (rng() - 0.35) * shelfRadius * 0.08));
        appendNeedleCard(
          foliage,
          origin,
          polarPoint(a, 1, elev),
          len * 0.94,
          len * 1.08,
          (rng() - 0.5) * 0.16,
          0.05,
          Math.floor(rng() * 4),
          canopyCenter,
          clamp(baseShade * (0.90 + rng() * 0.14), 0.58, 1.05),
          windBase,
          subs,
        );
      }
      // Subtle low flat cap closing the top of the shelf without puffing vertically
      const capCount = lod === 0 ? 3 : 2;
      for (let i = 0; i < capCount; i++) {
        const a = fanPhase + 0.52 + (i * TAU) / capCount;
        const len = shelfRadius * 0.72;
        appendNeedleCard(
          foliage,
          addVectors(center, [0, shelfRadius * 0.07, 0]),
          polarPoint(a, 1, 0.14 + rng() * 0.08),
          len * 0.96,
          len,
          (rng() - 0.5) * 0.14,
          0.04,
          Math.floor(rng() * 4),
          canopyCenter,
          clamp(baseShade * 1.05, 0.65, 1.06),
          windBase + 0.04,
          subs,
        );
      }
    };

    for (let tier = 0; tier < tierCount; tier++) {
      const tierFrac = tier / Math.max(1, tierCount - 1);
      const t = startFrac + (0.92 - startFrac) * tierFrac;
      // Wide lower and mid tabular decks tapering gently to a broad flat-topped crown
      const envelope = 1.0 - 0.28 * Math.pow(tierFrac, 1.25);
      const branchesInTier =
        tier === tierCount - 1
          ? lod === 2 ? 4 : 5
          : lod === 2 ? 3 : Math.max(4, Math.round(4 + parameters.density * 1.8));

      for (let b = 0; b < branchesInTier; b++) {
        const rng = random(`cedar-limb-${tier}-${b}`);
        const angle = phase + tier * 1.08 + (b * TAU) / branchesInTier + (rng() - 0.5) * 0.26;
        const start = sampleCubicBezier(trunk, clamp(t + (rng() - 0.5) * 0.015, startFrac, 0.95));
        const reach = height * 0.42 * cedarSpread * envelope * (0.86 + rng() * 0.24);
        const rise = height * (0.025 - 0.012 * tierFrac) * (0.85 + rng() * 0.25);
        const end = addVectors(start, polarPoint(angle, reach, rise));
        const boughCurve: CubicBezierCurve = [
          start,
          addVectors(start, polarPoint(angle - 0.06, reach * 0.36, -height * 0.018)),
          addVectors(start, polarPoint(angle + 0.05, reach * 0.74, rise * 0.55)),
          end,
        ];
        const bRadius = Math.max(0.022, radius * (0.36 - 0.14 * tierFrac) * (0.88 + rng() * 0.20));
        addBranchTube(
          boughCurve,
          bRadius,
          bRadius * 0.22,
          angle,
          lod === 0 ? 10 : lod === 1 ? 6 : 4,
          lod === 0 ? 10 : 6,
        );

        if (!hasNeedles) continue;
        if (parameters.health === 'dry' && rng() < 0.24) continue;

        // Crisp flat horizontal needle decks perched atop the outer 65% of each bough
        const padSlots = lod === 0 ? [0.48, 0.76, 1.0] : lod === 1 ? [0.60, 1.0] : [0.86];
        for (const slot of padSlots) {
          const padRng = random(`cedar-pad-${tier}-${b}-${slot}`);
          if (padRng() > Math.min(1, options.leafDensity * 1.18)) continue;
          const pos = sampleCubicBezier(boughCurve, slot);
          const shelfR = height * (0.095 + 0.030 * (1 - tierFrac)) * (0.76 + 0.28 * slot) * cedarSpread * leafScale;
          const shade = clamp(0.72 + 0.24 * tierFrac + 0.08 * slot, 0.60, 1.05);
          const windW = clamp(0.24 + tierFrac * 0.42 + slot * 0.20, 0.12, 0.90);
          appendFlatCedarShelf(
            addVectors(pos, [0, bRadius * 0.65 + shelfR * 0.06, 0]),
            shelfR,
            shade,
            windW,
            padRng,
          );
        }
      }
    }

    // Broad flat-topped crowning cedar table at the summit
    if (hasNeedles) {
      const capRng = random('cedar-apex');
      const apex = sampleCubicBezier(trunk, 0.97);
      const topR = height * 0.175 * cedarSpread * leafScale;
      appendFlatCedarShelf(addVectors(apex, [0, height * 0.025, 0]), topR, 1.03, 0.84, capRng);
      if (lod < 2) {
        for (let i = 0; i < 3; i++) {
          const a = phase + (i * TAU) / 3 + 0.4;
          appendFlatCedarShelf(
            addVectors(apex, polarPoint(a, topR * 0.56, height * 0.015)),
            topR * 0.68,
            1.0,
            0.86,
            random(`cedar-apex-${i}`),
          );
        }
      }
    }
  }

  const meshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes);
  return {
    meshes,
    flowerStats: { flowerCount: 0, clusterCount: 0, corollaCount: 0, bakedClusters: 0 },
    flowerAnchors: [],
    flowerFocus: undefined,
  };
}
