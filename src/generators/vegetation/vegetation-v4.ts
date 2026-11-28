import { sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import {
  alignMeshesToGround,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  mixVectors,
  polarPoint,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import {
  crownDefaultsV9,
  fusionDefaultsV8,
  vegetationDefaults,
  woodDefaultsV7,
} from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import {
  appendFoliageCard,
  appendLegacyWoodTube,
  vegetationSpeciesProfiles,
} from './vegetation-v3';
import { appendOrganicWood, woodRadius } from './wood-v7';
import { appendFusedWood } from './wood-v8';
import type { ImplicitBranch } from './wood-v8';

export type VegetationMeshV4 = PlantMeshBuffers<'bark' | 'foliage' | 'flowers'>;

export interface BotanicalAnchorObserver {
  spray(base: readonly [number, number, number], angle: number, radius: number, id: string, inner: boolean): void;
  ground(offset: number): void;
}

const ipeProfile = { spread: 0.37, rise: 0.16, start: 0.36, end: 0.80, drop: 0.02, leaf: 0.85 } as const;

function appendImplicitRootBranches(
  implicit: ImplicitBranch[],
  radius: number,
  phase: number,
  rootExposure: number,
  rootCount: number,
  rootLengthScale: number,
  lod: number,
  random: (id: string) => () => number,
): void {
  if (rootExposure <= 0) return;
  for (let i = 0; i < rootCount; i++) {
    const rng = random(`v8-root-${i}`);
    const angle = phase + (i * TAU) / rootCount + (rng() - 0.5) * 0.4;
    const length = radius * (1.4 + rootLengthScale * (0.45 + 0.55 * rootExposure)) * (0.8 + rng() * 0.4);
    const rootRadius = radius * (0.34 + 0.13 * rng()) * Math.sqrt(rootExposure);
    const end = polarPoint(angle, length, rootRadius * 0.28);
    const rootCurve: CubicBezierCurve = [
      [0, radius * 0.68, 0],
      polarPoint(angle - 0.22, radius * 0.9, radius * 0.55),
      polarPoint(angle + 0.18, length * 0.62, rootRadius * 0.80),
      end,
    ];
    implicit.push({ curve: rootCurve, baseRadius: rootRadius, tipRadius: rootRadius * 0.10, flare: 0.12 });
    if (lod === 0 && i % 2 === 0) {
      const fork = sampleCubicBezier(rootCurve, 0.65);
      const tip = addVectors(fork, polarPoint(angle + 0.72, length * 0.42, -rootRadius * 0.18));
      implicit.push({
        curve: [fork, mixVectors(fork, tip, 0.3), mixVectors(fork, tip, 0.72), tip],
        baseRadius: rootRadius * 0.43,
        tipRadius: rootRadius * 0.08,
        flare: 0,
      });
    }
  }
}

/** The optional observer is used by V5 only; legacy V4 calls retain their output. */
export function generateVegetationV4(recipe: TreeRecipe, observer?: BotanicalAnchorObserver): VegetationMeshV4[] {
  const parameters = recipe.parameters;
  const options = { ...vegetationDefaults, ...parameters };
  const isIpe = Boolean(parameters.ornamental);
  const useOrganicWood = recipe.generatorVersion >= 7;
  const wood = { ...woodDefaultsV7, ...parameters };
  const useFusedWood = recipe.generatorVersion >= 8 && recipe.lod !== 2;
  const fusion = { ...fusionDefaultsV8, ...parameters };
  const useShapedCrown = recipe.generatorVersion >= 9;
  const crown = { ...crownDefaultsV9, ...parameters };

  const implicit: ImplicitBranch[] = [];
  const profile = isIpe ? ipeProfile : vegetationSpeciesProfiles[parameters.species];
  const lod = recipe.lod;
  const isShrub = parameters.form === 'shrub';
  const shape = options.crownShape;
  const spreadFactor =
    shape === 'columnar' ? 0.62 : shape === 'spreading' ? 1.34 : shape === 'open' ? 1.12 : shape === 'rounded' ? 1.08 : 1;
  const riseFactor = shape === 'columnar' ? 1.38 : shape === 'spreading' ? 0.72 : shape === 'rounded' ? 0.85 : 1;
  const stage = parameters.bloomStage ?? (isIpe ? 'bloom' : 'foliage');
  const flowerFraction = stage === 'buds' ? 0.48 : stage === 'bloom' ? 1 : stage === 'fading' ? 0.36 : 0;
  const leafFraction =
    stage === 'bare'
      ? 0
      : isIpe && stage === 'bloom'
        ? 0.035
        : isIpe && stage === 'buds'
          ? 0.08
          : isIpe && stage === 'fading'
            ? 0.45
            : 1;

  const ageScale = parameters.age === 'young' ? 0.67 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius =
    parameters.trunkRadius * (parameters.age === 'young' ? 0.62 : parameters.age === 'old' ? 1.2 : 1) * (isShrub ? 0.49 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('v3-trunk')() * TAU;
  const lean = parameters.curvature * height * 0.18;
  const leaderHeight = useOrganicWood ? height * (isIpe ? 0.83 : parameters.species === 'oak' ? 0.90 : 1) : height;
  const trunk: CubicBezierCurve = [
    [0, 0, 0],
    polarPoint(phase + 0.8, lean * 0.30, leaderHeight * 0.29),
    polarPoint(phase - 0.7, lean * 0.76, leaderHeight * 0.72),
    polarPoint(phase, lean, leaderHeight),
  ];

  const bark = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>('foliage');
  const flowers = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>('flowers');

  const hasLeaves = (parameters.season !== 'winter' || (isIpe && stage === 'foliage')) && parameters.health !== 'dead' && leafFraction > 0;
  const hasFlowers = parameters.health !== 'dead' && flowerFraction > 0;
  const branchCount = isShrub ? 8 + Math.round(parameters.density * 4) : 8 + Math.round(parameters.density * 6);
  const canopyCenter: Vector3Tuple = [0, height * (isShrub ? 0.52 : 0.72), 0];

  function addWoodTube(
    mesh: VegetationMeshV4,
    curve: CubicBezierCurve,
    startRadius: number,
    endRadius: number,
    rings: number,
    sides: number,
    flare: number,
    angle: number,
    isRoot = false,
  ): void {
    if (!useOrganicWood) {
      appendLegacyWoodTube(mesh, curve, startRadius, endRadius, rings, sides, flare, angle);
      return;
    }
    appendOrganicWood(
      mesh,
      curve,
      startRadius,
      endRadius,
      isRoot ? (lod === 0 ? 26 : lod === 1 ? 16 : 10) : rings,
      isRoot ? (lod === 0 ? 48 : lod === 1 ? 32 : 24) : sides,
      {
        phase: angle,
        twist: wood.woodTwist,
        barkScale: wood.barkScale,
        flare: isRoot ? wood.rootFlare : flare,
        rootExposure: isRoot ? parameters.rootExposure : 0,
        rootCount: isRoot ? wood.rootCount : 0,
      },
    );
  }

  if (!isShrub) {
    if (useFusedWood) {
      implicit.push({ curve: trunk, baseRadius: radius, tipRadius: radius * 0.045, flare: wood.rootFlare });
      appendImplicitRootBranches(
        implicit,
        radius,
        phase,
        parameters.rootExposure,
        wood.rootCount,
        fusion.rootLength,
        lod,
        random,
      );
    } else {
      addWoodTube(
        bark,
        trunk,
        radius,
        radius * 0.045,
        lod === 0 ? 20 : lod === 1 ? 11 : 6,
        lod === 0 ? 14 : lod === 1 ? 9 : 6,
        0.25 + parameters.rootExposure * 0.32,
        phase,
        true,
      );
    }
  }

  if (!useOrganicWood && !isShrub && parameters.rootExposure > 0 && lod !== 2) {
    for (let i = 0; i < 6; i++) {
      const angle = phase + (i * TAU) / 6;
      const rootRandom = random(`root-${i}`);
      const rootLength = radius * (2.1 + 2.9 * parameters.rootExposure) * (0.8 + rootRandom() * 0.4);
      const start: Vector3Tuple = [0, radius * 0.68, 0];
      const end = polarPoint(angle, rootLength, radius * 0.015);
      appendLegacyWoodTube(
        bark,
        [start, polarPoint(angle, radius * 0.65, radius * 0.49), polarPoint(angle, rootLength * 0.65, radius * 0.08), end],
        radius * 0.31,
        radius * 0.025,
        lod === 0 ? 6 : 3,
        lod === 0 ? 9 : 6,
        0.15,
        angle,
      );
    }
  }

  function emitSpray(base: Vector3Tuple, angle: number, sprayRadius: number, id: string, inner = false): void {
    observer?.spray(base, angle, sprayRadius, id, inner);
    if (!hasLeaves && !hasFlowers) return;
    const rng = random(id);
    if (parameters.health === 'dry' && rng() < 0.31) return;
    const cardCount = lod === 0 ? 3 : lod === 1 ? 2 : 1;
    const isHanging = parameters.species === 'willow' && !isShrub;
    const rawLength = sprayRadius * options.leafScale * (0.85 + rng() * 0.32) * (isHanging ? 1.6 : 1);
    const length = isHanging ? Math.min(rawLength, Math.max(0.12, base[1] * 0.84)) : rawLength;

    for (let j = 0; j < cardCount; j++) {
      const cardAngle = angle + (j - (cardCount - 1) / 2) * 1.02 + (rng() - 0.5) * 0.48;
      const tilt = isHanging
        ? inner
          ? -0.32 - rng() * 0.45
          : -0.77 - rng() * 0.48
        : isShrub
          ? 0.03 + rng() * 0.48
          : 0.17 + rng() * 0.65;
      const direction = polarPoint(cardAngle, 1, tilt);
      const tint = Math.min(1, (inner ? 0.66 : 0.79) + rng() * 0.21);
      const roll = (j % 2 === 0 ? 0.36 : -0.56) + rng() * 0.78;
      const tile = Math.floor(rng() * 4);

      if (hasLeaves && rng() < options.leafDensity * leafFraction * (shape === 'open' ? 0.70 : 1)) {
        appendFoliageCard(foliage, base, direction, length * (isHanging ? 0.69 : 1.02), length, roll, tile, canopyCenter, tint);
      }
      if (!observer && hasFlowers && rng() < options.flowerDensity * flowerFraction) {
        const flowerLength = sprayRadius * options.flowerScale * (stage === 'buds' ? 0.57 : 0.86) * (0.82 + rng() * 0.34);
        const flowerDirection = polarPoint(cardAngle, 1, 0.16 + rng() * 0.58);
        appendFoliageCard(
          flowers,
          base,
          flowerDirection,
          flowerLength * 1.14,
          flowerLength,
          roll + 0.24,
          tile,
          canopyCenter,
          Math.min(1, 0.85 + rng() * 0.15),
        );
      }
    }
  }

  for (let i = 0; i < branchCount; i++) {
    const rng = random(`v3-limb-${i}`);
    const fraction = i / (branchCount - 1);
    const t = options.branchStart + (Math.max(options.branchStart + 0.13, profile.end) - options.branchStart) * fraction;
    const angle = phase + i * GOLDEN_ANGLE + (rng() - 0.5) * (useOrganicWood ? 0.65 + wood.branchVariation * 0.9 : 0.65);
    const variability = useOrganicWood ? 1 + wood.branchVariation * 0.29 * Math.sin(i * 2.15 + phase) : 1;
    const lobes = useShapedCrown ? 0.86 + 0.20 * Math.cos(crown.crownLobes * (angle - phase) + fraction * 1.8) : 1;
    const envelope =
      useShapedCrown && !isShrub
        ? parameters.species === 'birch'
          ? 0.94 - 0.30 * fraction
          : shape === 'spreading'
            ? 1.12 - 0.42 * fraction
            : 0.77 + 0.36 * Math.sin(Math.PI * fraction)
        : 1;
    const start = isShrub ? polarPoint(angle, radius * 0.21, radius * 0.11) : sampleCubicBezier(trunk, t);
    const extent =
      height
      * (isShrub ? 0.52 : profile.spread)
      * parameters.crownWidth
      * (isShrub ? 1.07 - (0.43 * i) / (branchCount - 1) + rng() * 0.22 : 1.25 - 0.57 * t)
      * (0.84 + rng() * 0.33)
      * options.branchSpread
      * spreadFactor
      * (1 + options.asymmetry * 0.35 * Math.sin(angle - phase))
      * variability
      * (useOrganicWood && !isShrub ? 0.83 + 0.27 * Math.sin(Math.PI * fraction) : 1)
      * lobes
      * envelope;
    const rise =
      height
      * (isShrub ? 0.24 + (0.52 * i) / (branchCount - 1) : profile.rise)
      * (0.75 + rng() * 0.42)
      * riseFactor
      * (useOrganicWood ? 1 + wood.branchVariation * 0.35 * Math.cos(i * 1.92 + phase) : 1)
      * (useShapedCrown ? crown.crownDepth : 1);
    const drop = isShrub ? 0 : profile.drop * height;
    const end = addVectors(start, polarPoint(angle, extent, rise - drop * 0.25));
    const curl = useOrganicWood ? wood.branchVariation * 0.48 * Math.sin(i * 3.1 + phase) : 0;
    const limb: CubicBezierCurve = [
      start,
      addVectors(start, polarPoint(angle - 0.17 + curl, extent * 0.19, rise * 0.64)),
      addVectors(start, polarPoint(angle + 0.11 - curl, extent * 0.67, rise + drop * 0.12)),
      end,
    ];
    const legacyRadius = radius * (isShrub ? 0.63 : 0.47 - 0.25 * t);
    const branchRadius =
      useOrganicWood && !isShrub ? Math.min(legacyRadius * 1.25, woodRadius(radius, radius * 0.045, t) * 0.62) : legacyRadius;

    if (useFusedWood) {
      implicit.push({ curve: limb, baseRadius: branchRadius, tipRadius: branchRadius * 0.09, flare: 0.28 });
    } else {
      addWoodTube(
        bark,
        limb,
        branchRadius,
        branchRadius * 0.09,
        lod === 0 ? (useOrganicWood ? 15 : 11) : lod === 1 ? 6 : 3,
        lod === 0 ? (useOrganicWood ? 14 : 10) : lod === 1 ? 7 : 5,
        useOrganicWood ? 0.28 : 0.19,
        angle,
      );
    }

    const leafSize = height * (isShrub ? 0.44 : 0.25) * profile.leaf * parameters.crownWidth * (lod === 2 ? 1.2 : 1);
    emitSpray(end, angle, leafSize, `end-${i}`);

    const secondaryCount = lod === 0 ? 4 : lod === 1 ? 3 : 2;
    for (let j = 0; j < secondaryCount; j++) {
      const slot = useOrganicWood && lod === 2 ? j * 2 : j;
      const secondaryRandom = random(`v3-twig-${i}-${slot}`);
      const slotFraction = 0.31 + (0.59 * slot) / (useOrganicWood ? 3 : secondaryCount - 1);
      const twigStart = sampleCubicBezier(limb, slotFraction);
      const twigAngle = angle + (slot % 2 === 0 ? -1 : 1) * (0.54 + secondaryRandom() * 0.78);
      const twigLength = extent * (0.41 + secondaryRandom() * 0.38) * (1 - 0.23 * slotFraction);
      const twigRise = rise * (0.36 + secondaryRandom() * 0.2);
      const twigEnd = addVectors(twigStart, polarPoint(twigAngle, twigLength, twigRise - drop * 0.76));
      const twig: CubicBezierCurve = [
        twigStart,
        addVectors(twigStart, polarPoint(twigAngle, twigLength * 0.27, twigRise * 0.54)),
        addVectors(twigStart, polarPoint(twigAngle + 0.16, twigLength * 0.76, twigRise - drop * 0.32)),
        twigEnd,
      ];
      const twigRadius = useOrganicWood
        ? Math.min(branchRadius * (0.45 - 0.17 * slotFraction), woodRadius(branchRadius, branchRadius * 0.09, slotFraction) * 0.58)
        : branchRadius * (0.45 - 0.17 * slotFraction);
      addWoodTube(
        bark,
        twig,
        twigRadius,
        Math.min(branchRadius * 0.025, twigRadius * 0.3),
        lod === 0 ? (useOrganicWood ? 8 : 6) : lod === 1 ? 3 : 2,
        lod === 0 ? (useOrganicWood ? 9 : 7) : lod === 1 ? 5 : 4,
        useOrganicWood ? 0.12 : 0,
        twigAngle,
      );
      emitSpray(twigEnd, twigAngle, leafSize * (0.83 + secondaryRandom() * 0.30), `spray-${i}-${slot}`);

      if (useShapedCrown && lod !== 2 && random(`v9-fill-${i}-${slot}`)() < crown.crownFill) {
        const extraBase = sampleCubicBezier(twig, 0.62);
        const extraAngle = twigAngle + (slot % 2 ? 0.73 : -0.73);
        const extraLength = twigLength * (0.24 + 0.24 * crown.crownFill);
        const extraEnd = addVectors(extraBase, polarPoint(extraAngle, extraLength, twigRise * 0.48 - drop * 0.21));
        const extraRadius = Math.min(twigRadius * 0.30, woodRadius(twigRadius, branchRadius * 0.025, 0.62) * 0.48);
        addWoodTube(
          bark,
          [extraBase, mixVectors(extraBase, extraEnd, 0.30), mixVectors(extraBase, extraEnd, 0.73), extraEnd],
          extraRadius,
          extraRadius * 0.15,
          3,
          5,
          0,
          extraAngle,
        );
        emitSpray(extraEnd, extraAngle, leafSize * 0.72, `fill-${i}-${slot}`, true);
      }

      if (lod === 0) {
        for (let k = 0; k < 2; k++) {
          const t2 = 0.48 + k * 0.31;
          const subStart = sampleCubicBezier(twig, t2);
          const subAngle = twigAngle + (k === 0 ? -0.91 : 0.91);
          const subLength = twigLength * 0.31;
          const subEnd = addVectors(subStart, polarPoint(subAngle, subLength, twigRise * 0.36 - drop * 0.3));
          const smallRadius = useOrganicWood
            ? Math.min(branchRadius * 0.12, woodRadius(twigRadius, branchRadius * 0.025, t2) * 0.5)
            : branchRadius * 0.12;
          addWoodTube(
            bark,
            [subStart, mixVectors(subStart, subEnd, 0.28), mixVectors(subStart, subEnd, 0.72), subEnd],
            smallRadius,
            Math.min(branchRadius * 0.014, smallRadius * 0.4),
            3,
            5,
            0,
            subAngle,
          );
          emitSpray(subEnd, subAngle, leafSize * 0.78, `small-${i}-${slot}-${k}`, true);
        }
      }
    }
  }

  if (!isShrub) {
    for (let i = 0; i < (useOrganicWood && isIpe ? 3 : 6); i++) {
      emitSpray(sampleCubicBezier(trunk, 0.82 + i * 0.034), phase + i * GOLDEN_ANGLE, height * 0.25 * parameters.crownWidth, `top-${i}`, true);
    }
  }

  if (useFusedWood) {
    const resolvedResolution = lod === 0 ? fusion.woodResolution : Math.max(32, Math.round(fusion.woodResolution * 0.62));
    appendFusedWood(bark, implicit, resolvedResolution, radius * fusion.junctionBlend * 0.42, wood.barkScale);
  }

  const result = [bark, foliage, flowers].filter(mesh => mesh.indices.length > 0);
  const groundOffset = alignMeshesToGround(result, observer ? [bark] : result);
  observer?.ground(groundOffset);
  return result;
}
