import {
  appendCappedBezierTube,
  appendClosedPole,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import {
  GOLDEN_ANGLE,
  TAU,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { appendRoundedFruitLeaf } from './fruit-helpers';
import type { FruitBuildContext } from './fruit-helpers';

const LIN_WOOD = srgbHexToLinear('#563c28');
const LIN_WOOD_DARK = srgbHexToLinear('#382418');
const LIN_WHITE_FLOWER = srgbHexToLinear('#f6f2e4');
const LIN_GOLD_POLLEN = srgbHexToLinear('#e8b21c');
const LIN_BLACK_SEED = srgbHexToLinear('#1b161a');
const LIN_BLUE_BERRY = srgbHexToLinear('#2d58be');
const LIN_AMBER_BERRY = srgbHexToLinear('#eb9c18');
const LIN_PURPLE_BERRY = srgbHexToLinear('#7c24a8');

function tintColor(color: Vector3Tuple, factor: number): Vector3Tuple {
  return [
    clamp(color[0] * factor, 0, 1.25),
    clamp(color[1] * factor, 0, 1.25),
    clamp(color[2] * factor, 0, 1.25),
  ];
}

function appendBerrySphere(
  mesh: FruitBuildContext['surface'],
  center: Vector3Tuple,
  radius: number,
  color: Vector3Tuple,
  lod: 0 | 1 | 2,
  squash = 1.0,
): void {
  const darkBase = scaleVector(color, 0.72);
  appendSeamlessLatheSolid(mesh, {
    center: [center[0], center[1] - radius * squash * 0.5, center[2]],
    axis: [0, 1, 0],
    height: radius * 2 * squash,
    rings: lod === 0 ? 5 : 3,
    sides: lod === 0 ? 8 : 6,
    radiusFn: t => radius * Math.sin(clamp(t, 0.02, 0.98) * Math.PI),
    colorFn: t => mixVectors(darkBase, color, 0.25 + 0.75 * t),
    wind: 0.35,
  });
}

function buildWoodyBerryCanes(
  ctx: FruitBuildContext,
  caneCount: number,
  spread: number,
  height: number,
  leafLen: number,
  archRatio: number,
): BezierPoints[] {
  const { soil, foliage, secondaryColor, rand, lod } = ctx;
  const leafDark = tintColor(secondaryColor, 0.74);
  const canes: BezierPoints[] = [];
  const leafRows = lod === 0 ? 4 : 3;
  const leafCols = lod === 0 ? 3 : 2;

  for (let c = 0; c < caneCount; c++) {
    const yaw = c * GOLDEN_ANGLE + (rand() - 0.5) * 0.32;
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const reach = spread * lerp(0.55, 1.0, rand());
    const topH = height * lerp(0.72, 1.04, rand());
    const curve: BezierPoints = {
      p0: [dx * 0.02, 0.0, dz * 0.02],
      p1: [dx * reach * 0.30, topH * 0.45, dz * reach * 0.30],
      p2: [dx * reach * 0.72, topH * lerp(0.88, 1.05, archRatio), dz * reach * 0.72],
      p3: [dx * reach, topH * (1 - archRatio * 0.28), dz * reach],
    };
    canes.push(curve);

    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 8 : 5,
      sides: lod === 0 ? 7 : 5,
      radiusStart: Math.max(0.011, height * 0.018),
      radiusEnd: 0.004,
      colorStart: LIN_WOOD_DARK,
      colorEnd: LIN_WOOD,
      capStart: true,
      capEnd: true,
      windStart: 0.02,
      windEnd: 0.45,
    });

    const leavesPerCane = lod === 0 ? 6 : lod === 1 ? 4 : 2;
    for (let l = 0; l < leavesPerCane; l++) {
      const lt = lerp(0.24, 0.94, l / Math.max(1, leavesPerCane - 1));
      const samp = sampleBezierPoint(curve, lt);
      const sideSign = l % 2 === 0 ? 1 : -1;
      const sideYaw = yaw + sideSign * lerp(0.55, 1.05, rand());
      const lDir = normalizeVector([Math.cos(sideYaw), lerp(0.18, 0.45, rand()), Math.sin(sideYaw)]);
      appendRoundedFruitLeaf(foliage, {
        origin: samp.position,
        direction: lDir,
        length: leafLen * lerp(0.85, 1.15, rand()),
        width: leafLen * 0.56,
        rows: leafRows,
        cols: leafCols,
        apexRoundness: 0.52,
        serrationAmp: 0.08,
        colorBase: leafDark,
        colorTip: secondaryColor,
        windBase: 0.14,
        windTip: 0.52,
      });
    }
  }
  return canes;
}

