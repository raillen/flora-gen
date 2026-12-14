import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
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
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';

export type MedicinalHerbVariant =
  | 'chamomile'
  | 'calendula'
  | 'lemongrass'
  | 'melissa'
  | 'thyme'
  | 'oregano'
  | 'marjoram'
  | 'sage'
  | 'bay-laurel'
  | 'ginger'
  | 'turmeric';

export interface MedicinalHerbBuildContext {
  readonly recipe: NaturePropRecipe;
  readonly rand: () => number;
  readonly lod: 0 | 1 | 2;
  readonly surface: PlantMeshBuffers<PropMeshSlot>;
  readonly foliage: PlantMeshBuffers<PropMeshSlot>;
  readonly petals: PlantMeshBuffers<PropMeshSlot>;
  readonly soil: PlantMeshBuffers<PropMeshSlot>;
  readonly primaryColor: Vector3Tuple;
  readonly secondaryColor: Vector3Tuple;
  readonly accentColor: Vector3Tuple;
}

// Calibrated linear-space botanical colors (never mix raw sRGB floats)
const LIN_WHITE_PETAL = srgbHexToLinear('#f7f2e4');
const LIN_WARM_SHADOW = srgbHexToLinear('#d6cbb4');
const LIN_HONEY_GOLD = srgbHexToLinear('#e8a414');
const LIN_SAFFRON_ORANGE = srgbHexToLinear('#eb7814');
const LIN_DEEP_MARIGOLD = srgbHexToLinear('#c6440c');
const LIN_LEAF_BRIGHT = srgbHexToLinear('#5aa234');
const LIN_CITRONELLA_BULB = srgbHexToLinear('#c8d48c');
const LIN_CITRONELLA_CREAM = srgbHexToLinear('#e8e2c2');
const LIN_WOOD_BARK = srgbHexToLinear('#5c422e');
const LIN_BAY_BERRY = srgbHexToLinear('#221c2a');
const LIN_BAY_CREAM = srgbHexToLinear('#e6d468');
const LIN_SAGE_SILVER = srgbHexToLinear('#8da896');
const LIN_TURMERIC_LIME = srgbHexToLinear('#84b848');
const LIN_ROOTLET_TAN = srgbHexToLinear('#8a724e');

function tintColor(color: ReadonlyVector3Tuple, factor: number): Vector3Tuple {
  return [
    clamp(color[0] * factor, 0, 1.25),
    clamp(color[1] * factor, 0, 1.25),
    clamp(color[2] * factor, 0, 1.25),
  ];
}

/**
 * 1A. Chamomile (`chamomile`)
 * Subtypes: german-chamomile | roman-cushion-chamomile | dyers-golden-chamomile.
 */
function buildChamomile(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'german-chamomile';
  const isRoman = subType === 'roman-cushion-chamomile';
  const isDyers = subType === 'dyers-golden-chamomile';

  const spreadX = recipe.parameters.width * (isRoman ? 0.56 : 0.48);
  const totalHeight = recipe.parameters.height * (isRoman ? 0.72 : 1.0);
  const irreg = recipe.parameters.irregularity;
  const bloomAmt = recipe.parameters.accentFactor;
  const detail = clamp(Math.round(recipe.parameters.detailCount * (isRoman ? 1.35 : 1.15)), 10, 30);

  const leafDark = tintColor(primaryColor, 0.76);
  const leafTip = mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.26);
  const stemBase = tintColor(secondaryColor, 0.78);
  const stemTip = mixVectors(secondaryColor, primaryColor, 0.45);
  const rayBaseCol = isDyers ? mixVectors(accentColor, LIN_HONEY_GOLD, 0.35) : LIN_WARM_SHADOW;
  const rayTipCol = isDyers ? accentColor : LIN_WHITE_PETAL;

  const appendChamomileHead = (center: Vector3Tuple, axis: Vector3Tuple, rad: number, windW: number): void => {
    const up = normalizeVector(axis);
    const frame = createOrthonormalBasis(up);

    appendSeamlessLatheSolid(surface, {
      center: addVectors(center, scaleVector(up, rad * (isRoman ? 0.16 : 0.24))),
      axis: up,
      height: rad * (isRoman ? 0.56 : 0.78),
      rings: lod === 0 ? 6 : 4,
      sides: lod === 0 ? 10 : 7,
      radiusFn: t => rad * (isDyers ? 0.42 : 0.38) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.02, 0.98), 0.72)), 0.78),
      colorFn: t => mixVectors(tintColor(LIN_HONEY_GOLD, 0.80), mixVectors(LIN_HONEY_GOLD, LIN_WHITE_PETAL, 0.16), t),
      wind: windW,
    });

    const rayCount = isDyers
      ? (lod === 0 ? 16 : lod === 1 ? 11 : 7)
      : (lod === 0 ? 11 : lod === 1 ? 8 : 6);
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * TAU + (rand() - 0.5) * 0.14;
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const pDir = normalizeVector(addVectors(scaleVector(radial, 0.94), scaleVector(up, isRoman ? -0.10 : -0.24)));
      appendHighResBotanicalLeaf(petals, {
        origin: addVectors(center, scaleVector(radial, rad * 0.24)),
        direction: pDir,
        length: rad * (isDyers ? 0.96 : 0.86),
        width: rad * (isDyers ? 0.24 : 0.30),
        shape: 'ovate',
        rows: lod === 0 ? 4 : 3,
        cols: 2,
        arch: 0.08,
        droop: isRoman ? 0.14 : 0.26,
        cup: 0.08,
        vFold: 0.02,
        colorBase: rayBaseCol,
        colorTip: rayTipCol,
        midribColor: rayTipCol,
        windBase: windW,
        windTip: windW,
      });
    }
  };

  const stems = lod === 0 ? detail : lod === 1 ? Math.max(7, Math.round(detail * 0.72)) : Math.max(5, Math.round(detail * 0.48));
  const clumpR = spreadX * 0.92;

  for (let s = 0; s < stems; s++) {
    const frac = s / Math.max(1, stems - 1);
    const az = s * GOLDEN_ANGLE + (rand() - 0.5) * 0.4 * irreg;
    const reach = clumpR * lerp(0.18, 0.96, Math.sqrt(frac));
    const stemH = totalHeight * lerp(0.62, 1.0, 1 - frac * 0.35 + (rand() - 0.5) * 0.15);
    const bx = Math.cos(az) * (isRoman ? 0.045 : 0.024);
    const bz = Math.sin(az) * (isRoman ? 0.045 : 0.024);
    const tx = Math.cos(az) * reach;
    const tz = Math.sin(az) * reach;

    const curve: BezierPoints = {
      p0: [bx, 0, bz],
      p1: [lerp(bx, tx, 0.28), stemH * (isRoman ? 0.28 : 0.40), lerp(bz, tz, 0.28)],
      p2: [lerp(bx, tx, 0.72), stemH * (isRoman ? 0.74 : 0.80), lerp(bz, tz, 0.72)],
      p3: [tx, stemH, tz],
    };

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 6 : 4,
      sides: 4,
      radiusStart: 0.0032,
      radiusEnd: 0.0016,
      colorStart: stemBase,
      colorEnd: stemTip,
      windStart: 0,
      windEnd: 0.74,
    });

    const leafNodes = isRoman ? (lod === 0 ? 5 : 3) : (lod === 0 ? 4 : 3);
    for (let ln = 0; ln < leafNodes; ln++) {
      const lt = lerp(0.14, 0.68, ln / Math.max(1, leafNodes - 1));
      const sp = sampleBezierPoint(curve, lt);
      const lYaw = az + (ln % 2 === 0 ? 0.95 : -0.95);
      const lDir = normalizeVector([Math.cos(lYaw) * 0.92, 0.34, Math.sin(lYaw) * 0.92]);
      const side = normalizeVector(crossProduct(lDir, [0, 1, 0]));
      const fLen = totalHeight * (isRoman ? 0.22 : 0.18);
      for (let p = 0; p < 3; p++) {
        const pOrigin = addVectors(sp.position, scaleVector(lDir, fLen * (0.25 + p * 0.28)));
        for (const sg of [-1, 1] as const) {
          const segDir = normalizeVector(addVectors(scaleVector(lDir, 0.56), scaleVector(side, sg * 0.82)));
          appendHighResBotanicalLeaf(foliage, {
            origin: pOrigin,
            direction: segDir,
            length: fLen * (0.50 - p * 0.08),
            width: fLen * 0.13,
            shape: 'lanceolate',
            rows: 3,
            cols: 1,
            arch: 0.12,
            droop: 0.20,
            cup: 0.06,
            vFold: 0.04,
            colorBase: leafDark,
            colorTip: leafTip,
            windBase: lt * 0.5,
            windTip: clamp(lt * 0.65 + 0.2, 0, 1),
          });
        }
      }
    }

    if (bloomAmt > 0.18) {
      const tip = sampleBezierPoint(curve, 1);
      const headAxis = normalizeVector([Math.cos(az) * 0.28, 0.96, Math.sin(az) * 0.28]);
      appendChamomileHead(tip.position, headAxis, clamp(totalHeight * (isDyers ? 0.092 : 0.072), 0.028, 0.056), 0.78);
    }
  }
}

