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
import { alignMeshesToGround, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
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
import type { NaturePropRecipe, PropMeshSlot, VineSupportMode, VineVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

const LIN_STONE_WARM = srgbHexToLinear('#7c766c');
const LIN_STONE_DARK = srgbHexToLinear('#545049');
const LIN_WOOD_POST = srgbHexToLinear('#624730');
const LIN_WOOD_DARK = srgbHexToLinear('#443120');
const LIN_MOSS_GREEN = srgbHexToLinear('#4c7b30');
const LIN_PEARL_FLOWER = srgbHexToLinear('#f6f2e2');

interface VineRunnerAnchor {
  readonly curve: BezierPoints;
  readonly baseRadius: number;
  readonly tipRadius: number;
}

function buildSupportStructure(
  supportMesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  mode: VineSupportMode,
  variant: VineVariant,
  w: number,
  h: number,
  d: number,
  lod: 0 | 1 | 2,
  rand: () => number,
): VineRunnerAnchor[] {
  const anchors: VineRunnerAnchor[] = [];
  const halfW = w * 0.46;
  const wallThick = clamp(d * 0.28, 0.14, 0.34);

  if (mode === 'wall') {
    const wallW = Math.max(0.8, w * 0.92);
    const wallH = Math.max(0.95, h * 0.90);
    const rows = lod === 0 ? 5 : 4;
    const cols = lod === 0 ? 4 : 3;
    const blockH = wallH / rows;
    const blockW = wallW / cols;

    for (let r = 0; r < rows; r++) {
      const stagger = (r % 2) * blockW * 0.28;
      for (let c = 0; c < cols; c++) {
        // Taper top ruin row organically for silhouette interest
        if (r === rows - 1 && (c === 0 || (cols >= 4 && c === cols - 1))) continue;
        const bx = -wallW * 0.5 + (c + 0.5) * blockW + (c === 0 ? stagger * 0.2 : (rand() - 0.5) * 0.04);
        const y0 = r * blockH;
        const y1 = y0 + blockH * 0.94;
        const tone = lerp(0.86, 1.08, rand());
        const cBot = scaleVector(LIN_STONE_DARK, tone);
        const cTop = scaleVector(LIN_STONE_WARM, tone);
        appendClosedPole(supportMesh, {
          start: [clamp(bx, -wallW * 0.48, wallW * 0.48), y0, -wallThick * 0.25],
          end: [clamp(bx, -wallW * 0.48, wallW * 0.48), y1, -wallThick * 0.25],
          radiusStart: blockW * 0.44,
          radiusEnd: blockW * 0.42,
          sides: 4,
          segments: 1,
          colorStart: cBot,
          colorEnd: cTop,
          capStart: true,
          capEnd: true,
          chamferRatio: 0.10,
        });
      }
    }

    // Horizontal timber/iron trellis batten along upper face
    if (lod < 2) {
      appendClosedPole(supportMesh, {
        start: [-wallW * 0.46, wallH * 0.72, wallThick * 0.22],
        end: [wallW * 0.46, wallH * 0.72, wallThick * 0.22],
        radiusStart: 0.024,
        radiusEnd: 0.024,
        sides: 6,
        segments: 1,
        colorStart: LIN_WOOD_POST,
        colorEnd: LIN_WOOD_DARK,
        capStart: true,
        capEnd: true,
      });
    }

    const runnerCount = lod === 0 ? 5 : lod === 1 ? 4 : 3;
    for (let i = 0; i < runnerCount; i++) {
      const x0 = lerp(-wallW * 0.34, wallW * 0.34, i / Math.max(1, runnerCount - 1));
      const xEnd = clamp(x0 + (rand() - 0.5) * wallW * 0.55, -wallW * 0.46, wallW * 0.46);
      const yEnd = wallH * lerp(0.76, 1.03, rand());
      const frontZ = wallThick * 0.28 + 0.015;
      anchors.push({
        curve: {
          p0: [x0, 0.01, frontZ + 0.04],
          p1: [lerp(x0, xEnd, 0.32) + Math.sin(i * 2.1) * 0.14, yEnd * 0.34, frontZ + 0.05],
          p2: [lerp(x0, xEnd, 0.72) - Math.cos(i * 1.9) * 0.14, yEnd * 0.70, frontZ + 0.04],
          p3: [xEnd, yEnd, frontZ + (rand() - 0.3) * 0.06],
        },
        baseRadius: variant === 'wisteria-vine' || variant === 'amazon-liana' ? 0.032 : 0.018,
        tipRadius: 0.0045,
      });
    }
  } else if (mode === 'arch') {
    const span = Math.max(1.1, w * 0.88);
    const archH = Math.max(1.2, h * 0.94);
    const postR = 0.045;
    for (const s of [-1, 1] as const) {
      const px = s * span * 0.44;
      appendClosedPole(supportMesh, {
        start: [px, 0, 0],
        end: [px, archH * 0.78, 0],
        radiusStart: postR * 1.15,
        radiusEnd: postR,
        sides: 8,
        segments: 2,
        colorStart: LIN_WOOD_DARK,
        colorEnd: LIN_WOOD_POST,
        capStart: true,
        capEnd: true,
      });
    }
    // Arched pergola top beam
    const topArch: BezierPoints = {
      p0: [-span * 0.48, archH * 0.76, 0],
      p1: [-span * 0.22, archH * 1.02, 0],
      p2: [span * 0.22, archH * 1.02, 0],
      p3: [span * 0.48, archH * 0.76, 0],
    };
    appendCappedBezierTube(supportMesh, {
      curve: topArch,
      segments: lod === 0 ? 12 : 8,
      sides: 7,
      radiusStart: postR * 0.92,
      radiusEnd: postR * 0.92,
      colorStart: LIN_WOOD_POST,
      colorEnd: LIN_WOOD_DARK,
      capStart: true,
      capEnd: true,
    });

    // Twin climbing vines rising up both posts and crossing the overhead beam
    for (const s of [-1, 1] as const) {
      const px = s * span * 0.44;
      const helixCount = lod === 0 ? 2 : 1;
      for (let k = 0; k < helixCount; k++) {
        const offA = k * 1.8;
        anchors.push({
          curve: {
            p0: [px + s * 0.07, 0.01, Math.sin(offA) * 0.08],
            p1: [px - s * 0.06, archH * 0.34, Math.cos(offA) * 0.09],
            p2: [px + s * 0.05, archH * 0.68, -Math.sin(offA) * 0.09],
            p3: [px - s * 0.14, archH * 0.85, (rand() - 0.5) * 0.08],
          },
          baseRadius: variant === 'wisteria-vine' || variant === 'amazon-liana' ? 0.036 : 0.020,
          tipRadius: 0.008,
        });
      }
      // Arch-crossing draped runner
      anchors.push({
        curve: {
          p0: [px * 0.96, archH * 0.80, (rand() - 0.5) * 0.07],
          p1: [px * 0.45, archH * 0.96, 0.08],
          p2: [-px * 0.12, archH * 0.94, -0.07],
          p3: [-px * 0.45, archH * (0.64 + rand() * 0.16), (rand() - 0.5) * 0.10],
        },
        baseRadius: 0.018,
        tipRadius: 0.005,
      });
    }
  } else if (mode === 'hanging') {
    const limbH = Math.max(1.15, h * 0.92);
    const sideX = -Math.max(0.45, halfW * 0.72);
    // Grounded rustic upright post + mossy overhanging canopy limb so the prop stands firmly at y=0
    appendClosedPole(supportMesh, {
      start: [sideX, 0, -0.06],
      end: [sideX * 0.88, limbH, -0.03],
      radiusStart: 0.055,
      radiusEnd: 0.042,
      sides: 8,
      segments: 2,
      colorStart: LIN_WOOD_DARK,
      colorEnd: LIN_WOOD_POST,
      capStart: true,
      capEnd: true,
    });
    const limbCurve: BezierPoints = {
      p0: [sideX * 0.92, limbH * 0.92, -0.04],
      p1: [sideX * 0.30, limbH * 0.99, 0.02],
      p2: [halfW * 0.28, limbH * 0.96, 0.03],
      p3: [halfW * 0.78, limbH * 0.88, 0.0],
    };
    appendCappedBezierTube(supportMesh, {
      curve: limbCurve,
      segments: lod === 0 ? 10 : 6,
      sides: 7,
      radiusStart: 0.044,
      radiusEnd: 0.020,
      colorStart: LIN_WOOD_POST,
      colorEnd: LIN_WOOD_DARK,
      capStart: true,
      capEnd: true,
    });

    // Moss cushions and draping foliage tufts on limb top
    if (lod < 2) {
      for (let m = 0; m < 6; m++) {
        const pt = sampleBezierPoint(limbCurve, lerp(0.14, 0.90, m / 5)).position;
        appendSeamlessLatheSolid(foliageMesh, {
          center: [pt[0], pt[1] + 0.026, pt[2]],
          axis: [0, 1, 0],
          height: 0.044,
          rings: 4,
          sides: 8,
          radiusFn: t => 0.068 * Math.sin(t * Math.PI),
          colorFn: () => LIN_MOSS_GREEN,
        });
      }
    }

    const curtainCount = lod === 0 ? 6 : lod === 1 ? 4 : 3;
    for (let i = 0; i < curtainCount; i++) {
      const t = lerp(0.16, 0.94, i / Math.max(1, curtainCount - 1));
      const topPt = sampleBezierPoint(limbCurve, t).position;
      const dropLen = limbH * lerp(0.48, 0.84, rand());
      const phase = i * 1.45 + rand() * 0.6;
      const sAmpX = 0.09 + rand() * 0.07;
      const sAmpZ = 0.08 + rand() * 0.07;
      const dirSign = i % 2 === 0 ? 1 : -1;
      anchors.push({
        curve: {
          p0: [topPt[0], topPt[1] - 0.008, topPt[2]],
          p1: [topPt[0] + dirSign * sAmpX, topPt[1] - dropLen * 0.30, topPt[2] + Math.sin(phase) * sAmpZ],
          p2: [topPt[0] - dirSign * sAmpX * 0.85, topPt[1] - dropLen * 0.68, topPt[2] - Math.cos(phase) * sAmpZ],
          p3: [topPt[0] + dirSign * sAmpX * 0.35, Math.max(0.08, topPt[1] - dropLen), topPt[2] + Math.sin(phase + 1.2) * sAmpZ * 0.7],
        },
        baseRadius: variant === 'amazon-liana' ? 0.022 : 0.0095,
        tipRadius: 0.0032,
      });
    }
  } else {
    // Ground mode: terraced moss stones + creeping horizontal runners mounding up near stones
    const stoneCount = lod === 0 ? 4 : 3;
    for (let s = 0; s < stoneCount; s++) {
      const ang = (s / stoneCount) * TAU + 0.4;
      const dist = s === 0 ? 0.04 : w * 0.22;
      const sx = Math.cos(ang) * dist;
      const sz = Math.sin(ang) * dist;
      const sr = lerp(0.14, 0.24, rand());
      const sh = s === 0 ? h * 0.30 : lerp(0.10, 0.20, rand());
      appendSeamlessLatheSolid(supportMesh, {
        center: [sx, sh * 0.48, sz],
        axis: normalizeVector([(rand() - 0.5) * 0.2, 1, (rand() - 0.5) * 0.2]),
        height: sh,
        rings: 5,
        sides: 9,
        radiusFn: (t, a) => sr * Math.sin(Math.pow(clamp(t, 0.02, 0.98), 0.7) * Math.PI) * (0.88 + 0.14 * Math.sin(a * 3 + s)),
        colorFn: t => mixVectors(LIN_STONE_DARK, LIN_STONE_WARM, t),
      });
    }

    const runnerCount = lod === 0 ? 6 : lod === 1 ? 5 : 4;
    for (let i = 0; i < runnerCount; i++) {
      const ang = (i / runnerCount) * TAU + (rand() - 0.5) * 0.35;
      const rSpan = Math.max(halfW, d * 0.45) * lerp(0.75, 1.08, rand());
      const crestH = Math.min(h * 0.48, 0.38) * lerp(0.5, 1.0, rand());
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      anchors.push({
        curve: {
          p0: [dx * 0.05, 0.025, dz * 0.05],
          p1: [dx * rSpan * 0.34, crestH, dz * rSpan * 0.34],
          p2: [dx * rSpan * 0.68, crestH * 0.55, dz * rSpan * 0.68],
          p3: [dx * rSpan, 0.04 + rand() * 0.08, dz * rSpan],
        },
        baseRadius: 0.018,
        tipRadius: 0.005,
      });
    }
  }

  return anchors;
}

export function generateVinePropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as VineVariant;
  const subType = params.subType ?? '';
  const supportMode: VineSupportMode = params.supportMode ?? 'wall';
  const lod = recipe.lod;
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `vine-${variant}-${subType}-${supportMode}`));

  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');
  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');

  const leafCol = srgbHexToLinear(params.primaryColor);
  const stemCol = srgbHexToLinear(params.secondaryColor);
  const accentCol = srgbHexToLinear(params.accentColor);
  const leafDark = scaleVector(leafCol, 0.68);
  const leafBright = mixVectors(leafCol, accentCol, subType.includes('variegated') ? 0.52 : 0.22);

  // Subtle subtype differentiation factor that alters cluster/leaf density so subtypes are structurally distinct
  const subtypeDensityScale =
    subType.includes('alba') || subType.includes('variegated') || subType.includes('cinder') || subType.includes('tears')
      ? 0.85
      : subType.includes('honbeni') || subType.includes('scarlet') || subType.includes('purple') || subType.includes('fluffy')
        ? 1.18
        : 1.0;

  const runners = buildSupportStructure(
    soil,
    foliage,
    supportMode,
    variant,
    params.width,
    params.height,
    params.depth,
    lod,
    rand,
  );

  const leafRows = lod === 0 ? 5 : lod === 1 ? 3 : 2;
  const leafCols = lod === 0 ? 4 : 2;
  const segsPerRunner = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const sidesPerRunner = lod === 0 ? 7 : 5;

  const flowerAccentDensity = clamp(params.accentFactor, 0.15, 1.0);
  const detailBudget = clamp(Math.round(params.detailCount * subtypeDensityScale), 6, 36);

  for (let rIdx = 0; rIdx < runners.length; rIdx++) {
    const runner = runners[rIdx]!;
    appendCappedBezierTube(surface, {
      curve: runner.curve,
      segments: segsPerRunner,
      sides: sidesPerRunner,
      radiusStart: runner.baseRadius,
      radiusEnd: runner.tipRadius,
      colorStart: scaleVector(stemCol, 0.85),
      colorEnd: stemCol,
      windStart: supportMode === 'ground' ? 0.02 : 0.08,
      windEnd: supportMode === 'hanging' ? 0.88 : 0.45,
      capStart: true,
      capEnd: true,
    });

    // Twisted companion liana strand for amazon-liana & wisteria-vine
    if ((variant === 'amazon-liana' || variant === 'wisteria-vine') && lod < 2) {
      const p1 = runner.curve.p1;
      const p2 = runner.curve.p2;
      appendCappedBezierTube(surface, {
        curve: {
          p0: [runner.curve.p0[0] + 0.03, runner.curve.p0[1], runner.curve.p0[2] - 0.02],
          p1: [p1[0] - 0.04, p1[1] + 0.03, p1[2] + 0.04],
          p2: [p2[0] + 0.04, p2[1] - 0.02, p2[2] - 0.04],
          p3: runner.curve.p3,
        },
        segments: Math.max(5, segsPerRunner - 2),
        sides: 5,
        radiusStart: runner.baseRadius * 0.72,
        radiusEnd: runner.tipRadius * 0.85,
        colorStart: stemCol,
        colorEnd: mixVectors(stemCol, accentCol, 0.25),
        windStart: 0.06,
        windEnd: 0.45,
        capStart: true,
        capEnd: true,
      });
    }

    const modeDensityBoost = supportMode === 'arch' || supportMode === 'hanging' ? 1.28 : 1.0;
    const nodesOnRunner = Math.max(
      3,
      Math.round((detailBudget / Math.max(1, runners.length)) * modeDensityBoost * (lod === 0 ? 1.55 : lod === 1 ? 1.05 : 0.72)),
    );

    for (let n = 0; n < nodesOnRunner; n++) {
      const t = lerp(0.10, 0.94, n / Math.max(1, nodesOnRunner - 1));
      const samp = sampleBezierPoint(runner.curve, t);
      const tan = normalizeVector(samp.tangent);
      const frame = createOrthonormalBasis(tan);
      const sideSign = n % 2 === 0 ? 1 : -1;
      const sideVec = normalizeVector(
        addVectors(
          scaleVector(frame.right, sideSign * (0.76 + rand() * 0.24)),
          scaleVector(frame.up, 0.25 + (rand() - 0.5) * 0.35),
        ),
      );
      const outDir = normalizeVector(
        addVectors(
          scaleVector(sideVec, 0.78),
          supportMode === 'wall' ? [0, 0.14, 0.55] : [0, supportMode === 'hanging' ? -0.35 : 0.22, 0.2],
        ),
      );
      const windW = supportMode === 'hanging' ? 0.4 + t * 0.55 : 0.18 + t * 0.45;

      // Species-specific foliage & flower/cone/pearl/thorn organs
      if (variant === 'string-of-pearls') {
        const isTear = subType === 'senecio-string-of-tears';
        const pearlR = (isTear ? 0.020 : 0.023) * (0.85 + rand() * 0.35);
        appendSeamlessLatheSolid(foliage, {
          center: addVectors(samp.position, scaleVector(outDir, pearlR * 1.1)),
          axis: outDir,
          height: pearlR * (isTear ? 2.55 : 1.95),
          rings: lod === 0 ? 6 : 4,
          sides: lod === 0 ? 8 : 6,
          radiusFn: u =>
            isTear
              ? pearlR * Math.sin(Math.pow(clamp(u, 0.02, 0.98), 0.65) * Math.PI) * (1 - u * 0.35)
              : pearlR * Math.sin(clamp(u, 0.02, 0.98) * Math.PI),
          colorFn: u => mixVectors(leafDark, leafBright, u * 0.8 + rand() * 0.15),
          wind: windW,
        });
        if (n % 4 === 1 && rand() < flowerAccentDensity && lod < 2) {
          appendSculptedStarFlower(petals, foliage, {
            center: addVectors(samp.position, scaleVector(outDir, 0.036)),
            normal: outDir,
            radius: 0.030,
            petalCount: 6,
            petalColorBase: LIN_PEARL_FLOWER,
            petalColorTip: accentCol,
            centerColor: stemCol,
            cup: 0.12,
            wind: windW,
          });
        }
        continue;
      }

      if (variant === 'ashvine-bramble') {
        // Curved sharp bramble thorns + dark leaves + survival berry clusters
        if (lod < 2) {
          appendClosedPole(surface, {
            start: samp.position,
            end: addVectors(samp.position, scaleVector(outDir, 0.052)),
            radiusStart: 0.0085,
            radiusEnd: 0.0008,
            sides: 4,
            segments: 1,
            colorStart: stemCol,
            colorEnd: accentCol,
            capStart: false,
            capEnd: true,
          });
        }
        const leafSize = lerp(0.08, 0.13, rand());
        appendHighResBotanicalLeaf(foliage, {
          origin: samp.position,
          direction: outDir,
          length: leafSize,
          width: leafSize * 0.56,
          shape: 'serrated',
          rows: leafRows,
          cols: leafCols,
          arch: 0.10,
          droop: 0.22,
          colorBase: leafDark,
          colorTip: leafCol,
          windBase: windW * 0.4,
          windTip: windW,
        });
        if (n % 2 === 0 && rand() < flowerAccentDensity) {
          const berryCount = lod === 0 ? 4 : 2;
          for (let b = 0; b < berryCount; b++) {
            const bOff: Vector3Tuple = [
              (rand() - 0.5) * 0.045,
              -0.02 - rand() * 0.03,
              (rand() - 0.5) * 0.045,
            ];
            const br = 0.016 + rand() * 0.008;
            appendSeamlessLatheSolid(petals, {
              center: addVectors(samp.position, addVectors(scaleVector(outDir, 0.04), bOff)),
              axis: [0, 1, 0],
              height: br * 1.9,
              rings: 4,
              sides: 7,
              radiusFn: u => br * Math.sin(u * Math.PI),
              colorFn: u => mixVectors(scaleVector(accentCol, 0.72), accentCol, u),
              wind: windW,
            });
          }
        }
        continue;
      }

      // Standard foliage leaf (species-tuned silhouette & scale)
      const leafLen =
        variant === 'pothos-philodendron' || variant === 'kudzu'
          ? lerp(0.14, 0.22, rand())
          : variant === 'amazon-liana'
            ? lerp(0.13, 0.19, rand())
            : lerp(0.09, 0.15, rand());
      const leafShape =
        variant === 'english-ivy' || variant === 'hop-vine' || variant === 'pothos-philodendron'
          ? 'cordate'
          : 'ovate';

      appendHighResBotanicalLeaf(foliage, {
        origin: samp.position,
        direction: outDir,
        length: leafLen,
        width: leafLen * (variant === 'wisteria-vine' ? 0.36 : 0.76),
        shape: leafShape,
        rows: leafRows,
        cols: leafCols,
        arch: 0.12,
        droop: supportMode === 'hanging' ? 0.32 : 0.22,
        cup: 0.08,
        vFold: 0.07,
        colorBase: leafDark,
        colorTip: leafBright,
        windBase: windW * 0.45,
        windTip: windW,
      });

      // Second compound leaflet for Kudzu / Wisteria
      if ((variant === 'kudzu' || variant === 'wisteria-vine') && lod < 2) {
        const oppDir = normalizeVector([outDir[0] * -0.5 + tan[0] * 0.5, outDir[1] + 0.12, outDir[2] * 0.65]);
        appendHighResBotanicalLeaf(foliage, {
          origin: samp.position,
          direction: oppDir,
          length: leafLen * 0.84,
          width: leafLen * (variant === 'wisteria-vine' ? 0.32 : 0.68),
          shape: 'ovate',
          rows: Math.max(2, leafRows - 1),
          cols: leafCols,
          arch: 0.10,
          droop: 0.26,
          colorBase: leafDark,
          colorTip: leafCol,
          windBase: windW * 0.45,
          windTip: windW,
        });
      }

      // Species-specific floral / fruiting accents on petals slot
      if (rand() > flowerAccentDensity) continue;

      if (variant === 'wisteria-vine' && n % 2 === 0) {
        // Long pendulous grape-like raceme of lilac/white/pink pea blossoms
        const racemeLen = lerp(0.24, 0.42, flowerAccentDensity);
        const beadCount = lod === 0 ? 9 : lod === 1 ? 6 : 3;
        for (let b = 0; b < beadCount; b++) {
          const bt = b / Math.max(1, beadCount - 1);
          const ang = b * 2.1;
          const rad = lerp(0.036, 0.014, bt);
          const pPos: Vector3Tuple = [
            samp.position[0] + outDir[0] * 0.04 + Math.cos(ang) * rad * 0.55,
            samp.position[1] - 0.03 - bt * racemeLen,
            samp.position[2] + outDir[2] * 0.04 + Math.sin(ang) * rad * 0.55,
          ];
          appendSeamlessLatheSolid(petals, {
            center: pPos,
            axis: [Math.cos(ang) * 0.35, -1, Math.sin(ang) * 0.35],
            height: rad * 1.65,
            rings: 4,
            sides: 6,
            radiusFn: u => rad * 0.68 * Math.sin(u * Math.PI),
            colorFn: u => mixVectors(scaleVector(accentCol, 0.78), accentCol, 1 - bt * 0.25 + u * 0.15),
            wind: windW * (1 + bt * 0.4),
          });
        }
      } else if (variant === 'hop-vine' && n % 2 === 0) {
        // Overlapping papery hop cone strobile
        const conePos = addVectors(samp.position, scaleVector(outDir, 0.045));
        const coneH = 0.072;
        const coneR = 0.028;
        appendSeamlessLatheSolid(petals, {
          center: [conePos[0], conePos[1] - coneH * 0.5, conePos[2]],
          axis: [0, -1, 0],
          height: coneH,
          rings: lod === 0 ? 8 : 5,
          sides: lod === 0 ? 8 : 6,
          radiusFn: (u, a) => {
            const bractWave = 1 + 0.16 * Math.sin(u * Math.PI * 5 + a * 3);
            return coneR * Math.sin(Math.pow(clamp(u, 0.02, 0.98), 0.72) * Math.PI) * bractWave;
          },
          colorFn: u => mixVectors(leafCol, accentCol, 0.45 + 0.55 * u),
          wind: windW,
        });
      } else if (variant === 'cipo-sao-joao' && n % 2 === 0) {
        // Cluster of curved orange tubular Pyrostegia trumpets
        const trumpetCount = lod === 0 ? 4 : 2;
        for (let f = 0; f < trumpetCount; f++) {
          const fa = (f / trumpetCount) * TAU;
          const dir = normalizeVector([outDir[0] + Math.cos(fa) * 0.45, -0.35, outDir[2] + Math.sin(fa) * 0.45]);
          const fCenter = addVectors(samp.position, scaleVector(dir, 0.055));
          appendSeamlessLatheSolid(petals, {
            center: fCenter,
            axis: dir,
            height: 0.075,
            rings: 5,
            sides: 6,
            radiusFn: u => lerp(0.004, 0.022, Math.pow(u, 1.35)),
            colorFn: u => mixVectors(scaleVector(accentCol, 0.75), accentCol, u),
            wind: windW,
          });
        }
      } else if (variant === 'bougainvillea-vine' && n % 2 === 0) {
        // Clusters of 3 colorful papery bracts around small cream center tube
        const bractCount = lod === 0 ? 3 : 2;
        for (let f = 0; f < bractCount; f++) {
          const fa = (f / bractCount) * TAU + n;
          const bDir = normalizeVector([
            outDir[0] * 0.7 + Math.cos(fa) * 0.55,
            outDir[1] * 0.5 + 0.25,
            outDir[2] * 0.7 + Math.sin(fa) * 0.55,
          ]);
          appendHighResBotanicalLeaf(petals, {
            origin: addVectors(samp.position, scaleVector(outDir, 0.035)),
            direction: bDir,
            length: 0.058,
            width: 0.044,
            shape: 'cordate',
            rows: 3,
            cols: 2,
            arch: 0.08,
            droop: 0.14,
            cup: 0.16,
            colorBase: scaleVector(accentCol, 0.85),
            colorTip: accentCol,
            windBase: windW * 0.5,
            windTip: windW,
          });
        }
      } else if (variant === 'australian-clematis' && n % 2 === 0) {
        const starDir = normalizeVector([outDir[0], Math.max(0.25, outDir[1]), outDir[2]]);
        const starCenter = addVectors(samp.position, scaleVector(starDir, 0.04));
        if (subType === 'clematis-fluffy-seedhead' && n % 4 === 2) {
          appendSeamlessLatheSolid(petals, {
            center: starCenter,
            axis: starDir,
            height: 0.068,
            rings: 5,
            sides: 8,
            radiusFn: (u, a) => 0.036 * Math.sin(u * Math.PI) * (0.82 + 0.22 * Math.sin(a * 7)),
            colorFn: () => accentCol,
            wind: windW,
          });
        } else {
          appendSculptedStarFlower(petals, foliage, {
            center: starCenter,
            normal: starDir,
            radius: 0.048,
            petalCount: 4,
            petalColorBase: scaleVector(accentCol, 0.84),
            petalColorTip: accentCol,
            centerColor: LIN_PEARL_FLOWER,
            cup: 0.14,
            wind: windW,
          });
        }
      } else if (variant === 'kudzu' && n % 3 === 1 && lod < 2) {
        // Upright purple raceme spike
        const spikeH = 0.14;
        for (let b = 0; b < 5; b++) {
          const bt = b / 4;
          appendSeamlessLatheSolid(petals, {
            center: [samp.position[0] + outDir[0] * 0.04, samp.position[1] + 0.04 + bt * spikeH, samp.position[2] + outDir[2] * 0.04],
            axis: [0, 1, 0],
            height: 0.028,
            rings: 3,
            sides: 6,
            radiusFn: u => lerp(0.022, 0.010, bt) * Math.sin(u * Math.PI),
            colorFn: () => accentCol,
            wind: windW,
          });
        }
      } else if (variant === 'english-ivy' && n % 4 === 2 && lod < 2) {
        // Umbel cluster of dark ivy berries
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * TAU;
          appendSeamlessLatheSolid(petals, {
            center: [samp.position[0] + Math.cos(ba) * 0.022, samp.position[1] + 0.03, samp.position[2] + Math.sin(ba) * 0.022],
            axis: [0, 1, 0],
            height: 0.022,
            rings: 3,
            sides: 6,
            radiusFn: u => 0.011 * Math.sin(u * Math.PI),
            colorFn: () => scaleVector(stemCol, 0.45),
            wind: windW,
          });
        }
      } else if ((variant === 'pothos-philodendron' || variant === 'amazon-liana') && n % 3 === 1 && lod < 2) {
        // Hanging aerial rootlet or epiphyte rosette accent
        appendClosedPole(soil, {
          start: samp.position,
          end: [samp.position[0] + (rand() - 0.5) * 0.05, Math.max(0.04, samp.position[1] - 0.24), samp.position[2] + (rand() - 0.5) * 0.05],
          radiusStart: 0.005,
          radiusEnd: 0.0018,
          sides: 4,
          segments: 2,
          colorStart: stemCol,
          colorEnd: scaleVector(stemCol, 0.72),
          capStart: false,
          capEnd: true,
        });
      }
    }
  }

  const out = [soil, surface, foliage, petals].filter(m => m.positions.length > 0 && m.indices.length > 0);
  alignMeshesToGround(out);
  return out;
}
