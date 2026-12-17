import { sampleCubicBezier, sampleCubicBezierTangent } from '../../core/geometry/curve';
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
  isConiferSpecies,
  isOrchardSpecies,
  isPalmSpecies,
  isSpecialTreeSpecies,
  vegetationDefaults,
  woodDefaultsV7,
} from '../../model/assets/tree';
import type { OrnamentalPreset, TreeRecipe, TreeSpecies } from '../../model/assets/tree';
import { generateGiantBambooTree } from './bamboo-tree';
import { generateBonsaiTree } from './bonsai-tree';
import { appendBranchCollar } from './branch-collar';
import { generateConiferTree } from './conifer-tree';
import { generateDragonTree } from './dragon-tree';
import { appendBanyanAerialRoots, appendMangroveStiltRoots } from './orchard-fruits';
import { generatePalmTree } from './palm-tree';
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
  woodAnchor?(position: readonly [number, number, number], radius: number, id: string): void;
  ground(offset: number): void;
}

const EVERGREEN_BROADLEAF_SPECIES = new Set<TreeSpecies>([
  'tea-tree',
  'date-palm',
  'buriti',
  'carnauba',
  'banyan',
  'eucalyptus',
  'jatoba',
  'olive',
  'mangrove',
  'dragon-tree',
  'giant-bamboo',
  'umbrella-acacia',
  'joshua-tree',
  'banksia',
  'brazil-nut-tree',
  'rubber-tree',
  'cecropia',
  'swamp-hollow',
  'orange',
  'lemon',
  'mango',
  'jabuticaba',
  'durian-tree',
  'lychee-tree',
  'breadfruit-tree',
  'cocoa-tree',
  'cupuacu-tree',
  'acai-tree',
  'pequi-tree',
  'jackfruit-tree',
  'soursop-tree',
  'starfruit-tree',
  'coffee-tree',
]);

interface OrnamentalProfile {
  spread: number;
  rise: number;
  start: number;
  end: number;
  drop: number;
  leaf: number;
  bloomLeafFraction: number;
  trunkBulge?: number;
}

const ornamentalProfiles: Record<OrnamentalPreset, OrnamentalProfile> = {
  'ipe-yellow': { spread: 0.37, rise: 0.16, start: 0.36, end: 0.80, drop: 0.02, leaf: 0.85, bloomLeafFraction: 0.035 },
  'ipe-pink': { spread: 0.37, rise: 0.16, start: 0.36, end: 0.80, drop: 0.02, leaf: 0.85, bloomLeafFraction: 0.035 },
  'ipe-purple': { spread: 0.37, rise: 0.16, start: 0.36, end: 0.80, drop: 0.02, leaf: 0.85, bloomLeafFraction: 0.035 },
  'ipe-white': { spread: 0.37, rise: 0.16, start: 0.36, end: 0.80, drop: 0.02, leaf: 0.85, bloomLeafFraction: 0.035 },
  jacaranda: { spread: 0.42, rise: 0.18, start: 0.40, end: 0.82, drop: 0.025, leaf: 0.78, bloomLeafFraction: 0.34 },
  flamboyant: { spread: 0.48, rise: 0.22, start: 0.48, end: 0.84, drop: 0.01, leaf: 0.82, bloomLeafFraction: 0.40 },
  cherry: { spread: 0.41, rise: 0.18, start: 0.40, end: 0.82, drop: 0.06, leaf: 0.76, bloomLeafFraction: 0.12 },
  quaresmeira: { spread: 0.34, rise: 0.20, start: 0.34, end: 0.84, drop: 0.02, leaf: 0.88, bloomLeafFraction: 0.84 },
  manaca: { spread: 0.32, rise: 0.20, start: 0.36, end: 0.84, drop: 0.02, leaf: 0.84, bloomLeafFraction: 0.74 },
  magnolia: { spread: 0.36, rise: 0.19, start: 0.36, end: 0.82, drop: 0.02, leaf: 0.94, bloomLeafFraction: 0.28 },
  paineira: { spread: 0.42, rise: 0.24, start: 0.56, end: 0.88, drop: 0.01, leaf: 0.82, bloomLeafFraction: 0.32, trunkBulge: 0.86 },
  acacia: { spread: 0.46, rise: 0.18, start: 0.44, end: 0.82, drop: 0.015, leaf: 0.78, bloomLeafFraction: 0.48 },
};