/**
 * 1B. Calendula (`calendula`)
 * Subtypes: pot-calendula-orange | lemon-gold-calendula | crimson-heart-calendula.
 */
function buildCalendula(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'pot-calendula-orange';
  const isLemon = subType === 'lemon-gold-calendula';
  const isCrimsonHeart = subType === 'crimson-heart-calendula';

  const spreadX = recipe.parameters.width * 0.48;
  const totalHeight = recipe.parameters.height * 0.92;
  const irreg = recipe.parameters.irregularity;
  const bloomAmt = recipe.parameters.accentFactor;
  const baseStems = clamp(Math.round(recipe.parameters.detailCount * (isLemon ? 0.82 : 0.68)), 7, 20);
  const stems = lod === 0 ? baseStems : lod === 1 ? Math.max(5, Math.round(baseStems * 0.72)) : Math.max(3, Math.round(baseStems * 0.50));

  const leafDark = tintColor(primaryColor, 0.76);
  const leafTip = mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.26);
  const stemBase = tintColor(secondaryColor, 0.78);
  const stemTip = mixVectors(secondaryColor, primaryColor, 0.45);

  const appendCalendulaHead = (center: Vector3Tuple, axis: Vector3Tuple, rad: number, windW: number): void => {
    const up = normalizeVector(axis);
    const frame = createOrthonormalBasis(up);

    appendSeamlessLatheSolid(foliage, {
      center: addVectors(center, scaleVector(up, -rad * 0.12)),
      axis: up,
      height: rad * 0.34,
      rings: 4,
      sides: 8,
      radiusFn: t => rad * 0.54 * Math.sin(Math.PI * Math.pow(clamp(t, 0.05, 0.98), 0.72)),
      colorFn: t => mixVectors(leafDark, primaryColor, t),
      wind: windW,
    });

    const discBase = isCrimsonHeart ? srgbHexToLinear('#3e0e14') : LIN_DEEP_MARIGOLD;
    appendSeamlessLatheSolid(surface, {
      center: addVectors(center, scaleVector(up, rad * 0.08)),
      axis: up,
      height: rad * (isCrimsonHeart ? 0.30 : 0.24),
      rings: 4,
      sides: 9,
      radiusFn: t => rad * (isCrimsonHeart ? 0.42 : 0.34) * Math.sin(Math.PI * Math.pow(clamp(t, 0.04, 0.98), 0.72)),
      colorFn: t => mixVectors(discBase, isCrimsonHeart ? srgbHexToLinear('#6d181e') : accentColor, t * 0.75),
      wind: windW,
    });

    const layers = isCrimsonHeart ? (lod === 2 ? 2 : 2) : isLemon ? (lod === 2 ? 2 : 4) : (lod === 2 ? 2 : 3);
    const calBase = mixVectors(accentColor, isLemon ? LIN_HONEY_GOLD : LIN_DEEP_MARIGOLD, 0.36);
    const calMid = accentColor;
    const calTip = mixVectors(calMid, isLemon ? LIN_WHITE_PETAL : LIN_HONEY_GOLD, 0.38);

    for (let layer = 0; layer < layers; layer++) {
      const lf = layers > 1 ? layer / (layers - 1) : 0;
      const count = lod === 0 ? Math.round(lerp(18, 11, lf)) : Math.round(lerp(12, 8, lf));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + layer * 0.45 + (rand() - 0.5) * 0.10;
        const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
        const pitch = lerp(0.06, isCrimsonHeart ? 0.42 : 0.76, lf);
        const pDir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(up, Math.sin(pitch))));
        appendHighResBotanicalLeaf(petals, {
          origin: addVectors(center, addVectors(scaleVector(radial, rad * lerp(0.28, 0.12, lf)), scaleVector(up, rad * lf * 0.12))),
          direction: pDir,
          length: rad * lerp(0.96, 0.46, lf),
          width: rad * lerp(0.26, 0.18, lf),
          shape: 'ovate',
          rows: lod === 0 ? 4 : 3,
          cols: 2,
          arch: 0.16,
          droop: lerp(0.22, 0.04, lf),
          cup: 0.22,
          vFold: 0.04,
          colorBase: calBase,
          colorTip: lf > 0.5 ? calTip : calMid,
          midribColor: calMid,
          windBase: windW,
          windTip: windW,
        });
      }
    }
  };

  const clumpR = spreadX * 0.88;
  for (let s = 0; s < stems; s++) {
    const frac = s / Math.max(1, stems - 1);
    const az = s * GOLDEN_ANGLE + 0.6 + (rand() - 0.5) * 0.35 * irreg;
    const reach = clumpR * lerp(0.16, 0.88, Math.sqrt(frac));
    const stemH = totalHeight * lerp(0.60, 1.0, 1 - frac * 0.32);
    const bx = Math.cos(az) * 0.022;
    const bz = Math.sin(az) * 0.022;
    const tx = Math.cos(az) * reach;
    const tz = Math.sin(az) * reach;

    const curve: BezierPoints = {
      p0: [bx, 0, bz],
      p1: [lerp(bx, tx, 0.30), stemH * 0.38, lerp(bz, tz, 0.30)],
      p2: [lerp(bx, tx, 0.72), stemH * 0.76, lerp(bz, tz, 0.72)],
      p3: [tx, stemH, tz],
    };

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 6 : 4,
      sides: 5,
      radiusStart: 0.0055,
      radiusEnd: 0.0032,
      colorStart: stemBase,
      colorEnd: stemTip,
      windStart: 0,
      windEnd: 0.62,
    });

    const leaves = lod === 0 ? 5 : 3;
    for (let l = 0; l < leaves; l++) {
      const lt = lerp(0.14, 0.76, l / Math.max(1, leaves - 1));
      const sp = sampleBezierPoint(curve, lt);
      const lYaw = az + l * GOLDEN_ANGLE;
      const lDir = normalizeVector([Math.cos(lYaw) * 0.90, lerp(0.24, 0.48, lt), Math.sin(lYaw) * 0.90]);
      const lLen = clamp(totalHeight * 0.28, 0.085, 0.16) * lerp(1.12, 0.68, lt);
      appendHighResBotanicalLeaf(foliage, {
        origin: sp.position,
        direction: lDir,
        length: lLen,
        width: lLen * 0.38,
        shape: 'ovate',
        rows: lod === 0 ? 5 : 3,
        cols: lod === 0 ? 3 : 2,
        arch: 0.16,
        droop: 0.24,
        cup: 0.14,
        vFold: 0.08,
        colorBase: leafDark,
        colorTip: leafTip,
        windBase: lt * 0.45,
        windTip: clamp(lt * 0.65 + 0.2, 0, 1),
      });
    }

    if (bloomAmt > 0.18) {
      const tip = sampleBezierPoint(curve, 1);
      const headAxis = normalizeVector([Math.cos(az) * 0.38, 0.92, Math.sin(az) * 0.38]);
      appendCalendulaHead(tip.position, headAxis, clamp(totalHeight * (isLemon ? 0.145 : 0.135), 0.048, 0.086), 0.68);
    }
  }
}

/**
 * 2A. Lemongrass (`lemongrass`)
 * Subtypes: citronella-lemongrass | west-indian-culinary | red-stalk-lemongrass.
 */
