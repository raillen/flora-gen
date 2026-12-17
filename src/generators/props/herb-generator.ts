import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
  appendPalmateBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
import { alignMeshesToGround, createPlantMeshBuffers } from '../../core/geometry/mesh';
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
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { HerbVariant, NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { buildMedicinalAlchemicalHerb } from './alchemical-world-flower-generator';
import { buildMedicinalHerbProp } from './herb-medicinals';

export interface HerbBuildContext {
  recipe: NaturePropRecipe;
  rand: () => number;
  lod: 0 | 1 | 2;
  /** Woody bark lower stems (rosemary, lavender). */
  surface: PlantMeshBuffers<PropMeshSlot>;
  /** Botanical herb leaves and green calyx bracts. */
  foliage: PlantMeshBuffers<PropMeshSlot>;
  /** Flowers, floral verticillasters, bracts, and umbels. */
  petals: PlantMeshBuffers<PropMeshSlot>;
  /** Herbaceous square stems, petioles, stolons, and flower stalks. */
  soil: PlantMeshBuffers<PropMeshSlot>;
  primaryColor: Vector3Tuple;
  secondaryColor: Vector3Tuple;
  accentColor: Vector3Tuple;
}

// Calibrated linear-space botanical accent tints (sRGB -> linear so greens never wash out pastel)
const LINEAR_EMERALD_TIP = srgbHexToLinear('#469c32');
const LINEAR_YOUNG_SHOOT = srgbHexToLinear('#5fb03a');
const LINEAR_VEIN_LIME = srgbHexToLinear('#72a842');
const LINEAR_DEEP_FOREST = srgbHexToLinear('#1f4f22');
const LINEAR_PURPLE_TIP = srgbHexToLinear('#7a2c68');
const LINEAR_SILVER_SAGE = srgbHexToLinear('#9ab0a0');
const LINEAR_SILVER_VEIN = srgbHexToLinear('#b6c8ba');
const LINEAR_CREAM_STALK = srgbHexToLinear('#8aa860');
const LINEAR_GOLD_STAMEN = srgbHexToLinear('#d6a82c');
const LINEAR_SKY_BLUE = srgbHexToLinear('#8fb0f2');
const LINEAR_ROYAL_VIOLET = srgbHexToLinear('#5630a8');
const LINEAR_LAVENDER_TIP = srgbHexToLinear('#a884f0');
const LINEAR_FRENCH_MAGENTA = srgbHexToLinear('#c442b8');

/** Gently darkens or brightens a linear RGB color without mutating the source tuple. */
function tintColor(color: ReadonlyVector3Tuple, factor: number): Vector3Tuple {
  return [
    clamp(color[0] * factor, 0, 1.25),
    clamp(color[1] * factor, 0, 1.25),
    clamp(color[2] * factor, 0, 1.25),
  ];
}

/** Appends a whorled tier of sculpted 3D bilabiate/tubular florets around a floral spike axis. */
function appendFloralVerticillaster(
  ctx: HerbBuildContext,
  center: ReadonlyVector3Tuple,
  axis: ReadonlyVector3Tuple,
  ringRadius: number,
  floretCount: number,
  floretLength: number,
  calyxColor: ReadonlyVector3Tuple,
  petalBaseColor: ReadonlyVector3Tuple,
  petalTipColor: ReadonlyVector3Tuple,
  windWeight: number,
  phase: number,
  budOnly = false,
): void {
  const up = normalizeVector(axis);
  const { right, up: bitangent } = createOrthonormalBasis(up);
  const budRings = ctx.lod === 0 ? 4 : 3;
  const budSides = ctx.lod === 0 ? 5 : 4;

  for (let i = 0; i < floretCount; i++) {
    const angle = phase + (i / floretCount) * TAU;
    const radial = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(bitangent, Math.sin(angle)));
    const outward = normalizeVector(addVectors(scaleVector(radial, 0.84), scaleVector(up, 0.48)));
    const calyxOrigin = addVectors(center, scaleVector(radial, ringRadius * 0.45));

    // Tiny calyx cup anchoring each floret cleanly onto the floral spike
    appendSeamlessLatheSolid(ctx.foliage, {
      center: calyxOrigin,
      axis: outward,
      height: floretLength * 0.68,
      rings: 3,
      sides: budSides,
      radiusFn: t => floretLength * 0.27 * Math.sin(Math.PI * Math.pow(t, 0.72)),
      colorFn: t => mixVectors(tintColor(calyxColor, 0.74), calyxColor, t),
      wind: windWeight,
    });

    const floretCenter = addVectors(calyxOrigin, scaleVector(outward, floretLength * 0.46));
    if (budOnly) {
      appendSeamlessLatheSolid(ctx.petals, {
        center: floretCenter,
        axis: outward,
        height: floretLength * 1.02,
        rings: budRings,
        sides: budSides,
        radiusFn: t => floretLength * 0.40 * Math.pow(Math.sin(t * Math.PI), 0.70),
        colorFn: t => mixVectors(petalBaseColor, petalTipColor, Math.pow(t, 0.78)),
        wind: windWeight,
      });
    } else {
      appendSeamlessLatheSolid(ctx.petals, {
        center: floretCenter,
        axis: outward,
        height: floretLength * 0.90,
        rings: budRings,
        sides: budSides,
        radiusFn: t => floretLength * (0.24 + 0.18 * Math.sin(t * Math.PI)) * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92),
        colorFn: t => mixVectors(petalBaseColor, petalTipColor, t),
        wind: windWeight,
      });

      if (ctx.lod <= 1) {
        const lipOrigin = addVectors(calyxOrigin, scaleVector(outward, floretLength * 0.64));
        const lowerLipDir = normalizeVector(addVectors(scaleVector(outward, 0.86), scaleVector(up, -0.36)));
        const upperHoodDir = normalizeVector(addVectors(scaleVector(outward, 0.76), scaleVector(up, 0.58)));
        const petalRows = ctx.lod === 0 ? 3 : 2;
        const petalCols = 2;

        appendHighResBotanicalLeaf(ctx.petals, {
          origin: lipOrigin,
          direction: lowerLipDir,
          length: floretLength * 0.96,
          width: floretLength * 0.76,
          shape: 'ovate',
          rows: petalRows,
          cols: petalCols,
          arch: 0.14,
          droop: 0.24,
          cup: 0.18,
          vFold: 0.04,
          colorBase: petalBaseColor,
          colorTip: petalTipColor,
          midribColor: petalTipColor,
          windBase: windWeight * 0.9,
          windTip: windWeight,
        });

        appendHighResBotanicalLeaf(ctx.petals, {
          origin: lipOrigin,
          direction: upperHoodDir,
          length: floretLength * 0.68,
          width: floretLength * 0.50,
          shape: 'ovate',
          rows: 2,
          cols: 2,
          arch: 0.22,
          droop: 0.06,
          cup: -0.14,
          vFold: 0.03,
          colorBase: petalBaseColor,
          colorTip: tintColor(petalTipColor, 1.06),
          midribColor: petalTipColor,
          windBase: windWeight * 0.9,
          windTip: windWeight,
        });
      }
    }
  }
}

/**
 * 1. Basil (Ocimum basilicum)
 * Lush, dome-shaped culinary bush with slender branching square stems, strict opposite
 * decussate (90°-alternating) pairs of large, wide, glossy deeply-cupped/spooned leaves,
 * lateral leaf-bearing side twigs that fill the canopy, and terminal verticillate blossom spikes.
 * Subtypes: 'sweet-genovese', 'purple-basil', 'thai-basil'.
 */
