import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
import type { MeshBuffers } from '../../core/geometry/mesh';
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
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { appendRoundedGardenLeaf, appendSpiralTendril } from './vegetable-generator';
import type { VegBuildContext } from './vegetable-generator';

export type ComplementaryVegetableVariant =
  | 'cucumber-zucchini'
  | 'okra-jilo'
  | 'cassava-sweet-potato'
  | 'leafy-salad-herbs'
  | 'leek-scallion'
  | 'artichoke-asparagus';

function makeBezier(p0: Vector3Tuple, p1: Vector3Tuple, p2: Vector3Tuple, p3: Vector3Tuple): BezierPoints {
  return { p0, p1, p2, p3 };
}

/** Broad 5-lobed palmate leaf (cucurbit / okra) built from fused radiating sculptural lobes. */
function appendPalmateFiveLobeLeaf(
  mesh: MeshBuffers,
  origin: Vector3Tuple,
  direction: Vector3Tuple,
  size: number,
  colorBase: Vector3Tuple,
  colorTip: Vector3Tuple,
  veinColor: Vector3Tuple,
  lod: 0 | 1 | 2,
  seed: number,
  deepCut = 0.45,
): void {
  const fwd = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
  const right = normalizeVector(crossProduct(worldUp, fwd));
  const up = normalizeVector(crossProduct(fwd, right));

  const lobeSpecs: readonly [angleDeg: number, lenScale: number, widthScale: number, lift: number][] = [
    [0, 1.0, lerp(0.56, 0.36, deepCut), 0.08],
    [-46, 0.84, lerp(0.48, 0.32, deepCut), 0.04],
    [46, 0.84, lerp(0.48, 0.32, deepCut), 0.04],
    [-96, 0.58, lerp(0.40, 0.28, deepCut), -0.02],
    [96, 0.58, lerp(0.40, 0.28, deepCut), -0.02],
  ];

  const rows = lod === 0 ? 6 : lod === 1 ? 4 : 3;
  const cols = lod === 0 ? 4 : 2;
  for (let i = 0; i < lobeSpecs.length; i++) {
    const [deg, lenK, widK, lift] = lobeSpecs[i]!;
    if (lod === 2 && i >= 3) continue;
    const rad = (deg * Math.PI) / 180;
    const lobeDir = normalizeVector(
      addVectors(
        addVectors(scaleVector(fwd, Math.cos(rad)), scaleVector(right, Math.sin(rad))),
        scaleVector(up, lift),
      ),
    );
    appendRoundedGardenLeaf(mesh, {
      origin: addVectors(origin, scaleVector(lobeDir, size * 0.03)),
      direction: lobeDir,
      length: size * lenK,
      width: size * widK,
      rows,
      cols,
      apexRoundness: lerp(0.58, 0.36, deepCut),
      baseWidthRatio: 0.24,
      arch: 0.14,
      droop: 0.24,
      cup: 0.10,
      vFold: 0.08,
      ruffleAmp: 0.06,
      ruffleFreq: 4.5,
      colorBase,
      colorTip,
      midribColor: veinColor,
      windBase: 0.16,
      windTip: 0.56,
      seed: seed + i * 7.3,
    });
  }
}