export function buildSurvivalBerryBush(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, rand, surface, soil, petals, primaryColor, accentColor } = ctx;
  const isToxic = subType === 'toxic-pale-hedge';
  const isHealing = subType === 'medicinal-black-thicket';
  const caneCount = clamp(Math.round((isToxic ? 9 : isHealing ? 11 : 10) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.45)), 4, 14);
  const spread = recipe.parameters.width * 0.48;
  const canes = buildWoodyBerryCanes(ctx, caneCount, spread, recipe.parameters.height, 0.14, 0.35);

  const mixedPalette: readonly Vector3Tuple[] = isToxic
    ? [primaryColor, LIN_PURPLE_BERRY, accentColor]
    : isHealing
      ? [primaryColor, accentColor, LIN_WHITE_FLOWER]
      : [primaryColor, LIN_BLUE_BERRY, LIN_AMBER_BERRY];

  for (let i = 0; i < canes.length; i++) {
    const cane = canes[i]!;
    const clusterPos = sampleBezierPoint(cane, lerp(0.68, 0.92, rand())).position;
    if (isToxic && lod < 2) {
      // Defensive thorns along survival hedge
      appendClosedPole(soil, {
        start: clusterPos,
        end: [clusterPos[0] + (rand() - 0.5) * 0.08, clusterPos[1] + 0.06, clusterPos[2] + (rand() - 0.5) * 0.08],
        radiusStart: 0.006,
        radiusEnd: 0.0008,
        sides: 4,
        segments: 1,
        colorStart: LIN_WOOD,
        colorEnd: accentColor,
        capStart: false,
        capEnd: true,
      });
    }
    const berriesPerCluster = lod === 0 ? 5 : lod === 1 ? 3 : 2;
    const col = mixedPalette[i % mixedPalette.length]!;
    for (let b = 0; b < berriesPerCluster; b++) {
      const ba = (b / berriesPerCluster) * TAU + i;
      const br = lerp(0.019, 0.027, rand());
      appendBerrySphere(
        surface,
        [clusterPos[0] + Math.cos(ba) * 0.032, clusterPos[1] - 0.015 - (b % 2) * 0.024, clusterPos[2] + Math.sin(ba) * 0.032],
        br,
        col,
        lod,
      );
    }
    if (isHealing && lod === 0 && i % 2 === 0) {
      appendSculptedStarFlower(petals, ctx.foliage, {
        center: [clusterPos[0], clusterPos[1] + 0.04, clusterPos[2]],
        normal: [0, 1, 0],
        radius: 0.035,
        petalCount: 5,
        petalColorBase: LIN_WHITE_FLOWER,
        petalColorTip: accentColor,
        centerColor: LIN_GOLD_POLLEN,
        cup: 0.14,
      });
    }
  }
}