function buildLemongrass(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'citronella-lemongrass';
  const isCulinary = subType === 'west-indian-culinary';
  const isRedStalk = subType === 'red-stalk-lemongrass';

  const spreadX = recipe.parameters.width * 0.50;
  const totalHeight = recipe.parameters.height * (isCulinary ? 0.88 : 1.0);
  const irreg = recipe.parameters.irregularity;
  const archAmt = recipe.parameters.formFactor;
  const baseStalks = clamp(Math.round(recipe.parameters.detailCount * (isCulinary ? 1.15 : isRedStalk ? 0.90 : 0.98)), 10, 30);
  const stalks = lod === 0 ? baseStalks : lod === 1 ? Math.max(8, Math.round(baseStalks * 0.70)) : Math.max(5, Math.round(baseStalks * 0.48));

  const grassBase = tintColor(primaryColor, 0.80);
  const grassTip = mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.28);
  const bulbLower = isRedStalk ? mixVectors(accentColor, LIN_CITRONELLA_CREAM, 0.35) : LIN_CITRONELLA_CREAM;
  const bulbUpper = isRedStalk ? mixVectors(accentColor, secondaryColor, 0.45) : mixVectors(secondaryColor, LIN_CITRONELLA_BULB, 0.45);
  const rMax = spreadX * 0.94;

  for (let s = 0; s < stalks; s++) {
    const frac = s / Math.max(1, stalks - 1);
    const az = s * GOLDEN_ANGLE + (rand() - 0.5) * 0.28 * irreg;
    const dist = lerp(0.012, rMax * (isCulinary ? 0.28 : 0.24), Math.sqrt(frac));
    const bx = Math.cos(az) * dist;
    const bz = Math.sin(az) * dist;

    const stalkH = totalHeight * lerp(isCulinary ? 0.28 : 0.24, isCulinary ? 0.38 : 0.34, rand());
    const stalkTilt = lerp(0.08, 0.42, frac);
    const stalkTop: Vector3Tuple = [bx + Math.cos(az) * stalkH * stalkTilt, stalkH, bz + Math.sin(az) * stalkH * stalkTilt];
    const stalkR = clamp(totalHeight * (isCulinary ? 0.017 : 0.014), 0.008, 0.020);
    appendCappedBezierTube(soil, {
      curve: {
        p0: [bx, 0, bz],
        p1: [lerp(bx, stalkTop[0], 0.35), stalkH * 0.36, lerp(bz, stalkTop[2], 0.35)],
        p2: [lerp(bx, stalkTop[0], 0.72), stalkH * 0.72, lerp(bz, stalkTop[2], 0.72)],
        p3: stalkTop,
      },
      segments: 5,
      sides: 6,
      radiusStart: stalkR * 1.18,
      radiusEnd: stalkR * 0.62,
      colorStart: bulbLower,
      colorEnd: bulbUpper,
      radiusProfile: t => 1.0 + (isCulinary ? 0.28 : 0.18) * Math.exp(-Math.pow((t - 0.22) / 0.20, 2)),
      windStart: 0,
      windEnd: 0.16,
    });

    const bladesPerStalk = isRedStalk ? (lod === 0 ? 5 : lod === 1 ? 3 : 2) : (lod === 0 ? 4 : lod === 1 ? 3 : 2);
    for (let b = 0; b < bladesPerStalk; b++) {
      const bFrac = b / Math.max(1, bladesPerStalk - 1);
      const bAz = az + (b - 1.5) * 0.42 + (rand() - 0.5) * 0.24;
      const pitch = lerp(0.95, 0.42, bFrac * 0.65 + frac * 0.35);
      const bDir = normalizeVector([Math.cos(bAz) * Math.cos(pitch), Math.sin(pitch), Math.sin(bAz) * Math.cos(pitch)]);
      const bLen = totalHeight * lerp(0.86, 0.62, bFrac) * (0.88 + rand() * 0.22);
      const bWidth = clamp(totalHeight * (isRedStalk ? 0.030 : 0.036), 0.018, 0.038);

      appendHighResBotanicalLeaf(foliage, {
        origin: mixVectors([bx, stalkH * 0.65, bz], stalkTop, bFrac * 0.8 + 0.2),
        direction: bDir,
        length: bLen,
        width: bWidth,
        shape: 'sword',
        rows: lod === 0 ? 8 : 5,
        cols: 2,
        arch: 0.24 + 0.14 * archAmt,
        droop: (isCulinary ? 0.38 : 0.48) + 0.24 * archAmt,
        cup: 0.08,
        vFold: 0.26,
        twist: (rand() - 0.5) * 0.35,
        colorBase: mixVectors(bulbUpper, grassBase, 0.58),
        colorTip: grassTip,
        midribColor: accentColor,
        windBase: 0.14,
        windTip: 0.92,
      });
    }
  }
}

/**
 * 2B. Lemon Balm / Melissa (`melissa`)
 * Subtypes: lemon-balm-melissa | golden-aurea-melissa | flowering-melissa.
 */
function buildMelissa(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, foliage, petals, soil, primaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'lemon-balm-melissa';
  const isGolden = subType === 'golden-aurea-melissa';
  const isFlowering = subType === 'flowering-melissa';

  const spreadX = recipe.parameters.width * 0.50;
  const totalHeight = recipe.parameters.height * (isFlowering ? 1.06 : 0.92);
  const irreg = recipe.parameters.irregularity;
  const baseStems = clamp(Math.round(recipe.parameters.detailCount * (isGolden ? 0.88 : 0.78)), 9, 24);
  const stems = lod === 0 ? baseStems : lod === 1 ? Math.max(6, Math.round(baseStems * 0.72)) : Math.max(4, Math.round(baseStems * 0.50));

  const melissaBase = tintColor(primaryColor, 0.78);
  const melissaTip = isGolden
    ? mixVectors(primaryColor, accentColor, 0.44)
    : mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.30);
  const rMax = spreadX * 0.90;

  for (let s = 0; s < stems; s++) {
    const frac = s / Math.max(1, stems - 1);
    const az = s * GOLDEN_ANGLE + 0.4 + (rand() - 0.5) * 0.36 * irreg;
    const reach = rMax * lerp(0.22, 0.92, Math.sqrt(frac));
    const stemH = totalHeight * lerp(0.62, 1.0, 1 - frac * 0.34);
    const bx = Math.cos(az) * 0.02;
    const bz = Math.sin(az) * 0.02;
    const tx = Math.cos(az) * reach;
    const tz = Math.sin(az) * reach;

    const curve: BezierPoints = {
      p0: [bx, 0, bz],
      p1: [lerp(bx, tx, 0.28), stemH * 0.38, lerp(bz, tz, 0.28)],
      p2: [lerp(bx, tx, 0.70), stemH * 0.76, lerp(bz, tz, 0.70)],
      p3: [tx, stemH, tz],
    };

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 6 : 4,
      sides: 4,
      radiusStart: 0.0044,
      radiusEnd: 0.0022,
      colorStart: melissaBase,
      colorEnd: melissaTip,
      windStart: 0,
      windEnd: 0.56,
    });

    const nodes = isGolden ? (lod === 0 ? 7 : 4) : (lod === 0 ? 6 : 4);
    for (let n = 0; n < nodes; n++) {
      const nt = lerp(0.14, 0.94, n / Math.max(1, nodes - 1));
      const sp = sampleBezierPoint(curve, nt);
      const basis = createOrthonormalBasis(sp.tangent);
      const pAng = az + n * Math.PI * 0.5;
      const lLen = clamp(totalHeight * (isGolden ? 0.26 : 0.24), 0.062, 0.12) * lerp(1.10, 0.56, nt);
      for (const side of [-1, 1] as const) {
        const lateral = addVectors(scaleVector(basis.right, Math.cos(pAng) * side), scaleVector(basis.up, Math.sin(pAng) * side));
        const lDir = normalizeVector(addVectors(scaleVector(lateral, 0.92), [0, lerp(0.14, 0.44, nt), 0]));
        appendHighResBotanicalLeaf(foliage, {
          origin: sp.position,
          direction: lDir,
          length: lLen,
          width: lLen * 0.86,
          shape: 'serrated',
          rows: lod === 0 ? 6 : 4,
          cols: lod === 0 ? 4 : 2,
          arch: 0.20,
          droop: 0.26,
          cup: -0.10,
          vFold: 0.14,
          colorBase: melissaBase,
          colorTip: melissaTip,
          midribColor: LIN_CITRONELLA_BULB,
          windBase: nt * 0.45,
          windTip: clamp(nt * 0.65 + 0.18, 0, 1),
          splitSeed: s * 3.9 + n * 1.7 + side,
        });
      }

      if (lod < 2 && nt > (isFlowering ? 0.36 : 0.56) && (isFlowering || (recipe.parameters.accentFactor > 0.35 && (s + n) % 2 === 0))) {
        const bloomPerNode = isFlowering ? 3 : 1;
        for (let bl = 0; bl < bloomPerNode; bl++) {
          const ba = pAng + bl * 2.1;
          appendSeamlessLatheSolid(petals, {
            center: addVectors(sp.position, [Math.cos(ba) * 0.012, 0.012, Math.sin(ba) * 0.012]),
            axis: [Math.cos(ba), 0.7, Math.sin(ba)],
            height: isFlowering ? 0.024 : 0.018,
            rings: 3,
            sides: 5,
            radiusFn: rt => (isFlowering ? 0.0085 : 0.0065) * Math.sin(rt * Math.PI),
            colorFn: () => (isFlowering ? accentColor : LIN_WHITE_PETAL),
            wind: nt * 0.55,
          });
        }
      }
    }
  }
}