/** 5-fluted golden-orange trumpet blossom for cucumber & zucchini vines. */
function appendTrumpetSquashBlossom(
  petals: MeshBuffers,
  foliage: MeshBuffers,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  radius: number,
  petalBase: Vector3Tuple,
  petalTip: Vector3Tuple,
  calyxColor: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dir = normalizeVector(axis);
  const upRef: Vector3Tuple = Math.abs(dir[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(upRef, dir));
  const up = normalizeVector(crossProduct(dir, right));

  const calyxEnd = addVectors(center, scaleVector(dir, radius * 0.26));
  appendClosedPole(foliage, {
    start: center,
    end: calyxEnd,
    radiusStart: radius * 0.12,
    radiusEnd: radius * 0.22,
    sides: lod === 2 ? 5 : 6,
    segments: 1,
    colorStart: calyxColor,
    colorEnd: scaleVector(calyxColor, 1.12),
    capStart: true,
    capEnd: true,
    windStart: 0.3,
    windEnd: 0.45,
  });

  const petalCount = 5;
  const rows = lod === 0 ? 5 : 3;
  const cols = lod === 0 ? 4 : 2;
  for (let p = 0; p < petalCount; p++) {
    const a = (p / petalCount) * TAU;
    const out = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
    const pDir = normalizeVector(addVectors(scaleVector(dir, 0.82), scaleVector(out, 0.58)));
    appendRoundedGardenLeaf(petals, {
      origin: calyxEnd,
      direction: pDir,
      length: radius * 1.18,
      width: radius * 0.68,
      rows,
      cols,
      apexRoundness: 0.48,
      baseWidthRatio: 0.34,
      arch: 0.18,
      droop: 0.14,
      cup: 0.22,
      vFold: 0.10,
      ruffleAmp: 0.05,
      ruffleFreq: 4,
      colorBase: petalBase,
      colorTip: petalTip,
      windBase: 0.35,
      windTip: 0.72,
      seed: p * 11.7,
    });
  }

  appendClosedPole(petals, {
    start: calyxEnd,
    end: addVectors(calyxEnd, scaleVector(dir, radius * 0.58)),
    radiusStart: radius * 0.09,
    radiusEnd: radius * 0.05,
    sides: 5,
    segments: 1,
    colorStart: srgbHexToLinear('#d88a12'),
    colorEnd: srgbHexToLinear('#f8df58'),
    capStart: false,
    capEnd: true,
    windStart: 0.35,
    windEnd: 0.55,
  });
}

/** 1. Cucumber & Zucchini — cucumber-zucchini-duo | trellis-cucumber | bush-zucchini. */
function buildCucumberZucchini(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isTrellisOnly = subType === 'trellis-cucumber';
  const isZucchiniOnly = subType === 'bush-zucchini';

  const bambooLight = srgbHexToLinear('#bfa064');
  const bambooDark = srgbHexToLinear('#8d7240');
  const twineColor = srgbHexToLinear('#c6aa7a');
  const vineGreen = mixVectors(secondaryColor, srgbHexToLinear('#4b862c'), 0.45);
  const leafDark = mixVectors(secondaryColor, srgbHexToLinear('#22521e'), 0.35);
  const leafLight = mixVectors(secondaryColor, srgbHexToLinear('#549434'), 0.38);
  const veinPale = srgbHexToLinear('#96be66');
  const blossomBase = mixVectors(accentColor, srgbHexToLinear('#d97a12'), 0.35);
  const blossomTip = mixVectors(accentColor, srgbHexToLinear('#ffe048'), 0.38);
  const cucumberDark = mixVectors(primaryColor, srgbHexToLinear('#194c19'), 0.38);
  const cucumberPale = mixVectors(primaryColor, srgbHexToLinear('#7eb848'), 0.42);
  const zucchiniDeep = mixVectors(primaryColor, srgbHexToLinear('#123c18'), 0.48);
  const zucchiniGold = srgbHexToLinear('#eba818');

  const tubeSides = lod === 0 ? 10 : lod === 1 ? 8 : 6;
  const fruitSides = lod === 0 ? 12 : lod === 1 ? 8 : 6;

  // --- PART A: Bamboo Trellis & Climbing Cucumber Vine ---
  if (!isZucchiniOnly) {
    const cx = isTrellisOnly ? 0 : -width * 0.24;
    const trellisSpan = isTrellisOnly ? width * 0.66 : width * 0.42;
    const trellisH = height * (isTrellisOnly ? 0.98 : 0.94);
    const poleCount = isTrellisOnly ? 3 : 2;
    const poleTops: Vector3Tuple[] = [];
    const poleBases: Vector3Tuple[] = [];

    for (let p = 0; p < poleCount; p++) {
      const u = p / (poleCount - 1) - 0.5;
      const px = cx + u * trellisSpan;
      const pz = -0.05 + (p % 2 === 0 ? -0.04 : 0.04);
      const base: Vector3Tuple = [px, 0, pz];
      const top: Vector3Tuple = [px * 0.96 + cx * 0.04, trellisH, pz * 0.6 - 0.08];
      poleBases.push(base);
      poleTops.push(top);

      appendClosedPole(soil, {
        start: base,
        end: top,
        radiusStart: 0.022,
        radiusEnd: 0.015,
        sides: lod === 2 ? 6 : 8,
        segments: lod === 0 ? 6 : 3,
        colorStart: bambooDark,
        colorEnd: bambooLight,
        capStart: true,
        capEnd: true,
        windStart: 0,
        windEnd: 0.06,
      });

      if (p === 0 || p === poleCount - 1) {
        appendClosedPole(soil, {
          start: [px, 0, pz - width * 0.24],
          end: [top[0], top[1] * 0.92, top[2]],
          radiusStart: 0.017,
          radiusEnd: 0.012,
          sides: lod === 2 ? 5 : 7,
          segments: 2,
          colorStart: bambooDark,
          colorEnd: bambooLight,
          capStart: true,
          capEnd: true,
          windStart: 0,
          windEnd: 0.04,
        });
      }
    }

    const rungLevels = [0.24, 0.50, 0.74, 0.92];
    const leftBase = poleBases[0]!;
    const rightBase = poleBases[poleBases.length - 1]!;
    const leftTop = poleTops[0]!;
    const rightTop = poleTops[poleTops.length - 1]!;
    for (const lv of rungLevels) {
      const pL = mixVectors(leftBase, leftTop, lv);
      const pR = mixVectors(rightBase, rightTop, lv);
      const ext = scaleVector(normalizeVector(subtractVectors(pR, pL)), 0.06);
      appendClosedPole(soil, {
        start: subtractVectors(pL, ext),
        end: addVectors(pR, ext),
        radiusStart: 0.013,
        radiusEnd: 0.013,
        sides: lod === 2 ? 5 : 7,
        segments: 2,
        colorStart: bambooLight,
        colorEnd: bambooDark,
        capStart: true,
        capEnd: true,
        windStart: 0.02,
        windEnd: 0.04,
      });
      for (let p = 0; p < poleCount; p++) {
        const pt = mixVectors(poleBases[p]!, poleTops[p]!, lv);
        appendClosedPole(soil, {
          start: [pt[0], pt[1] - 0.014, pt[2] + 0.008],
          end: [pt[0], pt[1] + 0.014, pt[2] + 0.008],
          radiusStart: 0.024,
          radiusEnd: 0.024,
          sides: 6,
          segments: 1,
          colorStart: twineColor,
          colorEnd: twineColor,
          capStart: true,
          capEnd: true,
        });
      }
    }

    const vineCount = isTrellisOnly ? 3 : 2;
    const cucumberTarget = Math.max(
      4,
      Math.round((isTrellisOnly ? detailCount * 1.2 : detailCount * 0.8) * (lod === 0 ? 1 : lod === 1 ? 0.78 : 0.55)),
    );
    let cucumbersBuilt = 0;

    for (let vIdx = 0; vIdx < vineCount; vIdx++) {
      const frac = vIdx / (vineCount - 1);
      const baseX = lerp(leftBase[0] + 0.05, rightBase[0] - 0.05, frac);
      const vineCurve = makeBezier(
        [baseX, 0, 0.06],
        [baseX + (vIdx % 2 === 0 ? 0.14 : -0.14) * (0.6 + irregularity * 0.5), trellisH * 0.35, 0.12],
        [baseX + (vIdx % 2 === 0 ? -0.12 : 0.12), trellisH * 0.72, 0.06],
        [baseX + (rand() - 0.5) * 0.16, trellisH * (0.88 + rand() * 0.10), 0.02],
      );
      appendCappedBezierTube(soil, {
        curve: vineCurve,
        radiusStart: 0.013,
        radiusEnd: 0.005,
        segments: lod === 0 ? 16 : lod === 1 ? 10 : 6,
        sides: lod === 2 ? 5 : 6,
        colorStart: vineGreen,
        colorEnd: leafLight,
        capStart: true,
        capEnd: true,
        windStart: 0,
        windEnd: 0.35,
      });

      const nodeCount = lod === 0 ? 9 : lod === 1 ? 6 : 4;
      for (let n = 1; n <= nodeCount; n++) {
        const t = 0.12 + (n / (nodeCount + 0.5)) * 0.84;
        const node = sampleBezierPoint(vineCurve, t).position;
        const sideSign = (n + vIdx) % 2 === 0 ? 1 : -1;
        // Splay leaves slightly sideways so hanging front cucumbers read clearly against the foliage
        const leafOut = normalizeVector([sideSign * (0.78 + rand() * 0.22), 0.20 + (rand() - 0.4) * 0.22, 0.46 + rand() * 0.25]);
        const petioleEnd = addVectors(node, scaleVector(leafOut, 0.09 + rand() * 0.04));

        appendClosedPole(soil, {
          start: node,
          end: petioleEnd,
          radiusStart: 0.0055,
          radiusEnd: 0.0036,
          sides: 5,
          segments: 1,
          colorStart: vineGreen,
          colorEnd: leafLight,
          capStart: false,
          capEnd: true,
          windStart: 0.12,
          windEnd: 0.34,
        });

        const leafSize = width * (0.13 + 0.045 * formFactor) * (1 - t * 0.22);
        appendPalmateFiveLobeLeaf(
          foliage,
          petioleEnd,
          normalizeVector([leafOut[0], leafOut[1] - 0.28, leafOut[2]]),
          leafSize,
          leafDark,
          leafLight,
          veinPale,
          lod,
          vIdx * 37 + n * 13,
          0.32,
        );

        if (lod < 2 && n % 2 === 0) {
          appendSpiralTendril(
            soil,
            node,
            normalizeVector([-sideSign * 0.5, 0.45, -0.35]),
            0.13,
            3.2,
            0.018,
            leafLight,
            lod === 0 ? 14 : 9,
          );
        }

        // Prominent hanging knobby cucumbers pushed forward of the trellis plane so they read immediately
        if (cucumbersBuilt < cucumberTarget && t > 0.24 && t < 0.88 && (n % 2 === 1 || vIdx === 1)) {
          cucumbersBuilt++;
          const isCaipira = isTrellisOnly && cucumbersBuilt % 3 === 0;
          const cucLen = (isCaipira ? 0.25 : 0.34) * (0.88 + rand() * 0.22) * (0.78 + formFactor * 0.32);
          const cucRad = (isCaipira ? 0.036 : 0.028) * (0.92 + rand() * 0.18);
          const stemEnd: Vector3Tuple = [node[0] + sideSign * 0.025, node[1] - 0.04, node[2] + 0.105];
          appendClosedPole(soil, {
            start: node,
            end: stemEnd,
            radiusStart: 0.0045,
            radiusEnd: 0.006,
            sides: 5,
            segments: 1,
            colorStart: vineGreen,
            colorEnd: cucumberDark,
            capStart: true,
            capEnd: true,
          });
          const curveBend = (rand() - 0.5) * 0.06;
          const cucCurve = makeBezier(
            stemEnd,
            [stemEnd[0] + curveBend * 0.4, stemEnd[1] - cucLen * 0.34, stemEnd[2] + 0.035],
            [stemEnd[0] + curveBend, stemEnd[1] - cucLen * 0.72, stemEnd[2] + 0.018],
            [stemEnd[0] + curveBend * 0.6, Math.max(0.06, stemEnd[1] - cucLen), stemEnd[2] - 0.004],
          );
          appendCappedBezierTube(surface, {
            curve: cucCurve,
            radiusStart: cucRad,
            radiusEnd: cucRad * 0.96,
            segments: lod === 0 ? 14 : lod === 1 ? 10 : 6,
            sides: fruitSides,
            colorStart: cucumberDark,
            colorEnd: isCaipira ? cucumberPale : mixVectors(cucumberDark, cucumberPale, 0.36),
            capStart: true,
            capEnd: true,
            radiusProfile: (u, angle) => {
              const tipProfile = Math.pow(Math.sin(clamp(u, 0.03, 0.97) * Math.PI), 0.24);
              const knobby = 1 + 0.075 * Math.sin(u * Math.PI * 11) + 0.05 * Math.cos(angle * 6);
              return tipProfile * knobby;
            },
            windStart: 0.14,
            windEnd: 0.28,
          });
        }

        if (accentFactor > 0.25 && n % 2 === 0) {
          const flOrigin: Vector3Tuple = [node[0] + sideSign * 0.03, node[1] + 0.02, node[2] + 0.11];
          appendTrumpetSquashBlossom(
            petals,
            foliage,
            flOrigin,
            normalizeVector([sideSign * 0.3, 0.38, 0.88]),
            0.068 * (0.85 + accentFactor * 0.25),
            blossomBase,
            blossomTip,
            leafDark,
            lod,
          );
        }
      }
    }
  }

  // --- PART B: Bush Zucchini Rosette (grounded cleanly on y = 0) ---
  if (!isTrellisOnly) {
    const bushCenters: readonly [x: number, z: number, scale: number, isGolden: boolean][] = isZucchiniOnly
      ? [
          [-width * 0.20, 0.04, 1.0, false],
          [width * 0.26, -0.08, 0.86, true],
        ]
      : [[width * 0.30, 0.08, 0.94, false]];

    for (let b = 0; b < bushCenters.length; b++) {
      const [bx, bz, bScale, isGolden] = bushCenters[b]!;
      const crownHeight = 0.13 * bScale;
      appendSeamlessLatheSolid(soil, {
        center: [bx, crownHeight * 0.5, bz],
        axis: [0.06 * (b === 0 ? 1 : -1), 1, 0.04],
        height: crownHeight,
        rings: lod === 2 ? 4 : 6,
        sides: tubeSides,
        radiusFn: (t) => (0.048 - t * 0.022 + Math.sin(t * Math.PI) * 0.014) * bScale,
        colorFn: (t) => mixVectors(vineGreen, leafLight, t),
      });

      const zucCount = Math.max(
        2,
        Math.round((isZucchiniOnly ? 4 : 3) * (lod === 0 ? 1 : lod === 1 ? 0.75 : 0.55)),
      );
      for (let zIdx = 0; zIdx < zucCount; zIdx++) {
        const ang = (zIdx / zucCount) * TAU + b * 0.85 + 0.35;
        const zucLen = (0.34 + rand() * 0.10) * bScale * (0.80 + formFactor * 0.30);
        const zucRad = (0.048 + rand() * 0.009) * bScale;
        const dirX = Math.cos(ang);
        const dirZ = Math.sin(ang);
        const startPt: Vector3Tuple = [bx + dirX * 0.045, zucRad * 1.15, bz + dirZ * 0.045];
        const endPt: Vector3Tuple = [bx + dirX * (0.05 + zucLen), zucRad * 0.98, bz + dirZ * (0.05 + zucLen)];
        const midCurve = makeBezier(
          startPt,
          [lerp(startPt[0], endPt[0], 0.36), zucRad * 1.12, lerp(startPt[2], endPt[2], 0.36)],
          [lerp(startPt[0], endPt[0], 0.72), zucRad * 1.02, lerp(startPt[2], endPt[2], 0.72)],
          endPt,
        );

        appendClosedPole(soil, {
          start: [bx, crownHeight * 0.55, bz],
          end: startPt,
          radiusStart: 0.012,
          radiusEnd: 0.016,
          sides: 5,
          segments: 1,
          colorStart: vineGreen,
          colorEnd: leafDark,
          capStart: true,
          capEnd: true,
        });

        const zColorBase = isGolden ? mixVectors(zucchiniGold, srgbHexToLinear('#c8760e'), 0.25) : zucchiniDeep;
        const zColorTip = isGolden ? srgbHexToLinear('#f6cc36') : mixVectors(zucchiniDeep, cucumberPale, 0.26);

        appendCappedBezierTube(surface, {
          curve: midCurve,
          radiusStart: zucRad * 0.78,
          radiusEnd: zucRad * 1.06,
          segments: lod === 0 ? 14 : lod === 1 ? 10 : 6,
          sides: fruitSides,
          colorStart: zColorBase,
          colorEnd: zColorTip,
          capStart: true,
          capEnd: true,
          radiusProfile: (u, angle) => {
            const taper = lerp(0.76, 1.06, Math.pow(u, 0.55));
            const dome = Math.pow(Math.sin(clamp(u, 0.03, 0.97) * Math.PI), 0.22);
            const ribs = 1 + 0.06 * Math.cos(angle * 5);
            return taper * dome * ribs;
          },
          windStart: 0,
          windEnd: 0.02,
        });

        if (accentFactor > 0.3 && zIdx < 2) {
          appendTrumpetSquashBlossom(
            petals,
            foliage,
            endPt,
            normalizeVector([dirX, 0.38, dirZ]),
            0.072 * bScale,
            blossomBase,
            blossomTip,
            leafDark,
            lod,
          );
        }
      }

      const leafCount = lod === 0 ? 11 : lod === 1 ? 7 : 5;
      for (let l = 0; l < leafCount; l++) {
        const ang = l * GOLDEN_ANGLE + b * 1.4;
        const tier = l / Math.max(1, leafCount - 1);
        const elev = lerp(0.32, 0.82, tier);
        const petioleLen = (0.28 + 0.16 * (1 - tier * 0.35)) * bScale;
        const dir = normalizeVector([Math.cos(ang) * (1 - elev * 0.45), elev, Math.sin(ang) * (1 - elev * 0.45)]);
        const pStart: Vector3Tuple = [bx, crownHeight * (0.45 + tier * 0.45), bz];
        const pMid: Vector3Tuple = addVectors(pStart, scaleVector(dir, petioleLen * 0.56));
        const pEnd: Vector3Tuple = addVectors(pStart, scaleVector([dir[0], dir[1] * 0.85, dir[2]], petioleLen));

        appendCappedBezierTube(soil, {
          curve: makeBezier(pStart, pMid, addVectors(pMid, [0, 0.03, 0]), pEnd),
          radiusStart: 0.011 * bScale,
          radiusEnd: 0.006 * bScale,
          segments: lod === 0 ? 6 : 4,
          sides: 5,
          colorStart: vineGreen,
          colorEnd: leafLight,
          capStart: true,
          capEnd: true,
          windStart: 0.04,
          windEnd: 0.28,
        });

        appendPalmateFiveLobeLeaf(
          foliage,
          pEnd,
          normalizeVector([Math.cos(ang), 0.12 - (1 - tier) * 0.24, Math.sin(ang)]),
          0.25 * bScale * (1 - tier * 0.20),
          leafDark,
          leafLight,
          srgbHexToLinear('#b6cca2'),
          lod,
          b * 71 + l * 19,
          0.52,
        );
      }

      if (accentFactor > 0.2) {
        const centralFlowers = lod === 2 ? 1 : 2;
        for (let cf = 0; cf < centralFlowers; cf++) {
          const fa = cf * 2.4 + 0.7;
          const fStemTop: Vector3Tuple = [bx + Math.cos(fa) * 0.07, crownHeight + 0.15 * bScale, bz + Math.sin(fa) * 0.07];
          appendClosedPole(soil, {
            start: [bx, crownHeight * 0.8, bz],
            end: fStemTop,
            radiusStart: 0.005,
            radiusEnd: 0.004,
            sides: 5,
            segments: 1,
            colorStart: vineGreen,
            colorEnd: leafLight,
          });
          appendTrumpetSquashBlossom(
            petals,
            foliage,
            fStemTop,
            normalizeVector([Math.cos(fa) * 0.4, 0.92, Math.sin(fa) * 0.4]),
            0.078 * bScale,
            blossomBase,
            blossomTip,
            leafDark,
            lod,
          );
        }
      }
    }
  }
}

/** 2. Okra & Jiló — okra-jilo-duo | crimson-spineless-okra | scarlet-jilo-bush. */
function buildOkraJilo(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isOkraOnly = subType === 'crimson-spineless-okra';
  const isJiloOnly = subType === 'scarlet-jilo-bush';

  const stemGreen = mixVectors(secondaryColor, srgbHexToLinear('#4a7228'), 0.45);
  const stemWoody = srgbHexToLinear('#5f5838');
  const leafDark = mixVectors(secondaryColor, srgbHexToLinear('#24561e'), 0.32);
  const leafBright = mixVectors(secondaryColor, srgbHexToLinear('#589436'), 0.36);
  const veinLight = srgbHexToLinear('#8cb65c');
  const okraPodColor = isOkraOnly
    ? primaryColor
    : mixVectors(primaryColor, srgbHexToLinear('#4c8c28'), 0.45);
  const okraTipColor = isOkraOnly
    ? mixVectors(primaryColor, srgbHexToLinear('#a8384c'), 0.35)
    : srgbHexToLinear('#84b848');
  const hibiscusPetal = isJiloOnly ? srgbHexToLinear('#f6f3e4') : accentColor;
  const hibiscusEye = srgbHexToLinear('#5c1026');

  // --- PART A: Upright Okra Stalks (clothed from lower nodes upward so bases never look like bare posts) ---
  if (!isJiloOnly) {
    const stalkCount = isOkraOnly ? 3 : 2;
    for (let s = 0; s < stalkCount; s++) {
      const baseX = isOkraOnly
        ? (s - 1) * width * 0.24 + (rand() - 0.5) * 0.05
        : -width * 0.24 + (s === 0 ? -0.09 : 0.11);
      const baseZ = (s % 2 === 0 ? 0.07 : -0.08) + (rand() - 0.5) * 0.05;
      const stalkH = height * (0.82 + (s === 0 ? 0.12 : -0.05) + (rand() - 0.5) * 0.06);
      const leanX = (rand() - 0.5) * 0.16 * (0.6 + irregularity * 0.5);
      const leanZ = (rand() - 0.5) * 0.14 * (0.6 + irregularity * 0.5);
      const stalkCurve = makeBezier(
        [baseX, 0, baseZ],
        [baseX + leanX * 0.35, stalkH * 0.36, baseZ + leanZ * 0.35],
        [baseX + leanX * 0.78, stalkH * 0.72, baseZ + leanZ * 0.78],
        [baseX + leanX, stalkH, baseZ + leanZ],
      );

      appendCappedBezierTube(soil, {
        curve: stalkCurve,
        radiusStart: 0.021 * (0.85 + formFactor * 0.25),
        radiusEnd: 0.007,
        segments: lod === 0 ? 14 : lod === 1 ? 9 : 6,
        sides: lod === 2 ? 5 : 7,
        colorStart: isOkraOnly ? mixVectors(stemWoody, primaryColor, 0.45) : stemWoody,
        colorEnd: isOkraOnly ? mixVectors(stemGreen, primaryColor, 0.55) : stemGreen,
        capStart: true,
        capEnd: true,
        windStart: 0,
        windEnd: 0.34,
      });

      // Lower lateral sucker shoot for fuller garden shrub silhouette
      if (lod < 2) {
        const sAng = s * 2.5 + 0.8;
        const suckerStart = sampleBezierPoint(stalkCurve, 0.16).position;
        const suckerCurve = makeBezier(
          suckerStart,
          [suckerStart[0] + Math.cos(sAng) * 0.09, stalkH * 0.30, suckerStart[2] + Math.sin(sAng) * 0.09],
          [suckerStart[0] + Math.cos(sAng) * 0.15, stalkH * 0.46, suckerStart[2] + Math.sin(sAng) * 0.15],
          [suckerStart[0] + Math.cos(sAng) * 0.18, stalkH * 0.56, suckerStart[2] + Math.sin(sAng) * 0.18],
        );
        appendCappedBezierTube(soil, {
          curve: suckerCurve,
          radiusStart: 0.011,
          radiusEnd: 0.005,
          segments: 6,
          sides: 5,
          colorStart: stemGreen,
          colorEnd: leafBright,
          capStart: true,
          capEnd: true,
          windStart: 0.06,
          windEnd: 0.28,
        });
        for (const st of [0.55, 0.92]) {
          const sPt = sampleBezierPoint(suckerCurve, st).position;
          appendPalmateFiveLobeLeaf(
            foliage,
            sPt,
            normalizeVector([Math.cos(sAng), 0.16, Math.sin(sAng)]),
            0.18 * (0.85 + formFactor * 0.2),
            leafDark,
            leafBright,
            veinLight,
            lod,
            s * 83 + Math.round(st * 10),
            0.58,
          );
        }
      }

      const nodes = lod === 0 ? 11 : lod === 1 ? 7 : 5;
      for (let n = 1; n <= nodes; n++) {
        const t = 0.12 + (n / (nodes + 0.4)) * 0.84;
        const pt = sampleBezierPoint(stalkCurve, t).position;
        const ang = n * GOLDEN_ANGLE + s * 1.9;
        const outDir = normalizeVector([Math.cos(ang), 0.30 - (1 - t) * 0.20, Math.sin(ang)]);
        const petLen = (0.14 + (1 - t) * 0.10) * (0.85 + formFactor * 0.25);
        const petEnd = addVectors(pt, scaleVector(outDir, petLen));

        appendClosedPole(soil, {
          start: pt,
          end: petEnd,
          radiusStart: 0.0055,
          radiusEnd: 0.0032,
          sides: 5,
          segments: 1,
          colorStart: isOkraOnly ? mixVectors(stemGreen, primaryColor, 0.5) : stemGreen,
          colorEnd: leafBright,
          windStart: 0.12,
          windEnd: 0.36,
        });

        appendPalmateFiveLobeLeaf(
          foliage,
          petEnd,
          normalizeVector([Math.cos(ang), 0.06, Math.sin(ang)]),
          (0.19 + (1 - t) * 0.09) * (0.85 + formFactor * 0.2),
          leafDark,
          leafBright,
          veinLight,
          lod,
          s * 43 + n * 17,
          0.62,
        );

        // Upright sharply 5-angled okra pods tucked cleanly into upper leaf axils
        if (t >= 0.30 && t <= 0.90 && (n % 2 === 0 || detailCount >= 8)) {
          const podLen = (0.15 + rand() * 0.05) * (0.85 + formFactor * 0.28);
          const podRad = 0.017 + rand() * 0.004;
          const podDir = normalizeVector([Math.cos(ang) * 0.44, 0.90, Math.sin(ang) * 0.44]);
          const podBase = addVectors(pt, scaleVector([Math.cos(ang), 0.35, Math.sin(ang)], 0.025));
          const podMid = addVectors(podBase, scaleVector(podDir, podLen * 0.55));
          const podTip = addVectors(podBase, scaleVector([podDir[0] * 0.65, 1.0, podDir[2] * 0.65], podLen));

          appendClosedPole(soil, {
            start: pt,
            end: podBase,
            radiusStart: 0.004,
            radiusEnd: 0.007,
            sides: 5,
            segments: 1,
            colorStart: stemGreen,
            colorEnd: leafDark,
          });
          const podStartCol = isOkraOnly && s === 2 ? srgbHexToLinear('#4e8a2c') : okraPodColor;
          const podEndCol = isOkraOnly && s === 2 ? srgbHexToLinear('#7eb244') : okraTipColor;
          appendCappedBezierTube(surface, {
            curve: makeBezier(podBase, podMid, mixVectors(podMid, podTip, 0.5), podTip),
            radiusStart: podRad,
            radiusEnd: podRad * 0.14,
            segments: lod === 0 ? 8 : 5,
            sides: 5,
            colorStart: podStartCol,
            colorEnd: podEndCol,
            capStart: true,
            capEnd: true,
            radiusProfile: (u, angle) => {
              const baseSwell = u < 0.18 ? lerp(0.68, 1.0, u / 0.18) : 1.0;
              const taper = Math.pow(1 - u * 0.84, 0.72);
              const ridges = 1 + 0.13 * Math.cos(angle * 5);
              return baseSwell * taper * ridges;
            },
            windStart: 0.18,
            windEnd: 0.42,
          });
        }

        // Bold cream-yellow hibiscus-like okra blossoms with burgundy eye
        if (accentFactor > 0.25 && (n === nodes - 1 || n === nodes - 3 || n === nodes - 5)) {
          const flCenter = addVectors(pt, scaleVector([Math.cos(ang), 0.45, Math.sin(ang)], 0.056));
          const flAxis = normalizeVector([Math.cos(ang) * 0.78, 0.62, Math.sin(ang) * 0.78]);
          appendSculptedStarFlower(petals, foliage, {
            center: flCenter,
            normal: flAxis,
            radius: 0.088 * (0.85 + accentFactor * 0.22),
            petalCount: 5,
            petalColorBase: hibiscusEye,
            petalColorTip: hibiscusPetal,
            centerColor: srgbHexToLinear('#f4d862'),
            sepalColor: leafDark,
            wind: 0.36,
          });
        }
      }
    }
  }

  // --- PART B: Bushy Jiló Shrub (Solanum aethiopicum) ---
  if (!isOkraOnly) {
    const jx = isJiloOnly ? 0 : width * 0.25;
    const jz = isJiloOnly ? 0 : 0.05;
    const bushH = height * (isJiloOnly ? 0.86 : 0.76);
    const branchCount = isJiloOnly ? 7 : 6;
    const jiloGreen = srgbHexToLinear('#408c24');
    const jiloLime = srgbHexToLinear('#7eb838');
    const jiloScarlet = isJiloOnly ? accentColor : srgbHexToLinear('#e0461a');
    const jiloSun = srgbHexToLinear('#f28a1e');

    const trunkTop: Vector3Tuple = [jx, bushH * 0.18, jz];
    appendClosedPole(soil, {
      start: [jx, 0, jz],
      end: trunkTop,
      radiusStart: 0.024,
      radiusEnd: 0.018,
      sides: lod === 2 ? 6 : 8,
      segments: 3,
      colorStart: stemWoody,
      colorEnd: stemGreen,
      capStart: true,
      capEnd: true,
    });

    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * TAU + 0.35 + (rand() - 0.5) * 0.22;
      const spreadR = width * (isJiloOnly ? 0.36 : 0.27) * (0.84 + rand() * 0.26);
      const bH = bushH * (0.74 + rand() * 0.28);
      const branchCurve = makeBezier(
        trunkTop,
        [jx + Math.cos(ang) * spreadR * 0.46, bushH * 0.48, jz + Math.sin(ang) * spreadR * 0.46],
        [jx + Math.cos(ang) * spreadR * 0.86, bH * 0.88, jz + Math.sin(ang) * spreadR * 0.86],
        [jx + Math.cos(ang) * spreadR, bH, jz + Math.sin(ang) * spreadR],
      );

      appendCappedBezierTube(soil, {
        curve: branchCurve,
        radiusStart: 0.013,
        radiusEnd: 0.005,
        segments: lod === 0 ? 10 : 6,
        sides: 6,
        colorStart: stemGreen,
        colorEnd: leafBright,
        capStart: true,
        capEnd: true,
        windStart: 0.06,
        windEnd: 0.34,
      });

      const leavesPerBranch = lod === 0 ? 7 : lod === 1 ? 5 : 3;
      for (let l = 1; l <= leavesPerBranch; l++) {
        const t = 0.16 + (l / leavesPerBranch) * 0.80;
        const pt = sampleBezierPoint(branchCurve, t).position;
        const lAng = ang + (l % 2 === 0 ? 0.88 : -0.88);
        appendRoundedGardenLeaf(foliage, {
          origin: pt,
          direction: normalizeVector([Math.cos(lAng), 0.16 - t * 0.15, Math.sin(lAng)]),
          length: 0.19 * (1 - t * 0.18),
          width: 0.13 * (1 - t * 0.16),
          rows: lod === 0 ? 6 : 4,
          cols: lod === 0 ? 4 : 2,
          apexRoundness: 0.58,
          baseWidthRatio: 0.28,
          arch: 0.14,
          droop: 0.26,
          cup: 0.10,
          ruffleAmp: 0.09,
          ruffleFreq: 4.5,
          colorBase: leafDark,
          colorTip: leafBright,
          midribColor: veinLight,
          windBase: 0.18,
          windTip: 0.52,
          seed: b * 29 + l * 11,
        });
      }

      const fruitsOnBranch = lod === 2 ? 2 : isJiloOnly ? 3 : 3;
      for (let f = 0; f < fruitsOnBranch; f++) {
        const ft = 0.32 + (f / Math.max(1, fruitsOnBranch)) * 0.52;
        const attach = sampleBezierPoint(branchCurve, ft).position;
        const hangBase: Vector3Tuple = [attach[0] + Math.cos(ang + f) * 0.032, attach[1] - 0.045, attach[2] + Math.sin(ang + f) * 0.032];
        const isRipeScarlet = (b + f) % 3 === 0;
        const fH = 0.098 * (0.86 + rand() * 0.26);
        const fR = 0.039 * (0.88 + rand() * 0.24);

        appendClosedPole(soil, {
          start: attach,
          end: hangBase,
          radiusStart: 0.0038,
          radiusEnd: 0.0052,
          sides: 5,
          segments: 1,
          colorStart: stemGreen,
          colorEnd: leafDark,
        });

        appendSeamlessLatheSolid(surface, {
          center: [hangBase[0], hangBase[1] - fH * 0.5, hangBase[2]],
          axis: [0, 1, 0],
          height: fH,
          rings: lod === 0 ? 10 : 6,
          sides: lod === 0 ? 12 : lod === 1 ? 8 : 6,
          radiusFn: (t, angle) => {
            const bell = Math.pow(Math.sin(t * Math.PI), 0.58) * (1.12 - t * 0.34);
            const grooves = 1 + 0.08 * Math.cos(angle * 5);
            return fR * bell * grooves;
          },
          colorFn: (t) =>
            isRipeScarlet
              ? mixVectors(jiloScarlet, jiloSun, t)
              : mixVectors(jiloLime, jiloGreen, t),
          bottomCavityDepth: fH * 0.08,
        });

        for (let sep = 0; sep < 5; sep++) {
          const sa = (sep / 5) * TAU + f;
          appendHighResBotanicalLeaf(foliage, {
            origin: [hangBase[0], hangBase[1] - 0.004, hangBase[2]],
            direction: normalizeVector([Math.cos(sa), -0.78, Math.sin(sa)]),
            length: fR * 1.15,
            width: fR * 0.42,
            shape: 'lanceolate',
            rows: 3,
            cols: 2,
            arch: 0.16,
            droop: 0.22,
            colorBase: leafDark,
            colorTip: leafBright,
            windBase: 0.15,
            windTip: 0.28,
          });
        }
      }

      if (accentFactor > 0.25 && b % 2 === 0) {
        const tipPt = sampleBezierPoint(branchCurve, 0.92).position;
        appendSculptedStarFlower(petals, foliage, {
          center: [tipPt[0], tipPt[1] + 0.032, tipPt[2]],
          normal: normalizeVector([Math.cos(ang) * 0.5, 0.85, Math.sin(ang) * 0.5]),
          radius: 0.036,
          petalCount: 5,
          petalColorBase: srgbHexToLinear('#f2f4ec'),
          petalColorTip: srgbHexToLinear('#ffffff'),
          centerColor: srgbHexToLinear('#f2cc26'),
          sepalColor: leafDark,
          wind: 0.42,
        });
      }
    }
  }
}