function buildBasil(ctx: HerbBuildContext): void {
  const { recipe, rand, lod, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'sweet-genovese';
  const isPurple = subType === 'purple-basil';
  const isThai = subType === 'thai-basil';

  const spreadX = recipe.parameters.width * 0.52;
  const spreadZ = recipe.parameters.depth * 0.52;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const cupIntensity = lerp(0.65, 1.20, recipe.parameters.formFactor);
  const bloomIntensity = recipe.parameters.accentFactor;

  const baseStemCount = clamp(Math.round(recipe.parameters.detailCount), 6, 18);
  const stemCount = lod === 0 ? baseStemCount : lod === 1 ? Math.max(5, Math.round(baseStemCount * 0.72)) : Math.max(4, Math.round(baseStemCount * 0.48));
  const leafRows = lod === 0 ? 7 : lod === 1 ? 5 : 4;
  const leafCols = lod === 0 ? 5 : lod === 1 ? 3 : 2;
  const stemSides = lod === 0 ? 5 : 4;

  // Deep saturated botanical greens (true linear space)
  const leafBaseColor = tintColor(primaryColor, isPurple ? 0.80 : 0.78);
  const leafTipColor = isPurple
    ? mixVectors(primaryColor, LINEAR_PURPLE_TIP, 0.34)
    : mixVectors(primaryColor, LINEAR_EMERALD_TIP, 0.28);
  const youngLeafColor = isPurple
    ? mixVectors(primaryColor, accentColor, 0.22)
    : mixVectors(primaryColor, LINEAR_YOUNG_SHOOT, 0.42);
  const midribTint = isPurple
    ? mixVectors(secondaryColor, accentColor, 0.24)
    : mixVectors(primaryColor, LINEAR_VEIN_LIME, 0.35);

  const stemBaseColor = isThai
    ? mixVectors(secondaryColor, LINEAR_PURPLE_TIP, 0.42)
    : tintColor(secondaryColor, 0.74);
  const stemTipColor = isThai
    ? mixVectors(secondaryColor, accentColor, 0.24)
    : mixVectors(secondaryColor, primaryColor, 0.45);

  // Subtle short woody root collar cleanly grounded at y = 0
  appendSeamlessLatheSolid(soil, {
    center: [0, 0.014, 0],
    axis: [0, 1, 0],
    height: 0.028,
    rings: 4,
    sides: 8,
    radiusFn: t => lerp(0.018, 0.011, t),
    colorFn: t => mixVectors(tintColor(stemBaseColor, 0.70), stemBaseColor, t),
    wind: 0,
  });

  const leafBaseSize = clamp(Math.min(spreadX, totalHeight) * (isThai ? 0.42 : 0.50), 0.062, 0.145);

  for (let s = 0; s < stemCount; s++) {
    const ringFrac = s === 0 ? 0 : (s - 1) / Math.max(1, stemCount - 1);
    const isCenterStem = s < Math.max(3, Math.round(stemCount * 0.32));
    const azimuth = s * GOLDEN_ANGLE + (rand() - 0.5) * 0.38 * irreg;
    const baseRadius = isCenterStem ? (0.006 + rand() * 0.014) : lerp(0.014, 0.036, ringFrac);
    const leanFactor = isCenterStem ? (0.16 + rand() * 0.22) : lerp(0.50, 0.96, ringFrac);
    const stemHeight = totalHeight * (isCenterStem ? lerp(0.76, 0.94, rand()) : lerp(0.46, 0.78, 1 - ringFrac * 0.36 + (rand() - 0.5) * 0.14));

    const bx = Math.cos(azimuth) * baseRadius;
    const bz = Math.sin(azimuth) * baseRadius;
    const tipX = Math.cos(azimuth) * spreadX * leanFactor * (0.86 + rand() * 0.28);
    const tipZ = Math.sin(azimuth) * spreadZ * leanFactor * (0.86 + rand() * 0.28);

    const p0: Vector3Tuple = [bx, 0.004, bz];
    const p1: Vector3Tuple = [lerp(bx, tipX, 0.28), stemHeight * 0.36, lerp(bz, tipZ, 0.28)];
    const p2: Vector3Tuple = [lerp(bx, tipX, 0.72), stemHeight * 0.74, lerp(bz, tipZ, 0.72)];
    const p3: Vector3Tuple = [tipX, stemHeight, tipZ];
    const curve: BezierPoints = { p0, p1, p2, p3 };

    // Slender organic herbaceous stems (never thick bamboo poles!)
    const stemRadius = clamp(totalHeight * 0.0095 * (isCenterStem ? 1.12 : 0.86), 0.0028, 0.0068);
    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 7 : 5,
      sides: stemSides,
      radiusStart: stemRadius,
      radiusEnd: stemRadius * 0.42,
      colorStart: stemBaseColor,
      colorEnd: stemTipColor,
      radiusProfile: (_t, angle) => 1 + 0.08 * Math.cos(angle * 4),
      windStart: 0.02,
      windEnd: 0.56,
    });

    // Strict opposite decussate leaf pairs (90-degree alternating tiers) creating a dense lush dome
    const nodeCount = isCenterStem ? (lod === 2 ? 4 : 6) : (lod === 2 ? 3 : 5);
    const basePairAngle = azimuth + rand() * Math.PI * 0.5;

    for (let n = 0; n < nodeCount; n++) {
      const nodeT = lerp(0.14, 0.90, n / Math.max(1, nodeCount - 1));
      const sample = sampleBezierPoint(curve, nodeT);
      const tangent = normalizeVector(sample.tangent);
      const { right: stemRight, up: stemBitangent } = createOrthonormalBasis(tangent);

      const nodeAngle = basePairAngle + n * (Math.PI * 0.5) + (rand() - 0.5) * 0.18 * irreg;
      const nodeSizeScale = lerp(1.12, 0.58, Math.pow(nodeT, 1.2)) * (0.90 + rand() * 0.20);
      const pairLeafLen = leafBaseSize * nodeSizeScale;
      const pairLeafWidth = pairLeafLen * (isThai ? 0.50 : 0.84);
      const windWeight = lerp(0.14, 0.78, nodeT);

      for (const side of [-1, 1] as const) {
        const pairAxis = addVectors(
          scaleVector(stemRight, Math.cos(nodeAngle) * side),
          scaleVector(stemBitangent, Math.sin(nodeAngle) * side),
        );
        const pitchUp = lerp(0.10, 0.44, nodeT) + (rand() - 0.5) * 0.14;
        const leafDir = normalizeVector(addVectors(scaleVector(pairAxis, 0.94), [0, pitchUp, 0]));

        const petioleLen = pairLeafLen * 0.22;
        const petioleEnd = addVectors(sample.position, scaleVector(leafDir, petioleLen));
        appendClosedPole(soil, {
          start: sample.position,
          end: petioleEnd,
          radiusStart: stemRadius * 0.42,
          radiusEnd: stemRadius * 0.26,
          sides: 4,
          segments: 1,
          colorStart: stemTipColor,
          colorEnd: midribTint,
          capStart: false,
          capEnd: false,
          windStart: windWeight * 0.7,
          windEnd: windWeight * 0.85,
        });

        // Signature Genovese basil deeply convex/spooned bullate cupping
        const leafCup = isThai
          ? 0.08 * cupIntensity
          : nodeT > 0.76
            ? 0.18 * cupIntensity
            : -0.26 * cupIntensity;
        const leafDroop = isThai ? 0.14 : lerp(0.28, 0.10, nodeT);
        const leafArch = isThai ? 0.12 : lerp(0.28, 0.16, nodeT);
        const cBase = nodeT > 0.76 ? mixVectors(leafBaseColor, youngLeafColor, 0.55) : leafBaseColor;
        const cTip = nodeT > 0.76 ? youngLeafColor : leafTipColor;

        appendHighResBotanicalLeaf(foliage, {
          origin: petioleEnd,
          direction: leafDir,
          length: pairLeafLen,
          width: pairLeafWidth,
          shape: isThai ? 'lanceolate' : 'ovate',
          rows: leafRows,
          cols: leafCols,
          arch: leafArch,
          droop: leafDroop,
          cup: leafCup,
          vFold: isThai ? 0.10 : 0.07,
          twist: (rand() - 0.5) * 0.20 * irreg,
          roll: side * 0.08 + (rand() - 0.5) * 0.12,
          colorBase: cBase,
          colorTip: cTip,
          midribColor: midribTint,
          windBase: windWeight * 0.82,
          windTip: Math.min(1, windWeight + 0.18),
          splitSeed: s * 3.1 + n * 1.7 + side,
        });
      }

      // Lateral axillary leafy shoots emerging from mid-nodes to give dense bushy dome volume
      if (lod <= 1 && n >= 1 && n <= nodeCount - 2 && (n + s) % 2 === 0) {
        const axAngle = nodeAngle + Math.PI * 0.5;
        const axLateral = addVectors(scaleVector(stemRight, Math.cos(axAngle)), scaleVector(stemBitangent, Math.sin(axAngle)));
        const axDir = normalizeVector(addVectors(scaleVector(axLateral, 0.82), [0, 0.56, 0]));
        const twigEnd = addVectors(sample.position, scaleVector(axDir, pairLeafLen * 0.42));

        appendClosedPole(soil, {
          start: sample.position,
          end: twigEnd,
          radiusStart: stemRadius * 0.45,
          radiusEnd: stemRadius * 0.24,
          sides: 4,
          segments: 1,
          colorStart: stemTipColor,
          colorEnd: stemTipColor,
          capStart: false,
          capEnd: false,
          windStart: windWeight * 0.78,
          windEnd: windWeight * 0.92,
        });

        for (const subSide of [-1, 1] as const) {
          const subDir = normalizeVector(addVectors(scaleVector(axDir, 0.72), scaleVector(stemRight, subSide * 0.62)));
          appendHighResBotanicalLeaf(foliage, {
            origin: twigEnd,
            direction: subDir,
            length: pairLeafLen * 0.62,
            width: pairLeafWidth * 0.62,
            shape: isThai ? 'lanceolate' : 'ovate',
            rows: Math.max(3, leafRows - 2),
            cols: Math.max(2, leafCols - 2),
            arch: 0.20,
            droop: 0.14,
            cup: isThai ? 0.08 : -0.18 * cupIntensity,
            vFold: 0.07,
            colorBase: mixVectors(leafBaseColor, youngLeafColor, 0.45),
            colorTip: youngLeafColor,
            midribColor: midribTint,
            windBase: windWeight * 0.85,
            windTip: Math.min(1, windWeight + 0.14),
          });
        }
      }
    }

    // Terminal verticillate floral spike OR lush bright apical leaf crown
    const hasFlowerSpike = bloomIntensity > 0.16 && isCenterStem && rand() < (0.35 + bloomIntensity * 0.58);
    const tipSample = sampleBezierPoint(curve, 1);
    const tipDir = normalizeVector(addVectors(tipSample.tangent, [0, 0.65, 0]));

    if (hasFlowerSpike) {
      const spikeLen = totalHeight * lerp(0.12, 0.22, bloomIntensity) * (isThai ? 0.78 : 1.0);
      const spikeEnd = addVectors(tipSample.position, scaleVector(tipDir, spikeLen));
      appendClosedPole(soil, {
        start: tipSample.position,
        end: spikeEnd,
        radiusStart: stemRadius * 0.48,
        radiusEnd: stemRadius * 0.22,
        sides: 4,
        segments: 3,
        colorStart: stemTipColor,
        colorEnd: isThai ? mixVectors(stemTipColor, accentColor, 0.55) : stemTipColor,
        windStart: 0.56,
        windEnd: 0.84,
      });

      const whorls = lod === 0 ? 5 : lod === 1 ? 3 : 2;
      const calyxTone = isThai ? mixVectors(secondaryColor, accentColor, 0.44) : youngLeafColor;
      const petalBase = isPurple || isThai
        ? tintColor(accentColor, 0.88)
        : mixVectors(accentColor, LINEAR_GOLD_STAMEN, 0.14);
      for (let w = 0; w < whorls; w++) {
        const wt = (w + 0.30) / (whorls + 0.15);
        const wPos = mixVectors(tipSample.position, spikeEnd, wt);
        const tierScale = lerp(1.06, 0.56, wt);
        appendFloralVerticillaster(
          ctx,
          wPos,
          tipDir,
          stemRadius * 1.65 * tierScale,
          lod === 2 ? 4 : 5,
          clamp(totalHeight * 0.036, 0.012, 0.024) * tierScale * (isThai ? 1.15 : 1.0),
          calyxTone,
          petalBase,
          tintColor(accentColor, 1.04),
          lerp(0.60, 0.86, wt),
          w * 0.65 + s,
          w === whorls - 1,
        );
      }
    } else {
      // Lush apical crown of 4 baby opposite leaves closing the top of the basil shoot
      const budAngle = basePairAngle + nodeCount * Math.PI * 0.5;
      const { right: tr, up: tb } = createOrthonormalBasis(tipDir);
      for (let k = 0; k < 4; k++) {
        const ang = budAngle + (k / 4) * TAU;
        const radial = addVectors(scaleVector(tr, Math.cos(ang)), scaleVector(tb, Math.sin(ang)));
        const budDir = normalizeVector(addVectors(scaleVector(tipDir, k < 2 ? 0.82 : 0.55), scaleVector(radial, k < 2 ? 0.48 : 0.78)));
        const scale = k < 2 ? 0.44 : 0.60;
        appendHighResBotanicalLeaf(foliage, {
          origin: tipSample.position,
          direction: budDir,
          length: leafBaseSize * scale,
          width: leafBaseSize * scale * (isThai ? 0.52 : 0.82),
          shape: isThai ? 'lanceolate' : 'ovate',
          rows: 4,
          cols: 3,
          arch: 0.16,
          droop: 0.06,
          cup: 0.18,
          vFold: 0.08,
          colorBase: youngLeafColor,
          colorTip: tintColor(youngLeafColor, 1.08),
          midribColor: midribTint,
          windBase: 0.56,
          windTip: 0.80,
        });
      }
    }
  }
}