/** Shared builder for Mediterranean woody Lamiaceae subshrubs (Thyme, Oregano, Marjoram). */
function buildLamiaceaeSubshrub(
  ctx: MedicinalHerbBuildContext,
  species: 'thyme' | 'oregano' | 'marjoram',
  heightScale: number,
  spreadScale: number,
  shootMul: number,
  leafPairsHigh: number,
  leafLenRatio: number,
  leafWidthRatio: number,
  bloomMul: number,
): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const spreadX = recipe.parameters.width * 0.52 * spreadScale;
  const totalHeight = recipe.parameters.height * heightScale;
  const irreg = recipe.parameters.irregularity;
  const bloomRate = clamp(recipe.parameters.accentFactor * bloomMul, 0, 1);

  const barkDark = tintColor(secondaryColor, 0.74);
  const barkMid = secondaryColor;
  const leafDark = tintColor(primaryColor, 0.78);
  const leafTip = species === 'marjoram'
    ? mixVectors(primaryColor, LIN_SAGE_SILVER, 0.34)
    : mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.22);
  const flowerBase = tintColor(accentColor, 0.86);
  const flowerTip = mixVectors(accentColor, LIN_WHITE_PETAL, 0.25);

  const woodyCount = lod === 0 ? 8 : 5;
  const woodyTips: { pos: Vector3Tuple; az: number; isInner: boolean }[] = [];
  for (let w = 0; w < woodyCount; w++) {
    const isInner = w < 3;
    const az = w * GOLDEN_ANGLE + (rand() - 0.5) * 0.35;
    const reach = spreadX * (isInner ? lerp(0.04, 0.16, rand()) : lerp(0.20, 0.38, rand()));
    const wy = totalHeight * (isInner ? lerp(0.12, 0.22, rand()) : lerp(0.08, 0.16, rand()));
    const curve: BezierPoints = {
      p0: [0, 0.008, 0],
      p1: [Math.cos(az) * reach * 0.38, wy * 0.62, Math.sin(az) * reach * 0.38],
      p2: [Math.cos(az) * reach * 0.74, wy * 0.88, Math.sin(az) * reach * 0.74],
      p3: [Math.cos(az) * reach, wy, Math.sin(az) * reach],
    };
    appendCappedBezierTube(surface, {
      curve,
      segments: 4,
      sides: 5,
      radiusStart: 0.0075,
      radiusEnd: 0.0038,
      colorStart: barkDark,
      colorEnd: barkMid,
      windStart: 0,
      windEnd: 0.08,
    });
    woodyTips.push({ pos: curve.p3, az, isInner });
  }

  const baseShoots = clamp(Math.round(recipe.parameters.detailCount * shootMul), 12, 34);
  const shootCount = lod === 0 ? baseShoots : lod === 1 ? Math.max(9, Math.round(baseShoots * 0.68)) : Math.max(6, Math.round(baseShoots * 0.48));
  const isThyme = species === 'thyme';
  const isOregano = species === 'oregano';

  for (let s = 0; s < shootCount; s++) {
    const parent = woodyTips[s % woodyTips.length]!;
    const frac = s / Math.max(1, shootCount - 1);
    const az = parent.az + (rand() - 0.5) * 1.35;
    const outReach = spreadX * (parent.isInner
      ? lerp(0.08, 0.34, rand())
      : lerp(0.22, isThyme ? 0.64 : 0.54, frac * 0.55 + 0.45 * rand()));
    const shootH = totalHeight * (parent.isInner
      ? lerp(0.68, 1.0, rand())
      : lerp(0.46, 0.86, 1 - frac * 0.30));

    const sx = parent.pos[0];
    const sy = parent.pos[1];
    const sz = parent.pos[2];
    const ex = sx + Math.cos(az) * outReach;
    const ez = sz + Math.sin(az) * outReach;
    const ey = Math.min(totalHeight, sy + shootH * (isThyme ? 0.78 : 0.90));

    const curve: BezierPoints = {
      p0: [sx, sy, sz],
      p1: [lerp(sx, ex, 0.38), sy + (ey - sy) * 0.44, lerp(sz, ez, 0.38)],
      p2: [lerp(sx, ex, 0.76), sy + (ey - sy) * 0.88, lerp(sz, ez, 0.76)],
      p3: [ex, ey, ez],
    };

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 6 : 4,
      sides: 4,
      radiusStart: isThyme ? 0.0024 : 0.0034,
      radiusEnd: isThyme ? 0.0012 : 0.0018,
      colorStart: barkMid,
      colorEnd: mixVectors(barkMid, primaryColor, 0.55),
      windStart: 0.08,
      windEnd: 0.58,
    });

    const pairs = lod === 0 ? leafPairsHigh : Math.max(4, Math.round(leafPairsHigh * 0.6));
    const leafLen = clamp(totalHeight * leafLenRatio, 0.018, 0.068);
    const leafW = leafLen * leafWidthRatio;

    for (let p = 0; p < pairs; p++) {
      const pt = lerp(0.12, 0.94, p / Math.max(1, pairs - 1));
      const sp = sampleBezierPoint(curve, pt);
      const basis = createOrthonormalBasis(sp.tangent);
      const ang = az + p * Math.PI * 0.5 + (rand() - 0.5) * 0.2 * irreg;

      for (const side of [-1, 1] as const) {
        const radial = addVectors(scaleVector(basis.right, Math.cos(ang) * side), scaleVector(basis.up, Math.sin(ang) * side));
        const lDir = normalizeVector(addVectors(scaleVector(radial, 0.88), scaleVector(sp.tangent, 0.42)));
        appendHighResBotanicalLeaf(foliage, {
          origin: sp.position,
          direction: lDir,
          length: leafLen * lerp(1.08, 0.65, pt),
          width: leafW * lerp(1.08, 0.65, pt),
          shape: 'ovate',
          rows: lod === 0 ? 4 : 3,
          cols: 2,
          arch: 0.14,
          droop: 0.14,
          cup: 0.10,
          vFold: 0.08,
          colorBase: leafDark,
          colorTip: leafTip,
          windBase: pt * 0.4,
          windTip: clamp(pt * 0.55 + 0.16, 0, 1),
        });
      }
    }

    if (bloomRate > 0.22 && (s % 2 === 0 || rand() < bloomRate * 0.82)) {
      const tip = sampleBezierPoint(curve, 1);
      const tipAxis = normalizeVector(addVectors(tip.tangent, [0, 0.7, 0]));
      const buds = isOregano ? (lod === 0 ? 5 : 3) : (lod === 0 ? 4 : 2);
      for (let b = 0; b < buds; b++) {
        const ba = (b / buds) * TAU + s;
        const dist = isThyme ? 0.010 : 0.018;
        const bPos = addVectors(tip.position, [Math.cos(ba) * dist, (b % 2) * 0.010, Math.sin(ba) * dist]);
        appendSeamlessLatheSolid(petals, {
          center: bPos,
          axis: tipAxis,
          height: isOregano ? 0.026 : species === 'marjoram' ? 0.019 : 0.015,
          rings: 4,
          sides: 6,
          radiusFn: rt => (isOregano ? 0.011 : species === 'marjoram' ? 0.010 : 0.0075) * Math.sin(Math.PI * Math.pow(clamp(rt, 0.04, 0.96), 0.72)),
          colorFn: rt => mixVectors(flowerBase, flowerTip, rt),
          wind: 0.64,
        });
      }
    }
  }
}

/** 3A. Thyme (`thyme`) — garden-thyme | lemon-gold-thyme | creeping-lilac-thyme. */
function buildThyme(ctx: MedicinalHerbBuildContext): void {
  const subType = ctx.recipe.parameters.subType ?? 'garden-thyme';
  const isLemon = subType === 'lemon-gold-thyme';
  const isCreeping = subType === 'creeping-lilac-thyme';
  buildLamiaceaeSubshrub(
    ctx,
    'thyme',
    isCreeping ? 0.62 : isLemon ? 1.08 : 1.0,
    isCreeping ? 1.32 : 1.0,
    isCreeping ? 1.75 : isLemon ? 1.35 : 1.55,
    isCreeping ? 11 : isLemon ? 9 : 10,
    isLemon ? 0.098 : 0.086,
    isLemon ? 0.72 : 0.62,
    isCreeping ? 1.35 : 1.0,
  );
}