export function buildLingonberry(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, surface, primaryColor, accentColor } = ctx;
  const isPink = subType === 'koralle-pink-lingon';
  const isDwarf = subType === 'arctic-dwarf-lingon';
  const caneCount = clamp(Math.round((isDwarf ? 12 : 9) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.45)), 4, 14);
  const canes = buildWoodyBerryCanes(ctx, caneCount, recipe.parameters.width * 0.45, recipe.parameters.height * (isDwarf ? 0.78 : 1.0), 0.085, 0.45);

  for (let i = 0; i < canes.length; i++) {
    const tip = sampleBezierPoint(canes[i]!, 0.90).position;
    const count = lod === 0 ? (isPink ? 6 : 5) : 3;
    for (let b = 0; b < count; b++) {
      const ang = (b / count) * TAU;
      const col = b === 0 && isPink ? accentColor : primaryColor;
      appendBerrySphere(
        surface,
        [tip[0] + Math.cos(ang) * 0.022, tip[1] - 0.02 - b * 0.014, tip[2] + Math.sin(ang) * 0.022],
        0.016,
        col,
        lod,
      );
    }
  }
}

export function buildCloudberry(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, rand, surface, foliage, soil, petals, primaryColor, secondaryColor, accentColor } = ctx;
  const isFlowered = subType === 'white-flower-cloudberry';
  const isAlpine = subType === 'golden-bog-cloudberry';
  const clumpCount = clamp(Math.round((isAlpine ? 11 : 9) * (lod === 0 ? 1.0 : lod === 1 ? 0.7 : 0.45)), 4, 13);
  const spread = recipe.parameters.width * 0.46;
  const h = recipe.parameters.height;
  const leafDark = tintColor(secondaryColor, 0.76);

  for (let i = 0; i < clumpCount; i++) {
    const ang = i * GOLDEN_ANGLE;
    const r = spread * Math.sqrt((i + 0.5) / clumpCount);
    const bx = Math.cos(ang) * r;
    const bz = Math.sin(ang) * r;
    const topY = h * lerp(0.58, 0.95, rand());
    appendClosedPole(soil, {
      start: [bx, 0, bz],
      end: [bx * 1.08, topY * 0.72, bz * 1.08],
      radiusStart: 0.008,
      radiusEnd: 0.004,
      sides: 5,
      segments: 1,
      colorStart: LIN_WOOD_DARK,
      colorEnd: leafDark,
      capStart: true,
      capEnd: true,
    });
    const lDir = normalizeVector([Math.cos(ang), 0.35, Math.sin(ang)]);
    appendRoundedFruitLeaf(foliage, {
      origin: [bx * 1.04, topY * 0.56, bz * 1.04],
      direction: lDir,
      length: 0.14,
      width: 0.14,
      rows: lod === 0 ? 4 : 3,
      cols: lod === 0 ? 3 : 2,
      apexRoundness: 0.85,
      serrationAmp: 0.14,
      serrationCount: 5,
      colorBase: leafDark,
      colorTip: secondaryColor,
    });

    if (isFlowered && i % 2 === 1 && lod < 2) {
      appendSculptedStarFlower(petals, foliage, {
        center: [bx * 1.08, topY, bz * 1.08],
        normal: [0, 1, 0],
        radius: 0.042,
        petalCount: 5,
        petalColorBase: LIN_WHITE_FLOWER,
        petalColorTip: accentColor,
        centerColor: LIN_GOLD_POLLEN,
        cup: 0.16,
      });
    } else {
      // Multi-drupelet aggregate cloudberry!
      const drupeCount = lod === 0 ? 6 : 3;
      const col = i % 3 === 0 ? mixVectors(primaryColor, accentColor, 0.5) : primaryColor;
      for (let d = 0; d < drupeCount; d++) {
        const da = (d / drupeCount) * TAU;
        appendBerrySphere(
          surface,
          [bx * 1.08 + Math.cos(da) * 0.015, topY + (d % 2) * 0.014, bz * 1.08 + Math.sin(da) * 0.015],
          0.016,
          col,
          lod,
        );
      }
    }
  }
}