/**
 * 2. Rosemary (Salvia rosmarinus)
 * Mediterranean woody subshrub with gnarled barked lower branches (`surface` slot),
 * dense spreading shoots + lateral side-twigs (`soil` slot) packed with deep olive-green
 * linear aromatic needles (with silvery undersides), and vibrant sky-blue bilabiate blossoms.
 * Subtypes: 'upright-tuscan', 'prostrate-trailing', 'flowering-blue'.
 */
function buildRosemary(ctx: HerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'upright-tuscan';
  const isTrailing = subType === 'prostrate-trailing';
  const isFlowering = subType === 'flowering-blue';

  const spreadX = recipe.parameters.width * (isTrailing ? 0.66 : 0.52);
  const spreadZ = recipe.parameters.depth * (isTrailing ? 0.66 : 0.52);
  const totalHeight = recipe.parameters.height * (isTrailing ? 0.66 : 1.0);
  const irreg = recipe.parameters.irregularity;
  const spreadFactor = recipe.parameters.formFactor;
  const bloomRate = isFlowering ? Math.max(0.84, recipe.parameters.accentFactor) : recipe.parameters.accentFactor * 0.75;

  const barkDark = tintColor(secondaryColor, 0.72);
  const barkLight = tintColor(secondaryColor, 1.04);
  const youngStemColor = mixVectors(secondaryColor, primaryColor, 0.52);
  const needleBaseColor = tintColor(primaryColor, 0.78);
  const needleTipColor = mixVectors(primaryColor, LINEAR_DEEP_FOREST, 0.28);
  const silverUnderside = mixVectors(primaryColor, LINEAR_SILVER_SAGE, 0.52);
  const flowerBase = mixVectors(accentColor, LINEAR_SKY_BLUE, 0.32);
  const flowerTip = tintColor(mixVectors(accentColor, LINEAR_SKY_BLUE, 0.55), 1.08);

  const woodyBranchCount = lod === 0 ? 7 : lod === 1 ? 6 : 4;
  const totalShoots = clamp(Math.round(recipe.parameters.detailCount * 1.25), 10, 28);
  const shootCount = lod === 0 ? totalShoots : lod === 1 ? Math.max(8, Math.round(totalShoots * 0.68)) : Math.max(5, Math.round(totalShoots * 0.45));

  // Central gnarled woody rootstock resting cleanly at y = 0
  const crownHeight = totalHeight * 0.16;
  appendClosedPole(surface, {
    start: [0, 0, 0],
    end: [0, crownHeight, 0],
    radiusStart: clamp(totalHeight * 0.034, 0.012, 0.026),
    radiusEnd: clamp(totalHeight * 0.022, 0.008, 0.018),
    sides: lod === 0 ? 8 : 6,
    segments: 4,
    colorStart: barkDark,
    colorEnd: barkLight,
    barkFlutes: 5,
    barkAmplitude: 0.11,
    windStart: 0,
    windEnd: 0.04,
  });

  const branchTips: { pos: Vector3Tuple; azimuth: number }[] = [];

  for (let b = 0; b < woodyBranchCount; b++) {
    const az = (b / woodyBranchCount) * TAU + (rand() - 0.5) * 0.42 * irreg;
    const branchLen = totalHeight * lerp(0.18, 0.30, rand());
    const outDist = spreadX * lerp(0.28, isTrailing ? 0.58 : 0.44, 0.45 + 0.55 * spreadFactor);
    const bx = Math.cos(az) * outDist;
    const bz = Math.sin(az) * outDist * (spreadZ / Math.max(0.01, spreadX));
    const by = crownHeight * 0.62 + branchLen * (isTrailing ? 0.35 : 0.72);

    const curve: BezierPoints = {
      p0: [Math.cos(az) * 0.008, crownHeight * 0.42, Math.sin(az) * 0.008],
      p1: [bx * 0.38, crownHeight * 0.85, bz * 0.38],
      p2: [bx * 0.78, by * 0.96, bz * 0.78],
      p3: [bx, by, bz],
    };

    const rStart = clamp(totalHeight * 0.017, 0.0055, 0.013);
    appendCappedBezierTube(surface, {
      curve,
      segments: lod === 0 ? 5 : 4,
      sides: lod === 0 ? 6 : 5,
      radiusStart: rStart,
      radiusEnd: rStart * 0.46,
      colorStart: barkDark,
      colorEnd: barkLight,
      radiusProfile: (t, angle) => 1 + 0.09 * Math.sin(angle * 4 + t * 5),
      windStart: 0.02,
      windEnd: 0.14,
    });

    branchTips.push({ pos: sampleBezierPoint(curve, 1).position, azimuth: az });
  }

  const needleLength = clamp(totalHeight * 0.076, 0.026, 0.056);
  const needleWidth = needleLength * 0.19;
  const needleRows = lod === 0 ? 4 : 3;
  const needleCols = lod === 0 ? 3 : 2;

  const populateShootWithNeedles = (
    shootCurve: BezierPoints,
    shootR: number,
    tiers: number,
    perTier: number,
    seedOffset: number,
    allowFlowers: boolean,
  ): void => {
    for (let tIdx = 0; tIdx < tiers; tIdx++) {
      const t = lerp(0.06, 0.98, tIdx / Math.max(1, tiers - 1));
      const sample = sampleBezierPoint(shootCurve, t);
      const tangent = normalizeVector(sample.tangent);
      const { right: sr, up: sb } = createOrthonormalBasis(tangent);
      const tierRot = tIdx * 0.86 + seedOffset;
      const tierLen = needleLength * lerp(1.08, 0.56, Math.pow(t, 1.4)) * (0.88 + rand() * 0.24);
      const windW = lerp(0.14, 0.84, t);

      for (let k = 0; k < perTier; k++) {
        const ang = tierRot + (k / perTier) * TAU;
        const radial = addVectors(scaleVector(sr, Math.cos(ang)), scaleVector(sb, Math.sin(ang)));
        const needleDir = normalizeVector(addVectors(scaleVector(radial, 0.76), scaleVector(tangent, 0.64)));
        const nBase = t > 0.78 ? mixVectors(needleBaseColor, silverUnderside, 0.24) : needleBaseColor;

        appendHighResBotanicalLeaf(foliage, {
          origin: addVectors(sample.position, scaleVector(radial, shootR * 0.52)),
          direction: needleDir,
          length: tierLen,
          width: needleWidth,
          shape: 'lanceolate',
          rows: needleRows,
          cols: needleCols,
          arch: 0.14,
          droop: 0.05,
          cup: -0.18,
          vFold: 0.08,
          colorBase: nBase,
          colorTip: needleTipColor,
          midribColor: silverUnderside,
          windBase: windW * 0.85,
          windTip: Math.min(1, windW + 0.12),
        });
      }

      if (allowFlowers && bloomRate > 0.15 && t > 0.36 && t < 0.94 && tIdx % (isFlowering ? 2 : 4) === 0 && rand() < bloomRate) {
        appendFloralVerticillaster(
          ctx,
          sample.position,
          tangent,
          shootR * 1.55,
          lod === 2 ? 2 : isFlowering ? 4 : 3,
          clamp(totalHeight * (isFlowering ? 0.036 : 0.030), 0.012, 0.025),
          silverUnderside,
          flowerBase,
          flowerTip,
          windW,
          tierRot + 0.4,
          false,
        );
      }
    }
  };

  for (let s = 0; s < shootCount; s++) {
    const parent = branchTips[s % branchTips.length]!;
    const subIdx = Math.floor(s / branchTips.length);
    const fanOffset = subIdx === 0 ? 0 : (subIdx % 2 === 0 ? 1 : -1) * (0.38 + 0.24 * Math.floor(subIdx / 2) + rand() * 0.22);
    const localAz = parent.azimuth + fanOffset;
    const isOuter = subIdx >= 1;
    const shootH = totalHeight * lerp(isOuter ? 0.38 : 0.54, isOuter ? 0.72 : 0.88, rand());
    const reach = spreadX * (isTrailing ? lerp(0.56, 1.12, rand()) : lerp(isOuter ? 0.42 : 0.16, isOuter ? 0.86 : 0.52, 0.4 + 0.6 * spreadFactor));

    const sx = parent.pos[0];
    const sy = parent.pos[1];
    const sz = parent.pos[2];

    const endX = sx + Math.cos(localAz) * reach;
    const endZ = sz + Math.sin(localAz) * reach * (spreadZ / Math.max(0.01, spreadX));
    const endY = isTrailing
      ? Math.max(0.05, sy + shootH * 0.26 - reach * 0.34)
      : Math.min(totalHeight * 1.04, sy + shootH);

    const midLift = isTrailing ? shootH * 0.44 : shootH * 0.60;
    const shootCurve: BezierPoints = {
      p0: [sx, sy, sz],
      p1: [lerp(sx, endX, 0.28), sy + midLift * 0.56, lerp(sz, endZ, 0.28)],
      p2: [lerp(sx, endX, 0.70), isTrailing ? sy + midLift * 0.76 : lerp(sy, endY, 0.74), lerp(sz, endZ, 0.70)],
      p3: [endX, endY, endZ],
    };

    const shootR = clamp(totalHeight * 0.0074, 0.0026, 0.0056);
    appendCappedBezierTube(soil, {
      curve: shootCurve,
      segments: lod === 0 ? 7 : 5,
      sides: 4,
      radiusStart: shootR,
      radiusEnd: shootR * 0.40,
      colorStart: barkLight,
      colorEnd: youngStemColor,
      windStart: 0.12,
      windEnd: 0.72,
    });

    const tiers = lod === 0 ? 15 : lod === 1 ? 10 : 6;
    const perTier = lod === 0 ? 4 : lod === 1 ? 3 : 2;
    populateShootWithNeedles(shootCurve, shootR, tiers, perTier, s * 1.3, true);

    // Forked lateral side-twig branching out at t = 0.44 for authentic bushy Mediterranean silhouette
    if (lod <= 1 && s % 2 === 0) {
      const forkPt = sampleBezierPoint(shootCurve, 0.44);
      const sideSign = s % 4 === 0 ? 1 : -1;
      const sideAz = localAz + sideSign * (0.55 + rand() * 0.30);
      const sideReach = reach * 0.56 + 0.08;
      const sideEnd: Vector3Tuple = [
        forkPt.position[0] + Math.cos(sideAz) * sideReach,
        forkPt.position[1] + (isTrailing ? -0.02 : shootH * 0.42),
        forkPt.position[2] + Math.sin(sideAz) * sideReach,
      ];
      const sideCurve: BezierPoints = {
        p0: forkPt.position,
        p1: mixVectors(forkPt.position, sideEnd, 0.35),
        p2: [lerp(forkPt.position[0], sideEnd[0], 0.72), lerp(forkPt.position[1], sideEnd[1], 0.78), lerp(forkPt.position[2], sideEnd[2], 0.72)],
        p3: sideEnd,
      };
      appendCappedBezierTube(soil, {
        curve: sideCurve,
        segments: 4,
        sides: 4,
        radiusStart: shootR * 0.65,
        radiusEnd: shootR * 0.30,
        colorStart: youngStemColor,
        colorEnd: youngStemColor,
        windStart: 0.35,
        windEnd: 0.80,
      });
      populateShootWithNeedles(sideCurve, shootR * 0.65, lod === 0 ? 8 : 5, 3, s * 2.7 + 1.1, isFlowering);
    }
  }
}

