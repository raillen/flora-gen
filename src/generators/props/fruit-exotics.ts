import {
  appendCappedBezierTube,
  appendClosedPole,
  appendPalmateBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import {
  appendAggregateBerry,
  appendFruitTreeCanopy,
  appendHelicalTendril,
  appendNocturnalPitayaFlower,
  appendPassionFlower3D,
  appendRoundedFruitLeaf,
} from './fruit-helpers';
import type { FruitBuildContext } from './fruit-helpers';

/** 7. Passionfruit Vine (Maracujazeiro) — timber trellis, climbing vine, glossy 3-lobed leaves, helical tendrils, 3D Passiflora blossoms & ovoid passionfruits. */
export function buildPassionfruitVine(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isPurple = subType === 'purple-passionfruit';
  const isRed = subType === 'sweet-red-maracuja';

  const postDark = srgbHexToLinear('#573e28');
  const postLight = srgbHexToLinear('#876546');
  const vineBark = srgbHexToLinear('#4f5e2c');
  const wireCol = srgbHexToLinear('#7c7e7c');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#6ab834'), 0.34);
  const leafVein = mixVectors(secondaryColor, srgbHexToLinear('#9cd254'), 0.48);

  const halfSpan = width * 0.43;
  const postH = height * 0.94;
  const postR = clamp(width * 0.025, 0.032, 0.050);
  const crossHalf = depth * 0.22;
  const postSides = lod === 0 ? 10 : 7;

  // Clean wooden T-trellis with 2 horizontal training wires
  for (const side of [-1, 1] as const) {
    const px = side * halfSpan;
    appendClosedPole(soil, {
      start: [px, 0, 0],
      end: [px, postH, 0],
      radiusStart: postR * 1.12,
      radiusEnd: postR * 0.92,
      sides: postSides,
      segments: 7,
      colorStart: postDark,
      colorEnd: postLight,
      chamferRatio: 0.16,
      barkFlutes: 6,
      barkAmplitude: 0.04,
      uvVScale: 2.4,
    });
    appendClosedPole(soil, {
      start: [px, postH * 0.91, -crossHalf],
      end: [px, postH * 0.91, crossHalf],
      radiusStart: postR * 0.64,
      radiusEnd: postR * 0.64,
      sides: 7,
      segments: 3,
      colorStart: postDark,
      colorEnd: postLight,
      chamferRatio: 0.16,
    });
  }
  appendClosedPole(soil, {
    start: [-halfSpan * 1.05, postH * 0.94, 0],
    end: [halfSpan * 1.05, postH * 0.94, 0],
    radiusStart: postR * 0.54,
    radiusEnd: postR * 0.54,
    sides: 7,
    segments: 5,
    colorStart: postDark,
    colorEnd: postLight,
    chamferRatio: 0.14,
  });
  for (const wy of [postH * 0.64, postH * 0.91]) {
    const zs = wy > postH * 0.8 ? [-crossHalf * 0.82, crossHalf * 0.82] : [0];
    for (const wz of zs) {
      appendClosedPole(soil, {
        start: [-halfSpan, wy, wz],
        end: [halfSpan, wy, wz],
        radiusStart: 0.0045,
        radiusEnd: 0.0045,
        sides: 5,
        segments: 3,
        colorStart: wireCol,
        colorEnd: wireCol,
      });
    }
  }

  // Twining basal woody vine trunk climbing from y = 0 up to the trellis wires
  const trunkCurve: BezierPoints = {
    p0: [-width * 0.04, 0, 0.02],
    p1: [width * 0.06 * irregularity, postH * 0.30, -0.05],
    p2: [-width * 0.05 * irregularity, postH * 0.62, 0.05],
    p3: [0, postH * 0.88, 0],
  };
  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: lod === 0 ? 16 : 10,
    sides: lod === 0 ? 10 : 7,
    radiusStart: postR * 0.92,
    radiusEnd: postR * 0.42,
    colorStart: postDark,
    colorEnd: vineBark,
    radiusProfile: (t, a) => (1 + 0.25 * Math.exp(-t * 8)) * (1 + 0.10 * Math.sin(a * 3 + t * 10)),
  });

  // 4 cascading and lateral fruiting vine runners along the trellis canopy
  const runnerCurves: BezierPoints[] = [];
  for (const side of [-1, 1] as const) {
    const upperRunner: BezierPoints = {
      p0: sampleBezierPoint(trunkCurve, 0.94).position,
      p1: [side * halfSpan * 0.34, postH * 0.96, side * crossHalf * 0.48],
      p2: [side * halfSpan * 0.72, postH * 0.91, -side * crossHalf * 0.34],
      p3: [side * halfSpan * 0.96, postH * 0.82, side * crossHalf * 0.22],
    };
    const curtainRunner: BezierPoints = {
      p0: sampleBezierPoint(trunkCurve, 0.74).position,
      p1: [side * halfSpan * 0.30, postH * 0.70, -side * 0.06],
      p2: [side * halfSpan * 0.66, postH * 0.62, side * 0.08],
      p3: [side * halfSpan * 0.90, postH * 0.46, side * 0.04],
    };
    runnerCurves.push(upperRunner, curtainRunner);
    for (const curve of [upperRunner, curtainRunner]) {
      appendCappedBezierTube(soil, {
        curve,
        segments: lod === 0 ? 12 : 8,
        sides: 6,
        radiusStart: postR * 0.34,
        radiusEnd: postR * 0.14,
        colorStart: vineBark,
        colorEnd: scaleVector(secondaryColor, 0.78),
        windStart: 0.06,
        windEnd: 0.34,
      });
    }
  }

  // Abundant glossy 3-lobed palmate passionfruit leaves + curly tendrils
  const leavesPerRunner = Math.round(lerp(11, 15, formFactor) * (lod === 0 ? 1 : lod === 1 ? 0.72 : 0.48));
  const palmRings = lod === 0 ? 4 : 3;
  const palmSteps = lod === 0 ? 18 : 12;

  for (let rIdx = 0; rIdx < runnerCurves.length; rIdx++) {
    const curve = runnerCurves[rIdx]!;
    for (let l = 0; l < leavesPerRunner; l++) {
      const t = lerp(0.08, 0.96, l / Math.max(1, leavesPerRunner - 1));
      const basePos = sampleBezierPoint(curve, t).position;
      const sideSign = l % 2 === 0 ? 1 : -1;
      const outZ = sideSign * (0.58 + 0.40 * rand());
      const outX = (rand() - 0.5) * 0.48;
      const petDir = normalizeVector([outX, 0.24 + 0.36 * rand(), outZ]);
      const leafOrigin = addVectors(basePos, scaleVector(petDir, width * 0.045));

      appendClosedPole(foliage, {
        start: basePos,
        end: leafOrigin,
        radiusStart: 0.0038,
        radiusEnd: 0.0026,
        sides: 5,
        segments: 1,
        colorStart: vineBark,
        colorEnd: secondaryColor,
      });

      appendPalmateBotanicalLeaf(foliage, {
        origin: leafOrigin,
        direction: normalizeVector([outX * 0.8, lerp(0.08, -0.34, rand()), outZ]),
        radius: width * lerp(0.064, 0.088, rand()) * (0.86 + 0.24 * formFactor),
        lobes: 3,
        rings: palmRings,
        angularSteps: palmSteps,
        droop: 0.26 + 0.10 * rand(),
        cup: 0.08,
        veinDepth: 0.042,
        colorCenter: scaleVector(secondaryColor, 0.88),
        colorMargin: leafTip,
        veinColor: leafVein,
        roll: (rand() - 0.5) * 0.36,
        windBase: 0.20,
        windTip: 0.74,
        seedPhase: rIdx * 9 + l * 2.1,
      });

      if (lod < 2 && l % 3 === 1) {
        appendHelicalTendril(foliage, {
          origin: basePos,
          direction: normalizeVector([outX, 0.55, outZ]),
          length: 0.14 + 0.05 * rand(),
          coilRadius: 0.014,
          turns: 2.8,
          steps: 10,
          colorStart: leafVein,
          colorEnd: leafTip,
        });
      }
    }
  }

  // Hanging glossy ovoid passionfruits (golden maracujá, speckled purple edulis, or orange-red coccinea)
  const fruitCount = clamp(Math.round(detailCount * clamp(accentFactor + 0.2, 0.4, 1.15)), 5, 13);
  const fruitRings = lod === 0 ? 12 : 8;
  const fruitSides = lod === 0 ? 14 : 10;
  const speckleCream = srgbHexToLinear('#d6cab4');

  for (let f = 0; f < fruitCount; f++) {
    const curve = runnerCurves[f % runnerCurves.length]!;
    const t = lerp(0.14, 0.90, Math.floor(f / runnerCurves.length) / Math.max(1, Math.ceil(fruitCount / runnerCurves.length) - 1));
    const anchor = sampleBezierPoint(curve, clamp(t + (rand() - 0.5) * 0.06, 0.12, 0.92)).position;
    const zShift = (f % 2 === 0 ? 1 : -1) * (0.05 + 0.05 * rand());
    const fLen = height * (isPurple ? 0.062 : 0.072) * (0.9 + 0.2 * rand());
    const fR = fLen * (isRed ? 0.38 : 0.43);
    const stemEnd: Vector3Tuple = [anchor[0], anchor[1] - 0.055, anchor[2] + zShift];

    appendClosedPole(foliage, {
      start: anchor,
      end: stemEnd,
      radiusStart: 0.0042,
      radiusEnd: 0.0032,
      sides: 5,
      segments: 2,
      colorStart: vineBark,
      colorEnd: secondaryColor,
    });

    // 3 leafy green calyx bracts hugging the top of the passionfruit
    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * TAU + f;
      appendRoundedFruitLeaf(foliage, {
        origin: [stemEnd[0], stemEnd[1] - 0.003, stemEnd[2]],
        direction: normalizeVector([Math.cos(ba) * 0.85, -0.52, Math.sin(ba) * 0.85]),
        length: fR * 1.15,
        width: fR * 0.58,
        rows: 4,
        cols: 2,
        apexRoundness: 0.45,
        droop: 0.22,
        colorBase: secondaryColor,
        colorTip: leafTip,
      });
    }

    const ripeBlend = clamp(0.45 + 0.55 * rand(), 0.35, 1);
    const fruitSkin = mixVectors(srgbHexToLinear('#5c8c2a'), primaryColor, ripeBlend);
    appendSeamlessLatheSolid(surface, {
      center: [stemEnd[0], stemEnd[1] - fLen * 0.52, stemEnd[2]],
      height: fLen,
      rings: fruitRings,
      sides: fruitSides,
      radiusFn: rt => fR * Math.pow(Math.sin(rt * Math.PI), 0.72),
      colorFn: (rt, angle) => {
        const shade = mixVectors(scaleVector(fruitSkin, 0.84), scaleVector(fruitSkin, 1.10), Math.sin(rt * Math.PI));
        if (isPurple) {
          const speck = Math.sin(angle * 15 + rt * 28) * Math.sin(angle * 11 - rt * 22);
          return speck > 0.76 ? mixVectors(shade, speckleCream, 0.42) : shade;
        }
        if (isRed) {
          const stripe = Math.cos(angle * 6) > 0.35 ? 1 : 0;
          return mixVectors(shade, srgbHexToLinear('#5b8426'), stripe * 0.38);
        }
        return shade;
      },
      wind: 0.34,
    });
  }

  // Iconic 3D Passiflora flowers prominently showcased across the sunlit vine facade
  if (accentFactor > 0.15) {
    const flCount = lod === 0 ? (isRed ? 10 : 8) : lod === 1 ? 5 : 3;
    const tepalColor = isRed ? accentColor : srgbHexToLinear('#f6f3eb');
    const coronaInner = isRed ? srgbHexToLinear('#6e1220') : accentColor;
    const coronaOuter = isRed ? srgbHexToLinear('#f8f4ea') : mixVectors(accentColor, srgbHexToLinear('#4b2496'), 0.45);
    const columnCol = srgbHexToLinear('#7eb242');
    const antherCol = srgbHexToLinear('#f0c41e');

    for (let fl = 0; fl < flCount; fl++) {
      const curve = runnerCurves[fl % runnerCurves.length]!;
      const t = lerp(0.14, 0.88, fl / Math.max(1, flCount - 1));
      const base = sampleBezierPoint(curve, t).position;
      const sideSign = fl % 3 === 2 ? -1 : 1;
      const normal = normalizeVector([(rand() - 0.5) * 0.35, 0.28 + 0.18 * rand(), sideSign * 0.94]);
      const flCenter = addVectors(base, scaleVector(normal, 0.105));
      appendClosedPole(foliage, {
        start: base,
        end: flCenter,
        radiusStart: 0.0038,
        radiusEnd: 0.0028,
        sides: 4,
        segments: 2,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendPassionFlower3D(petals, foliage, {
        center: flCenter,
        normal,
        radius: width * (isRed ? 0.088 : 0.080),
        lod,
        tepalColor,
        coronaInnerColor: coronaInner,
        coronaOuterColor: coronaOuter,
        columnColor: columnCol,
        antherColor: antherCol,
        wind: 0.46,
      });
    }
  }
}

/** Shared arched bramble bush builder for Blackberry and Raspberry (3D aggregate drupelets + serrated trifoliolate leaves). */
function buildBrambleBerryBush(
  ctx: FruitBuildContext,
  species: 'blackberry' | 'raspberry',
): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isRaspberry = species === 'raspberry';
  const isGiantOrGolden = subType === 'thornless-giant-blackberry' || subType === 'golden-raspberry';
  const isFloweringOrBlack = subType === 'flowering-blackberry' || subType === 'black-raspberry';

  const barkDark = srgbHexToLinear('#4f3a26');
  const caneColor = srgbHexToLinear(isRaspberry ? '#724c34' : '#5e4234');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#74b83c'), 0.28);
  const leafMidrib = mixVectors(secondaryColor, srgbHexToLinear('#a2cf58'), 0.44);
  const whiteFlower = srgbHexToLinear('#faf6ee');

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, height * 0.10, 0],
    radiusStart: width * 0.062,
    radiusEnd: width * 0.048,
    sides: 9,
    segments: 2,
    colorStart: barkDark,
    colorEnd: caneColor,
  });

  const baseCanes = isGiantOrGolden ? 10 : isFloweringOrBlack ? 8 : 9;
  const caneCount = lod === 0 ? baseCanes : lod === 1 ? Math.max(6, baseCanes - 2) : 5;
  const leafRows = lod === 0 ? 6 : 4;
  const leafCols = lod === 0 ? 3 : 2;
  const drupeCount = lod === 0 ? (isGiantOrGolden ? 13 : 11) : lod === 1 ? 8 : 6;
  const berryBudgets = clamp(Math.round(detailCount * clamp(accentFactor + 0.45, 0.65, 1.65)), 14, 28);
  let berriesPlaced = 0;

  for (let c = 0; c < caneCount; c++) {
    const phi = c * GOLDEN_ANGLE + 0.25;
    const tier = c / Math.max(1, caneCount - 1);
    const caneH = height * lerp(0.76, 1.04, tier) * (0.88 + 0.22 * rand());
    const spread = width * lerp(0.46, 0.24, tier) * (0.85 + 0.28 * formFactor);
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const archDrop = caneH * lerp(0.68, 0.86, tier);

    const caneCurve: BezierPoints = {
      p0: [cosP * width * 0.03, 0, sinP * width * 0.03],
      p1: [cosP * spread * 0.26, caneH * 0.62, sinP * spread * 0.26],
      p2: [cosP * spread * 0.72, caneH * 1.04, sinP * spread * 0.72],
      p3: [cosP * spread, archDrop, sinP * spread],
    };

    appendCappedBezierTube(soil, {
      curve: caneCurve,
      segments: lod === 0 ? 12 : 8,
      sides: lod === 0 ? 7 : 5,
      radiusStart: clamp(width * 0.015, 0.010, 0.022),
      radiusEnd: clamp(width * 0.0055, 0.004, 0.009),
      colorStart: barkDark,
      colorEnd: caneColor,
      windStart: 0.04,
      windEnd: 0.42,
    });

    const caneNodes = lod === 0 ? [0.22, 0.44, 0.66] : [0.30, 0.58];
    for (let cn = 0; cn < caneNodes.length; cn++) {
      const cPos = sampleBezierPoint(caneCurve, caneNodes[cn]!).position;
      for (const side of [-1, 1] as const) {
        const ca = phi + side * (0.95 + 0.25 * rand());
        appendRoundedFruitLeaf(foliage, {
          origin: cPos,
          direction: normalizeVector([Math.cos(ca), 0.18 + 0.22 * rand(), Math.sin(ca)]),
          length: width * 0.125,
          width: width * 0.088,
          rows: leafRows,
          cols: leafCols,
          apexRoundness: 0.52,
          serrationAmp: 0.12,
          serrationCount: 9,
          arch: 0.12,
          droop: 0.26,
          colorBase: secondaryColor,
          colorTip: leafTip,
          midribColor: leafMidrib,
          windBase: 0.16,
          windTip: 0.58,
          seed: c * 17 + cn * 5 + side,
        });
      }
    }

    const laterals = lod === 0 ? 4 : lod === 1 ? 3 : 2;
    for (let lt = 0; lt < laterals; lt++) {
      const t = lerp(0.32, 0.94, lt / Math.max(1, laterals - 1));
      const basePos = sampleBezierPoint(caneCurve, t).position;
      const sideSign = lt % 2 === 0 ? 1 : -1;
      const latAng = phi + sideSign * (0.65 + 0.30 * rand());
      const latLen = width * (0.14 + 0.08 * rand());
      const latEnd: Vector3Tuple = [
        basePos[0] + Math.cos(latAng) * latLen,
        basePos[1] + latLen * 0.16,
        basePos[2] + Math.sin(latAng) * latLen,
      ];

      appendClosedPole(soil, {
        start: basePos,
        end: latEnd,
        radiusStart: 0.0055,
        radiusEnd: 0.0030,
        sides: 5,
        segments: 2,
        colorStart: caneColor,
        colorEnd: scaleVector(secondaryColor, 0.75),
        windStart: 0.18,
        windEnd: 0.42,
      });

      const leafletLen = width * (0.115 + 0.025 * rand());
      for (const offsetAng of [0, 0.92, -0.92]) {
        const la = latAng + offsetAng;
        appendRoundedFruitLeaf(foliage, {
          origin: latEnd,
          direction: normalizeVector([Math.cos(la), 0.12 - Math.abs(offsetAng) * 0.06, Math.sin(la)]),
          length: leafletLen * (offsetAng === 0 ? 1.12 : 0.86),
          width: leafletLen * (offsetAng === 0 ? 0.72 : 0.58),
          rows: leafRows,
          cols: leafCols,
          apexRoundness: 0.46,
          serrationAmp: 0.12,
          serrationCount: 9,
          arch: 0.12,
          droop: 0.28,
          vFold: 0.12,
          colorBase: secondaryColor,
          colorTip: leafTip,
          midribColor: leafMidrib,
          windBase: 0.26,
          windTip: 0.72,
          seed: c * 11 + lt * 3 + offsetAng,
        });
      }

      if (berriesPlaced < berryBudgets && lt >= 1) {
        const pairCount = lod === 0 ? (lt >= 2 ? 2 : 1) : 1;
        for (let bp = 0; bp < pairCount; bp++) {
          berriesPlaced++;
          const bAnchor = mixVectors(basePos, latEnd, 0.58 + bp * 0.30);
          const dropLen = 0.028 + 0.016 * rand();
          const berryOrigin: Vector3Tuple = [
            bAnchor[0] + (bp - 0.5) * 0.036,
            bAnchor[1] - dropLen,
            bAnchor[2] + (bp % 2 === 0 ? 0.024 : -0.024),
          ];
          appendClosedPole(foliage, {
            start: bAnchor,
            end: berryOrigin,
            radiusStart: 0.0028,
            radiusEnd: 0.0020,
            sides: 4,
            segments: 1,
            colorStart: secondaryColor,
            colorEnd: secondaryColor,
          });
          const isRipeningRuby = !isRaspberry && subType !== 'flowering-blackberry' && (c + lt + bp) % 3 === 0;
          const berryBase = isRipeningRuby ? accentColor : primaryColor;
          const berryHi = isRaspberry
            ? mixVectors(primaryColor, accentColor, 0.44)
            : isRipeningRuby
              ? mixVectors(accentColor, srgbHexToLinear('#e0384c'), 0.45)
              : mixVectors(primaryColor, srgbHexToLinear('#5c3e74'), 0.48);
          const sizeBoost = isGiantOrGolden ? 1.14 : 1.0;
          appendAggregateBerry(surface, foliage, {
            origin: berryOrigin,
            axis: normalizeVector([(rand() - 0.5) * 0.22, -1, (rand() - 0.5) * 0.22]),
            length: width * (isRaspberry ? 0.054 : 0.058) * sizeBoost,
            radius: width * (isRaspberry ? 0.028 : 0.032) * sizeBoost,
            drupeletCount: drupeCount,
            lod,
            colorBase: berryBase,
            colorHighlight: berryHi,
            calyxColor: secondaryColor,
            wind: 0.40,
            seed: c * 7.3 + lt * 2.9 + bp * 4.1,
          });
        }
      }
    }

    const flowerMod = subType === 'flowering-blackberry' ? 1 : 2;
    if (accentFactor > 0.22 && c % flowerMod === 0) {
      const flAnchor = sampleBezierPoint(caneCurve, 0.88).position;
      const flCenter: Vector3Tuple = [flAnchor[0], flAnchor[1] + 0.042, flAnchor[2]];
      appendClosedPole(foliage, {
        start: flAnchor,
        end: flCenter,
        radiusStart: 0.0026,
        radiusEnd: 0.0020,
        sides: 4,
        segments: 1,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendSculptedStarFlower(petals, foliage, {
        center: flCenter,
        normal: normalizeVector([cosP * 0.35, 0.92, sinP * 0.35]),
        radius: width * (subType === 'flowering-blackberry' ? 0.042 : 0.034),
        petalCount: 5,
        petalColorBase: whiteFlower,
        petalColorTip: mixVectors(whiteFlower, srgbHexToLinear('#f6dbe4'), 0.22),
        centerColor: srgbHexToLinear('#e8be28'),
        sepalColor: secondaryColor,
        cup: 0.14,
        wind: 0.48,
      });
    }
  }
}

/** 8a. Blackberry Bush (Amoreira-Preta). */
export function buildBlackberryBush(ctx: FruitBuildContext): void {
  buildBrambleBerryBush(ctx, 'blackberry');
}

/** 8b. Raspberry Bush (Framboeseira). */
export function buildRaspberryBush(ctx: FruitBuildContext): void {
  buildBrambleBerryBush(ctx, 'raspberry');
}

/** 8c. Highbush Blueberry (Mirtilo) — refined woody shrub with elliptical foliage, 5-point scalloped indigo/pink berry clusters & white bell blossoms. */
export function buildBlueberryBush(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isAutumn = subType === 'autumn-blush-blueberry';
  const isPink = subType === 'pink-lemonade-blueberry';

  const barkDark = srgbHexToLinear('#5b4332');
  const caneColor = srgbHexToLinear('#6c563a');
  const leafTip = isAutumn
    ? mixVectors(secondaryColor, accentColor, 0.58)
    : mixVectors(secondaryColor, srgbHexToLinear('#74b83c'), 0.28);
  const leafMidrib = mixVectors(secondaryColor, srgbHexToLinear('#a2cf58'), 0.44);
  const whiteFlower = srgbHexToLinear('#faf6ee');
  const blushRed = isPink ? accentColor : srgbHexToLinear('#a8343c');

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, height * 0.10, 0],
    radiusStart: width * 0.062,
    radiusEnd: width * 0.048,
    sides: 9,
    segments: 2,
    colorStart: barkDark,
    colorEnd: caneColor,
  });

  const baseCanes = isAutumn ? 11 : isPink ? 9 : 10;
  const caneCount = lod === 0 ? baseCanes : lod === 1 ? Math.max(6, baseCanes - 3) : 5;
  const leafRows = lod === 0 ? 6 : 4;
  const leafCols = lod === 0 ? 3 : 2;
  const berryBudgets = clamp(Math.round(detailCount * clamp(accentFactor + 0.45, 0.65, 1.65)), 14, 28);
  let berriesPlaced = 0;

  for (let c = 0; c < caneCount; c++) {
    const phi = c * GOLDEN_ANGLE + 0.25;
    const tier = c / Math.max(1, caneCount - 1);
    const caneH = height * lerp(0.76, 1.04, tier) * (0.88 + 0.22 * rand());
    const spread = width * lerp(0.46, 0.24, tier) * (0.85 + 0.28 * formFactor);
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    const caneCurve: BezierPoints = {
      p0: [cosP * width * 0.03, 0, sinP * width * 0.03],
      p1: [cosP * spread * 0.26, caneH * 0.62, sinP * spread * 0.26],
      p2: [cosP * spread * 0.72, caneH * 1.04, sinP * spread * 0.72],
      p3: [cosP * spread, caneH * 0.92, sinP * spread],
    };

    appendCappedBezierTube(soil, {
      curve: caneCurve,
      segments: lod === 0 ? 12 : 8,
      sides: lod === 0 ? 7 : 5,
      radiusStart: clamp(width * 0.015, 0.010, 0.022),
      radiusEnd: clamp(width * 0.0055, 0.004, 0.009),
      colorStart: barkDark,
      colorEnd: caneColor,
      windStart: 0.04,
      windEnd: 0.42,
    });

    const caneNodes = lod === 0 ? [0.22, 0.44, 0.66] : [0.30, 0.58];
    for (let cn = 0; cn < caneNodes.length; cn++) {
      const cPos = sampleBezierPoint(caneCurve, caneNodes[cn]!).position;
      for (const side of [-1, 1] as const) {
        const ca = phi + side * (0.95 + 0.25 * rand());
        appendRoundedFruitLeaf(foliage, {
          origin: cPos,
          direction: normalizeVector([Math.cos(ca), 0.18 + 0.22 * rand(), Math.sin(ca)]),
          length: width * 0.095,
          width: width * 0.056,
          rows: leafRows,
          cols: leafCols,
          apexRoundness: 0.58,
          arch: 0.12,
          droop: 0.24,
          colorBase: secondaryColor,
          colorTip: leafTip,
          midribColor: leafMidrib,
          windBase: 0.16,
          windTip: 0.58,
          seed: c * 17 + cn * 5 + side,
        });
      }
    }

    const laterals = lod === 0 ? 4 : lod === 1 ? 3 : 2;
    for (let lt = 0; lt < laterals; lt++) {
      const t = lerp(0.32, 0.94, lt / Math.max(1, laterals - 1));
      const basePos = sampleBezierPoint(caneCurve, t).position;
      const sideSign = lt % 2 === 0 ? 1 : -1;
      const latAng = phi + sideSign * (0.65 + 0.30 * rand());
      const latLen = width * (0.14 + 0.08 * rand());
      const latEnd: Vector3Tuple = [
        basePos[0] + Math.cos(latAng) * latLen,
        basePos[1] + latLen * 0.32,
        basePos[2] + Math.sin(latAng) * latLen,
      ];

      appendClosedPole(soil, {
        start: basePos,
        end: latEnd,
        radiusStart: 0.0055,
        radiusEnd: 0.0030,
        sides: 5,
        segments: 2,
        colorStart: caneColor,
        colorEnd: scaleVector(secondaryColor, 0.75),
        windStart: 0.18,
        windEnd: 0.42,
      });

      const leafN = lod === 0 ? 5 : 3;
      for (let lf = 0; lf < leafN; lf++) {
        const lfPos = mixVectors(basePos, latEnd, lerp(0.22, 1.0, lf / Math.max(1, leafN - 1)));
        const la = latAng + (lf - 2) * 0.68;
        const isBlushed = isAutumn ? (c + lt + lf) % 2 === 0 : (c + lt + lf) % 5 === 0;
        appendRoundedFruitLeaf(foliage, {
          origin: lfPos,
          direction: normalizeVector([Math.cos(la), 0.22 + 0.2 * rand(), Math.sin(la)]),
          length: width * 0.088,
          width: width * 0.048,
          rows: leafRows,
          cols: leafCols,
          apexRoundness: 0.56,
          arch: 0.12,
          droop: 0.20,
          colorBase: secondaryColor,
          colorTip: isBlushed ? mixVectors(leafTip, blushRed, 0.56) : leafTip,
          midribColor: leafMidrib,
          windBase: 0.22,
          windTip: 0.65,
        });
      }

      if (berriesPlaced < berryBudgets && lt >= 1) {
        berriesPlaced++;
        const clusterBase = mixVectors(basePos, latEnd, 0.76);
        const countInCluster = lod === 0 ? (isPink ? 6 : 5) : 4;
        const bR = width * 0.018;
        const bloomTint = mixVectors(primaryColor, accentColor, 0.48);
        for (let bi = 0; bi < countInCluster; bi++) {
          const ba = (bi / countInCluster) * TAU + c * 0.7;
          const dropY = -0.016 - (bi % 2) * 0.018;
          const bCenter: Vector3Tuple = [
            clusterBase[0] + Math.cos(ba) * bR * 1.45,
            clusterBase[1] + dropY,
            clusterBase[2] + Math.sin(ba) * bR * 1.45,
          ];
          appendClosedPole(foliage, {
            start: clusterBase,
            end: [bCenter[0], bCenter[1] + bR * 0.85, bCenter[2]],
            radiusStart: 0.0022,
            radiusEnd: 0.0018,
            sides: 4,
            segments: 1,
            colorStart: secondaryColor,
            colorEnd: secondaryColor,
          });
          const unripe = bi === countInCluster - 1 && rand() < 0.35;
          const berryCol = unripe ? mixVectors(primaryColor, blushRed, 0.55) : primaryColor;
          appendSeamlessLatheSolid(surface, {
            center: bCenter,
            height: bR * 1.82,
            rings: lod === 0 ? 8 : 6,
            sides: lod === 0 ? 10 : 7,
            bottomCavityDepth: bR * 0.22,
            radiusFn: (rt, angle) => {
              const crown = rt < 0.22 ? 1 + 0.16 * Math.cos(angle * 5) : 1;
              return bR * Math.pow(Math.sin(rt * Math.PI), 0.68) * crown;
            },
            colorFn: rt => mixVectors(berryCol, bloomTint, Math.pow(Math.sin(rt * Math.PI), 1.4) * 0.42),
            wind: 0.38,
          });
        }

        if (lt === laterals - 1 && lod < 2) {
          appendSeamlessLatheSolid(petals, {
            center: [latEnd[0], latEnd[1] - 0.016, latEnd[2]],
            height: 0.026,
            rings: 6,
            sides: 8,
            radiusFn: rt => 0.012 * (0.42 + 0.58 * Math.sin(rt * Math.PI)) * (rt < 0.2 ? 0.72 : 1),
            colorFn: rt => mixVectors(whiteFlower, srgbHexToLinear('#f2dce2'), (1 - rt) * 0.25),
            wind: 0.44,
          });
        }
      }
    }
  }
}