/** 3. Cassava & Sweet Potato — tuber-harvest-duo | manioc-cassava | purple-sweet-potato. */
function buildCassavaSweetPotato(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isCassavaOnly = subType === 'manioc-cassava';
  const isSweetOnly = subType === 'purple-sweet-potato';

  const caneBarkDark = srgbHexToLinear('#6d5840');
  const caneBarkLight = srgbHexToLinear('#9c8462');
  const cassavaSkin = isSweetOnly ? srgbHexToLinear('#6d472c') : primaryColor;
  const cassavaDark = mixVectors(cassavaSkin, srgbHexToLinear('#3e2616'), 0.42);
  const cassavaFlesh = srgbHexToLinear('#f6f1de');
  const petioleRed = isCassavaOnly ? accentColor : srgbHexToLinear('#a83834');
  const cassavaLeafBase = mixVectors(secondaryColor, srgbHexToLinear('#20501c'), 0.32);
  const cassavaLeafTip = mixVectors(secondaryColor, srgbHexToLinear('#549436'), 0.38);

  const sweetPurple = isSweetOnly ? primaryColor : accentColor;
  const sweetPurpleLight = mixVectors(sweetPurple, srgbHexToLinear('#c65684'), 0.35);
  const sweetOrange = isSweetOnly ? accentColor : srgbHexToLinear('#cf6828');
  const sweetOrangeLight = srgbHexToLinear('#e89448');
  const vinePurpleGreen = mixVectors(secondaryColor, srgbHexToLinear('#6c384e'), 0.42);
  const heartLeafBronze = mixVectors(secondaryColor, srgbHexToLinear('#705626'), 0.35);

  const tuberSides = lod === 0 ? 12 : lod === 1 ? 8 : 6;

  // --- PART A: Cassava / Manioc (plump harvested cylindrical roots + lush 7-finger umbrella canes) ---
  if (!isSweetOnly) {
    const cx = isCassavaOnly ? 0 : -width * 0.24;
    const cz = isCassavaOnly ? 0 : 0.0;

    // Woody basal root crown uniting the plump cassava tubers and canes
    appendSeamlessLatheSolid(soil, {
      center: [cx, 0.055, cz],
      axis: [0, 1, 0],
      height: 0.11,
      rings: lod === 2 ? 4 : 6,
      sides: 8,
      radiusFn: (t) => 0.072 * (1 - t * 0.42) + Math.sin(t * Math.PI) * 0.018,
      colorFn: (t) => mixVectors(cassavaDark, caneBarkDark, t),
    });

    const rootCount = Math.max(
      5,
      Math.round((isCassavaOnly ? 8 : 6) * (lod === 0 ? 1 : lod === 1 ? 0.78 : 0.6)),
    );
    for (let r = 0; r < rootCount; r++) {
      const ang = (r / rootCount) * TAU + 0.48 + (rand() - 0.5) * 0.26;
      const rootLen = (0.30 + rand() * 0.12) * (0.85 + formFactor * 0.25);
      // Plump, unmistakable chunky cassava roots (not thin star needles!)
      const rootRad = 0.048 + rand() * 0.014;
      const dirX = Math.cos(ang);
      const dirZ = Math.sin(ang);
      const isUpperLayer = r % 2 === 1;
      const startY = isUpperLayer ? rootRad * 1.65 : rootRad * 1.12;
      const endY = rootRad * (isUpperLayer ? 0.96 : 0.72);
      const startPt: Vector3Tuple = [cx + dirX * 0.035, startY, cz + dirZ * 0.035];
      const endPt: Vector3Tuple = [cx + dirX * (0.045 + rootLen), endY, cz + dirZ * (0.045 + rootLen)];
      const bend = (rand() - 0.5) * 0.07;
      const rootCurve = makeBezier(
        startPt,
        [lerp(startPt[0], endPt[0], 0.34) - dirZ * bend, lerp(startY, endY, 0.3) + 0.018, lerp(startPt[2], endPt[2], 0.34) + dirX * bend],
        [lerp(startPt[0], endPt[0], 0.70) + dirZ * bend * 0.5, lerp(startY, endY, 0.72), lerp(startPt[2], endPt[2], 0.70) - dirX * bend * 0.5],
        endPt,
      );

      // Show a crisp creamy-white cut cross-section facing forward on the front-most tuber!
      const isCutRoot = r === 0;
      appendCappedBezierTube(surface, {
        curve: rootCurve,
        radiusStart: rootRad,
        radiusEnd: rootRad,
        segments: lod === 0 ? 14 : lod === 1 ? 9 : 6,
        sides: tuberSides,
        colorStart: cassavaDark,
        colorEnd: cassavaSkin,
        capStart: true,
        capEnd: true,
        radiusProfile: (u, angle) => {
          const profile = isCutRoot
            ? lerp(0.68, 1.0, Math.min(1, u / 0.25)) * (1 - Math.max(0, u - 0.65) * 0.32)
            : Math.pow(Math.sin(clamp(u, 0.04, 0.96) * Math.PI), 0.34) * lerp(1.06, 0.78, u);
          const organic = 1 + 0.07 * Math.sin(u * Math.PI * 5 + r) + 0.04 * Math.cos(angle * 3 + u * 4);
          return profile * organic;
        },
      });
      if (isCutRoot) {
        const cutDir = normalizeVector(subtractVectors(endPt, rootCurve.p2));
        appendClosedPole(surface, {
          start: endPt,
          end: addVectors(endPt, scaleVector(cutDir, 0.012)),
          radiusStart: rootRad * 0.82,
          radiusEnd: rootRad * 0.74,
          sides: tuberSides,
          segments: 1,
          colorStart: cassavaFlesh,
          colorEnd: cassavaFlesh,
          capStart: false,
          capEnd: true,
        });
      }
    }

    // Compact, well-proportioned knobby cassava canes so canopy & plump tubers frame harmoniously
    const caneCount = isCassavaOnly ? 3 : 2;
    for (let c = 0; c < caneCount; c++) {
      const cAng = (c / caneCount) * TAU + 0.5;
      const cOff = 0.04;
      const caneH = height * (0.72 + (c === 0 ? 0.14 : -0.06) + (rand() - 0.5) * 0.05);
      const swayX = Math.cos(cAng) * (0.14 + 0.10 * irregularity);
      const swayZ = Math.sin(cAng) * (0.14 + 0.10 * irregularity);
      const caneCurve = makeBezier(
        [cx + Math.cos(cAng) * cOff, 0.04, cz + Math.sin(cAng) * cOff],
        [cx + swayX * 0.35, caneH * 0.36, cz + swayZ * 0.35],
        [cx + swayX * 0.78, caneH * 0.74, cz + swayZ * 0.78],
        [cx + swayX, caneH, cz + swayZ],
      );

      appendCappedBezierTube(soil, {
        curve: caneCurve,
        radiusStart: 0.023,
        radiusEnd: 0.011,
        segments: lod === 0 ? 14 : 8,
        sides: lod === 2 ? 6 : 8,
        colorStart: caneBarkDark,
        colorEnd: caneBarkLight,
        capStart: true,
        capEnd: true,
        radiusProfile: (u) => 1 + 0.14 * Math.pow(Math.abs(Math.sin(u * Math.PI * 10)), 4),
        windStart: 0,
        windEnd: 0.28,
      });

      if (lod < 2) {
        for (let sc = 1; sc <= 6; sc++) {
          const st = 0.14 + (sc / 7) * 0.38;
          const sPt = sampleBezierPoint(caneCurve, st).position;
          const sa = sc * GOLDEN_ANGLE;
          appendClosedPole(soil, {
            start: sPt,
            end: [sPt[0] + Math.cos(sa) * 0.024, sPt[1] + 0.008, sPt[2] + Math.sin(sa) * 0.024],
            radiusStart: 0.007,
            radiusEnd: 0.004,
            sides: 5,
            segments: 1,
            colorStart: caneBarkDark,
            colorEnd: caneBarkLight,
          });
        }
      }

      // Lush 2-tier umbrella crown of reddish petioles + broad 7-fingered palmate Manihot leaves
      const umbrellaLeaves = lod === 0 ? 12 : lod === 1 ? 8 : 5;
      for (let u = 0; u < umbrellaLeaves; u++) {
        const ut = 0.54 + (u / Math.max(1, umbrellaLeaves - 1)) * 0.45;
        const origin = sampleBezierPoint(caneCurve, ut).position;
        const la = u * GOLDEN_ANGLE + c * 2.1;
        const elev = lerp(0.14, 0.74, (ut - 0.54) / 0.46);
        const petLen = (0.19 + (1 - (ut - 0.54)) * 0.07) * (0.85 + formFactor * 0.2);
        const petDir = normalizeVector([Math.cos(la) * (1 - elev * 0.35), elev, Math.sin(la) * (1 - elev * 0.35)]);
        const petEnd = addVectors(origin, scaleVector(petDir, petLen));

        appendClosedPole(soil, {
          start: origin,
          end: petEnd,
          radiusStart: 0.0048,
          radiusEnd: 0.0028,
          sides: 5,
          segments: 1,
          colorStart: petioleRed,
          colorEnd: mixVectors(petioleRed, cassavaLeafBase, 0.35),
          windStart: 0.22,
          windEnd: 0.48,
        });

        const fingerCount = lod === 0 ? 7 : lod === 1 ? 5 : 3;
        const fwd = normalizeVector([Math.cos(la), -0.12 + elev * 0.20, Math.sin(la)]);
        const right = normalizeVector(crossProduct([0, 1, 0], fwd));
        for (let f = 0; f < fingerCount; f++) {
          const normF = (f / (fingerCount - 1)) * 2 - 1;
          const fanRad = normF * 1.92;
          const fLen = (0.185 - Math.abs(normF) * 0.06) * (0.88 + formFactor * 0.22);
          const fDir = normalizeVector(
            addVectors(
              addVectors(scaleVector(fwd, Math.cos(fanRad)), scaleVector(right, Math.sin(fanRad))),
              [0, -0.16 - Math.abs(normF) * 0.10, 0],
            ),
          );
          appendHighResBotanicalLeaf(foliage, {
            origin: petEnd,
            direction: fDir,
            length: fLen,
            width: fLen * 0.26,
            shape: 'lanceolate',
            rows: lod === 0 ? 5 : 3,
            cols: 2,
            arch: 0.14,
            droop: 0.26,
            vFold: 0.10,
            colorBase: cassavaLeafBase,
            colorTip: cassavaLeafTip,
            windBase: 0.30,
            windTip: 0.68,
          });
        }
      }
    }
  }

  // --- PART B: Sweet Potato Tubers & Trailing Cordate Vines (Ipomoea batatas) ---
  if (!isCassavaOnly) {
    const sx = isSweetOnly ? 0 : width * 0.28;
    const sz = isSweetOnly ? 0 : 0.08;
    const tuberCount = Math.max(
      4,
      Math.round((isSweetOnly ? Math.max(6, detailCount * 0.85) : 5) * (lod === 0 ? 1 : lod === 1 ? 0.78 : 0.6)),
    );

    for (let tIdx = 0; tIdx < tuberCount; tIdx++) {
      const ang = (tIdx / tuberCount) * TAU + 0.55 + (rand() - 0.5) * 0.3;
      const dist = isSweetOnly ? 0.08 + (tIdx % 2) * 0.11 : 0.06 + (tIdx % 2) * 0.08;
      const tLen = (0.22 + rand() * 0.08) * (0.85 + formFactor * 0.25);
      const tRad = 0.048 + rand() * 0.012;
      const isCoppery = tIdx % 3 === 1;
      const tAxisX = Math.cos(ang + 0.8);
      const tAxisZ = Math.sin(ang + 0.8);
      const cxT = sx + Math.cos(ang) * dist;
      const czT = sz + Math.sin(ang) * dist;
      const p0: Vector3Tuple = [cxT - tAxisX * tLen * 0.5, tRad * 0.82, czT - tAxisZ * tLen * 0.5];
      const p3: Vector3Tuple = [cxT + tAxisX * tLen * 0.5, tRad * 0.84, czT + tAxisZ * tLen * 0.5];
      const arc = (rand() - 0.5) * 0.045;
      const tuberCurve = makeBezier(
        p0,
        [lerp(p0[0], p3[0], 0.35) - tAxisZ * arc, tRad * 1.06, lerp(p0[2], p3[2], 0.35) + tAxisX * arc],
        [lerp(p0[0], p3[0], 0.68) - tAxisZ * arc, tRad * 1.04, lerp(p0[2], p3[2], 0.68) + tAxisX * arc],
        p3,
      );

      appendCappedBezierTube(surface, {
        curve: tuberCurve,
        radiusStart: tRad,
        radiusEnd: tRad,
        segments: lod === 0 ? 12 : lod === 1 ? 8 : 6,
        sides: tuberSides,
        colorStart: isCoppery ? sweetOrange : sweetPurple,
        colorEnd: isCoppery ? sweetOrangeLight : sweetPurpleLight,
        capStart: true,
        capEnd: true,
        radiusProfile: (u) => Math.pow(Math.sin(clamp(u, 0.03, 0.97) * Math.PI), 0.56) * (1 + 0.06 * Math.sin(u * Math.PI * 3)),
      });

      if (lod < 2) {
        appendClosedPole(soil, {
          start: p3,
          end: [p3[0] + tAxisX * 0.055, 0.012, p3[2] + tAxisZ * 0.055],
          radiusStart: 0.004,
          radiusEnd: 0.0012,
          sides: 4,
          segments: 1,
          colorStart: isCoppery ? sweetOrange : sweetPurple,
          colorEnd: caneBarkLight,
        });
      }
    }

    const runnerCount = isSweetOnly ? 5 : 3;
    for (let rn = 0; rn < runnerCount; rn++) {
      const rAng = (rn / runnerCount) * TAU + 0.2;
      const rLen = (isSweetOnly ? width * 0.42 : width * 0.28) * (0.85 + rand() * 0.25);
      const rHeight = isSweetOnly ? 0.34 + rand() * 0.14 : 0.28 + rand() * 0.10;
      const runnerCurve = makeBezier(
        [sx, 0.04, sz],
        [sx + Math.cos(rAng) * rLen * 0.34, rHeight, sz + Math.sin(rAng) * rLen * 0.34],
        [sx + Math.cos(rAng + 0.22) * rLen * 0.72, rHeight * 0.65, sz + Math.sin(rAng + 0.22) * rLen * 0.72],
        [sx + Math.cos(rAng + 0.38) * rLen, 0.06, sz + Math.sin(rAng + 0.38) * rLen],
      );

      appendCappedBezierTube(soil, {
        curve: runnerCurve,
        radiusStart: 0.008,
        radiusEnd: 0.0035,
        segments: lod === 0 ? 12 : 7,
        sides: 5,
        colorStart: vinePurpleGreen,
        colorEnd: cassavaLeafTip,
        capStart: true,
        capEnd: true,
        windStart: 0.04,
        windEnd: 0.35,
      });

      const heartLeaves = lod === 0 ? 7 : lod === 1 ? 5 : 3;
      for (let hl = 1; hl <= heartLeaves; hl++) {
        const lt = 0.15 + (hl / (heartLeaves + 0.4)) * 0.82;
        const pt = sampleBezierPoint(runnerCurve, lt).position;
        const sideAng = rAng + (hl % 2 === 0 ? 1.15 : -1.15);
        const petEnd: Vector3Tuple = [pt[0] + Math.cos(sideAng) * 0.045, pt[1] + 0.055, pt[2] + Math.sin(sideAng) * 0.045];
        appendClosedPole(soil, {
          start: pt,
          end: petEnd,
          radiusStart: 0.0032,
          radiusEnd: 0.0022,
          sides: 4,
          segments: 1,
          colorStart: vinePurpleGreen,
          colorEnd: cassavaLeafBase,
        });

        const isBronzeTip = hl >= heartLeaves - 1;
        appendRoundedGardenLeaf(foliage, {
          origin: petEnd,
          direction: normalizeVector([Math.cos(sideAng), 0.14, Math.sin(sideAng)]),
          length: 0.135 * (1 - lt * 0.18),
          width: 0.13 * (1 - lt * 0.18),
          rows: lod === 0 ? 5 : 3,
          cols: lod === 0 ? 4 : 2,
          apexRoundness: 0.46,
          baseWidthRatio: 0.48,
          arch: 0.12,
          droop: 0.24,
          cup: 0.08,
          vFold: 0.12,
          ruffleAmp: 0.04,
          colorBase: isBronzeTip ? heartLeafBronze : cassavaLeafBase,
          colorTip: isBronzeTip ? cassavaLeafTip : mixVectors(cassavaLeafTip, srgbHexToLinear('#6ab43e'), 0.25),
          marginColor: isBronzeTip ? sweetPurple : undefined,
          windBase: 0.18,
          windTip: 0.52,
          seed: rn * 31 + hl * 9,
        });
      }

      if (accentFactor > 0.35 && rn < 2) {
        const flPt = sampleBezierPoint(runnerCurve, 0.58).position;
        appendSculptedStarFlower(petals, foliage, {
          center: [flPt[0], flPt[1] + 0.065, flPt[2]],
          normal: normalizeVector([Math.cos(rAng) * 0.35, 0.94, Math.sin(rAng) * 0.35]),
          radius: 0.045,
          petalCount: 5,
          petalColorBase: srgbHexToLinear('#9a428e'),
          petalColorTip: srgbHexToLinear('#ebd8f4'),
          centerColor: srgbHexToLinear('#f4e272'),
          sepalColor: cassavaLeafBase,
          wind: 0.38,
        });
      }
    }
  }
}