/**
 * 3. Mint (Mentha spicata / M. x piperita)
 * Vigorous spreading clump with horizontal creeping stolons near y = 0 sending up baby
 * shoots, square upright purplish stems, strict opposite decussate pairs of lush broad
 * serrated/crinkled deep-green leaves, and slender terminal lilac flower spikes.
 * Subtypes: 'spearmint', 'peppermint-dark', 'chocolate-mint'.
 */
function buildMint(ctx: HerbBuildContext): void {
  const { recipe, rand, lod, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'spearmint';
  const isPeppermint = subType === 'peppermint-dark';
  const isChocolate = subType === 'chocolate-mint';

  const spreadX = recipe.parameters.width * 0.52;
  const spreadZ = recipe.parameters.depth * 0.52;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const foliageArch = recipe.parameters.formFactor;
  const bloomLevel = recipe.parameters.accentFactor;

  const baseStemCount = clamp(Math.round(recipe.parameters.detailCount), 7, 22);
  const stemCount = lod === 0 ? baseStemCount : lod === 1 ? Math.max(6, Math.round(baseStemCount * 0.70)) : Math.max(4, Math.round(baseStemCount * 0.48));
  const leafRows = lod === 0 ? 7 : lod === 1 ? 5 : 4;
  const leafCols = lod === 0 ? 5 : lod === 1 ? 3 : 2;

  // Deep saturated linear mint greens (zero pastel wash-out)
  const leafBaseColor = tintColor(primaryColor, 0.76);
  const leafTipColor = isChocolate
    ? mixVectors(primaryColor, secondaryColor, 0.36)
    : isPeppermint
      ? mixVectors(primaryColor, LINEAR_DEEP_FOREST, 0.34)
      : mixVectors(primaryColor, LINEAR_EMERALD_TIP, 0.24);
  const veinColor = isChocolate
    ? mixVectors(secondaryColor, primaryColor, 0.32)
    : isPeppermint
      ? mixVectors(secondaryColor, primaryColor, 0.45)
      : mixVectors(primaryColor, LINEAR_VEIN_LIME, 0.34);
  const stemStartColor = tintColor(secondaryColor, 0.76);
  const stemEndColor = mixVectors(secondaryColor, primaryColor, isPeppermint || isChocolate ? 0.22 : 0.48);

  const leafBaseLen = clamp(Math.min(spreadX, totalHeight) * 0.38, 0.048, 0.105);

  // Horizontal creeping stolons hugging y ≈ 0.012 with rooted baby leaf shoots
  const stolonCount = lod === 0 ? 4 : lod === 1 ? 3 : 2;
  for (let r = 0; r < stolonCount; r++) {
    const az = (r / stolonCount) * TAU + 0.35 + (rand() - 0.5) * 0.36;
    const len = Math.max(spreadX, spreadZ) * lerp(0.62, 0.94, rand());
    const endX = Math.cos(az) * len;
    const endZ = Math.sin(az) * len;
    const stolonCurve: BezierPoints = {
      p0: [0, 0.010, 0],
      p1: [endX * 0.35, 0.020, endZ * 0.35],
      p2: [endX * 0.72, 0.011, endZ * 0.72],
      p3: [endX, 0.018, endZ],
    };

    appendCappedBezierTube(soil, {
      curve: stolonCurve,
      segments: lod === 0 ? 6 : 4,
      sides: 4,
      radiusStart: 0.0038,
      radiusEnd: 0.0022,
      colorStart: stemStartColor,
      colorEnd: stemEndColor,
      windStart: 0,
      windEnd: 0.16,
    });

    const sproutBase = sampleBezierPoint(stolonCurve, 0.84).position;
    const sproutTop: Vector3Tuple = [sproutBase[0] + Math.cos(az) * 0.018, totalHeight * 0.28, sproutBase[2] + Math.sin(az) * 0.018];
    appendClosedPole(soil, {
      start: sproutBase,
      end: sproutTop,
      radiusStart: 0.0028,
      radiusEnd: 0.0016,
      sides: 4,
      segments: 2,
      colorStart: stemStartColor,
      colorEnd: stemEndColor,
      windStart: 0.05,
      windEnd: 0.32,
    });

    for (const side of [-1, 1] as const) {
      const pairDir = normalizeVector([Math.cos(az + side * 1.15), 0.34, Math.sin(az + side * 1.15)]);
      appendHighResBotanicalLeaf(foliage, {
        origin: sproutTop,
        direction: pairDir,
        length: leafBaseLen * 0.62,
        width: leafBaseLen * 0.46,
        shape: 'serrated',
        rows: Math.max(3, leafRows - 2),
        cols: Math.max(2, leafCols - 1),
        arch: 0.14,
        droop: 0.18,
        cup: 0.05,
        vFold: 0.12,
        colorBase: leafBaseColor,
        colorTip: leafTipColor,
        midribColor: veinColor,
        windBase: 0.24,
        windTip: 0.42,
        splitSeed: r * 4.3 + side,
      });
    }
  }

  // Upright/arching square mint stems with lush opposite decussate serrated foliage
  for (let s = 0; s < stemCount; s++) {
    const ringFrac = s / Math.max(1, stemCount - 1);
    const isInner = s < Math.max(3, Math.round(stemCount * 0.34));
    const az = s * GOLDEN_ANGLE + (rand() - 0.5) * 0.36 * irreg;
    const baseDist = isInner ? (0.010 + rand() * 0.032) : lerp(0.036, spreadX * 0.44, ringFrac);
    const bx = Math.cos(az) * baseDist;
    const bz = Math.sin(az) * baseDist * (spreadZ / Math.max(0.01, spreadX));

    const outReach = spreadX * (isInner ? lerp(0.14, 0.34, rand()) : lerp(0.36, 0.80, ringFrac * 0.65 + 0.35 * foliageArch));
    const stemH = totalHeight * (isInner ? lerp(0.76, 0.98, rand()) : lerp(0.46, 0.82, 1 - ringFrac * 0.32));
    const tipX = bx + Math.cos(az) * outReach;
    const tipZ = bz + Math.sin(az) * outReach * (spreadZ / Math.max(0.01, spreadX));

    const curve: BezierPoints = {
      p0: [bx, 0.004, bz],
      p1: [lerp(bx, tipX, 0.24), stemH * 0.36, lerp(bz, tipZ, 0.24)],
      p2: [lerp(bx, tipX, 0.68), stemH * 0.76, lerp(bz, tipZ, 0.68)],
      p3: [tipX, stemH, tipZ],
    };

    const stemR = clamp(totalHeight * 0.0092, 0.0026, 0.0062);
    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 7 : 5,
      sides: lod === 0 ? 5 : 4,
      radiusStart: stemR,
      radiusEnd: stemR * 0.42,
      colorStart: stemStartColor,
      colorEnd: stemEndColor,
      radiusProfile: (_t, angle) => 1 + 0.11 * Math.cos(angle * 4),
      windStart: 0.02,
      windEnd: 0.58,
    });

    const nodeCount = isInner ? (lod === 2 ? 4 : 6) : (lod === 2 ? 3 : 5);
    const baseRot = az + rand() * Math.PI * 0.5;

    for (let n = 0; n < nodeCount; n++) {
      const nodeT = lerp(0.15, 0.90, n / Math.max(1, nodeCount - 1));
      const sample = sampleBezierPoint(curve, nodeT);
      const tangent = normalizeVector(sample.tangent);
      const { right: sr, up: sb } = createOrthonormalBasis(tangent);

      const pairAngle = baseRot + n * (Math.PI * 0.5) + (rand() - 0.5) * 0.16 * irreg;
      const sizeProfile = lerp(1.08, 0.50, Math.pow(nodeT, 1.25)) * (0.90 + rand() * 0.20);
      const lLen = leafBaseLen * sizeProfile;
      // Broader rounded-ovate serrated mint leaves (less skinny triangle, more classic Mentha leaf)
      const lWidth = lLen * (isPeppermint ? 0.66 : 0.78);
      const windW = lerp(0.14, 0.78, nodeT);

      for (const side of [-1, 1] as const) {
        const lateral = addVectors(
          scaleVector(sr, Math.cos(pairAngle) * side),
          scaleVector(sb, Math.sin(pairAngle) * side),
        );
        const leafDir = normalizeVector(addVectors(scaleVector(lateral, 0.92), [0, lerp(0.08, 0.42, nodeT), 0]));
        const attach = addVectors(sample.position, scaleVector(lateral, stemR * 1.05));

        appendHighResBotanicalLeaf(foliage, {
          origin: attach,
          direction: leafDir,
          length: lLen,
          width: lWidth,
          shape: 'serrated',
          rows: leafRows,
          cols: leafCols,
          arch: 0.18,
          droop: lerp(0.30, 0.14, nodeT),
          cup: -0.06,
          vFold: 0.13,
          twist: (rand() - 0.5) * 0.16 * irreg,
          roll: side * 0.06,
          colorBase: leafBaseColor,
          colorTip: leafTipColor,
          midribColor: veinColor,
          windBase: windW * 0.85,
          windTip: Math.min(1, windW + 0.16),
          splitSeed: s * 5.1 + n * 2.3 + side,
        });
      }
    }

    const tipSample = sampleBezierPoint(curve, 1);
    const tipDir = normalizeVector(addVectors(tipSample.tangent, [0, 0.65, 0]));
    const hasSpike = bloomLevel > 0.18 && (isInner || s % 3 === 0) && rand() < (0.25 + bloomLevel * 0.65);

    if (hasSpike) {
      const spikeLen = totalHeight * lerp(0.13, 0.23, bloomLevel);
      const spikeEnd = addVectors(tipSample.position, scaleVector(tipDir, spikeLen));
      appendClosedPole(soil, {
        start: tipSample.position,
        end: spikeEnd,
        radiusStart: stemR * 0.42,
        radiusEnd: stemR * 0.18,
        sides: 4,
        segments: 2,
        colorStart: stemEndColor,
        colorEnd: mixVectors(stemEndColor, accentColor, 0.38),
        windStart: 0.58,
        windEnd: 0.86,
      });

      const whorls = lod === 0 ? 5 : lod === 1 ? 3 : 2;
      for (let w = 0; w < whorls; w++) {
        const wt = (w + 0.28) / (whorls + 0.15);
        const wPos = mixVectors(tipSample.position, spikeEnd, wt);
        const scale = lerp(1.04, 0.52, wt);
        appendFloralVerticillaster(
          ctx,
          wPos,
          tipDir,
          stemR * 1.35 * scale,
          lod === 2 ? 4 : 5,
          clamp(totalHeight * 0.034, 0.011, 0.020) * scale,
          stemEndColor,
          tintColor(accentColor, 0.88),
          tintColor(accentColor, 1.06),
          lerp(0.60, 0.88, wt),
          w * 0.72 + s,
          w >= whorls - 1,
        );
      }
    } else {
      const { right: tr, up: tb } = createOrthonormalBasis(tipDir);
      for (let k = 0; k < 4; k++) {
        const ang = k * (Math.PI * 0.5) + s;
        const radial = addVectors(scaleVector(tr, Math.cos(ang)), scaleVector(tb, Math.sin(ang)));
        const budDir = normalizeVector(addVectors(scaleVector(tipDir, 0.72), scaleVector(radial, 0.60)));
        appendHighResBotanicalLeaf(foliage, {
          origin: tipSample.position,
          direction: budDir,
          length: leafBaseLen * 0.44,
          width: leafBaseLen * 0.34,
          shape: 'serrated',
          rows: 4,
          cols: 2,
          arch: 0.15,
          droop: 0.08,
          cup: 0.10,
          vFold: 0.11,
          colorBase: mixVectors(leafBaseColor, veinColor, 0.25),
          colorTip: leafTipColor,
          midribColor: veinColor,
          windBase: 0.58,
          windTip: 0.78,
        });
      }
    }
  }
}