/** 9. Papaya Tree (Mamoeiro) — single stout leaf-scarred ringed trunk, tight upper trunk collar of heavy hanging papayas, long hollow arching petioles & grand 7-lobed palmate leaf crown. */
export function buildPapayaTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isHawaii = subType === 'papaya-hawaii';
  const isRedLady = subType === 'papaya-red-lady';

  const trunkBaseCol = srgbHexToLinear('#7b7054');
  const trunkTopCol = srgbHexToLinear('#6c8442');
  const petioleCol = isRedLady ? mixVectors(accentColor, srgbHexToLinear('#6d7c34'), 0.45) : srgbHexToLinear('#7ea844');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#74ba36'), 0.30);
  const leafVein = srgbHexToLinear('#a8d658');
  const unripeGreen = srgbHexToLinear('#4f8a2c');
  const creamBlossom = srgbHexToLinear('#f6efd6');

  const trunkH = height * (isHawaii ? 0.74 : 0.78);
  const trunkR = clamp(width * 0.056, 0.082, 0.135);

  const trunkCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [width * 0.018, trunkH * 0.34, -width * 0.012],
    p2: [-width * 0.014, trunkH * 0.68, width * 0.016],
    p3: [0, trunkH, 0],
  };

  // Single unbranched stout trunk with horizontal crescent leaf-scar rings & basal root flare
  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: lod === 0 ? 22 : lod === 1 ? 14 : 9,
    sides: lod === 0 ? 14 : 9,
    radiusStart: trunkR * 1.38,
    radiusEnd: trunkR * 0.64,
    colorStart: trunkBaseCol,
    colorEnd: trunkTopCol,
    radiusProfile: (t, angle) => {
      const rootFlare = 1 + 0.32 * Math.exp(-t * 8.5);
      const leafScars = 1 + 0.055 * Math.sin(t * Math.PI * 24 + Math.cos(angle * 3) * 0.4);
      return rootFlare * leafScars;
    },
    uvVScale: 2.6,
  });

  // Densely packed iconic Papaya Fruit Collar hugging the upper trunk right beneath the leaf crown!
  if (accentFactor > 0.12) {
    const fruitCount = clamp(Math.round(detailCount * clamp(accentFactor + 0.15, 0.45, 1.15)), 6, 15);
    const fruitRings = lod === 0 ? 12 : 8;
    const fruitSides = lod === 0 ? 14 : 10;

    for (let f = 0; f < fruitCount; f++) {
      const tier = f / Math.max(1, fruitCount - 1);
      const trunkT = lerp(0.60, 0.90, tier);
      const phi = f * GOLDEN_ANGLE + 0.35;
      const trunkCenter = sampleBezierPoint(trunkCurve, trunkT).position;
      const localTrunkR = lerp(trunkR * 1.38, trunkR * 0.64, trunkT);

      // Lower fruits are larger & riper golden-orange; upper fruits are smaller & greener!
      const sizeScale = lerp(1.12, 0.68, tier) * (0.92 + 0.16 * rand());
      const fLen = height * (isHawaii ? 0.088 : 0.118) * sizeScale;
      const fR = fLen * (isHawaii ? 0.38 : 0.31);
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const attach: Vector3Tuple = [
        trunkCenter[0] + cosP * localTrunkR * 0.92,
        trunkCenter[1],
        trunkCenter[2] + sinP * localTrunkR * 0.92,
      ];
      const fruitTop: Vector3Tuple = [
        trunkCenter[0] + cosP * (localTrunkR + fR * 0.96),
        trunkCenter[1] - 0.018,
        trunkCenter[2] + sinP * (localTrunkR + fR * 0.96),
      ];
      const fruitCenter: Vector3Tuple = [
        fruitTop[0] + cosP * fR * 0.14,
        fruitTop[1] - fLen * 0.46,
        fruitTop[2] + sinP * fR * 0.14,
      ];

      appendClosedPole(foliage, {
        start: attach,
        end: fruitTop,
        radiusStart: 0.009,
        radiusEnd: 0.007,
        sides: 5,
        segments: 1,
        colorStart: trunkTopCol,
        colorEnd: unripeGreen,
      });

      const ripeness = clamp(1.05 - tier * 0.88 + (rand() - 0.5) * 0.18, 0.08, 1);
      const skinColor = mixVectors(unripeGreen, primaryColor, ripeness);

      appendSeamlessLatheSolid(surface, {
        center: fruitCenter,
        axis: normalizeVector([-cosP * 0.24, 1, -sinP * 0.24]),
        height: fLen,
        rings: fruitRings,
        sides: fruitSides,
        radiusFn: (rt, angle) => {
          // Subtle 5-sided longitudinal papaya flutes + pyriform swell below mid-body
          const pear = Math.pow(Math.sin(rt * Math.PI), 0.64) * lerp(1.16, 0.72, Math.pow(rt, 0.85));
          const flutes = 1 + 0.045 * Math.cos(angle * 5) * Math.sin(rt * Math.PI);
          return fR * pear * flutes;
        },
        colorFn: (rt, angle) => {
          const streak = 0.5 + 0.5 * Math.cos(angle * 5);
          const tone = mixVectors(skinColor, unripeGreen, rt * 0.28 + (1 - ripeness) * 0.22);
          return scaleVector(tone, 0.90 + 0.14 * streak);
        },
        wind: 0.14,
      });
    }

    // Small creamy-white axillary papaya flowers just above the uppermost green fruits
    if (lod < 2) {
      const flCrown = sampleBezierPoint(trunkCurve, 0.93).position;
      for (let fl = 0; fl < 6; fl++) {
        const fa = (fl / 6) * TAU + 0.5;
        const flPos: Vector3Tuple = [
          flCrown[0] + Math.cos(fa) * (trunkR * 0.95 + 0.05),
          flCrown[1] + 0.02,
          flCrown[2] + Math.sin(fa) * (trunkR * 0.95 + 0.05),
        ];
        appendSculptedStarFlower(petals, foliage, {
          center: flPos,
          normal: normalizeVector([Math.cos(fa) * 0.82, 0.55, Math.sin(fa) * 0.82]),
          radius: 0.044,
          petalCount: 5,
          petalColorBase: creamBlossom,
          petalColorTip: creamBlossom,
          centerColor: srgbHexToLinear('#ebd254'),
          sepalColor: unripeGreen,
          cup: 0.28,
          wind: 0.25,
        });
      }
    }
  }

  // Grand Umbrella Crown of long hollow petioles + deeply 7-lobed palmate Papaya leaves!
  const crownTop = sampleBezierPoint(trunkCurve, 0.98).position;
  const leafCount = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const palmRings = lod === 0 ? 5 : 3;
  const palmSteps = lod === 0 ? 28 : lod === 1 ? 20 : 14;

  for (let l = 0; l < leafCount; l++) {
    const tier = l / Math.max(1, leafCount - 1);
    const phi = l * GOLDEN_ANGLE;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const petLen = width * lerp(0.38, 0.22, tier) * (0.86 + 0.24 * formFactor);
    const startY = crownTop[1] - lerp(0.14, 0.0, tier);
    const liftY = height * lerp(0.06, 0.24, tier);

    const petCurve: BezierPoints = {
      p0: [crownTop[0] + cosP * trunkR * 0.45, startY, crownTop[2] + sinP * trunkR * 0.45],
      p1: [crownTop[0] + cosP * petLen * 0.45, startY + liftY * 0.92, crownTop[2] + sinP * petLen * 0.45],
      p2: [crownTop[0] + cosP * petLen * 0.82, startY + liftY * 1.06, crownTop[2] + sinP * petLen * 0.82],
      p3: [crownTop[0] + cosP * petLen, startY + liftY * 0.84, crownTop[2] + sinP * petLen],
    };
    appendCappedBezierTube(foliage, {
      curve: petCurve,
      segments: lod === 0 ? 7 : 5,
      sides: 6,
      radiusStart: trunkR * 0.14,
      radiusEnd: trunkR * 0.075,
      colorStart: petioleCol,
      colorEnd: mixVectors(petioleCol, leafVein, 0.35),
      windStart: 0.06,
      windEnd: 0.34,
    });

    const bladeR = width * lerp(0.24, 0.14, tier) * (0.88 + 0.22 * formFactor);
    appendPalmateBotanicalLeaf(foliage, {
      origin: petCurve.p3,
      direction: normalizeVector([cosP * 0.92, lerp(-0.18, 0.36, tier), sinP * 0.92]),
      radius: bladeR,
      lobes: 7,
      rings: palmRings,
      angularSteps: palmSteps,
      droop: lerp(0.42, 0.18, tier),
      cup: 0.08,
      veinDepth: 0.058,
      colorCenter: scaleVector(secondaryColor, 0.88),
      colorMargin: leafTip,
      veinColor: leafVein,
      roll: (rand() - 0.5) * 0.25,
      windBase: 0.28,
      windTip: 0.82,
      seedPhase: l * 2.71,
    });
  }
}

