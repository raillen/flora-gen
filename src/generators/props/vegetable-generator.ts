import {
  appendCappedBezierTube,
  appendClosedPole,
  appendCompoundPinnateLeaf,
  appendHighResBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { alignMeshesToGround, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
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
import type { NaturePropRecipe, VegetableVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

interface VegBuildContext {
  recipe: NaturePropRecipe;
  rand: () => number;
  lod: 0 | 1 | 2;
  surface: PlantMeshBuffers<PropMeshSlot>;
  foliage: PlantMeshBuffers<PropMeshSlot>;
  petals: PlantMeshBuffers<PropMeshSlot>;
  soil: PlantMeshBuffers<PropMeshSlot>;
  primaryColor: Vector3Tuple;
  secondaryColor: Vector3Tuple;
  accentColor: Vector3Tuple;
}

/** 1. Tomato Plant — clean rooted stem + chamfered hardwood stake, tight twine ties, compound pinnate leaves, seamless dimpled heirloom tomatoes, reflexed yellow star flowers. */
function buildTomatoPlant(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const woodDark = srgbHexToLinear('#5c4128');
  const woodLight = srgbHexToLinear('#8e6c48');
  const twineColor = srgbHexToLinear('#b89b6a');
  const stemBase = scaleVector(secondaryColor, 0.72);
  const stemTop = mixVectors(secondaryColor, srgbHexToLinear('#6ba836'), 0.35);
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#7ab53c'), 0.32);
  const unripeGreen = srgbHexToLinear('#5b942c');
  const orangeMid = srgbHexToLinear('#e8781c');

  const stakeSides = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const stemSides = lod === 0 ? 9 : lod === 1 ? 7 : 5;
  const tomatoRings = lod === 0 ? 14 : lod === 1 ? 10 : 7;
  const tomatoSides = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const leafRows = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  const leafCols = lod === 0 ? 4 : 2;

  // Clean chamfered hardwood stake grounded flush at y = 0 (zero pencil pinch, zero mud mound)
  const stakeX = -width * 0.055;
  const stakeZ = -width * 0.04;
  const stakeHeight = height * 1.04;
  const stakeRadius = clamp(width * 0.028, 0.018, 0.032);
  appendClosedPole(soil, {
    start: [stakeX, 0, stakeZ],
    end: [stakeX + (rand() - 0.5) * 0.02, stakeHeight, stakeZ + (rand() - 0.5) * 0.02],
    radiusStart: stakeRadius * 1.08,
    radiusEnd: stakeRadius * 0.90,
    sides: stakeSides,
    segments: 8,
    colorStart: woodDark,
    colorEnd: woodLight,
    chamferRatio: 0.18,
    barkFlutes: 5,
    barkAmplitude: 0.04,
    capStart: true,
    capEnd: true,
    uvVScale: 2.2,
  });

  // Main curving tomato vine emerging cleanly from y = 0 right next to the stake
  const mainCurve: BezierPoints = {
    p0: [width * 0.04, 0, width * 0.035],
    p1: [width * 0.06 * irregularity, height * 0.34, width * 0.05],
    p2: [-width * 0.03 * irregularity, height * 0.68, width * 0.03],
    p3: [width * 0.02, height * 0.94, -width * 0.01],
  };
  const mainRadius = clamp(width * 0.022, 0.013, 0.024);
  appendCappedBezierTube(foliage, {
    curve: mainCurve,
    segments: lod === 0 ? 18 : 12,
    sides: stemSides,
    radiusStart: mainRadius * 1.18,
    radiusEnd: mainRadius * 0.34,
    colorStart: stemBase,
    colorEnd: stemTop,
    windStart: 0,
    windEnd: 0.42,
    capStart: true,
    capEnd: true,
  });

  // Secondary lateral sucker shoot for fuller realistic tomato canopy
  const sideStart = sampleBezierPoint(mainCurve, 0.30).position;
  const sideCurve: BezierPoints = {
    p0: sideStart,
    p1: addVectors(sideStart, [width * 0.14, height * 0.18, -width * 0.08]),
    p2: addVectors(sideStart, [width * 0.18, height * 0.38, -width * 0.11]),
    p3: addVectors(sideStart, [width * 0.12, height * 0.52, -width * 0.06]),
  };
  appendCappedBezierTube(foliage, {
    curve: sideCurve,
    segments: lod === 0 ? 10 : 6,
    sides: Math.max(5, stemSides - 2),
    radiusStart: mainRadius * 0.68,
    radiusEnd: mainRadius * 0.25,
    colorStart: stemBase,
    colorEnd: stemTop,
    windStart: 0.15,
    windEnd: 0.62,
  });

  // 3 snug figure-8 hemp twine ties wrapping BOTH stake and main stem tightly (zero floating rings)
  for (const tieT of [0.24, 0.54, 0.80]) {
    const stemPos = sampleBezierPoint(mainCurve, tieT).position;
    const tieY = stemPos[1];
    const stakeCenter: Vector3Tuple = [stakeX, tieY, stakeZ];
    const mid = mixVectors(stakeCenter, stemPos, 0.5);
    const span = Math.hypot(stemPos[0] - stakeX, stemPos[2] - stakeZ);
    const loopRx = span * 0.5 + stakeRadius * 1.15;
    const loopRz = Math.max(stakeRadius, mainRadius) * 1.18;
    const dirAngle = Math.atan2(stemPos[2] - stakeZ, stemPos[0] - stakeX);
    const cosD = Math.cos(dirAngle);
    const sinD = Math.sin(dirAngle);

    const tieSegs = lod === 0 ? 16 : 10;
    for (let s = 0; s < tieSegs; s++) {
      const a0 = (s / tieSegs) * TAU;
      const a1 = ((s + 1) / tieSegs) * TAU;
      const pA = [
        mid[0] + (Math.cos(a0) * loopRx * cosD - Math.sin(a0) * loopRz * sinD),
        tieY + Math.sin(a0 * 2) * 0.004,
        mid[2] + (Math.cos(a0) * loopRx * sinD + Math.sin(a0) * loopRz * cosD),
      ] as Vector3Tuple;
      const pB = [
        mid[0] + (Math.cos(a1) * loopRx * cosD - Math.sin(a1) * loopRz * sinD),
        tieY + Math.sin(a1 * 2) * 0.004,
        mid[2] + (Math.cos(a1) * loopRx * sinD + Math.sin(a1) * loopRz * cosD),
      ] as Vector3Tuple;
      appendClosedPole(soil, {
        start: pA,
        end: pB,
        radiusStart: 0.0048,
        radiusEnd: 0.0048,
        sides: 5,
        segments: 1,
        colorStart: twineColor,
        colorEnd: scaleVector(twineColor, 0.92),
        capStart: false,
        capEnd: false,
      });
    }
  }

  // Compound pinnate tomato leaves arranged in spiral phyllotaxis from 16% to 92% height
  const leafCount = Math.round(lerp(9, 16, formFactor) * (lod === 0 ? 1 : lod === 1 ? 0.75 : 0.55));
  for (let i = 0; i < leafCount; i++) {
    const t = lerp(0.16, 0.92, i / Math.max(1, leafCount - 1));
    const onSideShoot = i % 4 === 2 && t < 0.78;
    const nodePos = onSideShoot
      ? sampleBezierPoint(sideCurve, clamp((t - 0.16) / 0.62, 0.15, 0.95)).position
      : sampleBezierPoint(mainCurve, t).position;
    const az = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.35 * irregularity;
    const sizeScale = (0.72 + 0.36 * Math.sin(t * Math.PI * 0.88)) * (0.85 + 0.25 * formFactor);
    const frondLen = width * 0.42 * sizeScale;
    const pitch = lerp(0.32, 0.08, t);
    const dir = normalizeVector([Math.cos(az), pitch, Math.sin(az)]);

    appendCompoundPinnateLeaf(foliage, foliage, {
      origin: nodePos,
      direction: dir,
      length: frondLen,
      leafletPairs: lod === 0 ? 3 : 2,
      leafletLength: frondLen * 0.32,
      leafletWidth: frondLen * 0.19,
      leafletShape: 'serrated',
      rachisRadius: 0.0055 * sizeScale,
      rachisDroop: 0.24 + 0.14 * (1 - t),
      rowsPerLeaflet: leafRows,
      colsPerLeaflet: leafCols,
      colorBase: secondaryColor,
      colorTip: leafTip,
      rachisColor: stemBase,
      windBase: t * 0.28,
      windTip: clamp(t * 0.65 + 0.25, 0.3, 0.95),
      seed: i * 3.17,
    });
  }

  // Fruiting trusses with plump seamless heirloom tomatoes + snug 5-star calyxes
  const trussCount = clamp(Math.round(detailCount * 0.72), 3, 7);
  for (let tr = 0; tr < trussCount; tr++) {
    const t = lerp(0.22, 0.76, tr / Math.max(1, trussCount - 1));
    const anchor = sampleBezierPoint(mainCurve, t).position;
    const az = tr * GOLDEN_ANGLE + 1.15;
    const trussLen = width * (0.20 + 0.08 * rand());
    const trussTip: Vector3Tuple = [
      anchor[0] + Math.cos(az) * trussLen,
      anchor[1] - trussLen * 0.42,
      anchor[2] + Math.sin(az) * trussLen,
    ];
    const trussCurve: BezierPoints = {
      p0: anchor,
      p1: addVectors(anchor, [Math.cos(az) * trussLen * 0.45, trussLen * 0.08, Math.sin(az) * trussLen * 0.45]),
      p2: addVectors(anchor, [Math.cos(az) * trussLen * 0.85, -trussLen * 0.15, Math.sin(az) * trussLen * 0.85]),
      p3: trussTip,
    };
    appendCappedBezierTube(foliage, {
      curve: trussCurve,
      segments: 6,
      sides: 5,
      radiusStart: 0.0055,
      radiusEnd: 0.0028,
      colorStart: stemBase,
      colorEnd: secondaryColor,
      windStart: t * 0.25,
      windEnd: t * 0.45,
    });

    const fruitsInTruss = lod === 2 ? 2 : 3 + (tr % 2);
    for (let f = 0; f < fruitsInTruss; f++) {
      const ft = lerp(0.32, 0.96, f / Math.max(1, fruitsInTruss - 1));
      const stemNode = sampleBezierPoint(trussCurve, ft).position;
      const sideSign = f % 2 === 0 ? 1 : -1;
      const perpX = -Math.sin(az) * sideSign;
      const perpZ = Math.cos(az) * sideSign;
      const tomatoR = width * lerp(0.068, 0.052, t) * (0.90 + 0.20 * rand());
      const pedicelEnd: Vector3Tuple = [
        stemNode[0] + perpX * tomatoR * 0.55,
        stemNode[1] - tomatoR * 0.42,
        stemNode[2] + perpZ * tomatoR * 0.55,
      ];

      // Short pedicel stalk connecting truss directly into the tomato's top cavity
      appendClosedPole(foliage, {
        start: stemNode,
        end: [pedicelEnd[0], pedicelEnd[1] - tomatoR * 0.05, pedicelEnd[2]],
        radiusStart: 0.0032,
        radiusEnd: 0.0024,
        sides: 5,
        segments: 2,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
        windStart: t * 0.3,
        windEnd: t * 0.35,
      });

      const tomatoCenter: Vector3Tuple = [pedicelEnd[0], pedicelEnd[1] - tomatoR * 0.82, pedicelEnd[2]];
      // Realistic ripeness gradient: lower/mid trusses rich ruby-red, only highest young buds blush orange-green
      const ripeness = clamp(0.68 + accentFactor * 0.48 - t * 0.28 - f * 0.04 + (rand() - 0.5) * 0.10, 0.25, 1);
      const skinColor =
        ripeness > 0.72
          ? primaryColor
          : ripeness > 0.48
            ? mixVectors(orangeMid, primaryColor, (ripeness - 0.48) / 0.24)
            : mixVectors(unripeGreen, orangeMid, ripeness / 0.48);
      const shoulderColor = mixVectors(skinColor, unripeGreen, 0.18 * (1 - ripeness * 0.65));
      const lobePhase = rand() * TAU;

      appendSeamlessLatheSolid(surface, {
        center: tomatoCenter,
        axis: normalizeVector([perpX * 0.08, 1, perpZ * 0.08]),
        height: tomatoR * 1.72,
        rings: tomatoRings,
        sides: tomatoSides,
        topCavityDepth: tomatoR * 0.20,
        bottomCavityDepth: tomatoR * 0.06,
        radiusFn: (rt, angle) => {
          const oblate = Math.pow(Math.sin(rt * Math.PI), 0.72) * (1 + 0.08 * Math.sin(rt * Math.PI * 1.15));
          const heirloomLobes = 1 + 0.045 * Math.cos(angle * 5 + lobePhase) * Math.sin(rt * Math.PI);
          return tomatoR * oblate * heirloomLobes;
        },
        colorFn: rt => {
          const baseCol = mixVectors(scaleVector(skinColor, 0.78), skinColor, Math.sin(rt * Math.PI * 0.82));
          return rt > 0.80 ? mixVectors(baseCol, shoulderColor, (rt - 0.80) / 0.20) : baseCol;
        },
        wind: t * 0.34,
      });

      // Crisp 5-star green calyx sepals hugging the recessed top crown
      const crownPos: Vector3Tuple = [pedicelEnd[0], pedicelEnd[1] - tomatoR * 0.06, pedicelEnd[2]];
      for (let sep = 0; sep < 5; sep++) {
        const sAng = (sep / 5) * TAU + lobePhase;
        const sDir = normalizeVector([Math.cos(sAng), -0.18, Math.sin(sAng)]);
        appendHighResBotanicalLeaf(foliage, {
          origin: crownPos,
          direction: sDir,
          length: tomatoR * 0.62,
          width: tomatoR * 0.18,
          shape: 'lanceolate',
          rows: 4,
          cols: 2,
          arch: 0.08,
          droop: 0.36,
          cup: 0.04,
          vFold: 0.05,
          colorBase: stemBase,
          colorTip: secondaryColor,
          windBase: t * 0.34,
          windTip: t * 0.38,
        });
      }
    }
  }

  // Upper yellow reflexed star tomato blossoms
  if (accentFactor > 0.15) {
    const flowerCount = lod === 2 ? 3 : Math.round(lerp(4, 9, accentFactor));
    const petalBase = accentColor;
    const petalTip = mixVectors(accentColor, srgbHexToLinear('#fff298'), 0.35);
    const antherColor = srgbHexToLinear('#d99b10');
    for (let fl = 0; fl < flowerCount; fl++) {
      const ft = lerp(0.68, 0.94, fl / Math.max(1, flowerCount - 1));
      const node = sampleBezierPoint(mainCurve, ft).position;
      const az = fl * GOLDEN_ANGLE + 0.5;
      const dist = width * (0.12 + 0.07 * rand());
      const flCenter: Vector3Tuple = [
        node[0] + Math.cos(az) * dist,
        node[1] + 0.02 - 0.04 * rand(),
        node[2] + Math.sin(az) * dist,
      ];
      appendClosedPole(foliage, {
        start: node,
        end: flCenter,
        radiusStart: 0.0028,
        radiusEnd: 0.0020,
        sides: 4,
        segments: 2,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendSculptedStarFlower(petals, foliage, {
        center: flCenter,
        normal: normalizeVector([Math.cos(az) * 0.65, -0.45, Math.sin(az) * 0.65]),
        radius: width * 0.042,
        petalCount: 5,
        petalColorBase: petalBase,
        petalColorTip: petalTip,
        centerColor: antherColor,
        sepalColor: stemBase,
        reflex: 0.22,
        cup: 0.06,
        wind: 0.55,
      });
    }
  }
}

/** 2. Corn Stalk — clean culms with adventitious brace roots grounded at y = 0, arching V-trough leaves, golden corn ears in peeling husks + silk + apical tassel. */
function buildCornStalk(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const stalkCount = clamp(Math.round(detailCount), 2, 6);
  const culmBaseColor = scaleVector(secondaryColor, 0.66);
  const culmTopColor = mixVectors(secondaryColor, srgbHexToLinear('#8bc440'), 0.28);
  const midribCream = srgbHexToLinear('#d6e8a6');
  const huskColor = mixVectors(secondaryColor, srgbHexToLinear('#7eb23e'), 0.38);
  const silkColor = mixVectors(accentColor, srgbHexToLinear('#b56e28'), 0.35);
  const rootColor = srgbHexToLinear('#7d6846');

  const leafRows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const leafCols = lod === 0 ? 4 : 2;
  const earRings = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const earSides = lod === 0 ? 14 : lod === 1 ? 10 : 8;

  for (let s = 0; s < stalkCount; s++) {
    const ringR = stalkCount === 1 ? 0 : width * 0.22 * (0.55 + 0.45 * ((s % 2) * 0.6 + 0.4));
    const ringAng = (s / stalkCount) * TAU + rand() * 0.45;
    const baseX = Math.cos(ringAng) * ringR;
    const baseZ = Math.sin(ringAng) * ringR * (depth / Math.max(0.2, width));
    const stalkH = height * (0.84 + 0.22 * rand());
    const leanX = (rand() - 0.5) * width * 0.16 * irregularity;
    const leanZ = (rand() - 0.5) * depth * 0.16 * irregularity;
    const culmR = clamp(stalkH * 0.015, 0.016, 0.032);

    const culmCurve: BezierPoints = {
      p0: [baseX, 0, baseZ],
      p1: [baseX + leanX * 0.3, stalkH * 0.35, baseZ + leanZ * 0.3],
      p2: [baseX + leanX * 0.8, stalkH * 0.72, baseZ + leanZ * 0.8],
      p3: [baseX + leanX, stalkH, baseZ + leanZ],
    };

    // Jointed culm with subtle nodal swellings
    appendCappedBezierTube(foliage, {
      curve: culmCurve,
      segments: lod === 0 ? 18 : 12,
      sides: lod === 0 ? 10 : 7,
      radiusStart: culmR * 1.15,
      radiusEnd: culmR * 0.38,
      colorStart: culmBaseColor,
      colorEnd: culmTopColor,
      radiusProfile: t => 1 + 0.10 * Math.pow(Math.max(0, Math.cos(t * Math.PI * 12)), 8),
      windStart: 0,
      windEnd: 0.65,
    });

    // Authentic diagonal adventitious prop/brace roots anchoring cleanly to y = 0 (zero mud mound!)
    const braceNode = sampleBezierPoint(culmCurve, 0.075).position;
    const braceCount = lod === 2 ? 4 : 7;
    for (let br = 0; br < braceCount; br++) {
      const bAng = (br / braceCount) * TAU + s * 0.7;
      const spread = culmR * (2.6 + 1.1 * rand());
      appendClosedPole(soil, {
        start: [braceNode[0] + Math.cos(bAng) * culmR * 0.7, braceNode[1], braceNode[2] + Math.sin(bAng) * culmR * 0.7],
        end: [baseX + Math.cos(bAng) * spread, 0, baseZ + Math.sin(bAng) * spread],
        radiusStart: culmR * 0.24,
        radiusEnd: culmR * 0.14,
        sides: 5,
        segments: 3,
        colorStart: mixVectors(culmBaseColor, rootColor, 0.65),
        colorEnd: rootColor,
      });
    }

    // Long arching alternating V-trough corn leaves
    const leavesOnStalk = lod === 0 ? 10 : lod === 1 ? 7 : 5;
    for (let l = 0; l < leavesOnStalk; l++) {
      const lt = lerp(0.14, 0.88, l / Math.max(1, leavesOnStalk - 1));
      const pos = sampleBezierPoint(culmCurve, lt).position;
      const az = ringAng + l * (Math.PI * 0.94) + (rand() - 0.5) * 0.35;
      const leafLen = stalkH * lerp(0.38, 0.24, lt) * (0.78 + 0.35 * formFactor);
      const leafW = leafLen * 0.14;
      const dir = normalizeVector([Math.cos(az), lerp(0.55, 0.28, lt), Math.sin(az)]);

      appendHighResBotanicalLeaf(foliage, {
        origin: [pos[0] + Math.cos(az) * culmR * 0.6, pos[1], pos[2] + Math.sin(az) * culmR * 0.6],
        direction: dir,
        length: leafLen,
        width: leafW,
        shape: 'lanceolate',
        rows: leafRows,
        cols: leafCols,
        arch: 0.26,
        droop: 0.46 + 0.18 * (1 - lt),
        cup: 0.04,
        vFold: 0.14,
        twist: (l % 2 === 0 ? 1 : -1) * 0.16,
        colorBase: secondaryColor,
        colorTip: culmTopColor,
        midribColor: midribCream,
        windBase: lt * 0.3,
        windTip: clamp(lt * 0.65 + 0.3, 0.35, 0.98),
      });
    }

    // 1–2 plump golden corn ears cradled in peeling green husks + silk tassels
    const earsOnStalk = accentFactor > 0.5 ? 2 : 1;
    for (let e = 0; e < earsOnStalk; e++) {
      const et = 0.44 + e * 0.15;
      const node = sampleBezierPoint(culmCurve, et).position;
      const earAz = ringAng + e * 2.4 + 0.9;
      const earLen = stalkH * 0.155 * (0.9 + 0.2 * rand());
      const earR = earLen * 0.19;
      const earAxis = normalizeVector([Math.cos(earAz) * 0.46, 0.88, Math.sin(earAz) * 0.46]);
      const earCenter = addVectors(node, scaleVector(earAxis, earLen * 0.52));

      // Golden kernel cob with subtle kernel-row bead modulation
      appendSeamlessLatheSolid(surface, {
        center: earCenter,
        axis: earAxis,
        height: earLen,
        rings: earRings,
        sides: earSides,
        radiusFn: (rt, angle) => {
          const cob = Math.pow(Math.sin(rt * Math.PI), 0.55) * (1.06 - 0.28 * rt);
          const kernels = 1 + 0.032 * Math.sin(angle * 12) * Math.sin(rt * Math.PI * 16);
          return earR * cob * kernels;
        },
        colorFn: (rt, angle) => {
          const bead = 0.92 + 0.08 * Math.sin(angle * 12) * Math.sin(rt * Math.PI * 16);
          return scaleVector(mixVectors(scaleVector(primaryColor, 0.88), primaryColor, rt), bead);
        },
        wind: et * 0.35,
      });

      // Layered green husks hugging lower 70% & peeling gracefully open at top
      const huskCount = lod === 2 ? 4 : 6;
      for (let h = 0; h < huskCount; h++) {
        const hAng = earAz + (h / huskCount) * TAU;
        const peelOut = h < 2 ? 0.52 : 0.22;
        const hDir = normalizeVector(addVectors(earAxis, [Math.cos(hAng) * peelOut, 0.08, Math.sin(hAng) * peelOut]));
        appendHighResBotanicalLeaf(foliage, {
          origin: addVectors(node, [Math.cos(hAng) * earR * 0.55, 0, Math.sin(hAng) * earR * 0.55]),
          direction: hDir,
          length: earLen * (h < 2 ? 0.96 : 0.82),
          width: earR * 1.45,
          shape: 'lanceolate',
          rows: 6,
          cols: 3,
          arch: 0.06,
          droop: h < 2 ? 0.38 : 0.12,
          cup: 0.16,
          vFold: 0.06,
          colorBase: huskColor,
          colorTip: culmTopColor,
          windBase: et * 0.32,
          windTip: et * 0.48,
        });
      }

      // Silky amber corn silk tuft spilling out of the ear tip
      const earTip = addVectors(earCenter, scaleVector(earAxis, earLen * 0.46));
      const silkStrands = lod === 2 ? 4 : 8;
      for (let sk = 0; sk < silkStrands; sk++) {
        const skAng = (sk / silkStrands) * TAU;
        const skDir = normalizeVector([Math.cos(skAng) * 0.55, -0.35, Math.sin(skAng) * 0.55]);
        appendHighResBotanicalLeaf(petals, {
          origin: earTip,
          direction: skDir,
          length: earLen * 0.36,
          width: earR * 0.18,
          shape: 'lanceolate',
          rows: 4,
          cols: 2,
          arch: 0.14,
          droop: 0.55,
          colorBase: silkColor,
          colorTip: accentColor,
          windBase: 0.45,
          windTip: 0.85,
        });
      }
    }

    // Branched apical male tassel (pendão) at the very crown of the stalk
    const topPos = sampleBezierPoint(culmCurve, 1).position;
    const tasselBranches = lod === 2 ? 4 : 7;
    for (let tb = 0; tb < tasselBranches; tb++) {
      const tbAng = (tb / tasselBranches) * TAU + s;
      const isCenter = tb === 0;
      const tLen = stalkH * (isCenter ? 0.14 : 0.105);
      const tEnd: Vector3Tuple = [
        topPos[0] + (isCenter ? 0 : Math.cos(tbAng) * tLen * 0.52),
        topPos[1] + tLen * (isCenter ? 1 : 0.78),
        topPos[2] + (isCenter ? 0 : Math.sin(tbAng) * tLen * 0.52),
      ];
      appendClosedPole(petals, {
        start: topPos,
        end: tEnd,
        radiusStart: 0.0045,
        radiusEnd: 0.0018,
        sides: 5,
        segments: 4,
        colorStart: accentColor,
        colorEnd: scaleVector(accentColor, 1.08),
        windStart: 0.65,
        windEnd: 0.95,
      });
    }
  }
}

/** 3. Broccoli & Cauliflower — clean rooted brassica duo resting at y = 0, fractal floret domes + ruffled blue-green outer jacket leaves. */
function buildBroccoliCauliflower(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const midribPale = srgbHexToLinear('#cbe2b2');
  const stalkLight = mixVectors(secondaryColor, srgbHexToLinear('#9ec46a'), 0.45);
  const floretCount = clamp(Math.round(detailCount * (lod === 0 ? 4.4 : lod === 1 ? 2.8 : 1.6)), 14, 52);
  const leafCount = lod === 0 ? 9 : lod === 1 ? 7 : 5;
  const leafRows = lod === 0 ? 9 : 6;
  const leafCols = lod === 0 ? 5 : 3;

  const buildBrassicaHead = (
    centerX: number,
    centerZ: number,
    scale: number,
    headColor: Vector3Tuple,
    headHighlight: Vector3Tuple,
    isCauliflower: boolean,
  ): void => {
    const headRadius = width * 0.22 * scale;
    const stemHeight = height * (isCauliflower ? 0.34 : 0.46) * scale;

    // Clean thick fibrous brassica stem grounded squarely at y = 0 (zero mud mound!)
    appendClosedPole(soil, {
      start: [centerX, 0, centerZ],
      end: [centerX, stemHeight, centerZ],
      radiusStart: headRadius * 0.34,
      radiusEnd: headRadius * 0.44,
      sides: lod === 0 ? 12 : 8,
      segments: 5,
      colorStart: scaleVector(stalkLight, 0.85),
      colorEnd: stalkLight,
      chamferRatio: 0.14,
      barkFlutes: 5,
      barkAmplitude: 0.04,
    });

    // Ruffled blue-green outer jacket leaves cupping around the floret head
    for (let l = 0; l < leafCount; l++) {
      const ang = (l / leafCount) * TAU + (isCauliflower ? 0.45 : 0.1);
      const layer = l % 2;
      const leafOrigin: Vector3Tuple = [
        centerX + Math.cos(ang) * headRadius * 0.26,
        stemHeight * (0.28 + layer * 0.22),
        centerZ + Math.sin(ang) * headRadius * 0.26,
      ];
      const pitch = isCauliflower ? lerp(0.55, 0.85, layer) : lerp(0.35, 0.65, layer);
      const dir = normalizeVector([Math.cos(ang), pitch, Math.sin(ang)]);
      appendHighResBotanicalLeaf(foliage, {
        origin: leafOrigin,
        direction: dir,
        length: headRadius * (1.75 + 0.35 * formFactor),
        width: headRadius * (0.92 + 0.18 * formFactor),
        shape: 'ruffled',
        rows: leafRows,
        cols: leafCols,
        arch: 0.22,
        droop: isCauliflower ? 0.10 : 0.26,
        cup: 0.20,
        vFold: 0.12,
        colorBase: scaleVector(secondaryColor, 0.85),
        colorTip: secondaryColor,
        midribColor: midribPale,
        windBase: 0.12,
        windTip: 0.55,
        splitSeed: l * 2.1 + (isCauliflower ? 9 : 0),
      });
    }

    // Fractal phyllotactic floret cluster dome
    const domeOriginY = stemHeight * 0.92;
    const rings = lod === 0 ? 9 : lod === 1 ? 7 : 5;
    const sides = lod === 0 ? 11 : lod === 1 ? 8 : 6;

    for (let f = 0; f < floretCount; f++) {
      const frac = (f + 0.5) / floretCount;
      const rNorm = Math.sqrt(frac);
      const phi = f * GOLDEN_ANGLE + (isCauliflower ? 2.1 : 0);
      const domeArc = Math.cos(rNorm * Math.PI * 0.46);
      const fx = centerX + Math.cos(phi) * headRadius * rNorm * 0.94;
      const fz = centerZ + Math.sin(phi) * headRadius * rNorm * 0.94;
      const fy = domeOriginY + headRadius * (0.25 + 0.68 * domeArc);
      const floretR = headRadius * lerp(0.28, 0.20, rNorm) * (0.88 + 0.22 * rand());

      // Branching green peduncle stem connecting main stalk to each floret
      if (!isCauliflower && f % 2 === 0) {
        appendClosedPole(foliage, {
          start: [centerX, stemHeight * 0.72, centerZ],
          end: [fx, fy - floretR * 0.35, fz],
          radiusStart: floretR * 0.24,
          radiusEnd: floretR * 0.18,
          sides: 5,
          segments: 2,
          colorStart: stalkLight,
          colorEnd: scaleVector(primaryColor, 0.82),
          capStart: false,
          capEnd: false,
        });
      }

      const axis = normalizeVector([Math.cos(phi) * rNorm * 0.55, 1, Math.sin(phi) * rNorm * 0.55]);
      const floretColor = mixVectors(headColor, headHighlight, 0.25 + 0.55 * domeArc + 0.18 * rand());
      appendSeamlessLatheSolid(surface, {
        center: [fx, fy, fz],
        axis,
        height: floretR * 1.38,
        rings,
        sides,
        radiusFn: (rt, angle) => {
          const cap = Math.pow(Math.sin(rt * Math.PI), 0.62) * (0.76 + 0.34 * Math.sin(rt * Math.PI * 0.78));
          const microBuds = 1 + 0.08 * Math.sin(angle * 7 + f) * Math.sin(rt * Math.PI * 5);
          return floretR * cap * microBuds;
        },
        colorFn: rt => mixVectors(scaleVector(floretColor, 0.76), scaleVector(floretColor, 1.08), Math.pow(rt, 0.7)),
        wind: 0.15,
      });
    }
  };

  // Hero Broccoli on left, Cauliflower on right (accentFactor scales cauliflower prominence)
  buildBrassicaHead(-width * 0.25, 0, 1.04, primaryColor, mixVectors(primaryColor, srgbHexToLinear('#5eb842'), 0.36), false);
  if (accentFactor > 0.12) {
    buildBrassicaHead(
      width * 0.25,
      width * 0.05,
      lerp(0.75, 1.0, accentFactor),
      scaleVector(accentColor, 0.90),
      accentColor,
      true,
    );
  }
}

/** 4. Eggplant & Bell Pepper — two clean branching garden plants grounded at y = 0, glossy teardrop eggplants, 4-lobed glossy bell peppers, rich smooth ovate leaves & star flowers. */
function buildEggplantPepper(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const woodStem = srgbHexToLinear('#5d5238');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#6ba836'), 0.28);
  const violetFlower = srgbHexToLinear('#9a5ec4');
  const whiteFlower = srgbHexToLinear('#f6f4ec');
  const goldenPepper = srgbHexToLinear('#f2b418');
  const fruitRings = lod === 0 ? 14 : lod === 1 ? 10 : 7;
  const fruitSides = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const leafRows = lod === 0 ? 8 : 5;
  const leafCols = lod === 0 ? 4 : 2;

  const buildShrubSkeleton = (
    originX: number,
    originZ: number,
    bushH: number,
    isEggplant: boolean,
  ): Vector3Tuple[] => {
    const branchTips: Vector3Tuple[] = [];
    const stemR = clamp(bushH * 0.028, 0.015, 0.028);
    // Clean woody basal trunk grounded flush at y = 0
    appendClosedPole(soil, {
      start: [originX, 0, originZ],
      end: [originX, bushH * 0.28, originZ],
      radiusStart: stemR * 1.15,
      radiusEnd: stemR * 0.88,
      sides: 9,
      segments: 4,
      colorStart: woodStem,
      colorEnd: scaleVector(secondaryColor, 0.72),
    });

    const branchCount = lod === 2 ? 4 : 6;
    for (let b = 0; b < branchCount; b++) {
      const az = (b / branchCount) * TAU + (isEggplant ? 0.2 : 0.75);
      const spread = width * (isEggplant ? 0.24 : 0.21) * (0.75 + 0.35 * formFactor);
      const bH = bushH * (0.68 + 0.28 * rand());
      const curve: BezierPoints = {
        p0: [originX, bushH * 0.24, originZ],
        p1: [originX + Math.cos(az) * spread * 0.45, bushH * 0.52, originZ + Math.sin(az) * spread * 0.45],
        p2: [originX + Math.cos(az) * spread * 0.85, bH * 0.88, originZ + Math.sin(az) * spread * 0.85],
        p3: [originX + Math.cos(az) * spread, bH, originZ + Math.sin(az) * spread],
      };
      appendCappedBezierTube(foliage, {
        curve,
        segments: 8,
        sides: 6,
        radiusStart: stemR * 0.58,
        radiusEnd: stemR * 0.22,
        colorStart: scaleVector(secondaryColor, 0.76),
        colorEnd: secondaryColor,
        windStart: 0.08,
        windEnd: 0.48,
      });

      const fruitNode = sampleBezierPoint(curve, 0.62).position;
      branchTips.push(fruitNode);

      // Rich ovate leaves along each branch
      const leavesPerBranch = lod === 0 ? 4 : 3;
      for (let l = 0; l < leavesPerBranch; l++) {
        const lt = lerp(0.32, 0.98, l / Math.max(1, leavesPerBranch - 1));
        const pos = sampleBezierPoint(curve, lt).position;
        const lAng = az + (l % 2 === 0 ? 0.72 : -0.72) + (rand() - 0.5) * 0.3;
        appendHighResBotanicalLeaf(foliage, {
          origin: pos,
          direction: normalizeVector([Math.cos(lAng), 0.24, Math.sin(lAng)]),
          length: bushH * (isEggplant ? 0.25 : 0.19) * (0.85 + 0.22 * rand()),
          width: bushH * (isEggplant ? 0.17 : 0.115),
          shape: isEggplant ? 'cordate' : 'ovate',
          rows: leafRows,
          cols: leafCols,
          arch: 0.16,
          droop: 0.30,
          cup: 0.09,
          vFold: 0.08,
          colorBase: secondaryColor,
          colorTip: leafTip,
          windBase: lt * 0.25,
          windTip: lt * 0.68,
        });
      }

      // Delicate blossoms on upper branch tips
      if (b % 2 === 0 && accentFactor > 0.2) {
        const tip = sampleBezierPoint(curve, 0.94).position;
        appendSculptedStarFlower(petals, foliage, {
          center: addVectors(tip, [0, 0.025, 0]),
          normal: normalizeVector([Math.cos(az) * 0.4, 0.9, Math.sin(az) * 0.4]),
          radius: bushH * 0.044,
          petalCount: 5,
          petalColorBase: isEggplant ? violetFlower : whiteFlower,
          petalColorTip: isEggplant ? mixVectors(violetFlower, whiteFlower, 0.3) : whiteFlower,
          centerColor: srgbHexToLinear('#f2c018'),
          sepalColor: scaleVector(secondaryColor, 0.8),
          wind: 0.45,
        });
      }
    }
    return branchTips;
  };

  // Left: Eggplant bush with glossy deep-aubergine teardrop fruits
  const eggNodes = buildShrubSkeleton(-width * 0.24, 0, height * 1.02, true);
  const eggCount = Math.min(eggNodes.length, Math.max(2, Math.round(detailCount * 0.55)));
  for (let i = 0; i < eggCount; i++) {
    const node = eggNodes[i]!;
    const eggLen = height * (0.24 + 0.05 * rand());
    const eggR = eggLen * 0.31;
    const pedEnd: Vector3Tuple = [node[0], node[1] - eggLen * 0.16, node[2]];
    appendClosedPole(foliage, {
      start: node,
      end: pedEnd,
      radiusStart: 0.006,
      radiusEnd: 0.008,
      sides: 6,
      segments: 2,
      colorStart: secondaryColor,
      colorEnd: scaleVector(secondaryColor, 0.85),
    });

    const center: Vector3Tuple = [pedEnd[0], pedEnd[1] - eggLen * 0.46, pedEnd[2]];
    appendSeamlessLatheSolid(surface, {
      center,
      axis: normalizeVector([(rand() - 0.5) * 0.16, 1, (rand() - 0.5) * 0.16]),
      height: eggLen,
      rings: fruitRings,
      sides: fruitSides,
      radiusFn: rt => {
        // Classic pear/teardrop eggplant silhouette: plump rounded bottom, slender neck toward calyx
        const body = Math.pow(Math.sin(rt * Math.PI), 0.68) * lerp(1.18, 0.54, Math.pow(rt, 1.1));
        return eggR * body;
      },
      colorFn: rt => mixVectors(scaleVector(primaryColor, 0.78), scaleVector(primaryColor, 1.15), Math.sin(rt * Math.PI * 0.85)),
      wind: 0.28,
    });

    // Snug 5-lobed green calyx helmet clasping the eggplant neck
    for (let c = 0; c < 5; c++) {
      const ca = (c / 5) * TAU;
      appendHighResBotanicalLeaf(foliage, {
        origin: [pedEnd[0], pedEnd[1] - eggLen * 0.02, pedEnd[2]],
        direction: normalizeVector([Math.cos(ca) * 0.58, -0.82, Math.sin(ca) * 0.58]),
        length: eggLen * 0.32,
        width: eggR * 0.62,
        shape: 'lanceolate',
        rows: 5,
        cols: 2,
        cup: 0.12,
        droop: 0.08,
        colorBase: scaleVector(secondaryColor, 0.78),
        colorTip: secondaryColor,
      });
    }
  }

  // Right: Bell Pepper bush with glossy 4-lobed red & golden peppers
  const pepNodes = buildShrubSkeleton(width * 0.24, width * 0.04, height * 0.90, false);
  const pepCount = Math.min(pepNodes.length, Math.max(2, Math.round(detailCount * 0.55)));
  for (let i = 0; i < pepCount; i++) {
    const node = pepNodes[i]!;
    const pepH = height * (0.16 + 0.03 * rand());
    const pepR = pepH * 0.44;
    const pedEnd: Vector3Tuple = [node[0], node[1] - pepH * 0.14, node[2]];
    appendClosedPole(foliage, {
      start: node,
      end: pedEnd,
      radiusStart: 0.0055,
      radiusEnd: 0.007,
      sides: 6,
      segments: 2,
      colorStart: secondaryColor,
      colorEnd: secondaryColor,
    });

    const pepColor = i % 3 === 1 && accentFactor > 0.45 ? goldenPepper : accentColor;
    const lobePhase = rand() * TAU;
    appendSeamlessLatheSolid(surface, {
      center: [pedEnd[0], pedEnd[1] - pepH * 0.46, pedEnd[2]],
      axis: normalizeVector([(rand() - 0.5) * 0.14, 1, (rand() - 0.5) * 0.14]),
      height: pepH,
      rings: fruitRings,
      sides: fruitSides,
      topCavityDepth: pepH * 0.14,
      bottomCavityDepth: pepH * 0.10,
      radiusFn: (rt, angle) => {
        const barrel = Math.pow(Math.sin(rt * Math.PI), 0.55) * lerp(0.84, 1.06, rt);
        const fourLobes = 1 + 0.12 * Math.cos(angle * 4 + lobePhase) * Math.sin(rt * Math.PI);
        return pepR * barrel * fourLobes;
      },
      colorFn: rt => mixVectors(scaleVector(pepColor, 0.85), scaleVector(pepColor, 1.12), Math.sin(rt * Math.PI * 0.8)),
      wind: 0.26,
    });
  }
}

/** 5. Leafy Greens — clean culinary trio resting flush on y = 0: Curly Lettuce rosette, Compact Purple Cabbage head, Upright Tuscan/Collard Kale. */
function buildLeafyGreens(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const lettuceHeart = mixVectors(secondaryColor, srgbHexToLinear('#dff09c'), 0.55);
  const lettuceMargin = mixVectors(secondaryColor, srgbHexToLinear('#8cd048'), 0.22);
  const cabbageVein = mixVectors(primaryColor, srgbHexToLinear('#e8d4ea'), 0.55);
  const kaleMidrib = srgbHexToLinear('#dbe8c6');
  const leafRows = lod === 0 ? 10 : lod === 1 ? 7 : 5;
  const leafCols = lod === 0 ? 5 : 3;

  // 1) Crisp Curly Lettuce Rosette (front-left)
  const letX = -width * 0.26;
  const letZ = width * 0.12;
  const letR = width * 0.24;
  appendClosedPole(soil, {
    start: [letX, 0, letZ],
    end: [letX, height * 0.10, letZ],
    radiusStart: letR * 0.16,
    radiusEnd: letR * 0.22,
    sides: 8,
    segments: 2,
    colorStart: lettuceHeart,
    colorEnd: lettuceHeart,
  });

  const letLeaves = clamp(Math.round(detailCount * (lod === 0 ? 2.4 : lod === 1 ? 1.7 : 1.1)), 12, 32);
  for (let i = 0; i < letLeaves; i++) {
    const frac = i / Math.max(1, letLeaves - 1);
    const phi = i * GOLDEN_ANGLE;
    const pitch = lerp(1.22, 0.24, Math.pow(frac, 0.85));
    const len = letR * lerp(0.55, 1.28, frac) * (0.88 + 0.22 * formFactor);
    const w = len * lerp(0.72, 0.92, frac);
    const dir = normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]);
    appendHighResBotanicalLeaf(foliage, {
      origin: [letX + Math.cos(phi) * letR * 0.12 * frac, height * 0.06, letZ + Math.sin(phi) * letR * 0.12 * frac],
      direction: dir,
      length: len,
      width: w,
      shape: 'ruffled',
      rows: leafRows,
      cols: leafCols,
      arch: 0.18,
      droop: lerp(-0.14, 0.26, frac),
      cup: lerp(0.28, 0.12, frac),
      vFold: 0.08,
      colorBase: lettuceHeart,
      colorTip: mixVectors(lettuceHeart, lettuceMargin, Math.pow(frac, 0.65)),
      midribColor: lettuceHeart,
      windBase: 0.1,
      windTip: 0.45,
      splitSeed: i * 1.9,
    });
  }

  // 2) Compact Purple Cabbage Head (front-right)
  const cabX = width * 0.24;
  const cabZ = width * 0.10;
  const cabR = width * 0.17;
  appendSeamlessLatheSolid(surface, {
    center: [cabX, cabR * 0.94, cabZ],
    height: cabR * 1.82,
    rings: lod === 0 ? 12 : 8,
    sides: lod === 0 ? 16 : 10,
    radiusFn: (rt, angle) => {
      const head = Math.pow(Math.sin(rt * Math.PI), 0.72);
      const wrapOverlap = 1 + 0.04 * Math.sin(angle * 3 + rt * 5);
      return cabR * head * wrapOverlap;
    },
    colorFn: (rt, angle) => {
      const vein = Math.pow(Math.max(0, Math.sin(angle * 6 + rt * 4)), 6) * 0.35;
      return mixVectors(mixVectors(scaleVector(primaryColor, 0.82), primaryColor, rt), cabbageVein, vein);
    },
    wind: 0.08,
  });

  // Broad cupped wrapper leaves cradling the cabbage head
  const wrapCount = lod === 2 ? 5 : 8;
  for (let w = 0; w < wrapCount; w++) {
    const wa = (w / wrapCount) * TAU + 0.3;
    const isOuter = w % 2 === 0;
    appendHighResBotanicalLeaf(surface, {
      origin: [cabX + Math.cos(wa) * cabR * 0.35, cabR * 0.16, cabZ + Math.sin(wa) * cabR * 0.35],
      direction: normalizeVector([Math.cos(wa), isOuter ? 0.56 : 0.92, Math.sin(wa)]),
      length: cabR * (isOuter ? 1.95 : 1.55),
      width: cabR * (isOuter ? 1.55 : 1.32),
      shape: 'ruffled',
      rows: leafRows,
      cols: leafCols,
      arch: 0.24,
      droop: isOuter ? 0.24 : -0.10,
      cup: isOuter ? 0.22 : 0.32,
      vFold: 0.06,
      colorBase: cabbageVein,
      colorTip: primaryColor,
      midribColor: cabbageVein,
      windBase: 0.08,
      windTip: 0.35,
      splitSeed: w * 3.1 + 20,
    });
  }

  // 3) Upright Collard / Tuscan Kale (rear center)
  const kaleX = 0;
  const kaleZ = -width * 0.22;
  const kaleStemH = height * 0.22;
  appendClosedPole(soil, {
    start: [kaleX, 0, kaleZ],
    end: [kaleX, kaleStemH, kaleZ],
    radiusStart: width * 0.032,
    radiusEnd: width * 0.026,
    sides: 8,
    segments: 3,
    colorStart: scaleVector(accentColor, 0.72),
    colorEnd: kaleMidrib,
  });

  const kaleLeaves = lod === 0 ? 11 : lod === 1 ? 8 : 6;
  for (let k = 0; k < kaleLeaves; k++) {
    const frac = k / Math.max(1, kaleLeaves - 1);
    const phi = k * GOLDEN_ANGLE + 0.4;
    const petLen = height * lerp(0.24, 0.34, frac);
    const petEnd: Vector3Tuple = [
      kaleX + Math.cos(phi) * petLen * 0.55,
      kaleStemH * lerp(0.55, 1.0, frac) + petLen * 0.82,
      kaleZ + Math.sin(phi) * petLen * 0.55,
    ];
    appendClosedPole(foliage, {
      start: [kaleX, kaleStemH * lerp(0.45, 0.95, frac), kaleZ],
      end: petEnd,
      radiusStart: 0.008,
      radiusEnd: 0.0055,
      sides: 5,
      segments: 2,
      colorStart: kaleMidrib,
      colorEnd: kaleMidrib,
    });
    const bladeDir = normalizeVector([Math.cos(phi) * 0.72, 0.68, Math.sin(phi) * 0.72]);
    appendHighResBotanicalLeaf(foliage, {
      origin: petEnd,
      direction: bladeDir,
      length: height * (0.48 + 0.14 * rand()),
      width: width * 0.18,
      shape: 'ruffled',
      rows: leafRows,
      cols: leafCols,
      arch: 0.22,
      droop: 0.34,
      cup: 0.10,
      vFold: 0.12,
      colorBase: scaleVector(accentColor, 0.85),
      colorTip: accentColor,
      midribColor: kaleMidrib,
      windBase: 0.22,
      windTip: 0.72,
      splitSeed: k * 2.7 + 40,
    });
  }
}

/** 6. Root Vegetables & Bulbs — clean harvested arrangement resting directly on y = 0: carrots with feathery compound tops, beetroot, radishes, potatoes, onion & lobed garlic. */
function buildRootVegetables(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, accentFactor } = recipe.parameters;

  const potatoColor = srgbHexToLinear('#c6a064');
  const onionCopper = srgbHexToLinear('#c88236');
  const garlicCream = srgbHexToLinear('#efe8da');
  const radishWhite = srgbHexToLinear('#f4efe8');
  const rings = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 16 : lod === 1 ? 10 : 8;

  // 1) 3 Plump Carrots resting organically on y = 0 with feathery compound fronds
  const carrotSpecs: [number, number, number, number][] = [
    [-width * 0.24, width * 0.14, 0.35, 1.05],
    [-width * 0.14, width * 0.24, 0.62, 0.92],
    [-width * 0.32, width * 0.02, 0.12, 0.86],
  ];
  for (let c = 0; c < carrotSpecs.length; c++) {
    const [cx, cz, yaw, scale] = carrotSpecs[c]!;
    const len = width * 0.34 * scale;
    const maxR = len * 0.155;
    const axis = normalizeVector([Math.cos(yaw), 0.14, Math.sin(yaw)]);
    const center: Vector3Tuple = [cx, maxR * 0.96, cz];
    appendSeamlessLatheSolid(surface, {
      center,
      axis,
      height: len,
      rings,
      sides,
      radiusFn: rt => {
        const taper = Math.pow(clamp(rt, 0.02, 1), 0.58) * Math.pow(Math.sin(Math.min(1, rt * 1.05) * Math.PI * 0.95), 0.35);
        const growthRings = 1 + 0.028 * Math.sin(rt * Math.PI * 16);
        return maxR * taper * growthRings;
      },
      colorFn: rt => {
        const ringBand = 0.94 + 0.06 * Math.sin(rt * Math.PI * 16);
        const base = mixVectors(scaleVector(primaryColor, 0.85), primaryColor, Math.pow(rt, 0.5));
        return rt > 0.9 ? mixVectors(base, secondaryColor, (rt - 0.9) * 4) : scaleVector(base, ringBand);
      },
    });

    // Feathery compound carrot tops sprouting from the crown
    const crown = addVectors(center, scaleVector(axis, len * 0.48));
    const frondCount = lod === 2 ? 3 : 5;
    for (let f = 0; f < frondCount; f++) {
      const fa = yaw + (f - (frondCount - 1) * 0.5) * 0.42;
      appendCompoundPinnateLeaf(foliage, foliage, {
        origin: crown,
        direction: normalizeVector([Math.cos(fa), 0.48 + 0.22 * rand(), Math.sin(fa)]),
        length: height * 0.58 * scale,
        leafletPairs: lod === 0 ? 4 : 2,
        leafletLength: height * 0.11,
        leafletWidth: height * 0.055,
        leafletShape: 'serrated',
        rachisRadius: 0.0035,
        rachisDroop: 0.34,
        rowsPerLeaflet: 5,
        colsPerLeaflet: 2,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, srgbHexToLinear('#7bc43a'), 0.32),
        rachisColor: scaleVector(secondaryColor, 0.85),
        windBase: 0.15,
        windTip: 0.72,
        seed: c * 7 + f,
      });
    }
  }

  // 2) Plump Crimson Beetroot with burgundy-veined cordate leaves
  const beetR = width * 0.11;
  const beetX = width * 0.16;
  const beetZ = width * 0.10;
  appendSeamlessLatheSolid(surface, {
    center: [beetX, beetR * 0.95, beetZ],
    height: beetR * 1.9,
    rings,
    sides,
    radiusFn: rt => beetR * Math.pow(Math.sin(rt * Math.PI), 0.74) * (0.72 + 0.34 * Math.sin(rt * Math.PI * 0.82)),
    colorFn: rt => mixVectors(scaleVector(accentColor, 0.65), accentColor, rt),
  });
  const beetLeaves = lod === 2 ? 4 : 6;
  for (let b = 0; b < beetLeaves; b++) {
    const ba = (b / beetLeaves) * TAU + 0.3;
    const petEnd: Vector3Tuple = [beetX + Math.cos(ba) * beetR * 0.6, beetR * 1.8 + height * 0.14, beetZ + Math.sin(ba) * beetR * 0.6];
    appendClosedPole(foliage, {
      start: [beetX, beetR * 1.72, beetZ],
      end: petEnd,
      radiusStart: 0.006,
      radiusEnd: 0.004,
      sides: 5,
      segments: 2,
      colorStart: accentColor,
      colorEnd: accentColor,
    });
    appendHighResBotanicalLeaf(foliage, {
      origin: petEnd,
      direction: normalizeVector([Math.cos(ba) * 0.75, 0.65, Math.sin(ba) * 0.75]),
      length: height * 0.34,
      width: height * 0.22,
      shape: 'cordate',
      rows: 7,
      cols: 4,
      arch: 0.15,
      droop: 0.32,
      colorBase: secondaryColor,
      colorTip: mixVectors(secondaryColor, accentColor, 0.22),
      midribColor: accentColor,
    });
  }

  // 3) Pair of crisp Ruby & White Radishes
  for (let r = 0; r < 2; r++) {
    const radR = width * (0.058 + r * 0.008);
    const rx = width * (0.02 + r * 0.11);
    const rz = width * (0.24 - r * 0.06);
    appendSeamlessLatheSolid(surface, {
      center: [rx, radR * 1.02, rz],
      height: radR * 2.04,
      rings: 10,
      sides: 12,
      radiusFn: rt => radR * Math.pow(Math.sin(rt * Math.PI), 0.76),
      colorFn: rt => (rt < 0.3 ? mixVectors(radishWhite, accentColor, rt / 0.3) : mixVectors(accentColor, srgbHexToLinear('#e02848'), 0.45)),
    });
    for (let rl = 0; rl < 4; rl++) {
      const ra = (rl / 4) * TAU + r;
      appendHighResBotanicalLeaf(foliage, {
        origin: [rx, radR * 1.95, rz],
        direction: normalizeVector([Math.cos(ra) * 0.72, 0.7, Math.sin(ra) * 0.72]),
        length: height * 0.22,
        width: height * 0.10,
        shape: 'ovate',
        rows: 5,
        cols: 2,
        droop: 0.32,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, srgbHexToLinear('#6fb838'), 0.25),
      });
    }
  }

  // 4) Organic Golden Potatoes (in soil/tuber matte slot for realistic earthy skin)
  for (let p = 0; p < 2; p++) {
    const px = width * (-0.06 + p * 0.14);
    const pz = -width * (0.14 + p * 0.06);
    const pr = width * (0.075 - p * 0.01);
    appendSeamlessLatheSolid(soil, {
      center: [px, pr * 0.78, pz],
      axis: normalizeVector([0.92, 0.16, p === 0 ? 0.32 : -0.35]),
      height: pr * 2.55,
      rings: 10,
      sides: 12,
      radiusFn: (rt, angle) =>
        pr * Math.pow(Math.sin(rt * Math.PI), 0.68) * (1 + 0.08 * Math.sin(angle * 2 + rt * 5 + p) + 0.05 * Math.cos(angle * 3 - rt * 4)),
      colorFn: (rt, angle) => {
        const eye = Math.sin(angle * 4 + rt * 9) > 0.9 ? 0.82 : 1.0;
        return scaleVector(mixVectors(scaleVector(potatoColor, 0.88), potatoColor, rt), eye);
      },
    });
  }

  // 5) Copper Onion with tubular green shoots + Multi-clove Garlic Bulb
  if (accentFactor > 0.15) {
    const onX = width * 0.28;
    const onZ = -width * 0.12;
    const onR = width * 0.088;
    appendSeamlessLatheSolid(surface, {
      center: [onX, onR * 0.95, onZ],
      height: onR * 1.95,
      rings,
      sides,
      radiusFn: rt => onR * Math.pow(Math.sin(rt * Math.PI), 0.72) * (1.06 - 0.32 * Math.pow(rt, 2.2)),
      colorFn: (rt, angle) => {
        const stripe = 0.92 + 0.08 * Math.sin(angle * 16);
        return scaleVector(mixVectors(scaleVector(onionCopper, 0.80), onionCopper, Math.sin(rt * Math.PI)), stripe);
      },
    });
    for (let sh = 0; sh < 4; sh++) {
      const sa = (sh / 4) * TAU;
      appendClosedPole(foliage, {
        start: [onX, onR * 1.78, onZ],
        end: [onX + Math.cos(sa) * onR * 0.55, onR * 1.8 + height * (0.34 + 0.08 * sh), onZ + Math.sin(sa) * onR * 0.55],
        radiusStart: 0.0085,
        radiusEnd: 0.0022,
        sides: 6,
        segments: 5,
        colorStart: mixVectors(secondaryColor, srgbHexToLinear('#c6e098'), 0.35),
        colorEnd: secondaryColor,
        bendOffset: [Math.cos(sa) * 0.03, 0, Math.sin(sa) * 0.03],
        windStart: 0.2,
        windEnd: 0.78,
      });
    }

    // Lobed white-cream Garlic bulb
    const garX = -width * 0.16;
    const garZ = -width * 0.18;
    const garR = width * 0.068;
    appendSeamlessLatheSolid(surface, {
      center: [garX, garR * 0.88, garZ],
      height: garR * 1.85,
      rings: 10,
      sides: 16,
      radiusFn: (rt, angle) => {
        const bulb = Math.pow(Math.sin(rt * Math.PI), 0.72) * (1.08 - 0.42 * Math.pow(rt, 2.4));
        const cloves = 1 + 0.13 * Math.abs(Math.sin(angle * 4)) * Math.sin(rt * Math.PI);
        return garR * bulb * cloves;
      },
      colorFn: (rt, angle) => {
        const crease = 0.90 + 0.10 * Math.abs(Math.sin(angle * 4));
        return scaleVector(garlicCream, crease * (0.92 + 0.08 * rt));
      },
    });
  }
}