/** 3B. Oregano (`oregano`) — mediterranean-oregano | greek-flowering-oregano | golden-oregano. */
function buildOregano(ctx: MedicinalHerbBuildContext): void {
  const subType = ctx.recipe.parameters.subType ?? 'mediterranean-oregano';
  const isGreek = subType === 'greek-flowering-oregano';
  const isGolden = subType === 'golden-oregano';
  buildLamiaceaeSubshrub(
    ctx,
    'oregano',
    isGreek ? 1.24 : isGolden ? 0.92 : 1.12,
    isGolden ? 1.18 : 1.0,
    isGreek ? 1.25 : 1.12,
    isGolden ? 8 : 7,
    isGolden ? 0.165 : 0.155,
    0.84,
    isGreek ? 1.45 : isGolden ? 0.55 : 1.0,
  );
}

/** 3C. Marjoram (`marjoram`) — sweet-marjoram | knotted-pot-marjoram | silver-marjoram. */
function buildMarjoram(ctx: MedicinalHerbBuildContext): void {
  const subType = ctx.recipe.parameters.subType ?? 'sweet-marjoram';
  const isKnotted = subType === 'knotted-pot-marjoram';
  const isSilver = subType === 'silver-marjoram';
  buildLamiaceaeSubshrub(
    ctx,
    'marjoram',
    isKnotted ? 0.88 : isSilver ? 1.08 : 1.0,
    isSilver ? 1.14 : 0.96,
    isKnotted ? 1.28 : 1.10,
    isKnotted ? 8 : 7,
    0.145,
    0.86,
    isKnotted ? 1.50 : 1.0,
  );
}

/** 8. Sage (`sage`) — silver-sage | purple-sage | tricolor-sage. */
function buildSage(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'silver-sage';
  const isPurple = subType === 'purple-sage';
  const isTricolor = subType === 'tricolor-sage';

  const spreadX = recipe.parameters.width * 0.50;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const bloomAmt = recipe.parameters.accentFactor;
  const detail = clamp(Math.round(recipe.parameters.detailCount), 8, 22);

  const rawShoots = isPurple ? Math.round(detail * 1.12) : isTricolor ? Math.round(detail * 0.88) : Math.round(detail * 0.96);
  const shoots = lod === 0 ? rawShoots : lod === 1 ? Math.max(7, Math.round(rawShoots * 0.70)) : Math.max(4, Math.round(rawShoots * 0.48));
  const hMax = totalHeight * (isPurple ? 1.04 : isTricolor ? 0.84 : 0.96);
  const rMax = spreadX * (isTricolor ? 1.06 : isPurple ? 0.96 : 0.92);

  const sageBase = tintColor(primaryColor, 0.80);
  const sageTip = isTricolor
    ? mixVectors(secondaryColor, LIN_WHITE_PETAL, 0.36)
    : mixVectors(primaryColor, LIN_SAGE_SILVER, isPurple ? 0.22 : 0.34);
  const spikeCol = accentColor;

  appendClosedPole(surface, {
    start: [0, 0, 0],
    end: [0, hMax * 0.14, 0],
    radiusStart: 0.018,
    radiusEnd: 0.012,
    sides: 7,
    segments: 3,
    colorStart: tintColor(LIN_WOOD_BARK, 0.76),
    colorEnd: LIN_WOOD_BARK,
    windStart: 0,
    windEnd: 0.04,
  });

  for (let s = 0; s < shoots; s++) {
    const frac = s / Math.max(1, shoots - 1);
    const isCenter = s < Math.max(3, Math.round(shoots * (isPurple ? 0.42 : isTricolor ? 0.28 : 0.36)));
    const az = s * GOLDEN_ANGLE + (rand() - 0.5) * 0.36 * irreg;
    const reach = rMax * (isCenter ? lerp(0.18, 0.40, rand()) : lerp(0.45, 0.94, frac));
    const stemH = hMax * (isCenter ? lerp(0.68, 0.90, rand()) : lerp(0.42, 0.68, rand()));
    const bx = Math.cos(az) * 0.016;
    const bz = Math.sin(az) * 0.016;
    const tx = Math.cos(az) * reach;
    const tz = Math.sin(az) * reach;

    const curve: BezierPoints = {
      p0: [bx, hMax * 0.08, bz],
      p1: [lerp(bx, tx, 0.28), stemH * 0.42, lerp(bz, tz, 0.28)],
      p2: [lerp(bx, tx, 0.70), stemH * 0.78, lerp(bz, tz, 0.70)],
      p3: [tx, stemH, tz],
    };

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 6 : 4,
      sides: 5,
      radiusStart: 0.0052,
      radiusEnd: 0.0026,
      colorStart: LIN_WOOD_BARK,
      colorEnd: sageTip,
      windStart: 0.04,
      windEnd: 0.54,
    });

    const pairs = lod === 0 ? (isPurple ? 6 : 5) : 4;
    const leafLen = clamp(hMax * (isTricolor ? 0.24 : 0.22), 0.072, 0.14);
    const leafWidthRatio = isTricolor ? 0.54 : 0.44;
    for (let p = 0; p < pairs; p++) {
      const pt = lerp(0.18, 0.94, p / Math.max(1, pairs - 1));
      const sp = sampleBezierPoint(curve, pt);
      const basis = createOrthonormalBasis(sp.tangent);
      const pAng = az + p * Math.PI * 0.5;
      for (const side of [-1, 1] as const) {
        const lateral = addVectors(scaleVector(basis.right, Math.cos(pAng) * side), scaleVector(basis.up, Math.sin(pAng) * side));
        const lDir = normalizeVector(addVectors(scaleVector(lateral, 0.90), [0, lerp(0.22, 0.52, pt), 0]));
        const varTip = isTricolor && (p + s) % 3 === 0 ? mixVectors(accentColor, LIN_WHITE_PETAL, 0.42) : sageTip;
        appendHighResBotanicalLeaf(foliage, {
          origin: sp.position,
          direction: lDir,
          length: leafLen * lerp(1.08, 0.62, pt),
          width: leafLen * leafWidthRatio * lerp(1.08, 0.62, pt),
          shape: 'lanceolate',
          rows: lod === 0 ? 6 : 4,
          cols: lod === 0 ? 4 : 2,
          arch: 0.16,
          droop: 0.24,
          cup: 0.08,
          vFold: 0.10,
          colorBase: sageBase,
          colorTip: varTip,
          midribColor: LIN_WHITE_PETAL,
          windBase: pt * 0.45,
          windTip: clamp(pt * 0.62 + 0.18, 0, 1),
        });
      }
    }

    if (isCenter && bloomAmt > 0.28) {
      const tip = sampleBezierPoint(curve, 1).position;
      const spikeLift = isPurple ? 0.34 : isTricolor ? 0.22 : 0.30;
      const spikeTop: Vector3Tuple = [tip[0] + Math.cos(az) * 0.04, Math.min(hMax * 1.14, tip[1] + hMax * spikeLift), tip[2] + Math.sin(az) * 0.04];
      appendClosedPole(soil, {
        start: tip,
        end: spikeTop,
        radiusStart: 0.0032,
        radiusEnd: 0.0016,
        sides: 4,
        segments: 3,
        colorStart: sageBase,
        colorEnd: mixVectors(sageBase, spikeCol, 0.5),
        windStart: 0.52,
        windEnd: 0.84,
      });
      const whorls = lod === 0 ? (isPurple ? 6 : isTricolor ? 4 : 5) : 3;
      for (let w = 0; w < whorls; w++) {
        const wt = (w + 0.3) / (whorls + 0.2);
        const wPos = mixVectors(tip, spikeTop, wt);
        const perWhorl = lod === 0 ? 5 : 3;
        for (let f = 0; f < perWhorl; f++) {
          const fa = (f / perWhorl) * TAU + w * 0.7;
          const fDir = normalizeVector([Math.cos(fa) * 0.86, 0.42, Math.sin(fa) * 0.86]);
          appendSeamlessLatheSolid(petals, {
            center: addVectors(wPos, scaleVector(fDir, 0.015)),
            axis: fDir,
            height: 0.026 * lerp(1.06, 0.58, wt),
            rings: 4,
            sides: 5,
            radiusFn: rt => 0.0085 * lerp(1.06, 0.58, wt) * Math.sin(rt * Math.PI),
            colorFn: rt => mixVectors(tintColor(spikeCol, 0.78), mixVectors(spikeCol, LIN_WHITE_PETAL, 0.22), rt),
            wind: lerp(0.56, 0.86, wt),
          });
        }
      }
    }
  }
}