export function buildCranberry(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, rand, surface, soil, primaryColor, accentColor } = ctx;
  const isBlush = subType === 'white-blush-cranberry';
  const runnerCount = clamp(Math.round((isBlush ? 12 : 10) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.45)), 4, 14);
  const canes = buildWoodyBerryCanes(ctx, runnerCount, recipe.parameters.width * 0.50, recipe.parameters.height * 0.85, 0.068, 0.65);

  for (let i = 0; i < canes.length; i++) {
    const mid = sampleBezierPoint(canes[i]!, lerp(0.55, 0.90, rand())).position;
    const hookTop: Vector3Tuple = [mid[0], mid[1] + 0.045, mid[2]];
    appendClosedPole(soil, {
      start: mid,
      end: hookTop,
      radiusStart: 0.003,
      radiusEnd: 0.002,
      sides: 4,
      segments: 1,
      colorStart: LIN_WOOD,
      colorEnd: LIN_WOOD,
      capStart: false,
      capEnd: true,
    });
    const berryPos: Vector3Tuple = [hookTop[0] + 0.015, hookTop[1] - 0.025, hookTop[2]];
    appendBerrySphere(surface, berryPos, 0.022, isBlush && i % 2 === 0 ? accentColor : primaryColor, lod, 1.18);
  }
}

export function buildCurrant(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, rand, surface, soil, primaryColor, accentColor } = ctx;
  const isBlack = subType === 'black-cassis-currant';
  const caneCount = clamp(Math.round((isBlack ? 10 : 8) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.45)), 4, 12);
  const canes = buildWoodyBerryCanes(ctx, caneCount, recipe.parameters.width * 0.48, recipe.parameters.height, 0.16, 0.28);

  for (let i = 0; i < canes.length; i++) {
    const anchor = sampleBezierPoint(canes[i]!, lerp(0.50, 0.86, rand())).position;
    const racemeCount = lod === 0 ? 2 : 1;
    for (let r = 0; r < racemeCount; r++) {
      const rx = anchor[0] + (r - 0.5) * 0.05;
      const rz = anchor[2] + (r - 0.5) * 0.04;
      const dropLen = 0.14;
      appendClosedPole(soil, {
        start: [rx, anchor[1], rz],
        end: [rx, anchor[1] - dropLen, rz],
        radiusStart: 0.0025,
        radiusEnd: 0.0012,
        sides: 4,
        segments: 1,
        colorStart: accentColor,
        colorEnd: accentColor,
        capStart: false,
        capEnd: true,
      });
      const berries = lod === 0 ? 6 : 4;
      for (let b = 0; b < berries; b++) {
        const bt = b / Math.max(1, berries - 1);
        const rad = lerp(0.017, 0.011, bt);
        const ang = b * 2.1;
        appendBerrySphere(
          surface,
          [rx + Math.cos(ang) * rad * 0.6, anchor[1] - 0.02 - bt * (dropLen - 0.02), rz + Math.sin(ang) * rad * 0.6],
          rad,
          primaryColor,
          lod,
        );
      }
    }
  }
}

export function buildGuaranaBush(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, rand, surface, soil, petals, primaryColor, accentColor } = ctx;
  const isGold = subType === 'yellow-aril-guarana';
  const caneCount = clamp(Math.round((isGold ? 10 : 8) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.45)), 4, 12);
  const canes = buildWoodyBerryCanes(ctx, caneCount, recipe.parameters.width * 0.50, recipe.parameters.height, 0.22, 0.42);

  for (let i = 0; i < canes.length; i++) {
    const anchor = sampleBezierPoint(canes[i]!, lerp(0.58, 0.90, rand())).position;
    const pods = lod === 0 ? 5 : 3;
    for (let p = 0; p < pods; p++) {
      const py = anchor[1] - 0.03 - p * 0.034;
      const px = anchor[0] + Math.sin(p * 2.2) * 0.025;
      const pz = anchor[2] + Math.cos(p * 2.2) * 0.025;
      // Red/orange capsule shell
      appendBerrySphere(surface, [px, py, pz], 0.024, primaryColor, lod, 1.15);
      if (lod < 2) {
        // White aril + dark glossy black seed eye on front side ("Olho-de-Boia")
        appendBerrySphere(petals, [px + 0.014, py - 0.006, pz + 0.012], 0.014, accentColor, lod);
        appendBerrySphere(soil, [px + 0.020, py - 0.008, pz + 0.018], 0.009, LIN_BLACK_SEED, lod);
      }
    }
  }
}