/**
 * 4A. Parsley (Petroselinum crispum)
 * Subtypes: flat-leaf-parsley | curly-parsley | giant-italian-parsley.
 */
function buildParsley(ctx: HerbBuildContext): void {
  const { recipe, rand, lod, foliage, soil, primaryColor, secondaryColor } = ctx;
  const subType = recipe.parameters.subType ?? 'flat-leaf-parsley';
  const isCurly = subType === 'curly-parsley';
  const isGiant = subType === 'giant-italian-parsley';

  const spreadX = recipe.parameters.width * (isGiant ? 0.54 : 0.50);
  const spreadZ = recipe.parameters.depth * (isGiant ? 0.54 : 0.50);
  const totalHeight = recipe.parameters.height * (isGiant ? 1.12 : 1.0);
  const irreg = recipe.parameters.irregularity;
  const archFactor = recipe.parameters.formFactor;

  const basePetioleCount = clamp(Math.round(recipe.parameters.detailCount * (isCurly ? 1.15 : isGiant ? 1.25 : 1.05)), 9, 30);
  const petioleCount = lod === 0 ? basePetioleCount : lod === 1 ? Math.max(8, Math.round(basePetioleCount * 0.72)) : Math.max(5, Math.round(basePetioleCount * 0.48));

  const leafBaseColor = tintColor(primaryColor, 0.74);
  const leafTipColor = isCurly
    ? mixVectors(primaryColor, LINEAR_YOUNG_SHOOT, 0.30)
    : mixVectors(primaryColor, LINEAR_EMERALD_TIP, 0.26);
  const veinColor = mixVectors(secondaryColor, LINEAR_VEIN_LIME, 0.32);
  const petioleStartColor = mixVectors(secondaryColor, LINEAR_CREAM_STALK, 0.24);
  const petioleEndColor = mixVectors(secondaryColor, primaryColor, 0.44);

  const leafletRadius = clamp(Math.min(spreadX, totalHeight) * (isCurly ? 0.145 : isGiant ? 0.195 : 0.165), 0.022, 0.056);
  const palmateRings = lod === 0 ? 4 : 3;
  const palmateSteps = lod === 0 ? 18 : lod === 1 ? 14 : 10;

  appendSeamlessLatheSolid(soil, {
    center: [0, 0.014, 0],
    axis: [0, 1, 0],
    height: 0.028,
    rings: 4,
    sides: 8,
    radiusFn: t => lerp(0.024, 0.016, t),
    colorFn: t => mixVectors(tintColor(petioleStartColor, 0.78), petioleStartColor, t),
    wind: 0,
  });

  for (let i = 0; i < petioleCount; i++) {
    const frac = i / Math.max(1, petioleCount - 1);
    const ringLayer = i < Math.round(petioleCount * 0.34) ? 0 : i < Math.round(petioleCount * 0.70) ? 1 : 2;
    const az = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.30 * irreg;
    const baseR = lerp(0.005, 0.024, frac);
    const reachScale = ringLayer === 0 ? lerp(0.22, 0.48, rand()) : ringLayer === 1 ? lerp(0.52, 0.80, rand()) : lerp(0.76, 1.02, rand());
    const heightScale = ringLayer === 0 ? lerp(0.76, 0.98, rand()) : ringLayer === 1 ? lerp(0.56, 0.80, rand()) : lerp(0.36, 0.62, rand());

    const bx = Math.cos(az) * baseR;
    const bz = Math.sin(az) * baseR;
    const tipX = Math.cos(az) * spreadX * reachScale * (0.85 + 0.28 * archFactor);
    const tipZ = Math.sin(az) * spreadZ * reachScale * (0.85 + 0.28 * archFactor);
    const tipY = totalHeight * heightScale;

    const curve: BezierPoints = {
      p0: [bx, 0.004, bz],
      p1: [lerp(bx, tipX, 0.22), tipY * 0.58, lerp(bz, tipZ, 0.22)],
      p2: [lerp(bx, tipX, 0.66), tipY * 1.06, lerp(bz, tipZ, 0.66)],
      p3: [tipX, tipY * (1 - 0.14 * archFactor), tipZ],
    };

    const petioleR = clamp(totalHeight * (isGiant ? 0.0088 : 0.0076), 0.0022, 0.0060);
    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 7 : 5,
      sides: lod === 0 ? 5 : 4,
      radiusStart: petioleR,
      radiusEnd: petioleR * 0.42,
      colorStart: petioleStartColor,
      colorEnd: petioleEndColor,
      radiusProfile: (_t, angle) => 1 + 0.08 * Math.cos(angle * 3),
      windStart: 0.02,
      windEnd: 0.66,
    });

    const tipSample = sampleBezierPoint(curve, 1);
    const tipForward = normalizeVector(addVectors(tipSample.tangent, [Math.cos(az) * 0.45, -0.08, Math.sin(az) * 0.45]));
    const worldUp: Vector3Tuple = [0, 1, 0];
    const localRight = normalizeVector(crossProduct(worldUp, tipForward));

    if (isCurly) {
      const appendCurlyCluster = (centerPt: Vector3Tuple, clusterScale: number, frondCount: number, windW: number, seedBase: number) => {
        for (let f = 0; f < frondCount; f++) {
          const fAng = (f / frondCount) * TAU + seedBase;
          const tierUp = f % 2 === 0 ? 0.52 : 0.16;
          const radial = addVectors(scaleVector(localRight, Math.cos(fAng)), scaleVector(tipForward, Math.sin(fAng)));
          const frondDir = normalizeVector(addVectors(scaleVector(radial, 0.84), [0, tierUp + (rand() - 0.5) * 0.24, 0]));
          const offset = addVectors(centerPt, scaleVector(radial, leafletRadius * 0.28 * clusterScale));
          appendHighResBotanicalLeaf(foliage, {
            origin: offset,
            direction: frondDir,
            length: leafletRadius * clusterScale * lerp(1.10, 1.48, rand()),
            width: leafletRadius * clusterScale * lerp(0.92, 1.25, rand()),
            shape: 'ruffled',
            rows: lod === 0 ? 6 : 4,
            cols: lod === 0 ? 4 : 3,
            arch: 0.26,
            droop: 0.18,
            cup: 0.28,
            vFold: 0.12,
            twist: (rand() - 0.5) * 0.85,
            roll: (rand() - 0.5) * 0.65,
            colorBase: f % 2 === 0 ? leafBaseColor : tintColor(leafBaseColor, 0.86),
            colorTip: leafTipColor,
            midribColor: veinColor,
            windBase: windW * 0.85,
            windTip: Math.min(1, windW + 0.18),
            splitSeed: seedBase + f * 2.7,
          });
        }
      };

      appendCurlyCluster(tipSample.position, 1.04, lod === 0 ? 8 : lod === 1 ? 5 : 3, 0.62, i * 4.7);
      if (lod <= 1) {
        const midSample = sampleBezierPoint(curve, 0.72);
        const midRight = normalizeVector(crossProduct(worldUp, normalizeVector(midSample.tangent)));
        for (const side of [-1, 1] as const) {
          const subCenter = addVectors(midSample.position, scaleVector(midRight, side * leafletRadius * 0.82));
          appendCurlyCluster(subCenter, 0.78, lod === 0 ? 4 : 3, 0.46, i * 3.1 + side * 2.0);
        }
      }
    } else {
      const appendTriadSprig = (originPt: Vector3Tuple, fwdDir: Vector3Tuple, scale: number, windW: number, seedBase: number) => {
        const rightDir = normalizeVector(crossProduct(worldUp, fwdDir));
        const triad: readonly { dir: Vector3Tuple; s: number; roll: number }[] = [
          { dir: fwdDir, s: 1.05, roll: 0 },
          { dir: normalizeVector(addVectors(scaleVector(fwdDir, 0.44), scaleVector(rightDir, 0.88))), s: 0.84, roll: 0.18 },
          { dir: normalizeVector(addVectors(scaleVector(fwdDir, 0.44), scaleVector(rightDir, -0.88))), s: 0.84, roll: -0.18 },
        ];
        for (let c = 0; c < triad.length; c++) {
          const entry = triad[c]!;
          const petioluleEnd = addVectors(originPt, scaleVector(entry.dir, leafletRadius * scale * 0.34));
          if (lod === 0) {
            appendClosedPole(soil, {
              start: originPt,
              end: petioluleEnd,
              radiusStart: petioleR * 0.34,
              radiusEnd: petioleR * 0.20,
              sides: 4,
              segments: 1,
              colorStart: petioleEndColor,
              colorEnd: veinColor,
              capStart: false,
              capEnd: false,
              windStart: windW * 0.85,
              windEnd: windW,
            });
          }
          appendPalmateBotanicalLeaf(foliage, {
            origin: petioluleEnd,
            direction: entry.dir,
            radius: leafletRadius * scale * entry.s,
            lobes: 3,
            rings: palmateRings,
            angularSteps: palmateSteps,
            droop: 0.22,
            cup: 0.08,
            veinDepth: 0.075,
            colorCenter: leafBaseColor,
            colorMargin: leafTipColor,
            veinColor,
            windBase: windW * 0.88,
            windTip: Math.min(1, windW + 0.18),
            roll: entry.roll + (rand() - 0.5) * 0.16,
            seedPhase: seedBase + c * 1.9,
          });
        }
      };

      appendTriadSprig(tipSample.position, tipForward, isGiant ? 1.12 : 1.0, 0.60, i * 2.9);

      const lateralTList = isGiant
        ? (lod === 0 ? [0.80, 0.60, 0.42] : lod === 1 ? [0.74, 0.52] : [])
        : (lod === 0 ? [0.76, 0.54] : lod === 1 ? [0.68] : []);
      for (let li = 0; li < lateralTList.length; li++) {
        const lt = lateralTList[li]!;
        const midSample = sampleBezierPoint(curve, lt);
        const midTan = normalizeVector(midSample.tangent);
        const midRight = normalizeVector(crossProduct(worldUp, midTan));
        const pairScale = lerp(0.80, 0.62, li / Math.max(1, lateralTList.length - 1));
        for (const side of [-1, 1] as const) {
          const subDir = normalizeVector(addVectors(scaleVector(midRight, side * 0.88), addVectors(scaleVector(midTan, 0.36), [0, 0.12, 0])));
          const subOrigin = addVectors(midSample.position, scaleVector(subDir, leafletRadius * 0.58));
          appendClosedPole(soil, {
            start: midSample.position,
            end: subOrigin,
            radiusStart: petioleR * 0.40,
            radiusEnd: petioleR * 0.22,
            sides: 4,
            segments: 1,
            colorStart: petioleEndColor,
            colorEnd: veinColor,
            capStart: false,
            capEnd: false,
            windStart: 0.36,
            windEnd: 0.48,
          });
          appendTriadSprig(subOrigin, subDir, pairScale, lerp(0.42, 0.56, lt), i * 3.7 + li * 5.1 + side);
        }
      }
    }
  }
}