/** 9. Bay Laurel (`bay-laurel`) — bay-laurel-classic | fruiting-bay-laurel | golden-bay-laurel. */
function buildBayLaurel(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'bay-laurel-classic';
  const isFruiting = subType === 'fruiting-bay-laurel';
  const isGolden = subType === 'golden-bay-laurel';

  const spreadX = recipe.parameters.width * 0.50;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const bloomAmt = recipe.parameters.accentFactor;
  const detail = clamp(Math.round(recipe.parameters.detailCount), 8, 22);

  const rawBranches = isFruiting
    ? Math.max(9, Math.round(detail * 0.68))
    : isGolden
      ? Math.max(6, Math.round(detail * 0.50))
      : Math.max(7, Math.round(detail * 0.58));
  const branches = lod === 0 ? rawBranches : lod === 1 ? Math.max(5, Math.round(rawBranches * 0.72)) : Math.max(4, Math.round(rawBranches * 0.50));
  const hMax = totalHeight * (isGolden ? 1.10 : 1.0);
  const rMax = spreadX * (isFruiting ? 0.96 : isGolden ? 0.72 : 0.84);
  const bayLeafBase = tintColor(primaryColor, 0.78);
  const bayLeafTip = mixVectors(primaryColor, LIN_LEAF_BRIGHT, isGolden ? 0.42 : 0.24);
  const barkCol = secondaryColor;

  const trunkH = hMax * (isGolden ? 0.20 : 0.17);
  appendClosedPole(surface, {
    start: [0, 0, 0],
    end: [0, trunkH, 0],
    radiusStart: clamp(hMax * 0.024, 0.015, 0.028),
    radiusEnd: clamp(hMax * 0.016, 0.010, 0.020),
    sides: 7,
    segments: 4,
    colorStart: tintColor(barkCol, 0.74),
    colorEnd: barkCol,
    barkFlutes: 4,
    barkAmplitude: 0.08,
    windStart: 0,
    windEnd: 0.08,
  });

  for (let b = 0; b < branches; b++) {
    const frac = b / Math.max(1, branches - 1);
    const isLeader = b < 2;
    const az = b * GOLDEN_ANGLE + 0.5 + (rand() - 0.5) * 0.34 * irreg;
    const reach = rMax * (isLeader ? lerp(0.14, 0.26, rand()) : lerp(0.36, 0.84, frac));
    const bH = hMax * (isLeader ? lerp(0.86, 1.0, rand()) : lerp(0.54, 0.88, rand()));
    const tx = Math.cos(az) * reach;
    const tz = Math.sin(az) * reach;

    const curve: BezierPoints = {
      p0: [0, trunkH * lerp(0.58, 0.98, frac), 0],
      p1: [tx * 0.32, lerp(trunkH, bH, 0.38), tz * 0.32],
      p2: [tx * 0.72, lerp(trunkH, bH, 0.78), tz * 0.72],
      p3: [tx, bH, tz],
    };

    appendCappedBezierTube(isLeader ? surface : soil, {
      curve,
      segments: lod === 0 ? 7 : 4,
      sides: 5,
      radiusStart: clamp(hMax * 0.012, 0.006, 0.014),
      radiusEnd: 0.0032,
      colorStart: barkCol,
      colorEnd: mixVectors(barkCol, bayLeafBase, 0.45),
      windStart: 0.08,
      windEnd: 0.62,
    });

    const leaves = lod === 0 ? (isFruiting ? 14 : 13) : lod === 1 ? 9 : 6;
    const leafLen = clamp(hMax * (isGolden ? 0.155 : 0.145), 0.082, 0.142);
    const leafWidthRatio = isGolden ? 0.42 : 0.50;
    for (let l = 0; l < leaves; l++) {
      const lt = lerp(0.10, 0.98, l / Math.max(1, leaves - 1));
      const sp = sampleBezierPoint(curve, lt);
      const lAng = az + l * GOLDEN_ANGLE;
      const lDir = normalizeVector([Math.cos(lAng) * 0.88, lerp(0.18, 0.60, lt), Math.sin(lAng) * 0.88]);
      appendHighResBotanicalLeaf(foliage, {
        origin: sp.position,
        direction: lDir,
        length: leafLen * lerp(1.08, 0.72, lt),
        width: leafLen * leafWidthRatio * lerp(1.08, 0.72, lt),
        shape: 'ovate',
        rows: lod === 0 ? 6 : 4,
        cols: lod === 0 ? 4 : 2,
        arch: 0.14,
        droop: 0.16,
        cup: 0.08,
        vFold: 0.14,
        twist: (rand() - 0.5) * 0.28,
        colorBase: bayLeafBase,
        colorTip: bayLeafTip,
        midribColor: LIN_CITRONELLA_BULB,
        windBase: lt * 0.45,
        windTip: clamp(lt * 0.68 + 0.16, 0, 1),
      });

      const showFruitOrBud = isFruiting ? (l % 2 === 1 && bloomAmt > 0.20) : (l % 4 === 2 && bloomAmt > 0.35);
      if (lod < 2 && showFruitOrBud) {
        const isBerry = isFruiting || (b + l) % 3 === 0;
        const clusterCount = isFruiting ? 2 : 1;
        for (let c = 0; c < clusterCount; c++) {
          const cAng = lAng + c * 0.65;
          appendSeamlessLatheSolid(petals, {
            center: addVectors(sp.position, [Math.cos(cAng) * 0.017, 0.008 - c * 0.006, Math.sin(cAng) * 0.017]),
            axis: [0, 1, 0],
            height: isBerry ? 0.019 : 0.012,
            rings: 4,
            sides: 6,
            radiusFn: rt => (isBerry ? 0.0082 : 0.006) * Math.sin(rt * Math.PI),
            colorFn: () => (isBerry ? (isFruiting ? accentColor : LIN_BAY_BERRY) : LIN_BAY_CREAM),
            wind: lt * 0.5,
          });
        }
      }
    }
  }
}

/** Shared helper: builds a multi-fingered knobby branching spice rhizome resting organically on y = 0. */
function appendSpiceRhizome(
  surface: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
  rand: () => number,
  lod: 0 | 1 | 2,
  spreadX: number,
  scale: number,
  skinColor: ReadonlyVector3Tuple,
  isTurmeric: boolean,
  phase: number,
): void {
  const skinDark = tintColor(skinColor, 0.72);
  const skinLight = tintColor(skinColor, 1.12);
  const fingers = lod === 0 ? 6 : 4;
  const baseR = clamp(spreadX * 0.088 * scale, 0.022, 0.044);

  appendSeamlessLatheSolid(surface, {
    center: [0, baseR * 0.92, 0],
    axis: [Math.cos(phase), 0.12, Math.sin(phase)],
    height: baseR * 4.4,
    rings: lod === 0 ? 10 : 6,
    sides: lod === 0 ? 10 : 7,
    radiusFn: (t, a) => {
      const ringBand = 1 + 0.14 * Math.sin(t * Math.PI * 7) * Math.sin(t * Math.PI);
      const swell = 0.76 + 0.34 * Math.sin(t * Math.PI * 1.6);
      const oval = 0.88 + 0.12 * Math.cos(a * 2);
      return baseR * Math.sin(Math.PI * Math.pow(clamp(t, 0.02, 0.98), 0.65)) * ringBand * swell * oval;
    },
    colorFn: t => mixVectors(skinDark, skinLight, 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * Math.PI * 7))),
    wind: 0,
  });

  const handAngles = isTurmeric ? [0.15, 0.95, 2.25, 3.65, 4.85] : [-0.25, 0.62, 1.55, 2.85, 4.15];
  const activeFingers = Math.min(fingers, handAngles.length);
  for (let f = 0; f < activeFingers; f++) {
    const a = phase + handAngles[f]! + (rand() - 0.5) * 0.32;
    const len = baseR * (isTurmeric ? lerp(2.2, 4.0, rand()) : lerp(2.4, 4.4, rand()));
    const rStart = baseR * (isTurmeric ? 0.72 : 0.82);
    const startPt: Vector3Tuple = [Math.cos(a) * baseR * 0.65, baseR * 0.82, Math.sin(a) * baseR * 0.65];
    const bendA = a + (f % 2 === 0 ? 0.34 : -0.30);
    const endPt: Vector3Tuple = [Math.cos(bendA) * (baseR * 0.65 + len), baseR * (0.62 + (f % 2) * 0.34), Math.sin(bendA) * (baseR * 0.65 + len)];

    const fingerCurve: BezierPoints = {
      p0: startPt,
      p1: [lerp(startPt[0], endPt[0], 0.38), baseR * 1.12, lerp(startPt[2], endPt[2], 0.38)],
      p2: [lerp(startPt[0], endPt[0], 0.74), baseR * 0.76, lerp(startPt[2], endPt[2], 0.74)],
      p3: endPt,
    };
    appendCappedBezierTube(surface, {
      curve: fingerCurve,
      segments: lod === 0 ? 9 : 5,
      sides: lod === 0 ? 8 : 6,
      radiusStart: rStart,
      radiusEnd: rStart * 0.62,
      colorStart: skinDark,
      colorEnd: skinLight,
      radiusProfile: t => {
        const rings = 1 + 0.16 * Math.sin(t * Math.PI * 8);
        const knobTip = t > 0.72 ? 1.22 : 1.0;
        return rings * knobTip * (t > 0.92 ? 0.58 : 1.0);
      },
      windStart: 0,
      windEnd: 0,
    });

    if (lod < 2 && f < 3) {
      const knStart = sampleBezierPoint(fingerCurve, 0.55).position;
      const knAng = bendA + (f % 2 === 0 ? 0.82 : -0.82);
      const knLen = baseR * lerp(1.6, 2.4, rand());
      const knEnd: Vector3Tuple = [knStart[0] + Math.cos(knAng) * knLen, baseR * 0.88, knStart[2] + Math.sin(knAng) * knLen];
      appendCappedBezierTube(surface, {
        curve: {
          p0: knStart,
          p1: [lerp(knStart[0], knEnd[0], 0.45), baseR * 1.06, lerp(knStart[2], knEnd[2], 0.45)],
          p2: [lerp(knStart[0], knEnd[0], 0.80), baseR * 0.96, lerp(knStart[2], knEnd[2], 0.80)],
          p3: knEnd,
        },
        segments: 5,
        sides: 6,
        radiusStart: rStart * 0.68,
        radiusEnd: rStart * 0.52,
        colorStart: skinDark,
        colorEnd: skinLight,
        windStart: 0,
        windEnd: 0,
      });
    }

    if (lod < 2 && f % 2 === 0) {
      const rEnd: Vector3Tuple = [endPt[0] + Math.cos(bendA + 0.5) * 0.045, 0.002, endPt[2] + Math.sin(bendA + 0.5) * 0.045];
      appendClosedPole(soil, {
        start: [endPt[0], baseR * 0.35, endPt[2]],
        end: rEnd,
        radiusStart: 0.0026,
        radiusEnd: 0.0012,
        sides: 4,
        segments: 2,
        colorStart: LIN_ROOTLET_TAN,
        colorEnd: tintColor(LIN_ROOTLET_TAN, 0.78),
        windStart: 0,
        windEnd: 0,
      });
    }
  }
}