/** Pinnatifid deeply scalloped wild arugula leaf (central rachis + side lobes + broad end lobe). */
function appendArugulaPinnatifidLeaf(
  foliage: MeshBuffers,
  soil: MeshBuffers,
  origin: Vector3Tuple,
  direction: Vector3Tuple,
  length: number,
  colorBase: Vector3Tuple,
  colorTip: Vector3Tuple,
  midribCol: Vector3Tuple,
  lod: 0 | 1 | 2,
  seed: number,
): void {
  const dir = normalizeVector(direction);
  const upRef: Vector3Tuple = Math.abs(dir[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
  const right = normalizeVector(crossProduct(upRef, dir));
  const up = normalizeVector(crossProduct(dir, right));

  const endPt = addVectors(origin, scaleVector(dir, length * 0.88));
  const midPt = addVectors(addVectors(origin, scaleVector(dir, length * 0.48)), scaleVector(up, length * 0.10));
  const curve = makeBezier(origin, midPt, mixVectors(midPt, endPt, 0.55), endPt);

  appendCappedBezierTube(soil, {
    curve,
    radiusStart: 0.0046,
    radiusEnd: 0.0018,
    segments: lod === 0 ? 7 : 4,
    sides: 5,
    colorStart: midribCol,
    colorEnd: colorBase,
    capStart: true,
    capEnd: true,
    windStart: 0.08,
    windEnd: 0.45,
  });

  const pairs = lod === 0 ? 4 : lod === 1 ? 3 : 2;
  for (let p = 0; p < pairs; p++) {
    const t = 0.22 + (p / Math.max(1, pairs)) * 0.54;
    const pt = sampleBezierPoint(curve, t).position;
    const lobeLen = length * lerp(0.18, 0.28, p / Math.max(1, pairs - 1));
    for (const side of [-1, 1] as const) {
      const lDir = normalizeVector(
        addVectors(
          addVectors(scaleVector(dir, 0.42), scaleVector(right, side * 0.90)),
          scaleVector(up, 0.08),
        ),
      );
      appendRoundedGardenLeaf(foliage, {
        origin: pt,
        direction: lDir,
        length: lobeLen,
        width: lobeLen * 0.62,
        rows: lod === 0 ? 4 : 3,
        cols: 2,
        apexRoundness: 0.72,
        baseWidthRatio: 0.36,
        arch: 0.08,
        droop: 0.14,
        ruffleAmp: 0.05,
        colorBase,
        colorTip,
        midribColor: midribCol,
        windBase: 0.18,
        windTip: 0.54,
        seed: seed + p * 11 + side,
      });
    }
  }

  appendRoundedGardenLeaf(foliage, {
    origin: sampleBezierPoint(curve, 0.72).position,
    direction: dir,
    length: length * 0.36,
    width: length * 0.28,
    rows: lod === 0 ? 4 : 3,
    cols: 2,
    apexRoundness: 0.86,
    baseWidthRatio: 0.34,
    arch: 0.10,
    droop: 0.22,
    ruffleAmp: 0.06,
    colorBase,
    colorTip,
    midribColor: midribCol,
    windBase: 0.30,
    windTip: 0.65,
    seed: seed + 99,
  });
}

/** 4. Leafy Salad Herbs — salad-greens-trio | savoy-spinach | wild-arugula-watercress. */
function buildLeafySaladHerbs(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isSpinachOnly = subType === 'savoy-spinach';
  const isArugulaCress = subType === 'wild-arugula-watercress';

  const spinachDark = mixVectors(primaryColor, srgbHexToLinear('#14481a'), 0.34);
  const spinachMid = mixVectors(primaryColor, srgbHexToLinear('#2d7c30'), 0.42);
  const spinachStalk = srgbHexToLinear('#8ec064');
  const arugulaBase = mixVectors(secondaryColor, srgbHexToLinear('#286624'), 0.32);
  const arugulaTip = mixVectors(secondaryColor, srgbHexToLinear('#4a9436'), 0.35);
  const cressDark = srgbHexToLinear('#1c6424');
  const cressBright = srgbHexToLinear('#3c943c');
  const cressStem = srgbHexToLinear('#6ea858');
  const flowerCream = isSpinachOnly ? srgbHexToLinear('#f6f2dc') : accentColor;

  // --- A. Savoy Spinach Rosette ---
  if (!isArugulaCress) {
    const rosettes: readonly [x: number, z: number, scale: number][] = isSpinachOnly
      ? [
          [-width * 0.12, 0.04, 1.08],
          [width * 0.22, -0.08, 0.78],
        ]
      : [[-width * 0.25, 0.12, 0.96]];

    for (let r = 0; r < rosettes.length; r++) {
      const [rx, rz, rScale] = rosettes[r]!;
      const crownH = 0.065 * rScale;
      appendSeamlessLatheSolid(surface, {
        center: [rx, crownH * 0.5, rz],
        axis: [0, 1, 0],
        height: crownH,
        rings: lod === 2 ? 4 : 6,
        sides: lod === 2 ? 6 : 10,
        radiusFn: (t) => (0.046 + Math.sin(t * Math.PI) * 0.016 - t * 0.022) * rScale,
        colorFn: (t) => mixVectors(srgbHexToLinear('#c8d8a8'), spinachStalk, t),
      });

      const leafCount = Math.max(
        11,
        Math.round((isSpinachOnly ? Math.max(20, detailCount * 1.7) : 17) * (lod === 0 ? 1 : lod === 1 ? 0.72 : 0.5)),
      );
      for (let i = 0; i < leafCount; i++) {
        const tier = i / Math.max(1, leafCount - 1);
        const ang = i * GOLDEN_ANGLE + r * 1.7 + (rand() - 0.5) * 0.18;
        const elev = lerp(0.16, 0.88, Math.pow(tier, 0.82));
        const petLen = lerp(0.10, 0.035, tier) * rScale;
        const dir = normalizeVector([Math.cos(ang) * (1 - elev * 0.45), elev, Math.sin(ang) * (1 - elev * 0.45)]);
        const petStart: Vector3Tuple = [rx, 0.022 * rScale, rz];
        const petEnd = addVectors(petStart, scaleVector(dir, petLen));

        appendClosedPole(soil, {
          start: petStart,
          end: petEnd,
          radiusStart: 0.0072 * rScale,
          radiusEnd: 0.0048 * rScale,
          sides: 5,
          segments: 1,
          colorStart: srgbHexToLinear('#b8d68a'),
          colorEnd: spinachStalk,
          capStart: true,
          capEnd: true,
        });

        const leafLen = lerp(0.22, 0.095, tier) * rScale * (0.85 + formFactor * 0.25);
        appendRoundedGardenLeaf(foliage, {
          origin: petEnd,
          direction: normalizeVector([Math.cos(ang), elev * 0.58 - 0.10, Math.sin(ang)]),
          length: leafLen,
          width: leafLen * 0.78,
          rows: lod === 0 ? 7 : lod === 1 ? 5 : 3,
          cols: lod === 0 ? 6 : lod === 1 ? 4 : 2,
          apexRoundness: 0.90,
          baseWidthRatio: 0.36,
          arch: 0.14,
          droop: lerp(0.22, 0.06, tier),
          cup: 0.24,
          vFold: 0.12,
          ruffleAmp: 0.17,
          ruffleFreq: 6.5,
          colorBase: spinachDark,
          colorTip: spinachMid,
          midribColor: spinachStalk,
          windBase: 0.08,
          windTip: 0.42,
          seed: r * 53 + i * 13,
        });
      }
    }
  }

  // --- B. Wild Arugula Rosette + 4-Petal Crucifer Flower Stalks ---
  if (!isSpinachOnly) {
    const ax = isArugulaCress ? -width * 0.22 : 0.04;
    const az = isArugulaCress ? 0.02 : -width * 0.20;
    const aScale = isArugulaCress ? 1.05 : 0.92;
    const aCrownH = 0.055 * aScale;

    appendSeamlessLatheSolid(surface, {
      center: [ax, aCrownH * 0.5, az],
      axis: [0, 1, 0],
      height: aCrownH,
      rings: lod === 2 ? 4 : 6,
      sides: lod === 2 ? 6 : 8,
      radiusFn: (t) => (0.036 + Math.sin(t * Math.PI) * 0.012 - t * 0.016) * aScale,
      colorFn: (t) => mixVectors(srgbHexToLinear('#b8cc92'), arugulaBase, t),
    });

    const aLeaves = lod === 0 ? 12 : lod === 1 ? 8 : 5;
    for (let i = 0; i < aLeaves; i++) {
      const tier = i / Math.max(1, aLeaves - 1);
      const ang = i * GOLDEN_ANGLE + 0.5;
      const elev = lerp(0.20, 0.78, tier);
      const leafDir = normalizeVector([Math.cos(ang), elev, Math.sin(ang)]);
      appendArugulaPinnatifidLeaf(
        foliage,
        soil,
        [ax, 0.025, az],
        leafDir,
        lerp(0.28, 0.16, tier) * aScale * (0.85 + formFactor * 0.22),
        arugulaBase,
        arugulaTip,
        srgbHexToLinear('#98c468'),
        lod,
        i * 19 + 7,
      );
    }

    if (accentFactor > 0.25) {
      const stalkCount = lod === 2 ? 1 : 3;
      for (let st = 0; st < stalkCount; st++) {
        const sa = st * 2.1 + 0.4;
        const stH = height * (0.68 + st * 0.09) * aScale;
        const stalkCurve = makeBezier(
          [ax, 0.03, az],
          [ax + Math.cos(sa) * 0.05, stH * 0.42, az + Math.sin(sa) * 0.05],
          [ax + Math.cos(sa) * 0.09, stH * 0.76, az + Math.sin(sa) * 0.09],
          [ax + Math.cos(sa) * 0.12, stH, az + Math.sin(sa) * 0.12],
        );
        appendCappedBezierTube(soil, {
          curve: stalkCurve,
          radiusStart: 0.0046,
          radiusEnd: 0.0020,
          segments: lod === 0 ? 8 : 5,
          sides: 5,
          colorStart: arugulaBase,
          colorEnd: arugulaTip,
          capStart: true,
          capEnd: true,
          windStart: 0.06,
          windEnd: 0.65,
        });

        const flCount = lod === 2 ? 2 : 4;
        for (let fl = 0; fl < flCount; fl++) {
          const ft = 0.70 + (fl / Math.max(1, flCount - 1)) * 0.28;
          const pt = sampleBezierPoint(stalkCurve, ft).position;
          const fa = sa + fl * 1.7;
          appendSculptedStarFlower(petals, foliage, {
            center: [pt[0] + Math.cos(fa) * 0.020, pt[1] + 0.014, pt[2] + Math.sin(fa) * 0.020],
            normal: normalizeVector([Math.cos(fa) * 0.45, 0.88, Math.sin(fa) * 0.45]),
            radius: 0.027,
            petalCount: 4,
            petalColorBase: srgbHexToLinear('#6d4c32'),
            petalColorTip: flowerCream,
            centerColor: srgbHexToLinear('#e8d248'),
            sepalColor: arugulaBase,
            wind: 0.62,
          });
        }
      }
    }
  }

  // --- C. Watercress Mound (broad creeping grounded stolon mat, eliminating narrow bouquet V-cone) ---
  if (!isSpinachOnly) {
    const wx = width * 0.24;
    const wz = isArugulaCress ? 0.04 : 0.12;
    const wScale = isArugulaCress ? 1.05 : 0.94;
    const stemCount = lod === 0 ? 13 : lod === 1 ? 8 : 5;

    for (let s = 0; s < stemCount; s++) {
      const ang = s * GOLDEN_ANGLE + 0.8;
      // Distribute stem origins across a grounded creeping mat instead of a single pinpoint!
      const baseR = (0.045 + Math.sqrt((s + 0.3) / stemCount) * 0.13) * wScale;
      const startX = wx + Math.cos(ang) * baseR;
      const startZ = wz + Math.sin(ang) * baseR;
      const reach = (0.12 + rand() * 0.10) * wScale;
      const stemH = (0.14 + rand() * 0.12) * wScale;
      const stemCurve = makeBezier(
        [startX, 0.008, startZ],
        [startX + Math.cos(ang) * reach * 0.44, stemH * 0.36, startZ + Math.sin(ang) * reach * 0.44],
        [startX + Math.cos(ang) * reach * 0.82, stemH * 0.86, startZ + Math.sin(ang) * reach * 0.82],
        [startX + Math.cos(ang) * reach, stemH, startZ + Math.sin(ang) * reach],
      );

      appendCappedBezierTube(s % 2 === 0 ? surface : soil, {
        curve: stemCurve,
        radiusStart: 0.0052,
        radiusEnd: 0.0028,
        segments: lod === 0 ? 7 : 4,
        sides: 5,
        colorStart: cressDark,
        colorEnd: cressStem,
        capStart: true,
        capEnd: true,
        windStart: 0.04,
        windEnd: 0.42,
      });

      const nodePairs = lod === 0 ? 4 : lod === 1 ? 3 : 2;
      for (let np = 1; np <= nodePairs; np++) {
        const nt = 0.14 + (np / (nodePairs + 0.3)) * 0.80;
        const pt = sampleBezierPoint(stemCurve, nt).position;
        for (const side of [-1, 1] as const) {
          const la = ang + side * 1.15;
          appendRoundedGardenLeaf(foliage, {
            origin: pt,
            direction: normalizeVector([Math.cos(la), 0.22, Math.sin(la)]),
            length: 0.058 * wScale,
            width: 0.056 * wScale,
            rows: lod === 0 ? 4 : 3,
            cols: 2,
            apexRoundness: 0.96,
            baseWidthRatio: 0.42,
            arch: 0.08,
            droop: 0.14,
            cup: 0.12,
            ruffleAmp: 0.03,
            colorBase: cressDark,
            colorTip: cressBright,
            windBase: 0.16,
            windTip: 0.48,
            seed: s * 31 + np * 7 + side,
          });
        }
      }

      const tipPt = sampleBezierPoint(stemCurve, 0.98).position;
      appendRoundedGardenLeaf(foliage, {
        origin: tipPt,
        direction: normalizeVector([Math.cos(ang), 0.32, Math.sin(ang)]),
        length: 0.066 * wScale,
        width: 0.064 * wScale,
        rows: 3,
        cols: 2,
        apexRoundness: 0.96,
        baseWidthRatio: 0.44,
        cup: 0.14,
        colorBase: cressDark,
        colorTip: cressBright,
        windBase: 0.35,
        windTip: 0.56,
        seed: s * 17,
      });

      if (accentFactor > 0.35 && s < 4) {
        appendSculptedStarFlower(petals, foliage, {
          center: [tipPt[0], tipPt[1] + 0.022, tipPt[2]],
          normal: [0, 1, 0],
          radius: 0.018,
          petalCount: 4,
          petalColorBase: srgbHexToLinear('#f4f6ee'),
          petalColorTip: srgbHexToLinear('#ffffff'),
          centerColor: srgbHexToLinear('#e8d842'),
          sepalColor: cressDark,
          wind: 0.45,
        });
      }
    }
  }
}

/** Flat V-folded distichous blue-green strap leaf for giant garden leeks. */
function appendVFoldedLeekStrap(
  mesh: MeshBuffers,
  origin: Vector3Tuple,
  fanRight: Vector3Tuple,
  sideSign: -1 | 1,
  length: number,
  width: number,
  archSpread: number,
  colorBase: Vector3Tuple,
  colorMid: Vector3Tuple,
  colorTip: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const rows = lod === 0 ? 10 : lod === 1 ? 6 : 4;
  const cols = 4;
  const fanNormal = normalizeVector(crossProduct([0, 1, 0], fanRight));

  const startVert = mesh.positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const outDist = sideSign * (Math.pow(v, 1.55) * length * archSpread);
    const rise = length * (v * 0.94 - Math.pow(v, 2.3) * 0.36 * archSpread);
    const center: Vector3Tuple = [
      origin[0] + fanRight[0] * outDist,
      origin[1] + rise,
      origin[2] + fanRight[2] * outDist,
    ];

    const halfW = width * 0.5 * (v < 0.15 ? lerp(0.68, 1.0, v / 0.15) : Math.pow(1 - Math.max(0, (v - 0.15) / 0.85), 0.70));
    const keelDepth = halfW * 0.48 * (1 - v * 0.55);

    const vNext = Math.min(1, v + 0.02);
    const outNext = sideSign * (Math.pow(vNext, 1.55) * length * archSpread);
    const riseNext = length * (vNext * 0.94 - Math.pow(vNext, 2.3) * 0.36 * archSpread);
    const tangent = normalizeVector([fanRight[0] * (outNext - outDist), riseNext - rise, fanRight[2] * (outNext - outDist)]);
    const foldAxis = normalizeVector(crossProduct(tangent, fanNormal));

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const uNorm = u * 2 - 1;
      const absU = Math.abs(uNorm);
      const pos = addVectors(
        addVectors(center, scaleVector(fanNormal, uNorm * halfW)),
        scaleVector(foldAxis, (absU - 0.5) * keelDepth * sideSign),
      );
      const normal = normalizeVector(
        addVectors(scaleVector(foldAxis, sideSign * 0.82), scaleVector(fanNormal, uNorm * 0.45)),
      );
      const col = v < 0.16 ? mixVectors(colorBase, colorMid, v / 0.16) : mixVectors(colorMid, colorTip, (v - 0.16) / 0.84);
      appendMeshVertex(mesh, pos, normal, u, v, col, lerp(0.08, 0.72, v * v));
    }
  }
  appendQuadGridIndices(mesh, startVert, rows, cols);
}