/** 7. Bean & Pea Trellis — clean bamboo A-frame tripod resting directly on y = 0, helical climbing vines, trifoliolate leaves, delicate blossoms & plump hanging pods. */
function buildBeanTrellis(ctx: VegBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, formFactor, accentFactor, detailCount } = recipe.parameters;

  const bambooBase = srgbHexToLinear('#8d7c4a');
  const bambooTop = srgbHexToLinear('#c2b074');
  const twineCol = srgbHexToLinear('#6f5534');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#72b438'), 0.32);
  const podLight = mixVectors(primaryColor, srgbHexToLinear('#8ad04e'), 0.30);

  const poleCount = 4;
  const apexY = height * 0.94;
  const poleR = clamp(width * 0.017, 0.013, 0.022);
  const poleBases: Vector3Tuple[] = [];
  const poleTops: Vector3Tuple[] = [];

  // 4-leg bamboo tipi grounded cleanly at y = 0 with chamfered flat caps and bamboo node rings
  for (let p = 0; p < poleCount; p++) {
    const ang = (p / poleCount) * TAU + Math.PI * 0.25;
    const base: Vector3Tuple = [Math.cos(ang) * width * 0.36, 0, Math.sin(ang) * depth * 0.36];
    // Poles cross slightly past the apex lashing point like a real garden tipi
    const top: Vector3Tuple = [-Math.cos(ang) * width * 0.06, height * 1.03, -Math.sin(ang) * depth * 0.06];
    poleBases.push(base);
    poleTops.push(top);

    appendClosedPole(soil, {
      start: base,
      end: top,
      radiusStart: poleR * 1.08,
      radiusEnd: poleR * 0.78,
      sides: lod === 0 ? 10 : 7,
      segments: 10,
      colorStart: bambooBase,
      colorEnd: bambooTop,
      chamferRatio: 0.16,
    });

    // Raised bamboo node rings along each pole
    for (let n = 1; n <= 4; n++) {
      const nt = n * 0.2;
      const np = mixVectors(base, top, nt);
      appendClosedPole(soil, {
        start: [np[0], np[1] - 0.008, np[2]],
        end: [np[0], np[1] + 0.008, np[2]],
        radiusStart: poleR * 1.18,
        radiusEnd: poleR * 1.18,
        sides: 8,
        segments: 1,
        colorStart: twineCol,
        colorEnd: twineCol,
      });
    }
  }

  // Horizontal cross-braces + top apex lashing collar
  appendClosedPole(soil, {
    start: [0, apexY - 0.045, 0],
    end: [0, apexY + 0.045, 0],
    radiusStart: poleR * 2.55,
    radiusEnd: poleR * 2.45,
    sides: 12,
    segments: 3,
    colorStart: twineCol,
    colorEnd: scaleVector(twineCol, 1.1),
  });

  // Helical climbing bean vines spiraling cleanly up every bamboo pole from y = 0
  const podTarget = clamp(Math.round(detailCount), 6, 20);
  const podsPerPole = Math.max(2, Math.round(podTarget / poleCount));
  const leafRows = lod === 0 ? 7 : 5;
  const leafCols = lod === 0 ? 4 : 2;

  for (let p = 0; p < poleCount; p++) {
    const base = poleBases[p]!;
    const top = poleTops[p]!;
    const helixSteps = lod === 0 ? 22 : 14;
    const turns = 3.2;

    let prevPt: Vector3Tuple = [base[0], 0.01, base[2]];
    const vineNodes: Vector3Tuple[] = [];
    for (let s = 1; s <= helixSteps; s++) {
      const t = (s / helixSteps) * 0.90;
      const spine = mixVectors(base, top, t);
      const hAng = t * turns * TAU + p * 1.5;
      const offsetR = poleR * 1.48;
      const curPt: Vector3Tuple = [
        spine[0] + Math.cos(hAng) * offsetR,
        spine[1],
        spine[2] + Math.sin(hAng) * offsetR,
      ];
      appendClosedPole(foliage, {
        start: prevPt,
        end: curPt,
        radiusStart: 0.0068 * (1 - t * 0.45),
        radiusEnd: 0.0068 * (1 - t * 0.48),
        sides: 5,
        segments: 1,
        colorStart: scaleVector(secondaryColor, 0.8),
        colorEnd: secondaryColor,
        capStart: s === 1,
        capEnd: s === helixSteps,
        windStart: t * 0.25,
        windEnd: t * 0.28,
      });
      if (s % 2 === 0) vineNodes.push(curPt);
      prevPt = curPt;
    }

    // Lush trifoliolate bean leaves (3 broad cordate leaflets per petiole)
    for (let n = 0; n < vineNodes.length; n++) {
      const node = vineNodes[n]!;
      const outDir = normalizeVector([node[0], 0.18, node[2]]);
      const outAng = Math.atan2(outDir[2], outDir[0]) + (n % 2 === 0 ? 0.35 : -0.35);
      const leafSize = width * (0.095 + 0.03 * formFactor) * (0.85 + 0.25 * rand());
      for (const sideAng of [0, 0.82, -0.82]) {
        const la = outAng + sideAng;
        appendHighResBotanicalLeaf(foliage, {
          origin: node,
          direction: normalizeVector([Math.cos(la), 0.16 - Math.abs(sideAng) * 0.1, Math.sin(la)]),
          length: leafSize * (sideAng === 0 ? 1.12 : 0.88),
          width: leafSize * (sideAng === 0 ? 0.82 : 0.66),
          shape: 'cordate',
          rows: leafRows,
          cols: leafCols,
          arch: 0.14,
          droop: 0.34,
          cup: 0.08,
          vFold: 0.08,
          colorBase: secondaryColor,
          colorTip: leafTip,
          windBase: 0.22,
          windTip: 0.76,
        });
      }
    }

    // Hanging plump curved bean pods with subtle seed-bump ripples
    for (let pd = 0; pd < podsPerPole; pd++) {
      const node = vineNodes[clamp(Math.floor(((pd + 0.5) / podsPerPole) * vineNodes.length), 1, vineNodes.length - 1)]!;
      const podLen = height * (0.105 + 0.025 * rand());
      const podR = podLen * 0.082;
      const outA = Math.atan2(node[2], node[0]) + (pd % 2 === 0 ? 0.28 : -0.28);
      const podCurve: BezierPoints = {
        p0: node,
        p1: [node[0] + Math.cos(outA) * 0.04, node[1] - podLen * 0.32, node[2] + Math.sin(outA) * 0.04],
        p2: [node[0] + Math.cos(outA) * 0.055, node[1] - podLen * 0.72, node[2] + Math.sin(outA) * 0.055],
        p3: [node[0] + Math.cos(outA) * 0.025, node[1] - podLen, node[2] + Math.sin(outA) * 0.025],
      };
      appendCappedBezierTube(surface, {
        curve: podCurve,
        segments: lod === 0 ? 10 : 6,
        sides: lod === 0 ? 8 : 6,
        radiusStart: podR * 0.45,
        radiusEnd: podR * 0.28,
        colorStart: primaryColor,
        colorEnd: podLight,
        radiusProfile: t => {
          const envelope = Math.pow(Math.sin(t * Math.PI), 0.45);
          const seedBumps = 1 + 0.18 * Math.sin(t * Math.PI * 5);
          return envelope * seedBumps;
        },
        windStart: 0.25,
        windEnd: 0.65,
      });
    }

    // Delicate white/lavender bean flowers near upper shoots
    if (accentFactor > 0.2) {
      for (let fl = Math.max(0, vineNodes.length - 3); fl < vineNodes.length; fl++) {
        const node = vineNodes[fl]!;
        const outDir = normalizeVector([node[0], 0.35, node[2]]);
        appendSculptedStarFlower(petals, foliage, {
          center: addVectors(node, scaleVector(outDir, 0.035)),
          normal: outDir,
          radius: width * 0.028,
          petalCount: 5,
          petalColorBase: accentColor,
          petalColorTip: mixVectors(accentColor, srgbHexToLinear('#e8d6f5'), 0.35),
          centerColor: srgbHexToLinear('#f2d042'),
          sepalColor: secondaryColor,
          wind: 0.45,
        });
      }
    }
  }
}

export function generateVegetablePropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as VegetableVariant;
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `veg:${variant}`));

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const ctx: VegBuildContext = {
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
    case 'tomato-plant':
      buildTomatoPlant(ctx);
      break;
    case 'corn-stalk':
      buildCornStalk(ctx);
      break;
    case 'broccoli-cauliflower':
      buildBroccoliCauliflower(ctx);
      break;
    case 'eggplant-pepper':
      buildEggplantPepper(ctx);
      break;
    case 'leafy-greens':
      buildLeafyGreens(ctx);
      break;
    case 'root-vegetables':
      buildRootVegetables(ctx);
      break;
    case 'bean-trellis':
      buildBeanTrellis(ctx);
      break;
  }

  const all = [surface, foliage, petals, soil].filter(buf => buf.positions.length > 0 && buf.indices.length > 0);
  alignMeshesToGround(all);
  return all;
}