export function buildQuandong(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, rand, surface, soil, foliage, primaryColor, secondaryColor, accentColor } = ctx;
  const isPink = subType === 'lilly-pilly-magenta';
  const trunkTop: Vector3Tuple = [0.02, recipe.parameters.height * 0.46, -0.02];
  appendCappedBezierTube(soil, {
    curve: {
      p0: [0, 0, 0],
      p1: [-0.03, trunkTop[1] * 0.38, 0.02],
      p2: [0.04, trunkTop[1] * 0.72, -0.02],
      p3: trunkTop,
    },
    segments: lod === 0 ? 8 : 5,
    sides: lod === 0 ? 8 : 6,
    radiusStart: 0.055,
    radiusEnd: 0.034,
    colorStart: LIN_WOOD_DARK,
    colorEnd: LIN_WOOD,
    capStart: true,
    capEnd: true,
  });

  const branchCount = clamp(Math.round((isPink ? 9 : 7) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.45)), 4, 11);
  const spread = recipe.parameters.width * 0.48;
  const leafDark = tintColor(secondaryColor, 0.74);

  for (let b = 0; b < branchCount; b++) {
    const yaw = b * GOLDEN_ANGLE;
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const reach = spread * lerp(0.55, 1.0, rand());
    const topH = recipe.parameters.height * lerp(0.72, 1.02, rand());
    const bCurve: BezierPoints = {
      p0: trunkTop,
      p1: [trunkTop[0] + dx * reach * 0.35, lerp(trunkTop[1], topH, 0.45), trunkTop[2] + dz * reach * 0.35],
      p2: [dx * reach * 0.78, topH * 0.96, dz * reach * 0.78],
      p3: [dx * reach, topH * 0.84, dz * reach],
    };
    appendCappedBezierTube(soil, {
      curve: bCurve,
      segments: lod === 0 ? 7 : 4,
      sides: 5,
      radiusStart: 0.024,
      radiusEnd: 0.006,
      colorStart: LIN_WOOD,
      colorEnd: LIN_WOOD_DARK,
      capStart: true,
      capEnd: true,
    });

    const leaves = lod === 0 ? 6 : 3;
    for (let l = 0; l < leaves; l++) {
      const pt = sampleBezierPoint(bCurve, lerp(0.32, 0.96, l / Math.max(1, leaves - 1))).position;
      const lyaw = yaw + (l % 2 === 0 ? 0.65 : -0.65);
      appendRoundedFruitLeaf(foliage, {
        origin: pt,
        direction: normalizeVector([Math.cos(lyaw), 0.16, Math.sin(lyaw)]),
        length: 0.14,
        width: 0.048,
        rows: lod === 0 ? 4 : 3,
        cols: 2,
        apexRoundness: 0.24,
        colorBase: leafDark,
        colorTip: secondaryColor,
      });
    }

    const drupes = lod === 0 ? 3 : 2;
    for (let d = 0; d < drupes; d++) {
      const anchor = sampleBezierPoint(bCurve, lerp(0.55, 0.92, d / Math.max(1, drupes - 1))).position;
      const col = d % 2 === 0 ? primaryColor : mixVectors(primaryColor, accentColor, 0.35);
      appendBerrySphere(surface, [anchor[0], anchor[1] - 0.035, anchor[2]], isPink ? 0.026 : 0.034, col, lod, 1.08);
    }
  }
}