/** Spherical lilac chive / allium flower umbel pompon made of radial floret clusters. */
function appendAlliumFlowerGlobe(
  petals: MeshBuffers,
  center: Vector3Tuple,
  radius: number,
  baseColor: Vector3Tuple,
  tipColor: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const florets = lod === 0 ? 34 : lod === 1 ? 20 : 12;
  for (let i = 0; i < florets; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / florets);
    const theta = i * GOLDEN_ANGLE;
    const dir: Vector3Tuple = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
    const start = addVectors(center, scaleVector(dir, radius * 0.26));
    const end = addVectors(center, scaleVector(dir, radius * (0.86 + (i % 3) * 0.08)));
    appendClosedPole(petals, {
      start,
      end,
      radiusStart: radius * 0.11,
      radiusEnd: radius * 0.20,
      sides: lod === 2 ? 4 : 5,
      segments: 1,
      colorStart: baseColor,
      colorEnd: tipColor,
      capStart: false,
      capEnd: true,
      windStart: 0.42,
      windEnd: 0.78,
    });
  }
}

/** 5. Leek & Scallion — allium-greens-duo | giant-garden-leek | bunching-scallions. */
function buildLeekScallion(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isLeekOnly = subType === 'giant-garden-leek';
  const isScallionOnly = subType === 'bunching-scallions';

  const pearlWhite = primaryColor;
  const paleCeladon = mixVectors(pearlWhite, secondaryColor, 0.36);
  const leekBlueGreen = mixVectors(secondaryColor, srgbHexToLinear('#27644e'), 0.52);
  const leekTipGlaucous = mixVectors(leekBlueGreen, srgbHexToLinear('#4c8a6c'), 0.38);
  // Keep hollow scallion tubes deep crisp emerald right from the sheath neck!
  const scallionBaseGreen = mixVectors(secondaryColor, srgbHexToLinear('#267624'), 0.55);
  const scallionTip = mixVectors(scallionBaseGreen, srgbHexToLinear('#489c36'), 0.36);
  const rootCream = srgbHexToLinear('#d9ceb2');
  const chiveDeep = mixVectors(accentColor, srgbHexToLinear('#6d3288'), 0.42);
  const chiveLight = mixVectors(accentColor, srgbHexToLinear('#e8c4f6'), 0.38);

  // --- PART A: Giant Garden Leeks ---
  if (!isScallionOnly) {
    const leekSpecs: readonly [x: number, z: number, scale: number, yaw: number, tilt: number][] = isLeekOnly
      ? [
          [-width * 0.18, 0.04, 1.05, 0.22, -0.06],
          [0.02, -0.06, 1.14, -0.35, 0.04],
          [width * 0.20, 0.06, 0.94, 0.65, 0.08],
        ]
      : [
          [-width * 0.24, 0.04, 1.06, 0.18, -0.05],
          [-width * 0.10, -0.09, 0.90, -0.52, 0.06],
        ];

    for (let l = 0; l < leekSpecs.length; l++) {
      const [lx, lz, lScale, yaw, tilt] = leekSpecs[l]!;
      const shankH = height * 0.42 * lScale;
      const shankR = 0.045 * lScale * (0.85 + formFactor * 0.25);

      const rootTufts = lod === 0 ? 12 : lod === 1 ? 8 : 5;
      for (let rt = 0; rt < rootTufts; rt++) {
        const ra = (rt / rootTufts) * TAU + l;
        const rStart: Vector3Tuple = [lx + Math.cos(ra) * shankR * 0.65, 0.028, lz + Math.sin(ra) * shankR * 0.65];
        const rEnd: Vector3Tuple = [lx + Math.cos(ra) * shankR * 1.45, 0.0, lz + Math.sin(ra) * shankR * 1.45];
        appendClosedPole(soil, {
          start: rStart,
          end: rEnd,
          radiusStart: 0.0028,
          radiusEnd: 0.0012,
          sides: 4,
          segments: 1,
          colorStart: rootCream,
          colorEnd: srgbHexToLinear('#b8aa8c'),
        });
      }

      const topX = lx + Math.sin(yaw) * tilt * shankH;
      const topZ = lz + Math.cos(yaw) * tilt * shankH;
      const shankCurve = makeBezier(
        [lx, 0.015, lz],
        [lerp(lx, topX, 0.35), shankH * 0.36, lerp(lz, topZ, 0.35)],
        [lerp(lx, topX, 0.72), shankH * 0.72, lerp(lz, topZ, 0.72)],
        [topX, shankH, topZ],
      );
      appendCappedBezierTube(surface, {
        curve: shankCurve,
        radiusStart: shankR * 1.12,
        radiusEnd: shankR * 0.92,
        segments: lod === 0 ? 10 : 6,
        sides: lod === 0 ? 12 : 8,
        colorStart: pearlWhite,
        colorEnd: paleCeladon,
        capStart: true,
        capEnd: true,
        radiusProfile: (u) => (u < 0.16 ? lerp(1.14, 1.0, u / 0.16) : 1.0),
      });

      const fanRight: Vector3Tuple = [Math.cos(yaw), 0, Math.sin(yaw)];
      const pairs = lod === 0 ? 5 : lod === 1 ? 4 : 3;
      for (let p = 0; p < pairs; p++) {
        const tier = p / Math.max(1, pairs - 1);
        const attachT = lerp(0.58, 0.98, tier);
        const origin = sampleBezierPoint(shankCurve, attachT).position;
        const strapLen = height * lerp(0.58, 0.45, tier) * lScale * (0.88 + formFactor * 0.22);
        const strapW = shankR * lerp(1.92, 1.32, tier);
        const spread = lerp(0.86, 0.28, tier);
        for (const side of [-1, 1] as const) {
          appendVFoldedLeekStrap(
            foliage,
            [origin[0] + fanRight[0] * side * shankR * 0.24, origin[1], origin[2] + fanRight[2] * side * shankR * 0.24],
            fanRight,
            side,
            strapLen,
            strapW,
            spread,
            paleCeladon,
            leekBlueGreen,
            leekTipGlaucous,
            lod,
          );
        }
      }
    }
  }

  // --- PART B: Bunching Scallions & Flowering Chives ---
  if (!isLeekOnly) {
    const scX = isScallionOnly ? 0 : width * 0.24;
    const scZ = isScallionOnly ? 0 : 0.05;
    const clumpSpread = isScallionOnly ? width * 0.26 : width * 0.17;
    const stalkCount = Math.max(
      10,
      Math.round((isScallionOnly ? Math.max(22, detailCount * 2.0) : Math.max(15, detailCount * 1.3)) * (lod === 0 ? 1 : lod === 1 ? 0.72 : 0.5)),
    );
    const tubeSides = lod === 0 ? 8 : 6;

    for (let i = 0; i < stalkCount; i++) {
      const a = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.25;
      const r = Math.sqrt((i + 0.5) / stalkCount) * clumpSpread;
      const bx = scX + Math.cos(a) * r;
      const bz = scZ + Math.sin(a) * r;
      const bulbH = 0.115 + rand() * 0.04;
      const bulbR = 0.012 + rand() * 0.005;

      appendClosedPole(soil, {
        start: [bx, 0, bz],
        end: [bx, 0.022, bz],
        radiusStart: bulbR * 0.75,
        radiusEnd: bulbR * 0.5,
        sides: 5,
        segments: 1,
        colorStart: rootCream,
        colorEnd: pearlWhite,
      });

      const sheathTop: Vector3Tuple = [bx + Math.cos(a) * 0.018, bulbH, bz + Math.sin(a) * 0.018];
      appendSeamlessLatheSolid(surface, {
        center: [bx + Math.cos(a) * 0.008, 0.012 + bulbH * 0.5, bz + Math.sin(a) * 0.008],
        axis: normalizeVector([Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12]),
        height: bulbH,
        rings: lod === 2 ? 4 : 6,
        sides: tubeSides,
        radiusFn: (t) => bulbR * (0.72 + Math.exp(-Math.pow((t - 0.26) / 0.22, 2)) * 0.52),
        colorFn: (t) =>
          t < 0.72 ? mixVectors(pearlWhite, paleCeladon, t / 0.72) : mixVectors(paleCeladon, scallionBaseGreen, (t - 0.72) / 0.28),
      });

      const leavesPerBulb = lod === 2 ? 1 : 2;
      for (let lf = 0; lf < leavesPerBulb; lf++) {
        const la = a + (lf === 0 ? 0.12 : -0.45) + (rand() - 0.5) * 0.3;
        const leafH = height * (0.58 + rand() * 0.32) * (lf === 0 ? 1.0 : 0.82);
        const lean = (0.06 + (r / Math.max(0.05, clumpSpread)) * 0.18 + irregularity * 0.08) * (lf === 0 ? 1 : 1.35);
        const tubeCurve = makeBezier(
          [sheathTop[0], sheathTop[1] * 0.92, sheathTop[2]],
          [bx + Math.cos(la) * lean * 0.35, bulbH + leafH * 0.38, bz + Math.sin(la) * lean * 0.35],
          [bx + Math.cos(la) * lean * 0.85, bulbH + leafH * 0.74, bz + Math.sin(la) * lean * 0.85],
          [bx + Math.cos(la) * lean * 1.32, bulbH + leafH * (0.94 - lean * 0.25), bz + Math.sin(la) * lean * 1.32],
        );
        appendCappedBezierTube(foliage, {
          curve: tubeCurve,
          radiusStart: bulbR * 0.65,
          radiusEnd: 0.0020,
          segments: lod === 0 ? 10 : 6,
          sides: tubeSides,
          colorStart: scallionBaseGreen,
          colorEnd: scallionTip,
          capStart: false,
          capEnd: true,
          windStart: 0.06,
          windEnd: 0.72,
        });
      }
    }

    if (accentFactor > 0.30) {
      const bloomCount = Math.max(
        2,
        Math.round((isScallionOnly ? 6 : 4) * accentFactor * (lod === 2 ? 0.5 : 1)),
      );
      for (let bl = 0; bl < bloomCount; bl++) {
        const ba = bl * GOLDEN_ANGLE + 0.35;
        const br = clumpSpread * (0.25 + (bl / Math.max(1, bloomCount)) * 0.45);
        const scapeH = height * (0.78 + (bl % 3) * 0.08);
        const basePt: Vector3Tuple = [scX + Math.cos(ba) * br, 0.04, scZ + Math.sin(ba) * br];
        const topPt: Vector3Tuple = [scX + Math.cos(ba) * (br + 0.08), scapeH, scZ + Math.sin(ba) * (br + 0.08)];
        appendCappedBezierTube(foliage, {
          curve: makeBezier(
            basePt,
            [lerp(basePt[0], topPt[0], 0.35), scapeH * 0.40, lerp(basePt[2], topPt[2], 0.35)],
            [lerp(basePt[0], topPt[0], 0.72), scapeH * 0.76, lerp(basePt[2], topPt[2], 0.72)],
            topPt,
          ),
          radiusStart: 0.006,
          radiusEnd: 0.0038,
          segments: lod === 0 ? 8 : 5,
          sides: 6,
          colorStart: scallionBaseGreen,
          colorEnd: scallionTip,
          capStart: true,
          capEnd: true,
          windStart: 0.04,
          windEnd: 0.65,
        });
        appendAlliumFlowerGlobe(
          petals,
          topPt,
          0.045 * (0.85 + rand() * 0.25),
          chiveDeep,
          chiveLight,
          lod,
        );
      }
    }
  }
}