/** 10. Ginger (`ginger`) — fresh-ginger | shampoo-pinecone-ginger | variegated-ginger. */
function buildGinger(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'fresh-ginger';
  const isShampoo = subType === 'shampoo-pinecone-ginger';
  const isVariegated = subType === 'variegated-ginger';

  const spreadX = recipe.parameters.width * 0.48;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const bloomAmt = recipe.parameters.accentFactor;
  const detail = clamp(Math.round(recipe.parameters.detailCount), 8, 22);

  const leafDark = tintColor(primaryColor, 0.76);
  const leafTip = isVariegated
    ? mixVectors(primaryColor, LIN_HONEY_GOLD, 0.44)
    : mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.24);
  const skinCol = secondaryColor;
  const torchCol = accentColor;

  appendSpiceRhizome(surface, soil, rand, lod, spreadX, isShampoo ? 1.08 : 1.0, skinCol, false, 0.3);

  const rawReeds = isShampoo
    ? Math.max(8, Math.round(detail * 0.74))
    : isVariegated
      ? Math.max(6, Math.round(detail * 0.58))
      : Math.max(7, Math.round(detail * 0.66));
  const reeds = lod === 0 ? rawReeds : lod === 1 ? Math.max(4, Math.round(rawReeds * 0.72)) : Math.max(3, Math.round(rawReeds * 0.50));
  const hMax = totalHeight * (isVariegated ? 0.90 : isShampoo ? 1.06 : 1.0);
  const rMax = spreadX * (isVariegated ? 0.86 : 0.78);

  for (let r = 0; r < reeds; r++) {
    const az = r * GOLDEN_ANGLE + (rand() - 0.5) * 0.32 * irreg;
    const baseDist = 0.025 + rand() * 0.055;
    const reedH = hMax * lerp(0.70, 1.0, r === 0 ? 1 : rand());
    const reach = rMax * lerp(0.24, 0.62, r / Math.max(1, reeds - 1));
    const bx = Math.cos(az) * baseDist;
    const bz = Math.sin(az) * baseDist;
    const tx = bx + Math.cos(az) * reach;
    const tz = bz + Math.sin(az) * reach;

    const curve: BezierPoints = {
      p0: [bx, 0.03, bz],
      p1: [lerp(bx, tx, 0.24), reedH * 0.36, lerp(bz, tz, 0.24)],
      p2: [lerp(bx, tx, 0.68), reedH * 0.76, lerp(bz, tz, 0.68)],
      p3: [tx, reedH, tz],
    };

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 8 : 5,
      sides: 5,
      radiusStart: 0.0085,
      radiusEnd: 0.0036,
      colorStart: mixVectors(skinCol, leafDark, 0.45),
      colorEnd: leafTip,
      windStart: 0.02,
      windEnd: 0.68,
    });

    const leaves = lod === 0 ? (isVariegated ? 7 : 8) : 5;
    const planeSide: Vector3Tuple = [-Math.sin(az), 0, Math.cos(az)];
    const widthRatio = isVariegated ? 0.30 : 0.21;
    for (let l = 0; l < leaves; l++) {
      const lt = lerp(0.24, 0.96, l / Math.max(1, leaves - 1));
      const sp = sampleBezierPoint(curve, lt);
      const sideSign = l % 2 === 0 ? 1 : -1;
      const lDir = normalizeVector(addVectors(scaleVector(planeSide, sideSign * 0.88), [Math.cos(az) * 0.25, lerp(0.28, 0.46, lt), Math.sin(az) * 0.25]));
      const lLen = clamp(hMax * 0.25, 0.14, 0.28) * lerp(0.86, 1.08, Math.sin(lt * Math.PI));
      appendHighResBotanicalLeaf(foliage, {
        origin: sp.position,
        direction: lDir,
        length: lLen,
        width: lLen * widthRatio,
        shape: 'lanceolate',
        rows: lod === 0 ? 5 : 3,
        cols: 2,
        arch: 0.16,
        droop: 0.28,
        cup: 0.08,
        vFold: 0.14,
        colorBase: leafDark,
        colorTip: leafTip,
        midribColor: isVariegated ? LIN_HONEY_GOLD : undefined,
        windBase: lt * 0.5,
        windTip: clamp(lt * 0.72 + 0.18, 0, 1),
      });
    }
  }

  if (bloomAmt > 0.25) {
    const torchCount = isShampoo ? (lod === 2 ? 2 : 3) : isVariegated ? 1 : (lod === 2 ? 1 : 2);
    for (let t = 0; t < torchCount; t++) {
      const ta = t * 2.1 + 0.75;
      const scapeH = hMax * (isShampoo ? (t === 0 ? 0.56 : 0.42 + (t % 2) * 0.08) : (t === 0 ? 0.46 : 0.34));
      const sx = Math.cos(ta) * 0.068;
      const sz = Math.sin(ta) * 0.068;
      const topPos: Vector3Tuple = [sx + Math.cos(ta) * 0.038, scapeH, sz + Math.sin(ta) * 0.038];
      appendClosedPole(soil, {
        start: [sx, 0.03, sz],
        end: topPos,
        radiusStart: 0.0085,
        radiusEnd: 0.0062,
        sides: 6,
        segments: 3,
        colorStart: leafDark,
        colorEnd: mixVectors(leafDark, torchCol, 0.55),
        windStart: 0,
        windEnd: 0.36,
      });

      const coneH = hMax * (isShampoo ? 0.20 : 0.16);
      const bracts = lod === 0 ? (isShampoo ? 26 : 22) : (isShampoo ? 15 : 13);
      for (let b = 0; b < bracts; b++) {
        const bf = b / Math.max(1, bracts - 1);
        const ba = b * GOLDEN_ANGLE + t;
        const by = topPos[1] + bf * coneH;
        const bRad = coneH * 0.26 * Math.sin(Math.PI * Math.pow(clamp(bf * 0.92 + 0.06, 0.05, 0.98), 0.75));
        const bDir = normalizeVector([Math.cos(ba) * 0.72, 0.68, Math.sin(ba) * 0.72]);
        appendHighResBotanicalLeaf(petals, {
          origin: [topPos[0] + Math.cos(ba) * bRad * 0.4, by, topPos[2] + Math.sin(ba) * bRad * 0.4],
          direction: bDir,
          length: coneH * 0.28,
          width: coneH * 0.26,
          shape: 'ovate',
          rows: 3,
          cols: 2,
          arch: 0.18,
          droop: 0.06,
          cup: 0.32,
          vFold: 0.04,
          colorBase: tintColor(torchCol, 0.74),
          colorTip: mixVectors(torchCol, LIN_HONEY_GOLD, bf > 0.72 ? 0.32 : 0.12),
          windBase: 0.36,
          windTip: 0.44,
        });
      }
    }
  }
}