/** 10. Dragonfruit Trellis (Pitaya em Tutor) — orchard support post + top cross-ring frame, cascading 3-winged triangular scalloped succulent stems, scaled pitayas & nocturnal blossoms. */
export function buildDragonfruitTrellis(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isYellow = subType === 'yellow-pitaya';
  const isNocturnal = subType === 'white-flesh-dragonfruit';

  const postDark = srgbHexToLinear('#5f4733');
  const postLight = srgbHexToLinear('#8d7258');
  const cactusDark = scaleVector(secondaryColor, 0.78);
  const cactusBright = mixVectors(secondaryColor, srgbHexToLinear('#6cb844'), 0.34);
  const spineTan = srgbHexToLinear('#c8b68c');
  const bractGreen = srgbHexToLinear('#6ab434');
  const stamenGold = srgbHexToLinear('#f2c828');

  const postH = height * 0.78;
  const postR = clamp(width * 0.048, 0.055, 0.085);
  const ringR = clamp(width * 0.20, 0.22, 0.34);

  // Sturdy central orchard support post grounded squarely at y = 0
  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, postH, 0],
    radiusStart: postR * 1.15,
    radiusEnd: postR * 0.96,
    sides: lod === 0 ? 10 : 7,
    segments: 8,
    colorStart: postDark,
    colorEnd: postLight,
    chamferRatio: 0.16,
    barkFlutes: 6,
    barkAmplitude: 0.035,
    uvVScale: 2.4,
  });

  // Top cross-bars + octagonal crown support ring (traditional dragonfruit tutor frame)
  for (const angle of [0, Math.PI * 0.5]) {
    appendClosedPole(soil, {
      start: [-Math.cos(angle) * ringR, postH * 0.96, -Math.sin(angle) * ringR],
      end: [Math.cos(angle) * ringR, postH * 0.96, Math.sin(angle) * ringR],
      radiusStart: postR * 0.42,
      radiusEnd: postR * 0.42,
      sides: 6,
      segments: 3,
      colorStart: postDark,
      colorEnd: postLight,
    });
  }
  const ringSegs = 8;
  for (let s = 0; s < ringSegs; s++) {
    const a0 = (s / ringSegs) * TAU;
    const a1 = ((s + 1) / ringSegs) * TAU;
    appendClosedPole(soil, {
      start: [Math.cos(a0) * ringR, postH * 0.96, Math.sin(a0) * ringR],
      end: [Math.cos(a1) * ringR, postH * 0.96, Math.sin(a1) * ringR],
      radiusStart: postR * 0.34,
      radiusEnd: postR * 0.34,
      sides: 6,
      segments: 1,
      colorStart: postDark,
      colorEnd: postLight,
    });
  }

  // Reusable 3-winged triangular scalloped succulent cladode radial profile!
  const triangularProfile = (t: number, angle: number, phase: number): number => {
    const threeWings = 1 + 0.38 * Math.cos(angle * 3 + phase);
    const scallopedNodes = 1 + 0.08 * Math.sin(t * Math.PI * 12);
    const tipTaper = t > 0.88 ? lerp(1, 0.42, (t - 0.88) / 0.12) : 1;
    return threeWings * scallopedNodes * tipTaper;
  };

  // 4 slender 3-winged climbing stems hugging the textured wooden post up from y = 0 to the top crown frame
  const stemR = clamp(width * 0.023, 0.023, 0.036);
  for (let c = 0; c < 4; c++) {
    const ca = (c / 4) * TAU + 0.35;
    const hugR = postR * 1.18;
    const climbCurve: BezierPoints = {
      p0: [Math.cos(ca) * hugR * 1.12, 0, Math.sin(ca) * hugR * 1.12],
      p1: [Math.cos(ca + 0.22) * hugR, postH * 0.35, Math.sin(ca + 0.22) * hugR],
      p2: [Math.cos(ca - 0.16) * hugR, postH * 0.72, Math.sin(ca - 0.16) * hugR],
      p3: [Math.cos(ca) * ringR * 0.68, postH * 1.03, Math.sin(ca) * ringR * 0.68],
    };
    appendCappedBezierTube(foliage, {
      curve: climbCurve,
      segments: lod === 0 ? 14 : 9,
      sides: lod === 0 ? 9 : 6,
      radiusStart: stemR * 0.86,
      radiusEnd: stemR * 0.78,
      colorStart: cactusDark,
      colorEnd: cactusBright,
      radiusProfile: (t, a) => triangularProfile(t, a, c * 1.2),
      uvVScale: 2.8,
    });
  }

  // Sculptural wild cascade of arched & forked 3-winged dragonfruit cladodes spilling asymmetrically over the crown ring!
  const cascadeCount = lod === 0 ? 14 : lod === 1 ? 10 : 7;
  const cascadeCurves: { curve: BezierPoints; phi: number }[] = [];

  for (let s = 0; s < cascadeCount; s++) {
    const phi = s * GOLDEN_ANGLE + 0.2;
    const tier = s / Math.max(1, cascadeCount - 1);
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const swayPhi = phi + (s % 2 === 0 ? 1 : -1) * (0.28 + 0.18 * rand());
    const reach = width * lerp(0.50, 0.32, tier) * (0.82 + 0.28 * formFactor);
    const archPeakY = postH + height * lerp(0.08, 0.24, (s % 3) / 2);
    const dropEndY = postH * lerp(0.36, 0.76, (s * 0.37) % 1);

    const cascade: BezierPoints = {
      p0: [cosP * ringR * 0.45, postH * 0.98, sinP * ringR * 0.45],
      p1: [cosP * ringR * 1.24, archPeakY, sinP * ringR * 1.24],
      p2: [Math.cos(swayPhi) * reach * 0.92, lerp(archPeakY, dropEndY, 0.42), Math.sin(swayPhi) * reach * 0.92],
      p3: [Math.cos(swayPhi) * reach * 1.06, Math.max(0.36, dropEndY), Math.sin(swayPhi) * reach * 1.06],
    };
    cascadeCurves.push({ curve: cascade, phi: swayPhi });

    appendCappedBezierTube(foliage, {
      curve: cascade,
      segments: lod === 0 ? 14 : 9,
      sides: lod === 0 ? 9 : 6,
      radiusStart: stemR * 0.94,
      radiusEnd: stemR * 0.58,
      colorStart: cactusDark,
      colorEnd: cactusBright,
      radiusProfile: (t, a) => triangularProfile(t, a, s * 1.7),
      windStart: 0.08,
      windEnd: 0.42,
      uvVScale: 2.4,
    });

    // Jointed secondary side cladode branching off mid-arch for natural asymmetric cactus architecture!
    if (lod < 2 && s % 2 === 0) {
      const jointPos = sampleBezierPoint(cascade, 0.38).position;
      const forkAng = swayPhi + (s % 4 === 0 ? 0.52 : -0.52);
      const forkLen = reach * 0.58;
      const forkCurve: BezierPoints = {
        p0: jointPos,
        p1: [jointPos[0] + Math.cos(forkAng) * forkLen * 0.45, jointPos[1] + 0.08, jointPos[2] + Math.sin(forkAng) * forkLen * 0.45],
        p2: [jointPos[0] + Math.cos(forkAng) * forkLen * 0.85, jointPos[1] - 0.14, jointPos[2] + Math.sin(forkAng) * forkLen * 0.85],
        p3: [jointPos[0] + Math.cos(forkAng) * forkLen, Math.max(0.38, jointPos[1] - 0.42), jointPos[2] + Math.sin(forkAng) * forkLen],
      };
      cascadeCurves.push({ curve: forkCurve, phi: forkAng });
      appendCappedBezierTube(foliage, {
        curve: forkCurve,
        segments: lod === 0 ? 10 : 7,
        sides: lod === 0 ? 9 : 6,
        radiusStart: stemR * 0.72,
        radiusEnd: stemR * 0.46,
        colorStart: cactusDark,
        colorEnd: cactusBright,
        radiusProfile: (t, a) => triangularProfile(t, a, s * 2.3 + 0.8),
        windStart: 0.18,
        windEnd: 0.48,
        uvVScale: 2.0,
      });
    }

    // Subtle cream-tan spine tufts along the scalloped outer rib (LOD 0)
    if (lod === 0 && s % 2 === 0) {
      for (let sp = 0; sp < 4; sp++) {
        const spPos = sampleBezierPoint(cascade, lerp(0.28, 0.86, sp / 3)).position;
        appendClosedPole(soil, {
          start: spPos,
          end: [spPos[0] + cosP * 0.022, spPos[1] + 0.012, spPos[2] + sinP * 0.022],
          radiusStart: 0.0022,
          radiusEnd: 0.0008,
          sides: 4,
          segments: 1,
          colorStart: spineTan,
          colorEnd: spineTan,
        });
      }
    }
  }

  // Vivid elongated sculpted Pitaya fruits with sweeping recurved green-tipped bract scales!
  const pitayaCount = clamp(Math.round(detailCount * clamp(accentFactor + 0.1, 0.4, 1.1)), 6, 12);
  const fruitRings = lod === 0 ? 12 : 8;
  const fruitSides = lod === 0 ? 14 : 9;

  for (let p = 0; p < pitayaCount; p++) {
    const host = cascadeCurves[(p * 2) % cascadeCurves.length]!;
    const t = lerp(0.56, 0.92, (p % 3) / 2);
    const pos = sampleBezierPoint(host.curve, t).position;
    const cosP = Math.cos(host.phi);
    const sinP = Math.sin(host.phi);

    const pLen = height * (isYellow ? 0.084 : 0.098) * (0.90 + 0.18 * rand());
    const pR = pLen * 0.36;
    const fruitAxis = normalizeVector([cosP * 0.36, -0.93, sinP * 0.36]);
    const fruitCenter = addVectors(pos, scaleVector(fruitAxis, pLen * 0.48));

    appendSeamlessLatheSolid(surface, {
      center: fruitCenter,
      axis: fruitAxis,
      height: pLen,
      rings: fruitRings,
      sides: fruitSides,
      bottomCavityDepth: pR * 0.16,
      radiusFn: (rt, angle) => {
        const ovoid = Math.pow(Math.sin(rt * Math.PI), 0.66) * lerp(0.88, 1.06, Math.sin(rt * Math.PI * 0.85));
        const scaleBump = isYellow ? 1 + 0.08 * Math.abs(Math.sin(angle * 5 + rt * 14)) : 1 + 0.04 * Math.sin(angle * 6 + rt * 10);
        return pR * ovoid * scaleBump;
      },
      colorFn: rt => mixVectors(scaleVector(primaryColor, 0.84), scaleVector(primaryColor, 1.12), Math.sin(rt * Math.PI)),
      wind: 0.34,
    });

    // Sweeping overlapping recurved dragonfruit scale bracts (vivid magenta/yellow base -> lime-green recurved tips!)
    const scaleCount = lod === 0 ? 12 : lod === 1 ? 8 : 5;
    for (let sc = 0; sc < scaleCount; sc++) {
      const frac = (sc + 0.5) / scaleCount;
      const sa = sc * GOLDEN_ANGLE + p * 1.9;
      const rt = lerp(0.20, 0.86, frac);
      const localR = pR * Math.pow(Math.sin(rt * Math.PI), 0.66) * 0.90;
      const origin: Vector3Tuple = [
        fruitCenter[0] + Math.cos(sa) * localR,
        fruitCenter[1] + (0.5 - rt) * pLen * 0.84,
        fruitCenter[2] + Math.sin(sa) * localR,
      ];
      appendRoundedFruitLeaf(foliage, {
        origin,
        direction: normalizeVector([Math.cos(sa) * 0.82, -0.56, Math.sin(sa) * 0.82]),
        length: pR * (isYellow ? 0.72 : 1.15),
        width: pR * 0.48,
        rows: 4,
        cols: 2,
        apexRoundness: 0.24,
        arch: 0.18,
        droop: -0.26,
        colorBase: primaryColor,
        colorTip: isYellow ? mixVectors(primaryColor, bractGreen, 0.55) : bractGreen,
        windBase: 0.32,
        windTip: 0.40,
      });
    }
  }

  // Dramatic large creamy-white Nocturnal Queen-of-the-Night blossoms oriented outward!
  if (accentFactor > 0.15) {
    const flCount = lod === 0 ? (isNocturnal ? 7 : 4) : lod === 1 ? (isNocturnal ? 4 : 2) : 2;
    for (let fl = 0; fl < flCount; fl++) {
      const host = cascadeCurves[(fl * 3 + 1) % cascadeCurves.length]!;
      const anchor = sampleBezierPoint(host.curve, 0.44 + (fl % 2) * 0.22).position;
      const normal = normalizeVector([Math.cos(host.phi) * 0.94, 0.32, Math.sin(host.phi) * 0.94]);
      const flCenter = addVectors(anchor, scaleVector(normal, 0.095));
      appendNocturnalPitayaFlower(petals, foliage, {
        center: flCenter,
        normal,
        radius: width * (isNocturnal ? 0.105 : 0.090),
        lod,
        petalColor: accentColor,
        sepalColor: mixVectors(bractGreen, srgbHexToLinear('#c6cc38'), 0.38),
        stamenColor: stamenGold,
        wind: 0.36,
      });
    }
  }
}