/** Architectural Cynara globe artichoke head built from 4-5 spiraling imbricated fleshy bract tiers. */
function appendArtichokeGlobeHead(
  surface: MeshBuffers,
  petals: MeshBuffers,
  base: Vector3Tuple,
  axis: Vector3Tuple,
  radius: number,
  greenBase: Vector3Tuple,
  sageMid: Vector3Tuple,
  purpleTip: Vector3Tuple,
  violetCrest: Vector3Tuple,
  blooming: boolean,
  lod: 0 | 1 | 2,
): void {
  const up = normalizeVector(axis);
  const ref: Vector3Tuple = Math.abs(up[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(ref, up));
  const fwd = normalizeVector(crossProduct(up, right));

  const coreH = radius * 1.48;
  appendSeamlessLatheSolid(surface, {
    center: addVectors(base, scaleVector(up, coreH * 0.5)),
    axis: up,
    height: coreH,
    rings: lod === 2 ? 5 : 8,
    sides: lod === 2 ? 7 : 10,
    radiusFn: (t) => radius * Math.pow(Math.sin(t * Math.PI), 0.55) * (0.86 - t * 0.18),
    colorFn: (t) => mixVectors(greenBase, sageMid, t),
  });

  const tierCount = lod === 0 ? 5 : lod === 1 ? 4 : 3;
  for (let tier = 0; tier < tierCount; tier++) {
    const tFrac = tier / Math.max(1, tierCount - 1);
    const bractsInTier = lod === 0 ? Math.round(lerp(9, 6, tFrac)) : lod === 1 ? Math.round(lerp(7, 5, tFrac)) : 5;
    const tierY = radius * lerp(0.18, 1.05, tFrac);
    const tierR = radius * Math.sin(lerp(0.55, 2.35, tFrac)) * 0.78;
    const bractLen = radius * lerp(0.86, 0.62, tFrac);
    const bractW = radius * lerp(0.54, 0.38, tFrac);
    const outAngle = lerp(0.56, blooming ? 0.36 : 0.08, tFrac);

    for (let b = 0; b < bractsInTier; b++) {
      const a = (b / bractsInTier) * TAU + tier * 0.68;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(fwd, Math.sin(a)));
      const bOrigin = addVectors(addVectors(base, scaleVector(up, tierY)), scaleVector(radial, tierR));
      const bDir = normalizeVector(addVectors(scaleVector(up, Math.cos(outAngle)), scaleVector(radial, Math.sin(outAngle))));

      appendRoundedGardenLeaf(surface, {
        origin: bOrigin,
        direction: bDir,
        length: bractLen,
        width: bractW,
        rows: lod === 0 ? 4 : 3,
        cols: 2,
        apexRoundness: 0.32,
        baseWidthRatio: 0.62,
        arch: 0.14,
        droop: blooming && tier >= tierCount - 2 ? -0.10 : 0.08,
        cup: 0.26,
        tipCurl: blooming ? -0.18 : 0.24,
        ruffleAmp: 0.02,
        colorBase: mixVectors(greenBase, sageMid, tFrac * 0.6),
        colorTip: mixVectors(sageMid, purpleTip, 0.35 + tFrac * 0.55),
        marginColor: purpleTip,
        windBase: 0.18,
        windTip: 0.26,
        seed: tier * 17 + b * 5,
      });
    }
  }

  if (blooming) {
    const crownCenter = addVectors(base, scaleVector(up, radius * 1.38));
    const floretCount = lod === 0 ? 36 : lod === 1 ? 22 : 12;
    const violetTip = mixVectors(violetCrest, srgbHexToLinear('#d68cf6'), 0.40);
    for (let f = 0; f < floretCount; f++) {
      const ring = Math.sqrt((f + 0.5) / floretCount);
      const a = f * GOLDEN_ANGLE;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(fwd, Math.sin(a)));
      const fDir = normalizeVector(addVectors(scaleVector(up, 0.88 - ring * 0.32), scaleVector(radial, ring * 0.68)));
      const fLen = radius * (0.68 - ring * 0.22);
      const start = addVectors(crownCenter, scaleVector(radial, ring * radius * 0.32));
      appendClosedPole(petals, {
        start,
        end: addVectors(start, scaleVector(fDir, fLen)),
        radiusStart: radius * 0.036,
        radiusEnd: radius * 0.018,
        sides: 4,
        segments: 1,
        colorStart: violetCrest,
        colorEnd: violetTip,
        capStart: false,
        capEnd: true,
        windStart: 0.25,
        windEnd: 0.62,
      });
    }
  }
}