/** 11. Turmeric (`turmeric`) — golden-turmeric | siam-tulip-curcuma | white-lotus-curcuma. */
function buildTurmeric(ctx: MedicinalHerbBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'golden-turmeric';
  const isSiam = subType === 'siam-tulip-curcuma';
  const isWhite = subType === 'white-lotus-curcuma';

  const spreadX = recipe.parameters.width * 0.48;
  const totalHeight = recipe.parameters.height;
  const irreg = recipe.parameters.irregularity;
  const bloomAmt = recipe.parameters.accentFactor;
  const detail = clamp(Math.round(recipe.parameters.detailCount), 8, 22);

  const leafDark = tintColor(primaryColor, 0.76);
  const leafTip = mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.24);
  const skinCol = secondaryColor;
  const lotusCol = accentColor;

  appendSpiceRhizome(surface, soil, rand, lod, spreadX, isWhite ? 0.94 : 1.0, skinCol, true, 1.4);

  const rawLeaves = isWhite
    ? Math.max(9, Math.round(detail * 0.84))
    : isSiam
      ? Math.max(7, Math.round(detail * 0.66))
      : Math.max(8, Math.round(detail * 0.74));
  const leaves = lod === 0 ? rawLeaves : lod === 1 ? Math.max(5, Math.round(rawLeaves * 0.72)) : Math.max(4, Math.round(rawLeaves * 0.50));
  const hMax = totalHeight * (isWhite ? 0.86 : isSiam ? 0.98 : 0.92);
  const rMax = spreadX * (isWhite ? 0.78 : 0.84);

  for (let l = 0; l < leaves; l++) {
    const frac = l / Math.max(1, leaves - 1);
    const az = l * GOLDEN_ANGLE + 0.5 + (rand() - 0.5) * 0.28 * irreg;
    const petH = hMax * lerp(0.32, 0.54, frac);
    const reach = rMax * lerp(0.24, 0.60, frac);
    const petTip: Vector3Tuple = [Math.cos(az) * reach, petH, Math.sin(az) * reach];

    appendCappedBezierTube(soil, {
      curve: {
        p0: [Math.cos(az) * 0.025, 0.03, Math.sin(az) * 0.025],
        p1: [Math.cos(az) * reach * 0.28, petH * 0.48, Math.sin(az) * reach * 0.28],
        p2: [Math.cos(az) * reach * 0.72, petH * 0.88, Math.sin(az) * reach * 0.72],
        p3: petTip,
      },
      segments: 6,
      sides: 5,
      radiusStart: 0.011,
      radiusEnd: 0.005,
      colorStart: mixVectors(skinCol, leafDark, 0.58),
      colorEnd: leafTip,
      windStart: 0.02,
      windEnd: 0.46,
    });

    const bLen = hMax * (isWhite ? 0.39 : 0.44) * lerp(0.84, 1.12, rand());
    appendHighResBotanicalLeaf(foliage, {
      origin: petTip,
      direction: normalizeVector([Math.cos(az) * 0.78, 0.62, Math.sin(az) * 0.78]),
      length: bLen,
      width: bLen * (isSiam ? 0.38 : 0.36),
      shape: 'ovate',
      rows: lod === 0 ? 7 : 4,
      cols: lod === 0 ? 4 : 2,
      arch: 0.20,
      droop: 0.30,
      cup: 0.14,
      vFold: 0.16,
      colorBase: leafDark,
      colorTip: leafTip,
      midribColor: LIN_TURMERIC_LIME,
      windBase: 0.44,
      windTip: 0.82,
    });
  }

  if (bloomAmt > 0.25) {
    const torchCount = isSiam || isWhite ? (lod === 2 ? 1 : 2) : 1;
    for (let t = 0; t < torchCount; t++) {
      const tAng = t * 2.6 + 0.5;
      const tOff = t === 0 ? 0.02 : 0.072;
      const scapeTop: Vector3Tuple = [Math.cos(tAng) * tOff, hMax * (isSiam ? (t === 0 ? 0.64 : 0.52) : isWhite ? 0.50 : 0.56), Math.sin(tAng) * tOff];
      appendClosedPole(soil, {
        start: [Math.cos(tAng) * tOff * 0.35, 0.04, Math.sin(tAng) * tOff * 0.35],
        end: scapeTop,
        radiusStart: 0.011,
        radiusEnd: 0.008,
        sides: 6,
        segments: 4,
        colorStart: leafDark,
        colorEnd: LIN_TURMERIC_LIME,
        windStart: 0,
        windEnd: 0.42,
      });

      const torchH = hMax * (isSiam ? 0.30 : isWhite ? 0.23 : 0.26);
      const bracts = lod === 0 ? (isSiam ? 26 : 24) : 15;
      for (let b = 0; b < bracts; b++) {
        const bf = b / Math.max(1, bracts - 1);
        const ba = b * GOLDEN_ANGLE + 0.8 + t;
        const by = scapeTop[1] + bf * torchH;
        const pitch = lerp(0.42, 1.18, Math.pow(bf, 0.85));
        const bDir = normalizeVector([Math.cos(ba) * Math.cos(pitch), Math.sin(pitch), Math.sin(ba) * Math.cos(pitch)]);
        const isLotusTop = bf > (isWhite ? 0.35 : 0.45);
        const cBase = isLotusTop
          ? mixVectors(LIN_WHITE_PETAL, lotusCol, isWhite ? 0.35 : (bf - 0.45) / 0.55)
          : LIN_TURMERIC_LIME;
        const cTip = isLotusTop
          ? (isWhite ? LIN_WHITE_PETAL : lotusCol)
          : mixVectors(LIN_TURMERIC_LIME, LIN_WHITE_PETAL, 0.35);

        appendHighResBotanicalLeaf(petals, {
          origin: [scapeTop[0] + Math.cos(ba) * 0.014, by, scapeTop[2] + Math.sin(ba) * 0.014],
          direction: bDir,
          length: torchH * lerp(0.32, 0.46, bf),
          width: torchH * lerp(0.24, 0.32, bf),
          shape: 'ovate',
          rows: 4,
          cols: 3,
          arch: 0.16,
          droop: 0.04,
          cup: 0.32,
          vFold: 0.06,
          colorBase: cBase,
          colorTip: cTip,
          midribColor: cTip,
          windBase: 0.42,
          windTip: 0.62,
        });
      }

      if (lod < 2 && t === 0) {
        appendSculptedStarFlower(petals, foliage, {
          center: [scapeTop[0] + 0.036, scapeTop[1] + torchH * 0.28, scapeTop[2] + 0.025],
          normal: [0.85, 0.35, 0.40],
          radius: 0.022,
          petalCount: 5,
          petalColorBase: LIN_HONEY_GOLD,
          petalColorTip: LIN_WHITE_PETAL,
          centerColor: LIN_SAFFRON_ORANGE,
          wind: 0.46,
          rows: 3,
          cols: 2,
        });
      }
    }
  }
}

export function buildMedicinalHerbProp(
  variant: MedicinalHerbVariant,
  ctx: MedicinalHerbBuildContext,
): void {
  switch (variant) {
    case 'chamomile':
      buildChamomile(ctx);
      break;
    case 'calendula':
      buildCalendula(ctx);
      break;
    case 'lemongrass':
      buildLemongrass(ctx);
      break;
    case 'melissa':
      buildMelissa(ctx);
      break;
    case 'thyme':
      buildThyme(ctx);
      break;
    case 'oregano':
      buildOregano(ctx);
      break;
    case 'marjoram':
      buildMarjoram(ctx);
      break;
    case 'sage':
      buildSage(ctx);
      break;
    case 'bay-laurel':
      buildBayLaurel(ctx);
      break;
    case 'ginger':
      buildGinger(ctx);
      break;
    case 'turmeric':
      buildTurmeric(ctx);
      break;
  }
}