/** 11a. Pomegranate Tree (Romãzeira) — single centered orchard tree loaded with crowned ruby/golden pomegranates and scarlet tubular blossoms. */
export function buildPomegranateTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor } = recipe.parameters;

  const isGolden = subType === 'golden-blush-pomegranate';
  const isFlowering = subType === 'flowering-pomegranate';

  const barkDark = srgbHexToLinear('#57402e');
  const barkLight = srgbHexToLinear('#826850');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#72b838'), 0.28);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * 0.96,
    canopyRadius: width * 0.42 * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.036,
    branchCount: isFlowering ? 11 : isGolden ? 9 : 10,
    lod,
    rand,
    barkDark,
    barkLight,
    leafBase: secondaryColor,
    leafTip,
    leafLength: width * 0.088,
    leafWidth: width * 0.038,
    leafRoundness: 0.42,
    crownStartRatio: 0.25,
    phaseOffset: 0.4,
  });

  const fR = height * 0.044;
  const fruitH = fR * 2.24;
  const rings = lod === 0 ? 15 : lod === 1 ? 10 : 7;
  const sides = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]!;
    // Short woody spur connects branch anchor to the rounded fruit base so the pomegranate sits upright with its 6-pointed calyx crown on top
    const tiltOut = lerp(0.22, 0.42, rand());
    const axis = normalizeVector([a.outward[0] * tiltOut, 0.94, a.outward[2] * tiltOut]);
    const basePos: Vector3Tuple = [
      a.position[0] + a.outward[0] * fR * 0.44,
      a.position[1] - fR * 0.14,
      a.position[2] + a.outward[2] * fR * 0.44,
    ];
    appendClosedPole(soil, {
      start: a.position,
      end: addVectors(basePos, scaleVector(axis, fR * 0.10)),
      radiusStart: 0.0052,
      radiusEnd: 0.0038,
      sides: 5,
      segments: 1,
      colorStart: barkDark,
      colorEnd: barkLight,
    });
    const center = addVectors(basePos, scaleVector(axis, fruitH * 0.47));
    appendSeamlessLatheSolid(surface, {
      center,
      axis,
      height: fruitH,
      rings,
      sides,
      topCavityDepth: fR * 0.18,
      radiusFn: (rt, angle) => {
        if (rt <= 0.80) {
          const u = rt / 0.80;
          const arch = Math.pow(Math.sin(u * Math.PI * 0.92), 0.68) * lerp(1.0, 0.72, Math.pow(u, 4));
          const hex = 1 + 0.042 * Math.cos(angle * 6) * Math.sin(u * Math.PI);
          return fR * arch * hex;
        }
        const crownT = (rt - 0.80) / 0.20;
        const flare = lerp(0.279, 0.35, Math.pow(crownT, 0.85));
        const star = 1 + 0.18 * Math.cos(angle * 6) * crownT;
        return fR * flare * star;
      },
      yOffsetFn: (rt, angle) => {
        if (rt <= 0.82) return 0;
        const tipT = (rt - 0.82) / 0.18;
        return fR * 0.15 * tipT * (0.5 + 0.5 * Math.cos(angle * 6));
      },
      colorFn: rt => {
        if (rt > 0.96) return scaleVector(primaryColor, 0.44);
        if (rt > 0.80) return scaleVector(primaryColor, 0.72);
        return mixVectors(scaleVector(primaryColor, 0.78), mixVectors(primaryColor, accentColor, isGolden ? 0.55 : 0.28), rt / 0.80);
      },
      wind: 0.26,
    });

    const flowerStride = isFlowering ? 1 : 3;
    if (accentFactor > 0.28 && i % flowerStride === 0 && lod < 2) {
      appendSculptedStarFlower(petals, foliage, {
        center: [a.position[0] + a.outward[0] * 0.048, a.position[1] + 0.032, a.position[2] + a.outward[2] * 0.048],
        normal: normalizeVector([a.outward[0], 0.65, a.outward[2]]),
        radius: fR * (isFlowering ? 0.86 : 0.72),
        petalCount: 6,
        petalColorBase: accentColor,
        petalColorTip: mixVectors(accentColor, srgbHexToLinear('#ff7c2c'), 0.35),
        centerColor: srgbHexToLinear('#f2c21c'),
        sepalColor: primaryColor,
        cup: 0.28,
        wind: 0.40,
      });
    }
  }
}