/**
 * 4B. Coriander / Cilantro (Coriandrum sativum)
 * Subtypes: fresh-leaf-coriander | blooming-umbel-coriander | slow-bolt-coriander.
 */
function buildCoriander(ctx: HerbBuildContext): void {
  const { recipe, rand, lod, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'fresh-leaf-coriander';
  const isBlooming = subType === 'blooming-umbel-coriander';
  const isSlowBolt = subType === 'slow-bolt-coriander';

  const spreadX = recipe.parameters.width * 0.50;
  const spreadZ = recipe.parameters.depth * 0.50;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const archFactor = recipe.parameters.formFactor;
  const accentLevel = recipe.parameters.accentFactor;

  const basePetioleCount = clamp(Math.round(recipe.parameters.detailCount * (isSlowBolt ? 1.32 : isBlooming ? 0.92 : 1.08)), 9, 30);
  const petioleCount = lod === 0 ? basePetioleCount : lod === 1 ? Math.max(8, Math.round(basePetioleCount * 0.72)) : Math.max(5, Math.round(basePetioleCount * 0.48));

  const leafBaseColor = mixVectors(tintColor(primaryColor, 0.76), LINEAR_EMERALD_TIP, 0.16);
  const leafTipColor = mixVectors(primaryColor, LINEAR_EMERALD_TIP, 0.30);
  const veinColor = mixVectors(secondaryColor, LINEAR_VEIN_LIME, 0.32);
  const petioleStartColor = mixVectors(secondaryColor, LINEAR_CREAM_STALK, 0.24);
  const petioleEndColor = mixVectors(secondaryColor, primaryColor, 0.44);

  const leafletRadius = clamp(Math.min(spreadX, totalHeight) * (isSlowBolt ? 0.18 : 0.16), 0.022, 0.050);
  const palmateRings = lod === 0 ? 4 : 3;
  const palmateSteps = lod === 0 ? 18 : lod === 1 ? 14 : 10;

  appendSeamlessLatheSolid(soil, {
    center: [0, 0.014, 0],
    axis: [0, 1, 0],
    height: 0.028,
    rings: 4,
    sides: 8,
    radiusFn: t => lerp(0.024, 0.016, t),
    colorFn: t => mixVectors(tintColor(petioleStartColor, 0.78), petioleStartColor, t),
    wind: 0,
  });

  for (let i = 0; i < petioleCount; i++) {
    const frac = i / Math.max(1, petioleCount - 1);
    const ringLayer = i < Math.round(petioleCount * 0.34) ? 0 : i < Math.round(petioleCount * 0.70) ? 1 : 2;
    const az = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.30 * irreg;
    const baseR = lerp(0.005, 0.024, frac);
    const reachScale = ringLayer === 0 ? lerp(0.22, 0.48, rand()) : ringLayer === 1 ? lerp(0.52, 0.80, rand()) : lerp(0.76, 1.02, rand());
    const heightScale = ringLayer === 0 ? lerp(0.70, 0.92, rand()) : ringLayer === 1 ? lerp(0.50, 0.74, rand()) : lerp(0.32, 0.56, rand());

    const bx = Math.cos(az) * baseR;
    const bz = Math.sin(az) * baseR;
    const tipX = Math.cos(az) * spreadX * reachScale * (0.85 + 0.28 * archFactor);
    const tipZ = Math.sin(az) * spreadZ * reachScale * (0.85 + 0.28 * archFactor);
    const tipY = totalHeight * heightScale * (isSlowBolt ? 0.92 : 0.82);

    const curve: BezierPoints = {
      p0: [bx, 0.004, bz],
      p1: [lerp(bx, tipX, 0.22), tipY * 0.58, lerp(bz, tipZ, 0.22)],
      p2: [lerp(bx, tipX, 0.66), tipY * 1.06, lerp(bz, tipZ, 0.66)],
      p3: [tipX, tipY * (1 - 0.14 * archFactor), tipZ],
    };

    const petioleR = clamp(totalHeight * 0.0072, 0.0022, 0.0050);
    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 7 : 5,
      sides: lod === 0 ? 5 : 4,
      radiusStart: petioleR,
      radiusEnd: petioleR * 0.42,
      colorStart: petioleStartColor,
      colorEnd: petioleEndColor,
      windStart: 0.02,
      windEnd: 0.66,
    });

    const tipSample = sampleBezierPoint(curve, 1);
    const tipForward = normalizeVector(addVectors(tipSample.tangent, [Math.cos(az) * 0.45, -0.08, Math.sin(az) * 0.45]));
    const worldUp: Vector3Tuple = [0, 1, 0];

    const appendCorianderTriad = (originPt: Vector3Tuple, fwdDir: Vector3Tuple, scale: number, windW: number, seedBase: number) => {
      const rightDir = normalizeVector(crossProduct(worldUp, fwdDir));
      const triad: readonly { dir: Vector3Tuple; s: number; roll: number }[] = [
        { dir: fwdDir, s: 1.05, roll: 0 },
        { dir: normalizeVector(addVectors(scaleVector(fwdDir, 0.44), scaleVector(rightDir, 0.88))), s: 0.84, roll: 0.18 },
        { dir: normalizeVector(addVectors(scaleVector(fwdDir, 0.44), scaleVector(rightDir, -0.88))), s: 0.84, roll: -0.18 },
      ];
      for (let c = 0; c < triad.length; c++) {
        const entry = triad[c]!;
        const petioluleEnd = addVectors(originPt, scaleVector(entry.dir, leafletRadius * scale * 0.34));
        appendPalmateBotanicalLeaf(foliage, {
          origin: petioluleEnd,
          direction: entry.dir,
          radius: leafletRadius * scale * entry.s,
          lobes: 3,
          rings: palmateRings,
          angularSteps: palmateSteps,
          droop: 0.14,
          cup: 0.12,
          veinDepth: 0.075,
          colorCenter: leafBaseColor,
          colorMargin: leafTipColor,
          veinColor,
          windBase: windW * 0.88,
          windTip: Math.min(1, windW + 0.18),
          roll: entry.roll + (rand() - 0.5) * 0.16,
          seedPhase: seedBase + c * 1.9,
        });
      }
    };

    appendCorianderTriad(tipSample.position, tipForward, 1.0, 0.60, i * 2.9);

    const lateralTList = lod === 0 ? [0.74, 0.52] : lod === 1 ? [0.66] : [];
    for (let li = 0; li < lateralTList.length; li++) {
      const lt = lateralTList[li]!;
      const midSample = sampleBezierPoint(curve, lt);
      const midTan = normalizeVector(midSample.tangent);
      const midRight = normalizeVector(crossProduct(worldUp, midTan));
      const pairScale = lerp(0.78, 0.66, li);
      for (const side of [-1, 1] as const) {
        const subDir = normalizeVector(addVectors(scaleVector(midRight, side * 0.88), addVectors(scaleVector(midTan, 0.36), [0, 0.12, 0])));
        const subOrigin = addVectors(midSample.position, scaleVector(subDir, leafletRadius * 0.56));
        appendCorianderTriad(subOrigin, subDir, pairScale, lerp(0.42, 0.56, lt), i * 3.7 + li * 5.1 + side);
      }
    }
  }

  // Compound white flower umbels (abundant on blooming-umbel, delicate on fresh-leaf, minimal nascent buds on slow-bolt)
  if (isBlooming || accentLevel > 0.15) {
    const umbelStalks = isBlooming
      ? (lod === 0 ? clamp(Math.round(6 + accentLevel * 4), 6, 10) : lod === 1 ? 5 : 3)
      : isSlowBolt
        ? (lod === 0 ? 2 : 1)
        : (lod === 0 ? clamp(Math.round(3 + accentLevel * 3), 3, 6) : lod === 1 ? 3 : 2);
    const petalBase = mixVectors(accentColor, LINEAR_CREAM_STALK, 0.10);
    const petalTip = tintColor(accentColor, 1.04);

    for (let u = 0; u < umbelStalks; u++) {
      const az = (u / umbelStalks) * TAU + 0.42 + (rand() - 0.5) * 0.34;
      const stalkH = totalHeight * (isBlooming ? lerp(1.02, 1.24, rand()) : isSlowBolt ? lerp(0.84, 0.96, rand()) : lerp(0.92, 1.12, rand()));
      const outR = spreadX * lerp(0.20, 0.54, rand());
      const ux = Math.cos(az) * outR;
      const uz = Math.sin(az) * outR * (spreadZ / Math.max(0.01, spreadX));
      const stalkCurve: BezierPoints = {
        p0: [Math.cos(az) * 0.012, 0.006, Math.sin(az) * 0.012],
        p1: [ux * 0.30, stalkH * 0.42, uz * 0.30],
        p2: [ux * 0.72, stalkH * 0.78, uz * 0.72],
        p3: [ux, stalkH, uz],
      };

      appendCappedBezierTube(soil, {
        curve: stalkCurve,
        segments: lod === 0 ? 6 : 4,
        sides: 4,
        radiusStart: 0.0032,
        radiusEnd: 0.0018,
        colorStart: petioleStartColor,
        colorEnd: petioleEndColor,
        windStart: 0.04,
        windEnd: 0.78,
      });

      if (lod <= 1) {
        const midPt = sampleBezierPoint(stalkCurve, 0.54);
        for (const side of [-1, 1] as const) {
          const fDir = normalizeVector([Math.cos(az + side * 1.25), 0.28, Math.sin(az + side * 1.25)]);
          appendHighResBotanicalLeaf(foliage, {
            origin: midPt.position,
            direction: fDir,
            length: leafletRadius * 1.25,
            width: leafletRadius * 0.44,
            shape: 'serrated',
            rows: 4,
            cols: 2,
            arch: 0.12,
            droop: 0.16,
            cup: 0.05,
            vFold: 0.07,
            colorBase: leafBaseColor,
            colorTip: leafTipColor,
            midribColor: veinColor,
            windBase: 0.40,
            windTip: 0.62,
          });
        }
      }

      const rayCount = lod === 0 ? 7 : lod === 1 ? 5 : 4;
      const umbelSpan = clamp(totalHeight * 0.14, 0.040, 0.074);
      const floretRadius = clamp(totalHeight * 0.052, 0.017, 0.028);

      for (let r = 0; r < rayCount; r++) {
        const rAng = (r / rayCount) * TAU + u * 0.55;
        const rayDist = r === 0 ? umbelSpan * 0.16 : umbelSpan * lerp(0.72, 1.06, rand());
        const fx = ux + Math.cos(rAng) * rayDist;
        const fz = uz + Math.sin(rAng) * rayDist;
        const fy = stalkH + umbelSpan * (r === 0 ? 0.54 : 0.42);
        const flowerPos: Vector3Tuple = [fx, fy, fz];

        appendClosedPole(soil, {
          start: [ux, stalkH, uz],
          end: flowerPos,
          radiusStart: 0.0014,
          radiusEnd: 0.0009,
          sides: 4,
          segments: 1,
          colorStart: petioleEndColor,
          colorEnd: petioleEndColor,
          capStart: false,
          capEnd: false,
          windStart: 0.78,
          windEnd: 0.88,
        });

        appendSculptedStarFlower(petals, foliage, {
          center: flowerPos,
          normal: normalizeVector([Math.cos(rAng) * 0.22, 1, Math.sin(rAng) * 0.22]),
          radius: floretRadius,
          petalCount: 5,
          petalColorBase: petalBase,
          petalColorTip: petalTip,
          centerColor: LINEAR_GOLD_STAMEN,
          sepalColor: petioleEndColor,
          reflex: 0.04,
          cup: 0.16,
          wind: 0.88,
          rows: lod === 0 ? 4 : 3,
          cols: 2,
        });
      }
    }
  }
}