function appendImplicitRootBranches(
  implicit: ImplicitBranch[],
  radius: number,
  phase: number,
  rootExposure: number,
  rootCount: number,
  rootLengthScale: number,
  _lod: number,
  random: (id: string) => () => number,
): void {
  if (rootExposure <= 0) return;
  for (let i = 0; i < rootCount; i++) {
    const rng = random(`v8-root-${i}`);
    const angle = phase + (i * TAU) / rootCount + (rng() - 0.5) * 0.40;
    const length = radius * (0.72 + rootLengthScale * (0.20 + 0.28 * rootExposure)) * (0.85 + rng() * 0.26);
    const rootRadius = radius * (0.44 + 0.10 * rng()) * Math.sqrt(rootExposure);
    const end = polarPoint(angle, length, 0.005);
    const rootCurve: CubicBezierCurve = [
      [0, radius * 0.92, 0],
      polarPoint(angle - 0.10, radius * 0.52, radius * 0.50),
      polarPoint(angle + 0.08, length * 0.72, rootRadius * 0.24),
      end,
    ];
    implicit.push({ curve: rootCurve, baseRadius: rootRadius, tipRadius: rootRadius * 0.14, flare: 0.22 });
  }
}

/** The optional observer is used by V5 only; legacy V4 calls retain their output. */
export function generateVegetationV4(recipe: TreeRecipe, observer?: BotanicalAnchorObserver): VegetationMeshV4[] {
  const parameters = recipe.parameters;
  if (!observer && parameters.form !== 'shrub') {
    if (isConiferSpecies(parameters.species)) {
      return generateConiferTree(recipe).meshes as VegetationMeshV4[];
    }
    if (isPalmSpecies(parameters.species) || parameters.species === 'acai-tree') {
      return generatePalmTree(recipe).meshes.filter(m => m.name !== 'pedicels') as VegetationMeshV4[];
    }
    if (parameters.species === 'bonsai') {
      return generateBonsaiTree(recipe).meshes.filter(m => m.name !== 'pedicels') as VegetationMeshV4[];
    }
    if (parameters.species === 'dragon-tree' || parameters.species === 'joshua-tree') {
      return generateDragonTree(recipe).meshes as VegetationMeshV4[];
    }
    if (parameters.species === 'giant-bamboo') {
      return generateGiantBambooTree(recipe).meshes as VegetationMeshV4[];
    }
  }
  const options = { ...vegetationDefaults, ...parameters };
  const ornamentalProfile = parameters.ornamental ? ornamentalProfiles[parameters.ornamental] : undefined;
  const isIpe = Boolean(ornamentalProfile);
  const useOrganicWood = recipe.generatorVersion >= 7;
  const wood = { ...woodDefaultsV7, ...parameters };
  const useFusedWood = recipe.generatorVersion >= 8 && recipe.lod !== 2;
  const fusion = { ...fusionDefaultsV8, ...parameters };
  const useShapedCrown = recipe.generatorVersion >= 9;
  const crown = { ...crownDefaultsV9, ...parameters };

  const implicit: ImplicitBranch[] = [];
  const profile = ornamentalProfile ?? vegetationSpeciesProfiles[parameters.species];
  const lod = recipe.lod;
  const isShrub = parameters.form === 'shrub';
  const shape = options.crownShape;
  const spreadFactor =
    shape === 'columnar' ? 0.62 : shape === 'spreading' ? 1.34 : shape === 'open' ? 1.12 : shape === 'rounded' ? 1.08 : 1;
  const riseFactor = shape === 'columnar' ? 1.38 : shape === 'spreading' ? 0.72 : shape === 'rounded' ? 0.85 : 1;
  const stage = parameters.bloomStage ?? (isIpe ? 'bloom' : 'foliage');
  const flowerFraction = stage === 'buds' ? 0.48 : stage === 'bloom' ? 1 : stage === 'fading' ? 0.36 : 0;
  const bloomLeafFrac = ornamentalProfile?.bloomLeafFraction ?? 0.035;
  const leafFraction =
    stage === 'bare'
      ? 0
      : isIpe && stage === 'bloom'
        ? bloomLeafFrac
        : isIpe && stage === 'buds'
          ? Math.max(0.08, bloomLeafFrac * 0.85)
          : isIpe && stage === 'fading'
            ? Math.max(0.45, bloomLeafFrac)
            : 1;

  const ageScale = parameters.age === 'young' ? 0.67 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius =
    parameters.trunkRadius * (parameters.age === 'young' ? 0.62 : parameters.age === 'old' ? 1.2 : 1) * (isShrub ? 0.49 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('v3-trunk')() * TAU;
  const lean =
    parameters.curvature
    * height
    * (parameters.species === 'baobab'
      ? 0.08
      : parameters.species === 'olive'
        ? 0.28
        : parameters.species === 'aspen'
          ? 0.12
          : 0.18);
  const trunkBulge =
    parameters.species === 'baobab'
      ? 0.68
      : parameters.species === 'olive'
        ? 0.24
        : ornamentalProfile?.trunkBulge;
  const leaderHeight = useOrganicWood
    ? height
      * (parameters.species === 'baobab'
        ? 0.80
        : parameters.species === 'olive'
          ? 0.78
          : isIpe
            ? 0.83
            : parameters.species === 'oak'
              ? 0.90
              : 1)
    : height;
  const trunk: CubicBezierCurve = [
    [0, 0, 0],
    polarPoint(phase + 0.8, lean * 0.30, leaderHeight * 0.29),
    polarPoint(phase - 0.7, lean * 0.76, leaderHeight * 0.72),
    polarPoint(phase, lean, leaderHeight),
  ];

  const bark = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>('foliage');
  const flowers = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>('flowers');

  const isEvergreenBroadleaf = !isIpe && EVERGREEN_BROADLEAF_SPECIES.has(parameters.species);
  const isSkeletalSpecies = parameters.species === 'dead-snag' || parameters.species === 'charred-ashwood';
  const hasLeaves =
    !isSkeletalSpecies
    && (parameters.season !== 'winter' || isEvergreenBroadleaf || (isIpe && stage === 'foliage'))
    && parameters.health !== 'dead'
    && leafFraction > 0;
  const hasFlowers = !isSkeletalSpecies && parameters.health !== 'dead' && flowerFraction > 0;
  const branchCount = isShrub
    ? 8 + Math.round(parameters.density * 4)
    : parameters.species === 'baobab'
      ? 6 + Math.round(parameters.density * 4)
      : 8 + Math.round(parameters.density * 6);
  const canopyCenter: Vector3Tuple = [0, height * (isShrub ? 0.52 : parameters.species === 'baobab' ? 0.82 : 0.72), 0];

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
        ...(isRoot && trunkBulge ? { bulge: trunkBulge } : {}),
      },
    );
  }

  if (!isShrub) {
    if (useFusedWood) {
      implicit.push({
        curve: trunk,
        baseRadius: radius,
        tipRadius: parameters.species === 'baobab' ? radius * 0.34 : parameters.species === 'olive' ? radius * 0.16 : radius * 0.045,
        flare:
          wood.rootFlare
          * (parameters.species === 'jatoba'
            ? 1.45
            : parameters.species === 'banyan' || parameters.species === 'olive'
              ? 1.35
              : parameters.species === 'mangrove'
                ? 0.65
                : 1),
        ...(trunkBulge ? { bulge: trunkBulge } : {}),
      });
      appendImplicitRootBranches(
        implicit,
        radius,
        phase,
        parameters.rootExposure * (parameters.species === 'jatoba' ? 1.25 : 1),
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
        parameters.species === 'baobab' ? radius * 0.34 : radius * 0.045,
        lod === 0 ? 20 : lod === 1 ? 11 : 6,
        lod === 0 ? 14 : lod === 1 ? 9 : 6,
        0.25 + parameters.rootExposure * 0.32,
        phase,
        true,
      );
    }

    if (observer?.woodAnchor) {
      const trunkSamples = lod === 0 ? 12 : lod === 1 ? 8 : 5;
      for (let s = 0; s < trunkSamples; s++) {
        const st = 0.14 + (0.64 * s) / Math.max(1, trunkSamples - 1);
        const pos = sampleCubicBezier(trunk, st);
        const r = woodRadius(radius, radius * 0.045, st);
        observer.woodAnchor(pos, r, `trunk-${s}`);
      }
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
    const cardCount = lod === 0 ? 4 : lod === 1 ? 2 : 1;
    const isHanging = parameters.species === 'willow' && !isShrub;
    const isEucalyptus = parameters.species === 'eucalyptus' && !isShrub;
    // Naturally proportioned botanical shoots instead of giant flat billboard fans
    const shootScale = isHanging ? 1.48 : isEucalyptus ? 1.10 : isShrub ? 0.92 : 0.78;
    const rawLength = sprayRadius * options.leafScale * (0.84 + rng() * 0.30) * shootScale;
    const length = isHanging ? Math.min(rawLength, Math.max(0.12, base[1] * 0.84)) : rawLength;

    for (let j = 0; j < cardCount; j++) {
      // Fan shoots cleanly around the twig axis with layered horizontal/elevated angles
      const fanStep = cardCount > 1 ? (j / (cardCount - 1) - 0.5) * 2.15 : 0;
      const cardAngle = angle + fanStep + (rng() - 0.5) * 0.42;
      const tilt = isHanging
        ? inner
          ? -0.32 - rng() * 0.42
          : -0.78 - rng() * 0.44
        : isEucalyptus
          ? -0.22 - rng() * 0.36
          : isShrub
            ? 0.06 + rng() * 0.42
            : j === 0
              ? 0.38 + rng() * 0.36
              : -0.06 + rng() * 0.42;
      const direction = polarPoint(cardAngle, 1, tilt);
      const tint = Math.min(1, (inner ? 0.68 : 0.82) + rng() * 0.18);
      // Keep roll gently bounded so leaves face sunlight & never slice edge-on like thin vertical blades
      const roll = (j % 2 === 0 ? 0.18 : -0.18) + (rng() - 0.5) * 0.46;
      const tile = Math.floor(rng() * 4);
      // Slight radial stagger around the twig node creates lush 3D cluster volume instead of pinch-point X intersections
      const jitterR = length * (inner ? 0.08 : 0.12);
      const cardBase: Vector3Tuple = [
        base[0] + Math.cos(cardAngle) * jitterR,
        base[1] + (j === 0 ? length * 0.06 : -length * 0.03),
        base[2] + Math.sin(cardAngle) * jitterR,
      ];

      if (hasLeaves && rng() < options.leafDensity * leafFraction * (shape === 'open' ? 0.72 : 1)) {
        const cardWidth = length * (isHanging ? 0.70 : isEucalyptus ? 0.76 : 0.96);
        appendFoliageCard(
          foliage,
          cardBase,
          direction,
          cardWidth,
          length,
          roll,
          tile,
          canopyCenter,
          tint,
        );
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

  const primaryLimbs: CubicBezierCurve[] = [];

  const effectiveBranchStart =
    parameters.branchStart !== undefined
      ? options.branchStart
      : !isIpe && (isSpecialTreeSpecies(parameters.species) || isOrchardSpecies(parameters.species))
        ? profile.start
        : options.branchStart;

  for (let i = 0; i < branchCount; i++) {
    const rng = random(`v3-limb-${i}`);
    const fraction = i / (branchCount - 1);
    const t = effectiveBranchStart + (Math.max(effectiveBranchStart + 0.13, profile.end) - effectiveBranchStart) * fraction;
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

    primaryLimbs.push(limb);
    if (observer?.woodAnchor && !isShrub) {
      for (const lt of [0.22, 0.46]) {
        observer.woodAnchor(
          sampleCubicBezier(limb, lt),
          Math.max(0.02, woodRadius(branchRadius, branchRadius * 0.09, lt)),
          `limb-${i}-${lt}`,
        );
      }
    }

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
      if (useOrganicWood && !isShrub && lod < 2) {
        const trunkTipR = parameters.species === 'baobab' ? radius * 0.34 : radius * 0.045;
        appendBranchCollar(
          bark,
          limb,
          branchRadius,
          woodRadius(radius, trunkTipR, t),
          sampleCubicBezierTangent(trunk, t),
          {
            rings: lod === 0 ? 4 : 3,
            sides: lod === 0 ? 10 : 7,
            flareRatio: 0.34,
            collarSpan: 0.18,
            barkScale: wood.barkScale,
          },
        );
      }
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
      if (useOrganicWood && !isShrub && lod === 0) {
        appendBranchCollar(
          bark,
          twig,
          twigRadius,
          woodRadius(branchRadius, branchRadius * 0.09, slotFraction),
          sampleCubicBezierTangent(limb, slotFraction),
          {
            rings: 3,
            sides: 8,
            flareRatio: 0.28,
            collarSpan: 0.16,
            barkScale: wood.barkScale,
          },
        );
      }
      emitSpray(twigEnd, twigAngle, leafSize * (0.86 + secondaryRandom() * 0.28), `spray-${i}-${slot}`);
      if (lod === 0 && !isShrub) {
        // Mid-twig leaf spray fills the crown seamlessly along the woody frame
        emitSpray(
          sampleCubicBezier(twig, 0.58),
          twigAngle + (slot % 2 === 0 ? 0.58 : -0.58),
          leafSize * 0.74,
          `mid-${i}-${slot}`,
          true,
        );
      }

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

  if (parameters.species === 'banyan' && !isShrub) {
    appendBanyanAerialRoots(bark, primaryLimbs, radius, lod, random);
  }
  if (parameters.species === 'mangrove' && !isShrub) {
    appendMangroveStiltRoots(bark, trunk, height, radius, lod, random);
  }

  const result = [bark, foliage, flowers].filter(mesh => mesh.indices.length > 0);
  const groundOffset = alignMeshesToGround(result, observer ? [bark] : result);
  observer?.ground(groundOffset);
  return result;
}