/** Deeply pinnatifid arching silvery-sage Cynara artichoke leaf. */
function appendSilverArtichokeLeaf(
  foliage: MeshBuffers,
  soil: MeshBuffers,
  origin: Vector3Tuple,
  angle: number,
  length: number,
  elev: number,
  silverBase: Vector3Tuple,
  silverTip: Vector3Tuple,
  midribSilver: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const right: Vector3Tuple = [-dz, 0, dx];
  const curve = makeBezier(
    origin,
    [origin[0] + dx * length * 0.35, origin[1] + length * (elev * 0.65), origin[2] + dz * length * 0.35],
    [origin[0] + dx * length * 0.72, origin[1] + length * (elev * 0.82), origin[2] + dz * length * 0.72],
    [origin[0] + dx * length, Math.max(0.05, origin[1] + length * (elev * 0.32)), origin[2] + dz * length],
  );

  appendCappedBezierTube(soil, {
    curve,
    radiusStart: 0.014,
    radiusEnd: 0.004,
    segments: lod === 0 ? 10 : 6,
    sides: 6,
    colorStart: midribSilver,
    colorEnd: silverBase,
    capStart: true,
    capEnd: true,
    windStart: 0.04,
    windEnd: 0.45,
  });

  const pairs = lod === 0 ? 6 : lod === 1 ? 4 : 3;
  for (let p = 0; p < pairs; p++) {
    const t = 0.16 + (p / Math.max(1, pairs)) * 0.76;
    const sample = sampleBezierPoint(curve, t);
    const pt = sample.position;
    const tangent = normalizeVector(sample.tangent);
    const lobeLen = length * (0.28 * Math.sin(t * Math.PI * 0.88 + 0.25));
    for (const side of [-1, 1] as const) {
      const lDir = normalizeVector(addVectors(scaleVector(tangent, 0.56), scaleVector(right, side * 0.82)));
      appendRoundedGardenLeaf(foliage, {
        origin: pt,
        direction: lDir,
        length: lobeLen,
        width: lobeLen * 0.50,
        rows: lod === 0 ? 4 : 3,
        cols: 2,
        apexRoundness: 0.44,
        baseWidthRatio: 0.45,
        arch: 0.10,
        droop: 0.16,
        ruffleAmp: 0.06,
        colorBase: silverBase,
        colorTip: silverTip,
        midribColor: midribSilver,
        windBase: 0.12,
        windTip: 0.48,
        seed: p * 13 + side,
      });
    }
  }
}