/**
 * 5. Lavender (Lavandula angustifolia / L. stoechas)
 * Woody low gnarled subshrub base (`surface` slot), dense hemispherical cushion of narrow
 * silvery-sage linear leaves (`foliage` slot), and a fountain of slender arching flower
 * stalks (`soil` slot) crowned by rich tightly-packed multi-whorl floral spikes (`petals` slot).
 * Subtypes:
 *  - 'english-lavender': dense tapered royal-violet spikes.
 *  - 'french-topped': plump purple pineapple spikes topped with 4 dramatic upturned magenta rabbit-ear bracts.
 *  - 'white-lavender': luminous ivory-white spikes over cool silver-sage foliage.
 */
function buildLavender(ctx: HerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'english-lavender';
  const isFrench = subType === 'french-butterfly';
  const isWhite = subType === 'white-alba-lavender';

  const spreadX = recipe.parameters.width * 0.50;
  const spreadZ = recipe.parameters.depth * 0.50;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const moundFullness = recipe.parameters.formFactor;
  const spikeBloom = recipe.parameters.accentFactor;

  const barkDark = tintColor(secondaryColor, 0.72);
  const barkLight = tintColor(secondaryColor, 1.02);
  // True linear silvery-sage tones (rich velvety sage, never blown-out white)
  const foliageBase = tintColor(primaryColor, 0.78);
  const foliageTip = mixVectors(primaryColor, LINEAR_SILVER_SAGE, 0.34);
  const silverMidrib = mixVectors(primaryColor, LINEAR_SILVER_VEIN, 0.44);
  const stalkStartColor = mixVectors(secondaryColor, primaryColor, 0.55);
  const stalkTipColor = mixVectors(primaryColor, LINEAR_SILVER_SAGE, 0.25);

  const moundHeight = totalHeight * lerp(0.38, 0.50, moundFullness);
  const moundRadiusX = spreadX * lerp(0.66, 0.86, moundFullness);
  const moundRadiusZ = spreadZ * lerp(0.66, 0.86, moundFullness);

  // 1. Woody gnarled subshrub crown resting cleanly at y = 0
  const woodyCount = lod === 0 ? 7 : lod === 1 ? 5 : 4;
  appendClosedPole(surface, {
    start: [0, 0, 0],
    end: [0, moundHeight * 0.24, 0],
    radiusStart: clamp(totalHeight * 0.030, 0.011, 0.024),
    radiusEnd: clamp(totalHeight * 0.020, 0.008, 0.017),
    sides: lod === 0 ? 7 : 5,
    segments: 3,
    colorStart: barkDark,
    colorEnd: barkLight,
    barkFlutes: 5,
    barkAmplitude: 0.10,
    windStart: 0,
    windEnd: 0.04,
  });

  const twigAnchors: Vector3Tuple[] = [];
  for (let w = 0; w < woodyCount; w++) {
    const az = (w / woodyCount) * TAU + (rand() - 0.5) * 0.36;
    const lenX = moundRadiusX * lerp(0.28, 0.52, rand());
    const lenZ = moundRadiusZ * lerp(0.28, 0.52, rand());
    const topY = moundHeight * lerp(0.26, 0.46, rand());
    const endPos: Vector3Tuple = [Math.cos(az) * lenX, topY, Math.sin(az) * lenZ];
    appendCappedBezierTube(surface, {
      curve: {
        p0: [Math.cos(az) * 0.008, moundHeight * 0.14, Math.sin(az) * 0.008],
        p1: [endPos[0] * 0.42, topY * 0.52, endPos[2] * 0.42],
        p2: [endPos[0] * 0.78, topY * 0.86, endPos[2] * 0.78],
        p3: endPos,
      },
      segments: 4,
      sides: 5,
      radiusStart: clamp(totalHeight * 0.013, 0.0048, 0.010),
      radiusEnd: clamp(totalHeight * 0.0055, 0.0024, 0.0046),
      colorStart: barkDark,
      colorEnd: barkLight,
      windStart: 0.02,
      windEnd: 0.12,
    });
    twigAnchors.push(endPos);
  }

  // 2. Lush, fuller hemispherical silvery-sage cushion of narrow linear lavender leaves
  const foliageLeafCount = lod === 0 ? 155 : lod === 1 ? 92 : 52;
  const leafRows = lod === 0 ? 5 : 4;
  const leafCols = lod === 0 ? 3 : 2;
  const baseLeafLen = clamp(totalHeight * 0.25, 0.11, 0.23);
  const baseLeafWidth = baseLeafLen * 0.12;

  for (let i = 0; i < foliageLeafCount; i++) {
    const frac = i / Math.max(1, foliageLeafCount - 1);
    const anchor = twigAnchors[i % twigAnchors.length]!;
    const az = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.35 * irreg;
    const radialFrac = Math.pow(frac, 0.58);
    const ox = lerp(anchor[0] * 0.36, Math.cos(az) * moundRadiusX * 0.64, radialFrac);
    const oz = lerp(anchor[2] * 0.36, Math.sin(az) * moundRadiusZ * 0.64, radialFrac);
    const oy = lerp(moundHeight * 0.20, moundHeight * 0.62, 1 - radialFrac * 0.58) + (rand() - 0.5) * 0.03;

    const elev = lerp(0.95, 0.18, radialFrac) + (rand() - 0.5) * 0.18;
    const dir = normalizeVector([Math.cos(az) * (1 - elev * 0.45), elev, Math.sin(az) * (1 - elev * 0.45)]);
    const lLen = baseLeafLen * lerp(0.84, 1.18, rand()) * (1 - radialFrac * 0.16);

    appendHighResBotanicalLeaf(foliage, {
      origin: [ox, oy, oz],
      direction: dir,
      length: lLen,
      width: baseLeafWidth * lerp(0.88, 1.16, rand()),
      shape: 'lanceolate',
      rows: leafRows,
      cols: leafCols,
      arch: 0.18,
      droop: lerp(0.08, 0.26, radialFrac),
      cup: 0.14,
      vFold: 0.08,
      twist: (rand() - 0.5) * 0.18,
      colorBase: foliageBase,
      colorTip: foliageTip,
      midribColor: silverMidrib,
      windBase: 0.14,
      windTip: 0.54,
    });
  }

  // 3. Fountain of slender arching floral stalks crowned by dense continuous lavender spikes
  const baseSpikes = clamp(Math.round(recipe.parameters.detailCount), 8, 28);
  const spikeCount = lod === 0 ? baseSpikes : lod === 1 ? Math.max(8, Math.round(baseSpikes * 0.68)) : Math.max(5, Math.round(baseSpikes * 0.45));

  const calyxTint = isWhite
    ? mixVectors(primaryColor, LINEAR_CREAM_STALK, 0.42)
    : mixVectors(accentColor, LINEAR_ROYAL_VIOLET, 0.46);
  const floretBase = isWhite
    ? tintColor(accentColor, 0.90)
    : mixVectors(accentColor, LINEAR_ROYAL_VIOLET, 0.36);
  const floretTip = isWhite
    ? tintColor(accentColor, 1.05)
    : mixVectors(accentColor, LINEAR_LAVENDER_TIP, 0.34);
  const frenchBractColor = mixVectors(accentColor, LINEAR_FRENCH_MAGENTA, 0.48);

  for (let s = 0; s < spikeCount; s++) {
    const frac = s / Math.max(1, spikeCount - 1);
    const az = s * GOLDEN_ANGLE + (rand() - 0.5) * 0.28 * irreg;
    const radialRing = Math.pow(frac, 0.65);

    const startR = moundRadiusX * lerp(0.05, 0.48, radialRing);
    const sx = Math.cos(az) * startR;
    const sz = Math.sin(az) * startR * (moundRadiusZ / Math.max(0.01, moundRadiusX));
    const sy = moundHeight * lerp(0.42, 0.28, radialRing);

    const outSpread = spreadX * lerp(0.14, 0.96, radialRing) * (0.86 + rand() * 0.28);
    const stalkPeakH = totalHeight * lerp(0.98, 0.66, radialRing * 0.65) * lerp(0.86, 1.06, rand());
    const tipX = Math.cos(az) * outSpread;
    const tipZ = Math.sin(az) * outSpread * (spreadZ / Math.max(0.01, spreadX));

    const stalkCurve: BezierPoints = {
      p0: [sx, sy, sz],
      p1: [lerp(sx, tipX, 0.26), lerp(sy, stalkPeakH, 0.44), lerp(sz, tipZ, 0.26)],
      p2: [lerp(sx, tipX, 0.68), lerp(sy, stalkPeakH, 0.82), lerp(sz, tipZ, 0.68)],
      p3: [tipX, stalkPeakH, tipZ],
    };

    const stalkR = clamp(totalHeight * 0.0050, 0.0020, 0.0038);
    appendCappedBezierTube(soil, {
      curve: stalkCurve,
      segments: lod === 0 ? 7 : 5,
      sides: 4,
      radiusStart: stalkR,
      radiusEnd: stalkR * 0.58,
      colorStart: stalkStartColor,
      colorEnd: stalkTipColor,
      windStart: 0.12,
      windEnd: 0.82,
    });

    if (lod <= 1) {
      const midStalk = sampleBezierPoint(stalkCurve, 0.48);
      const midTan = normalizeVector(midStalk.tangent);
      const { right: mr } = createOrthonormalBasis(midTan);
      for (const side of [-1, 1] as const) {
        const bDir = normalizeVector(addVectors(scaleVector(midTan, 0.72), scaleVector(mr, side * 0.58)));
        appendHighResBotanicalLeaf(foliage, {
          origin: midStalk.position,
          direction: bDir,
          length: baseLeafLen * 0.44,
          width: baseLeafWidth * 0.78,
          shape: 'lanceolate',
          rows: 3,
          cols: 2,
          arch: 0.08,
          droop: 0.04,
          cup: 0.10,
          vFold: 0.05,
          colorBase: foliageBase,
          colorTip: foliageTip,
          midribColor: silverMidrib,
          windBase: 0.42,
          windTip: 0.58,
        });
      }
    }

    if (spikeBloom <= 0.05) continue;

    // Continuous tightly-packed 3D lavender spike (zero segmented gaps!)
    const spikeSample = sampleBezierPoint(stalkCurve, 1);
    const spikeAxis = normalizeVector(addVectors(spikeSample.tangent, [0, 0.48, 0]));
    const spikeLen = totalHeight * lerp(0.11, isFrench ? 0.145 : 0.195, spikeBloom) * (0.86 + rand() * 0.24);
    const spikeStart = addVectors(spikeSample.position, scaleVector(spikeAxis, -spikeLen * 0.24));
    const spikeTop = addVectors(spikeStart, scaleVector(spikeAxis, spikeLen));

    appendClosedPole(petals, {
      start: spikeStart,
      end: spikeTop,
      radiusStart: stalkR * (isFrench ? 2.4 : 1.75),
      radiusEnd: stalkR * (isFrench ? 1.6 : 0.82),
      sides: 5,
      segments: 3,
      colorStart: calyxTint,
      colorEnd: floretBase,
      windStart: 0.78,
      windEnd: 0.94,
    });

    // 7 closely overlapping tiers on English lavender so spikes read lush and continuous
    const whorlTiers = isFrench
      ? (lod === 0 ? 6 : lod === 1 ? 4 : 3)
      : isWhite
        ? (lod === 0 ? 8 : lod === 1 ? 6 : 4)
        : (lod === 0 ? 7 : lod === 1 ? 5 : 3);
    const floretsPerTier = lod === 0 ? 5 : lod === 1 ? 4 : 3;
    const baseFloretSize = clamp(totalHeight * (isFrench ? 0.027 : 0.026), 0.011, 0.021);

    for (let w = 0; w < whorlTiers; w++) {
      const wt = w / Math.max(1, whorlTiers - 1);
      const wPos = mixVectors(spikeStart, spikeTop, wt);
      const profile = isFrench
        ? 0.90 + 0.22 * Math.sin(wt * Math.PI)
        : lerp(1.08, 0.52, Math.pow(wt, 1.35)) * (w === 0 ? 0.90 : 1.0);
      const ringR = stalkR * (isFrench ? 2.1 : 1.55) * profile;
      // Alternating open lip whorls and tight plump buds keeps triangle budget lean (~46k) while looking dense
      const isBudTier = isFrench || wt > 0.72 || w % 2 === 1;

      appendFloralVerticillaster(
        ctx,
        wPos,
        spikeAxis,
        ringR,
        floretsPerTier,
        baseFloretSize * profile,
        calyxTint,
        floretBase,
        floretTip,
        lerp(0.80, 0.96, wt),
        w * 0.85 + s,
        isBudTier,
      );
    }

    if (isFrench) {
      const { right: fr, up: fb } = createOrthonormalBasis(spikeAxis);
      const bractCount = lod === 2 ? 3 : 4;
      const bractLen = spikeLen * lerp(0.48, 0.64, rand());
      const bractWidth = bractLen * 0.46;
      for (let b = 0; b < bractCount; b++) {
        const bAng = (b / bractCount) * TAU + s * 0.9;
        const radial = addVectors(scaleVector(fr, Math.cos(bAng)), scaleVector(fb, Math.sin(bAng)));
        const bractDir = normalizeVector(addVectors(scaleVector(spikeAxis, 0.84), scaleVector(radial, 0.52)));
        appendHighResBotanicalLeaf(petals, {
          origin: addVectors(spikeTop, scaleVector(spikeAxis, -spikeLen * 0.06)),
          direction: bractDir,
          length: bractLen,
          width: bractWidth,
          shape: 'ovate',
          rows: lod === 0 ? 5 : 3,
          cols: lod === 0 ? 3 : 2,
          arch: 0.14,
          droop: -0.06,
          cup: 0.18,
          vFold: 0.06,
          twist: (rand() - 0.5) * 0.24,
          colorBase: floretBase,
          colorTip: frenchBractColor,
          midribColor: floretTip,
          windBase: 0.92,
          windTip: 1.0,
        });
      }
    }
  }
}