/** 11b. Avocado Tree (Abacateiro) — single centered orchard tree with broad glossy canopy and pendulous pear-shaped avocados. */
export function buildAvocadoTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor } = ctx;
  const { width, height, formFactor } = recipe.parameters;

  const isFuerte = subType === 'fuerte-green-avocado';
  const isBacon = subType === 'bacon-orchard-avocado';

  const barkDark = srgbHexToLinear('#57402e');
  const barkLight = srgbHexToLinear('#826850');
  const avocadoDeep = scaleVector(primaryColor, 0.64);
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#72b838'), 0.28);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * 0.96,
    canopyRadius: width * 0.41 * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.038,
    branchCount: isFuerte ? 10 : isBacon ? 8 : 9,
    lod,
    rand,
    barkDark,
    barkLight,
    leafBase: scaleVector(secondaryColor, 0.88),
    leafTip,
    leafLength: width * 0.115,
    leafWidth: width * 0.062,
    leafRoundness: 0.56,
    crownStartRatio: 0.34,
    phaseOffset: 0.25,
  });

  const fLen = height * (isFuerte ? 0.098 : isBacon ? 0.094 : 0.088);
  const fR = fLen * (isFuerte ? 0.33 : isBacon ? 0.40 : 0.37);
  const rings = lod === 0 ? 11 : 7;
  const sides = lod === 0 ? 12 : 8;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]!;
    const stemEnd: Vector3Tuple = [a.position[0], a.position[1] - fLen * 0.45, a.position[2]];
    appendClosedPole(foliage, {
      start: a.position,
      end: stemEnd,
      radiusStart: 0.0044,
      radiusEnd: 0.0038,
      sides: 5,
      segments: 2,
      colorStart: secondaryColor,
      colorEnd: scaleVector(secondaryColor, 0.85),
    });
    appendSeamlessLatheSolid(surface, {
      center: [stemEnd[0], stemEnd[1] - fLen * 0.48, stemEnd[2]],
      height: fLen,
      rings,
      sides,
      radiusFn: (rt, angle) => {
        const pear = Math.pow(Math.sin(rt * Math.PI), 0.68) * lerp(1.18, isFuerte ? 0.48 : 0.58, Math.pow(rt, 0.78));
        const pebble = isFuerte ? 1 : 1 + 0.028 * Math.sin(angle * 9 + rt * 18);
        return fR * pear * pebble;
      },
      colorFn: rt => mixVectors(avocadoDeep, primaryColor, 0.35 + 0.65 * Math.sin(rt * Math.PI * 0.85)),
      wind: 0.26,
    });
  }
}