/** Crisp spring asparagus spear with vibrant emerald stalk and bold overlapping purple-tipped apical bract cone! */
function appendAsparagusSpear(
  surface: MeshBuffers,
  base: Vector3Tuple,
  spearH: number,
  radius: number,
  leanX: number,
  leanZ: number,
  baseCream: Vector3Tuple,
  spearGreen: Vector3Tuple,
  tipPurple: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const stemDark = mixVectors(spearGreen, srgbHexToLinear('#28621c'), 0.32);
  // Short creamy-pale butt at ground level (only bottom 10% of stalk, keeping the shaft lush spring green!)
  const buttH = Math.min(0.055, spearH * 0.12);
  const buttTop: Vector3Tuple = [base[0] + leanX * 0.06, buttH, base[2] + leanZ * 0.06];
  appendClosedPole(surface, {
    start: base,
    end: buttTop,
    radiusStart: radius * 1.08,
    radiusEnd: radius * 1.02,
    sides: lod === 0 ? 10 : 7,
    segments: 2,
    colorStart: baseCream,
    colorEnd: stemDark,
    capStart: true,
    capEnd: false,
  });

  // Main emerald-green cylindrical spear shaft holding plump girth up to the scaly bud tip
  const shaftCurve = makeBezier(
    buttTop,
    [base[0] + leanX * 0.34, lerp(buttH, spearH, 0.36), base[2] + leanZ * 0.34],
    [base[0] + leanX * 0.74, lerp(buttH, spearH, 0.74), base[2] + leanZ * 0.74],
    [base[0] + leanX, spearH, base[2] + leanZ],
  );

  appendCappedBezierTube(surface, {
    curve: shaftCurve,
    radiusStart: radius * 1.02,
    radiusEnd: radius * 0.92,
    segments: lod === 0 ? 12 : lod === 1 ? 8 : 5,
    sides: lod === 0 ? 10 : 7,
    colorStart: stemDark,
    colorEnd: spearGreen,
    capStart: false,
    capEnd: true,
    radiusProfile: (u) => (u > 0.76 ? lerp(0.92, 0.24, (u - 0.76) / 0.24) : lerp(1.02, 0.92, u / 0.76)),
    windStart: 0.02,
    windEnd: 0.22,
  });

  // Bold alternating chevron bract scales clasping the emerald shaft
  const stemScales = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  for (let sc = 0; sc < stemScales; sc++) {
    const t = 0.14 + (sc / Math.max(1, stemScales)) * 0.56;
    const pt = sampleBezierPoint(shaftCurve, t).position;
    const a = sc * GOLDEN_ANGLE;
    const sOrigin: Vector3Tuple = [pt[0] + Math.cos(a) * radius * 0.88, pt[1], pt[2] + Math.sin(a) * radius * 0.88];
    appendHighResBotanicalLeaf(surface, {
      origin: sOrigin,
      direction: normalizeVector([Math.cos(a) * 0.34, 0.94, Math.sin(a) * 0.34]),
      length: radius * 2.8,
      width: radius * 1.65,
      shape: 'lanceolate',
      rows: 3,
      cols: 2,
      arch: 0.08,
      droop: 0.06,
      colorBase: mixVectors(spearGreen, tipPurple, 0.32),
      colorTip: tipPurple,
      windBase: 0.08,
      windTip: 0.16,
    });
  }

  // Unmistakable plump overlapping purple-burgundy apical spear-tip bud cone!
  const tipScales = lod === 0 ? 14 : lod === 1 ? 8 : 5;
  for (let ts = 0; ts < tipScales; ts++) {
    const u = ts / Math.max(1, tipScales - 1);
    const pt = sampleBezierPoint(shaftCurve, lerp(0.70, 0.96, u)).position;
    const a = ts * GOLDEN_ANGLE + 0.5;
    const rAt = radius * lerp(0.92, 0.24, u);
    const sOrigin: Vector3Tuple = [pt[0] + Math.cos(a) * rAt, pt[1], pt[2] + Math.sin(a) * rAt];
    appendHighResBotanicalLeaf(surface, {
      origin: sOrigin,
      direction: normalizeVector([Math.cos(a) * 0.20, 0.98, Math.sin(a) * 0.20]),
      length: radius * lerp(3.2, 1.8, u),
      width: radius * lerp(1.65, 1.05, u),
      shape: 'lanceolate',
      rows: 2,
      cols: 2,
      arch: 0.05,
      droop: -0.06,
      colorBase: mixVectors(spearGreen, tipPurple, 0.52 + u * 0.36),
      colorTip: tipPurple,
      windBase: 0.18,
      windTip: 0.26,
    });
  }
}

/** 6. Artichoke & Asparagus — gourmet-shoots-duo | globe-artichoke | spring-asparagus. */
function buildArtichokeAsparagus(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isArtichokeOnly = subType === 'globe-artichoke';
  const isAsparagusOnly = subType === 'spring-asparagus';

  const silverBase = mixVectors(secondaryColor, srgbHexToLinear('#547056'), 0.42);
  const silverTip = mixVectors(secondaryColor, srgbHexToLinear('#98b098'), 0.45);
  const midribSilver = srgbHexToLinear('#bcc8b6');
  const bractGreen = mixVectors(primaryColor, srgbHexToLinear('#5c7e4e'), 0.45);
  const bractSage = mixVectors(primaryColor, srgbHexToLinear('#7c986c'), 0.40);
  const bractPurple = mixVectors(accentColor, srgbHexToLinear('#5c2c5c'), 0.42);
  const violetCrest = mixVectors(accentColor, srgbHexToLinear('#8e3ec4'), 0.48);

  const aspCream = srgbHexToLinear('#d6dcc0');
  const aspGreen = isAsparagusOnly ? primaryColor : srgbHexToLinear('#3e8428');
  const aspPurple = isAsparagusOnly ? accentColor : srgbHexToLinear('#5e2254');
  const fernGreen = srgbHexToLinear('#367e2c');
  const fernBright = srgbHexToLinear('#62a846');

  // --- PART A: Globe Artichoke ---
  if (!isAsparagusOnly) {
    const ax = isArtichokeOnly ? 0 : -width * 0.24;
    const az = isArtichokeOnly ? 0 : 0.02;
    const aScale = isArtichokeOnly ? 1.08 : 0.96;

    const leafCount = lod === 0 ? (isArtichokeOnly ? 12 : 9) : lod === 1 ? 7 : 5;
    for (let l = 0; l < leafCount; l++) {
      const ang = (l / leafCount) * TAU + (rand() - 0.5) * 0.22;
      const tier = l % 2;
      appendSilverArtichokeLeaf(
        foliage,
        soil,
        [ax, 0.03, az],
        ang,
        width * (isArtichokeOnly ? 0.46 : 0.36) * (tier === 0 ? 1.0 : 0.84) * aScale,
        tier === 0 ? 0.56 : 0.88,
        silverBase,
        silverTip,
        midribSilver,
        lod,
      );
    }

    const headCount = isArtichokeOnly ? (lod === 2 ? 3 : 4) : lod === 2 ? 2 : 3;
    for (let h = 0; h < headCount; h++) {
      const isMain = h === 0;
      const hAng = h * 2.25 + 0.5;
      const reach = isMain ? 0.04 : (0.17 + rand() * 0.07) * aScale;
      const stalkH = height * (isMain ? 0.78 : 0.56 + (h % 2) * 0.12) * aScale;
      const headRad = (isMain ? 0.118 : 0.086) * aScale * (0.86 + formFactor * 0.24);

      const stalkCurve = makeBezier(
        [ax, 0.0, az],
        [ax + Math.cos(hAng) * reach * 0.35, stalkH * 0.38, az + Math.sin(hAng) * reach * 0.35],
        [ax + Math.cos(hAng) * reach * 0.78, stalkH * 0.74, az + Math.sin(hAng) * reach * 0.78],
        [ax + Math.cos(hAng) * reach, stalkH, az + Math.sin(hAng) * reach],
      );

      appendCappedBezierTube(soil, {
        curve: stalkCurve,
        radiusStart: (isMain ? 0.028 : 0.020) * aScale,
        radiusEnd: (isMain ? 0.021 : 0.015) * aScale,
        segments: lod === 0 ? 10 : 6,
        sides: lod === 2 ? 6 : 8,
        colorStart: silverBase,
        colorEnd: midribSilver,
        capStart: true,
        capEnd: true,
        windStart: 0,
        windEnd: 0.24,
      });

      const headBase = stalkCurve.p3;
      const headAxis = normalizeVector([Math.cos(hAng) * (isMain ? 0.08 : 0.22), 1.0, Math.sin(hAng) * (isMain ? 0.08 : 0.22)]);
      appendArtichokeGlobeHead(
        surface,
        petals,
        headBase,
        headAxis,
        headRad,
        bractGreen,
        bractSage,
        bractPurple,
        violetCrest,
        isMain && accentFactor > 0.35,
        lod,
      );
    }
  }

  // --- PART B: Spring Asparagus Spears + Airy Feathery Asparagus Fern Clouds ---
  if (!isArtichokeOnly) {
    const sx = isAsparagusOnly ? 0 : width * 0.30;
    const sz = isAsparagusOnly ? 0 : 0.06;
    const clumpR = isAsparagusOnly ? width * 0.24 : width * 0.16;
    const spearCount = Math.max(
      6,
      Math.round((isAsparagusOnly ? Math.max(15, detailCount * 1.6) : Math.max(10, detailCount)) * (lod === 0 ? 1 : lod === 1 ? 0.75 : 0.55)),
    );

    for (let sp = 0; sp < spearCount; sp++) {
      const a = sp * GOLDEN_ANGLE + 0.4;
      const r = Math.sqrt((sp + 0.3) / spearCount) * clumpR;
      const bx = sx + Math.cos(a) * r;
      const bz = sz + Math.sin(a) * r;
      const spearH = height * (0.30 + (((sp * 37) % 100) / 100) * 0.34) * (0.85 + formFactor * 0.25);
      // Thicker, crisp gourmet spears so scaled tips read unmistakably!
      const spearRad = 0.0145 + rand() * 0.0055;
      const isPurpleVariety = isAsparagusOnly && sp % 4 === 0;

      appendAsparagusSpear(
        surface,
        [bx, 0, bz],
        spearH,
        spearRad,
        Math.cos(a) * (0.03 + irregularity * 0.04),
        Math.sin(a) * (0.03 + irregularity * 0.04),
        aspCream,
        isPurpleVariety ? mixVectors(aspGreen, aspPurple, 0.65) : aspGreen,
        aspPurple,
        lod,
      );
    }

    // Airy feathery asparagus fern stalks with fine needle cladode tufts (instead of wide flat bamboo blades!)
    const fernCount = isAsparagusOnly ? (lod === 2 ? 2 : 4) : lod === 2 ? 1 : 2;
    for (let f = 0; f < fernCount; f++) {
      const fa = (f / Math.max(1, fernCount)) * TAU - 0.5;
      const fx = sx + Math.cos(fa) * clumpR * 0.62;
      const fz = sz + Math.sin(fa) * clumpR * 0.62;
      const fernH = height * (0.76 + (f % 2) * 0.14);
      const reach = width * (isAsparagusOnly ? 0.26 : 0.19);
      const fernCurve = makeBezier(
        [fx, 0, fz],
        [fx + Math.cos(fa) * reach * 0.25, fernH * 0.45, fz + Math.sin(fa) * reach * 0.25],
        [fx + Math.cos(fa) * reach * 0.72, fernH * 0.88, fz + Math.sin(fa) * reach * 0.72],
        [fx + Math.cos(fa) * reach, fernH * 0.84, fz + Math.sin(fa) * reach],
      );

      appendCappedBezierTube(soil, {
        curve: fernCurve,
        radiusStart: 0.0072,
        radiusEnd: 0.0020,
        segments: lod === 0 ? 10 : 6,
        sides: 5,
        colorStart: aspGreen,
        colorEnd: fernBright,
        capStart: true,
        capEnd: true,
        windStart: 0,
        windEnd: 0.55,
      });

      const whorls = lod === 0 ? 7 : lod === 1 ? 5 : 3;
      for (let w = 0; w < whorls; w++) {
        const wt = 0.34 + (w / Math.max(1, whorls - 1)) * 0.62;
        const wPt = sampleBezierPoint(fernCurve, wt).position;
        const branchLen = (1 - (wt - 0.34) * 0.62) * 0.16;
        const spokes = lod === 0 ? 4 : 3;
        for (let sp = 0; sp < spokes; sp++) {
          const sa = fa + (sp / spokes) * TAU + w * 0.9;
          const bDir = normalizeVector([Math.cos(sa) * 0.88, 0.28 - wt * 0.18, Math.sin(sa) * 0.88]);
          const twigEnd = addVectors(wPt, scaleVector(bDir, branchLen));
          appendClosedPole(soil, {
            start: wPt,
            end: twigEnd,
            radiusStart: 0.0022,
            radiusEnd: 0.0009,
            sides: 4,
            segments: 1,
            colorStart: fernGreen,
            colorEnd: fernBright,
            windStart: 0.28,
            windEnd: 0.62,
          });
          // Fine feathery cladode needle tufts radiating along each lateral twig!
          const tufts = lod === 0 ? 5 : lod === 1 ? 3 : 2;
          for (let tf = 1; tf <= tufts; tf++) {
            const ft = tf / tufts;
            const tPos = mixVectors(wPt, twigEnd, ft);
            const needleLen = lerp(0.058, 0.032, ft);
            for (const side of [-1, 1] as const) {
              const nAng = sa + side * 0.72 + (tf % 2 === 0 ? 0.15 : -0.15);
              appendHighResBotanicalLeaf(foliage, {
                origin: tPos,
                direction: normalizeVector([Math.cos(nAng) * 0.88, 0.36, Math.sin(nAng) * 0.88]),
                length: needleLen,
                width: 0.009,
                shape: 'sword',
                rows: 2,
                cols: 2,
                arch: 0.08,
                droop: 0.16,
                colorBase: fernGreen,
                colorTip: fernBright,
                windBase: 0.32,
                windTip: 0.76,
              });
            }
          }
        }
      }
    }
  }
}

export function buildComplementaryVegetable(
  variant: ComplementaryVegetableVariant,
  ctx: VegBuildContext,
): void {
  switch (variant) {
    case 'cucumber-zucchini':
      buildCucumberZucchini(ctx);
      break;
    case 'okra-jilo':
      buildOkraJilo(ctx);
      break;
    case 'cassava-sweet-potato':
      buildCassavaSweetPotato(ctx);
      break;
    case 'leafy-salad-herbs':
      buildLeafySaladHerbs(ctx);
      break;
    case 'leek-scallion':
      buildLeekScallion(ctx);
      break;
    case 'artichoke-asparagus':
      buildArtichokeAsparagus(ctx);
      break;
  }
}