export function generateHerbPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as HerbVariant;
  const subType = recipe.parameters.subType ?? 'default';
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `herb-${variant}-${subType}-${recipe.lod}`));

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const ctx: HerbBuildContext = {
    recipe,
    rand,
    lod: recipe.lod,
    surface,
    foliage,
    petals,
    soil,
    primaryColor: srgbHexToLinear(recipe.parameters.primaryColor),
    secondaryColor: srgbHexToLinear(recipe.parameters.secondaryColor),
    accentColor: srgbHexToLinear(recipe.parameters.accentColor),
  };

  switch (variant) {
    case 'basil':
      buildBasil(ctx);
      break;
    case 'rosemary':
      buildRosemary(ctx);
      break;
    case 'mint':
      buildMint(ctx);
      break;
    case 'parsley':
      buildParsley(ctx);
      break;
    case 'coriander':
      buildCoriander(ctx);
      break;
    case 'lavender':
      buildLavender(ctx);
      break;
    case 'chamomile':
    case 'calendula':
    case 'lemongrass':
    case 'melissa':
    case 'thyme':
    case 'oregano':
    case 'marjoram':
    case 'sage':
    case 'bay-laurel':
    case 'ginger':
    case 'turmeric':
      buildMedicinalHerbProp(variant, ctx);
      break;
    default:
      buildMedicinalAlchemicalHerb(variant, ctx);
      break;
  }

  const meshes = [surface, foliage, petals, soil].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes);
  return meshes;
}