/** 11c. Persimmon Tree (Caquizeiro) — single centered autumn orchard tree with 4-lobed glossy persimmons and olive star calyxes. */
export function buildPersimmonTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor } = recipe.parameters;

  const isHachiya = subType === 'hachiya-crimson-persimmon';
  const isChocolate = subType === 'chocolate-persimmon';

  const barkDark = srgbHexToLinear('#57402e');
  const barkLight = srgbHexToLinear('#826850');
  const persimmonCalyx = srgbHexToLinear('#4b6e24');
  const autumnLeafTip = mixVectors(secondaryColor, accentColor, 0.46);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * 0.95,
    canopyRadius: width * 0.41 * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.036,
    branchCount: isHachiya ? 10 : isChocolate ? 8 : 9,
    lod,
    rand,
    barkDark,
    barkLight,
    leafBase: secondaryColor,
    leafTip: autumnLeafTip,
    leafLength: width * 0.105,
    leafWidth: width * 0.064,
    leafRoundness: 0.64,
    crownStartRatio: 0.32,
    phaseOffset: 1.7,
  });

  const fR = height * 0.044;
  const rings = lod === 0 ? 10 : 7;
  const sides = lod === 0 ? 14 : 9;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]!;
    const topPos: Vector3Tuple = [a.position[0], a.position[1] - fR * 0.52, a.position[2]];
    appendClosedPole(soil, {
      start: a.position,
      end: topPos,
      radiusStart: 0.004,
      radiusEnd: 0.0034,
      sides: 4,
      segments: 1,
      colorStart: barkLight,
      colorEnd: persimmonCalyx,
    });
    const fruitH = fR * (isHachiya ? 1.88 : isChocolate ? 1.62 : 1.46);
    appendSeamlessLatheSolid(surface, {
      center: [topPos[0], topPos[1] - fruitH * 0.50, topPos[2]],
      height: fruitH,
      rings,
      sides,
      topCavityDepth: fR * 0.14,
      radiusFn: (rt, angle) => {
        const body = isHachiya
          ? Math.pow(Math.sin(rt * Math.PI), 0.66) * lerp(0.76, 1.12, Math.pow(rt, 0.55))
          : Math.pow(Math.sin(rt * Math.PI), 0.62);
        const fourLobes = 1 + 0.055 * Math.cos(angle * 4) * Math.sin(rt * Math.PI);
        return fR * body * fourLobes;
      },
      colorFn: rt => mixVectors(scaleVector(primaryColor, 0.86), mixVectors(primaryColor, srgbHexToLinear('#ff9a22'), 0.30), rt),
      wind: 0.28,
    });
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * TAU + i * 0.5;
      appendRoundedFruitLeaf(foliage, {
        origin: [topPos[0], topPos[1] - 0.003, topPos[2]],
        direction: normalizeVector([Math.cos(ca) * 0.92, -0.34, Math.sin(ca) * 0.92]),
        length: fR * 1.15,
        width: fR * 0.66,
        rows: 4,
        cols: 2,
        apexRoundness: 0.45,
        droop: 0.20,
        colorBase: persimmonCalyx,
        colorTip: scaleVector(persimmonCalyx, 0.82),
      });
    }
  }
}
