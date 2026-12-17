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
import {
  alignMeshesToGround,
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { MeshBuffers, PlantMeshBuffers } from '../../core/geometry/mesh';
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
import type { NaturePropRecipe, PropMeshSlot, VegetableVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { buildLegumeOrGrainProp } from './legume-grain-generator';
import { buildComplementaryVegetable } from './vegetable-complement';
import { buildWorldVegetableProp } from './world-vegetable-generator';

export interface VegBuildContext {
  recipe: NaturePropRecipe;
  subType: string;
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

interface RoundedGardenLeafOptions {
  origin: Vector3Tuple;
  direction: Vector3Tuple;
  length: number;
  width: number;
  rows: number;
  cols: number;
  /** 0 = soft ovate, 1 = broad fan/paddle with full semicircular crest (zero sharp tips). */
  apexRoundness?: number;
  /** Width ratio at v = 0 petiole attachment (0.14..0.38). */
  baseWidthRatio?: number;
  arch?: number;
  droop?: number;
  /** Positive curls edges inward like a spoon/cabbage cup; negative domes outward. */
  cup?: number;
  /** Extra inward curl near apex (useful for cabbage wrapper leaves hugging a head). */
  tipCurl?: number;
  vFold?: number;
  ruffleAmp?: number;
  ruffleFreq?: number;
  twist?: number;
  roll?: number;
  colorBase: Vector3Tuple;
  colorTip: Vector3Tuple;
  marginColor?: Vector3Tuple;
  midribColor?: Vector3Tuple;
  windBase?: number;
  windTip?: number;
  seed?: number;
}

/**
 * Generates an organic obovate/spoon/fan garden leaf with a broad semicircular rounded apex
 * and ruffled/crenulated margins — completely eliminating needle/origami spikes on brassicas,
 * lettuce, cabbage, kale, chard, and beet foliage.
 */
export function appendRoundedGardenLeaf(mesh: MeshBuffers, opts: RoundedGardenLeafOptions): void {
  const rows = Math.max(4, Math.round(opts.rows));
  const cols = Math.max(2, Math.round(opts.cols));
  const roundness = clamp(opts.apexRoundness ?? 0.85, 0, 1);
  const baseRatio = clamp(opts.baseWidthRatio ?? 0.22, 0.08, 0.55);
  const arch = opts.arch ?? 0.16;
  const droop = opts.droop ?? 0.22;
  const cup = opts.cup ?? 0.14;
  const tipCurl = opts.tipCurl ?? 0;
  const vFold = opts.vFold ?? 0.08;
  const ruffleAmp = opts.ruffleAmp ?? 0.08;
  const ruffleFreq = opts.ruffleFreq ?? 5.5;
  const twist = opts.twist ?? 0;
  const roll = opts.roll ?? 0;
  const seed = opts.seed ?? 0;
  const windBase = opts.windBase ?? 0.1;
  const windTip = opts.windTip ?? 0.5;

  const forward = normalizeVector(opts.direction);
  const worldUp: Vector3Tuple = Math.abs(forward[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  const baseRight = normalizeVector(crossProduct(worldUp, forward));
  const baseUp = normalizeVector(crossProduct(forward, baseRight));

  const cosRoll = Math.cos(roll);
  const sinRoll = Math.sin(roll);
  const right0: Vector3Tuple = addVectors(scaleVector(baseRight, cosRoll), scaleVector(baseUp, sinRoll));
  const up0: Vector3Tuple = addVectors(scaleVector(baseUp, cosRoll), scaleVector(baseRight, -sinRoll));

  const evalPoint = (uNorm: number, v: number): Vector3Tuple => {
    const absU = Math.abs(uNorm);
    // True broad obovate/fan profile peaking at v = 0.58..0.72 and closing in a genuine semicircular dome crest
    const shoulderStart = lerp(0.54, 0.68, roundness);
    let widthProfile: number;
    if (v < shoulderStart) {
      const t = v / Math.max(0.01, shoulderStart);
      widthProfile = lerp(baseRatio, 1.0, Math.pow(Math.sin(t * Math.PI * 0.5), 0.68));
    } else {
      const capT = clamp((v - shoulderStart) / Math.max(0.01, 1 - shoulderStart), 0, 1);
      // Broad rounded apex: stays full across shoulder and curves smoothly without converging to a needle point
      const roundedCap = Math.sqrt(Math.max(0, 1 - Math.pow(capT, lerp(1.7, 2.8, roundness)) * (1 - 0.14 * roundness)));
      widthProfile = lerp(0.18 + 0.24 * roundness, 1.0, roundedCap);
    }

    // Subtle gentle margin wave (kept smooth so edges billow organically instead of forming jagged origami teeth)
    const edgeScallop =
      ruffleAmp > 0.01
        ? 1 + ruffleAmp * 0.24 * Math.sin(v * Math.PI * ruffleFreq + seed) * Math.pow(absU, 1.3) * Math.sin(v * Math.PI)
        : 1;
    const halfW = opts.width * 0.5 * widthProfile * edgeScallop;
    const lateral = uNorm * halfW;

    // Curve outer edges gently back at the apex to trace a true semicircular rounded fan crest!
    const apexMask = clamp((v - 0.50) / 0.50, 0, 1);
    const crestRoundBack =
      opts.length * (0.20 * roundness) * Math.pow(absU, 2.0) * Math.pow(apexMask, 1.4);
    const along = v * opts.length - crestRoundBack;

    // Smooth arch + natural gravity droop + optional inward tip curl
    const spineUp =
      Math.sin(v * Math.PI) * arch * opts.length
      - Math.pow(v, 2.15) * droop * opts.length
      + Math.pow(v, 2.6) * tipCurl * opts.length;

    // Transverse cupping + central midrib V-trough + smooth billowing margin ripples
    const cupLift = Math.pow(absU, 1.75) * cup * opts.width * Math.sin(clamp(v * 1.08, 0, 1) * Math.PI * 0.92);
    const vGroove = (1 - Math.exp(-absU * 4.5)) * vFold * opts.width * (1 - v * 0.60);
    const marginWave =
      ruffleAmp > 0.001
        ? (Math.sin(v * Math.PI * ruffleFreq + seed + uNorm * 2.2)
            + 0.35 * Math.cos(v * Math.PI * ruffleFreq * 1.5 - seed * 1.1 + uNorm * 3.2))
          * ruffleAmp
          * opts.width
          * Math.pow(absU, 1.4)
          * Math.pow(Math.sin(clamp(v, 0.05, 1) * Math.PI * 0.94), 0.75)
        : 0;

    // Slight longitudinal twist along blade
    const tw = twist * v;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const rVec = addVectors(scaleVector(right0, ct), scaleVector(up0, st));
    const uVec = addVectors(scaleVector(up0, ct), scaleVector(right0, -st));

    const normalLift = spineUp + cupLift + vGroove + marginWave;
    return addVectors(
      addVectors(opts.origin, scaleVector(forward, along)),
      addVectors(scaleVector(rVec, lateral), scaleVector(uVec, normalLift)),
    );
  };

  const gridPts: Vector3Tuple[][] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const rowPts: Vector3Tuple[] = [];
    for (let c = 0; c <= cols; c++) {
      const uNorm = (c / cols) * 2 - 1;
      rowPts.push(evalPoint(uNorm, v));
    }
    gridPts.push(rowPts);
  }

  const startVertex = mesh.positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const rPrev = Math.max(0, r - 1);
    const rNext = Math.min(rows, r + 1);
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const uNorm = u * 2 - 1;
      const absU = Math.abs(uNorm);
      const cPrev = Math.max(0, c - 1);
      const cNext = Math.min(cols, c + 1);

      const pos = gridPts[r]![c]!;
      const du = subtractVectors(gridPts[r]![cNext]!, gridPts[r]![cPrev]!);
      const dv = subtractVectors(gridPts[rNext]![c]!, gridPts[rPrev]![c]!);
      let normal = normalizeVector(crossProduct(dv, du));
      if (normal[0] * up0[0] + normal[1] * up0[1] + normal[2] * up0[2] < 0) {
        normal = scaleVector(normal, -1);
      }

      let col = mixVectors(opts.colorBase, opts.colorTip, Math.pow(v, 0.78));
      if (opts.marginColor) {
        const edgeFactor = clamp((absU - 0.45) / 0.55, 0, 1) * 0.65 + clamp((v - 0.62) / 0.38, 0, 1) * 0.75;
        col = mixVectors(col, opts.marginColor, clamp(edgeFactor, 0, 1));
      }
      if (opts.midribColor) {
        const rib = Math.exp(-Math.pow(absU / 0.14, 2)) * (1 - v * 0.72);
        const lateralVein =
          Math.pow(Math.max(0, Math.sin((v * 7.5 - absU * 2.2) * Math.PI)), 8) * (1 - absU * 0.7) * 0.26;
        col = mixVectors(col, opts.midribColor, clamp(rib * 0.85 + lateralVein, 0, 0.88));
      }

      appendMeshVertex(mesh, pos, normal, u, v, col, lerp(windBase, windTip, v));
    }
  }
  appendQuadGridIndices(mesh, startVertex, rows, cols);
}

/** Delicate curling botanical vine tendril spiraling outward from a pea or bean node. */
export function appendSpiralTendril(
  mesh: MeshBuffers,
  origin: Vector3Tuple,
  direction: Vector3Tuple,
  length: number,
  turns: number,
  coilRadius: number,
  color: Vector3Tuple,
  steps: number,
): void {
  const dir = normalizeVector(direction);
  const upRef: Vector3Tuple = Math.abs(dir[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const sideA = normalizeVector(crossProduct(upRef, dir));
  const sideB = normalizeVector(crossProduct(dir, sideA));

  let prev = origin;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * TAU;
    const r = coilRadius * Math.pow(t, 0.65) * (1 - 0.25 * t);
    const cur = addVectors(
      addVectors(origin, scaleVector(dir, t * length)),
      addVectors(scaleVector(sideA, Math.cos(angle) * r), scaleVector(sideB, Math.sin(angle) * r)),
    );
    appendClosedPole(mesh, {
      start: prev,
      end: cur,
      radiusStart: 0.0024 * (1 - t * 0.35),
      radiusEnd: 0.0020 * (1 - t * 0.40),
      sides: 4,
      segments: 1,
      colorStart: color,
      colorEnd: scaleVector(color, 1.08),
      capStart: i === 1,
      capEnd: i === steps,
      windStart: 0.35,
      windEnd: 0.78,
    });
    prev = cur;
  }
}

/** 1. Tomato Plant — heirloom-red | cherry-vine | golden-heirloom. */
function buildTomatoPlant(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isCherry = subType === 'cherry-vine' || subType === 'cherry-vine-clusters';
  const isBeefsteak = subType === 'golden-heirloom' || subType === 'golden-beefsteak';

  const woodDark = srgbHexToLinear('#573d24');
  const woodLight = srgbHexToLinear('#8c6a46');
  const twineColor = srgbHexToLinear('#bfa270');
  const stemBase = scaleVector(secondaryColor, 0.70);
  const stemTop = mixVectors(secondaryColor, srgbHexToLinear('#6cb038'), 0.36);
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#7ab83e'), 0.34);
  const unripeGreen = srgbHexToLinear('#548e28');
  const orangeMid = isBeefsteak ? srgbHexToLinear('#d9b624') : srgbHexToLinear('#e8781c');

  const stakeSides = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const stemSides = lod === 0 ? 9 : lod === 1 ? 7 : 5;
  const tomatoRings = lod === 0 ? 14 : lod === 1 ? 10 : 7;
  const tomatoSides = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const leafRows = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  const leafCols = lod === 0 ? 4 : 2;

  // Chamfered hardwood garden stake grounded flush at y = 0
  const stakeX = -width * 0.055;
  const stakeZ = -width * 0.04;
  const stakeHeight = height * (isCherry ? 1.08 : 1.04);
  const stakeRadius = clamp(width * 0.028, 0.018, 0.032);
  appendClosedPole(soil, {
    start: [stakeX, 0, stakeZ],
    end: [stakeX + (rand() - 0.5) * 0.018, stakeHeight, stakeZ + (rand() - 0.5) * 0.018],
    radiusStart: stakeRadius * 1.10,
    radiusEnd: stakeRadius * 0.88,
    sides: stakeSides,
    segments: 8,
    colorStart: woodDark,
    colorEnd: woodLight,
    chamferRatio: 0.18,
    barkFlutes: 5,
    barkAmplitude: 0.045,
    capStart: true,
    capEnd: true,
    uvVScale: 2.2,
  });

  // Main curving tomato vine emerging from y = 0 with subtle fibrous root flare
  const stemOriginX = width * 0.042;
  const stemOriginZ = width * 0.036;
  const mainCurve: BezierPoints = {
    p0: [stemOriginX, 0, stemOriginZ],
    p1: [width * 0.065 * irregularity, height * 0.34, width * 0.052],
    p2: [-width * 0.032 * irregularity, height * 0.68, width * 0.028],
    p3: [width * 0.022, height * (isCherry ? 0.98 : 0.94), -width * 0.012],
  };
  const mainRadius = clamp(width * 0.023, 0.014, 0.026);
  appendCappedBezierTube(foliage, {
    curve: mainCurve,
    segments: lod === 0 ? 18 : 12,
    sides: stemSides,
    radiusStart: mainRadius * 1.24,
    radiusEnd: mainRadius * 0.34,
    colorStart: stemBase,
    colorEnd: stemTop,
    windStart: 0,
    windEnd: 0.42,
    capStart: true,
    capEnd: true,
  });

  // Subtle basal root buttresses anchoring the vine cleanly to y = 0
  const rootCount = lod === 2 ? 3 : 4;
  for (let r = 0; r < rootCount; r++) {
    const ra = (r / rootCount) * TAU + 0.5;
    appendClosedPole(soil, {
      start: [stemOriginX + Math.cos(ra) * mainRadius * 0.5, height * 0.038, stemOriginZ + Math.sin(ra) * mainRadius * 0.5],
      end: [stemOriginX + Math.cos(ra) * mainRadius * 2.4, 0, stemOriginZ + Math.sin(ra) * mainRadius * 2.4],
      radiusStart: mainRadius * 0.36,
      radiusEnd: mainRadius * 0.16,
      sides: 5,
      segments: 2,
      colorStart: stemBase,
      colorEnd: woodDark,
    });
  }

  // Two lateral sucker branches for a lush, fuller botanical canopy
  const sideCurves: BezierPoints[] = [];
  const sideSpecs: [number, number, number, number][] = [
    [0.24, width * 0.17, height * 0.50, -width * 0.09],
    [0.42, -width * 0.15, height * 0.44, width * 0.12],
  ];
  const activeSides = lod === 2 ? 1 : 2;
  for (let s = 0; s < activeSides; s++) {
    const [t0, dx, dy, dz] = sideSpecs[s]!;
    const start = sampleBezierPoint(mainCurve, t0).position;
    const sc: BezierPoints = {
      p0: start,
      p1: addVectors(start, [dx * 0.55, dy * 0.36, dz * 0.55]),
      p2: addVectors(start, [dx * 0.96, dy * 0.74, dz * 0.96]),
      p3: addVectors(start, [dx * 0.78, dy, dz * 0.78]),
    };
    sideCurves.push(sc);
    appendCappedBezierTube(foliage, {
      curve: sc,
      segments: lod === 0 ? 10 : 6,
      sides: Math.max(5, stemSides - 2),
      radiusStart: mainRadius * 0.68,
      radiusEnd: mainRadius * 0.24,
      colorStart: stemBase,
      colorEnd: stemTop,
      windStart: 0.14,
      windEnd: 0.62,
    });
  }

  // 3 snug figure-8 hemp twine ties wrapping BOTH stake and main stem tightly
  for (const tieT of [0.22, 0.52, 0.80]) {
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
      const pA: Vector3Tuple = [
        mid[0] + (Math.cos(a0) * loopRx * cosD - Math.sin(a0) * loopRz * sinD),
        tieY + Math.sin(a0 * 2) * 0.004,
        mid[2] + (Math.cos(a0) * loopRx * sinD + Math.sin(a0) * loopRz * cosD),
      ];
      const pB: Vector3Tuple = [
        mid[0] + (Math.cos(a1) * loopRx * cosD - Math.sin(a1) * loopRz * sinD),
        tieY + Math.sin(a1 * 2) * 0.004,
        mid[2] + (Math.cos(a1) * loopRx * sinD + Math.sin(a1) * loopRz * cosD),
      ];
      appendClosedPole(soil, {
        start: pA,
        end: pB,
        radiusStart: 0.005,
        radiusEnd: 0.005,
        sides: 5,
        segments: 1,
        colorStart: twineColor,
        colorEnd: scaleVector(twineColor, 0.92),
        capStart: false,
        capEnd: false,
      });
    }
  }

  // Lush compound pinnate tomato fronds with fuller leaflet pairs & organic arching droop
  const baseLeafCount = isBeefsteak ? 18 : isCherry ? 16 : 17;
  const leafCount = Math.round(lerp(12, baseLeafCount, formFactor) * (lod === 0 ? 1 : lod === 1 ? 0.72 : 0.50));
  for (let i = 0; i < leafCount; i++) {
    const t = lerp(0.14, 0.94, i / Math.max(1, leafCount - 1));
    let nodePos = sampleBezierPoint(mainCurve, t).position;
    if (sideCurves.length > 0 && i % 4 === 1 && t < 0.78) {
      nodePos = sampleBezierPoint(sideCurves[0]!, clamp((t - 0.14) / 0.64, 0.15, 0.95)).position;
    } else if (sideCurves.length > 1 && i % 4 === 3 && t > 0.30 && t < 0.85) {
      nodePos = sampleBezierPoint(sideCurves[1]!, clamp((t - 0.30) / 0.55, 0.15, 0.95)).position;
    }
    const az = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.38 * irregularity;
    const sizeScale = (0.74 + 0.38 * Math.sin(t * Math.PI * 0.86)) * (0.86 + 0.24 * formFactor);
    const frondLen = width * (isBeefsteak ? 0.48 : 0.45) * sizeScale;
    const pitch = lerp(0.42, 0.14, t) + (rand() - 0.5) * 0.16;
    const dir = normalizeVector([Math.cos(az), pitch, Math.sin(az)]);

    appendCompoundPinnateLeaf(foliage, foliage, {
      origin: nodePos,
      direction: dir,
      length: frondLen,
      leafletPairs: lod === 0 ? 4 : lod === 1 ? 3 : 2,
      leafletLength: frondLen * 0.34,
      leafletWidth: frondLen * 0.23,
      leafletShape: 'serrated',
      rachisRadius: 0.0058 * sizeScale,
      rachisDroop: 0.36 + 0.18 * (1 - t),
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

  // Fruiting trusses customized by cultivar (lifted cleanly above ground at 28%..80% height)
  const trussCount = clamp(Math.round(detailCount * (isCherry ? 0.86 : 0.72)), 3, 7);
  for (let tr = 0; tr < trussCount; tr++) {
    const t = lerp(0.28, 0.80, tr / Math.max(1, trussCount - 1));
    const onSide = sideCurves.length > 0 && tr % 3 === 1 && t < 0.65;
    const anchor = onSide
      ? sampleBezierPoint(sideCurves[0]!, clamp((t - 0.18) / 0.48, 0.3, 0.85)).position
      : sampleBezierPoint(mainCurve, t).position;
    const az = tr * GOLDEN_ANGLE + 1.15;
    const trussLen = width * (isCherry ? 0.32 : 0.22) * (0.9 + 0.2 * rand());
    const dropFactor = isCherry ? 0.78 : 0.44;
    const trussTip: Vector3Tuple = [
      anchor[0] + Math.cos(az) * trussLen,
      anchor[1] - trussLen * dropFactor,
      anchor[2] + Math.sin(az) * trussLen,
    ];
    const trussCurve: BezierPoints = {
      p0: anchor,
      p1: addVectors(anchor, [Math.cos(az) * trussLen * 0.42, trussLen * 0.06, Math.sin(az) * trussLen * 0.42]),
      p2: addVectors(anchor, [Math.cos(az) * trussLen * 0.82, -trussLen * dropFactor * 0.55, Math.sin(az) * trussLen * 0.82]),
      p3: trussTip,
    };
    appendCappedBezierTube(foliage, {
      curve: trussCurve,
      segments: isCherry ? 8 : 6,
      sides: 5,
      radiusStart: 0.0056,
      radiusEnd: 0.0026,
      colorStart: stemBase,
      colorEnd: secondaryColor,
      windStart: t * 0.25,
      windEnd: t * 0.45,
    });

    const fruitsInTruss = isCherry
      ? lod === 2 ? 4 : lod === 1 ? 6 : 8
      : isBeefsteak
        ? lod === 2 ? 2 : 2 + (tr % 2)
        : lod === 2 ? 2 : 3 + (tr % 2);

    for (let f = 0; f < fruitsInTruss; f++) {
      const ft = lerp(0.24, 0.96, f / Math.max(1, fruitsInTruss - 1));
      const stemNode = sampleBezierPoint(trussCurve, ft).position;
      const sideSign = f % 2 === 0 ? 1 : -1;
      const perpX = -Math.sin(az) * sideSign;
      const perpZ = Math.cos(az) * sideSign;

      const baseR = isCherry
        ? width * lerp(0.036, 0.028, ft)
        : isBeefsteak
          ? width * lerp(0.088, 0.072, t)
          : width * lerp(0.070, 0.056, t);
      const tomatoR = baseR * (0.90 + 0.18 * rand());

      const pedicelEnd: Vector3Tuple = [
        stemNode[0] + perpX * tomatoR * (isCherry ? 0.85 : 0.55),
        stemNode[1] - tomatoR * 0.44,
        stemNode[2] + perpZ * tomatoR * (isCherry ? 0.85 : 0.55),
      ];

      appendClosedPole(foliage, {
        start: stemNode,
        end: [pedicelEnd[0], pedicelEnd[1] - tomatoR * 0.04, pedicelEnd[2]],
        radiusStart: isCherry ? 0.0024 : 0.0034,
        radiusEnd: isCherry ? 0.0018 : 0.0026,
        sides: 5,
        segments: 2,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
        windStart: t * 0.3,
        windEnd: t * 0.35,
      });

      const heightRatio = isCherry ? 1.96 : isBeefsteak ? 1.56 : 1.84;
      const tomatoCenter: Vector3Tuple = [pedicelEnd[0], pedicelEnd[1] - tomatoR * (heightRatio * 0.48), pedicelEnd[2]];
      // Keep lower/mid tomatoes deeply ripe so red heirloom color stays vibrant and unmistakable
      const ripeness = clamp(0.76 + accentFactor * 0.40 - t * 0.24 - f * 0.025 + (rand() - 0.5) * 0.08, 0.35, 1);
      const skinColor =
        ripeness > 0.70
          ? primaryColor
          : ripeness > 0.48
            ? mixVectors(orangeMid, primaryColor, (ripeness - 0.48) / 0.22)
            : mixVectors(unripeGreen, orangeMid, ripeness / 0.48);
      const shoulderColor = mixVectors(skinColor, unripeGreen, (isBeefsteak ? 0.28 : 0.16) * (1 - ripeness * 0.6));
      const lobePhase = rand() * TAU;
      const lobeCount = isBeefsteak ? 8 : isCherry ? 0 : 6;
      const lobeAmp = isBeefsteak ? 0.085 : isCherry ? 0 : 0.042;

      appendSeamlessLatheSolid(surface, {
        center: tomatoCenter,
        axis: normalizeVector([perpX * 0.07, 1, perpZ * 0.07]),
        height: tomatoR * heightRatio,
        rings: isCherry ? Math.max(6, tomatoRings - 3) : tomatoRings,
        sides: isCherry ? Math.max(8, tomatoSides - 4) : tomatoSides,
        topCavityDepth: tomatoR * (isCherry ? 0.10 : 0.22),
        bottomCavityDepth: tomatoR * (isBeefsteak ? 0.12 : 0.06),
        radiusFn: (rt, angle) => {
          const roundnessPow = isCherry ? 0.92 : isBeefsteak ? 0.64 : 0.80;
          const belly = Math.pow(Math.sin(rt * Math.PI), roundnessPow) * (1 + 0.06 * Math.sin(rt * Math.PI * 1.1));
          const lobes = lobeCount > 0 ? 1 + lobeAmp * Math.cos(angle * lobeCount + lobePhase) * Math.sin(rt * Math.PI) : 1;
          return tomatoR * belly * lobes;
        },
        colorFn: rt => {
          const baseCol = mixVectors(scaleVector(skinColor, 0.80), skinColor, Math.sin(rt * Math.PI * 0.84));
          return rt > 0.80 ? mixVectors(baseCol, shoulderColor, (rt - 0.80) / 0.20) : baseCol;
        },
        wind: t * 0.34,
      });

      // Crisp 5-star green calyx sepals hugging the recessed crown
      const crownPos: Vector3Tuple = [pedicelEnd[0], pedicelEnd[1] - tomatoR * 0.05, pedicelEnd[2]];
      for (let sep = 0; sep < 5; sep++) {
        const sAng = (sep / 5) * TAU + lobePhase;
        const sDir = normalizeVector([Math.cos(sAng), -0.14, Math.sin(sAng)]);
        appendHighResBotanicalLeaf(foliage, {
          origin: crownPos,
          direction: sDir,
          length: tomatoR * (isCherry ? 0.72 : 0.64),
          width: tomatoR * 0.20,
          shape: 'lanceolate',
          rows: 4,
          cols: 2,
          arch: 0.10,
          droop: 0.38,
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
    const flowerCount = lod === 2 ? 3 : Math.round(lerp(5, 10, accentFactor));
    const petalBase = accentColor;
    const petalTip = mixVectors(accentColor, srgbHexToLinear('#fff298'), 0.35);
    const antherColor = srgbHexToLinear('#d99b10');
    for (let fl = 0; fl < flowerCount; fl++) {
      const ft = lerp(0.66, 0.95, fl / Math.max(1, flowerCount - 1));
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
        radius: width * 0.044,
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

/** 2. Corn Stalk — sweet-golden-corn | purple-heirloom-corn | young-green-corn. */
function buildCornStalk(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isPurple = subType === 'purple-heirloom-corn';
  const isBaby = subType === 'young-green-corn' || subType === 'baby-sweet-corn';

  const stalkCount = clamp(Math.round(detailCount) + (isBaby ? 1 : 0), 2, 7);
  const culmBaseColor = isPurple
    ? mixVectors(scaleVector(secondaryColor, 0.62), primaryColor, 0.24)
    : scaleVector(secondaryColor, 0.66);
  const culmTopColor = mixVectors(secondaryColor, srgbHexToLinear('#8ac442'), 0.28);
  const midribCream = srgbHexToLinear('#dceaa8');
  const huskColor = isPurple
    ? mixVectors(secondaryColor, primaryColor, 0.22)
    : mixVectors(secondaryColor, srgbHexToLinear('#84ba42'), 0.36);
  const silkColor = isPurple
    ? mixVectors(primaryColor, srgbHexToLinear('#a83c54'), 0.45)
    : mixVectors(accentColor, srgbHexToLinear('#b8742c'), 0.35);
  const rootColor = srgbHexToLinear('#7c6745');

  const leafRows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const leafCols = lod === 0 ? 4 : 2;
  const earRings = lod === 0 ? 14 : lod === 1 ? 10 : 6;
  const earSides = lod === 0 ? 16 : lod === 1 ? 12 : 8;

  for (let s = 0; s < stalkCount; s++) {
    const ringR = stalkCount === 1 ? 0 : width * (isBaby ? 0.26 : 0.24) * (0.58 + 0.42 * ((s % 2) * 0.55 + 0.45));
    const ringAng = (s / stalkCount) * TAU + rand() * 0.35;
    const baseX = Math.cos(ringAng) * ringR;
    const baseZ = Math.sin(ringAng) * ringR * (depth / Math.max(0.2, width));
    const stalkH = height * (isBaby ? 0.78 : isPurple ? 1.04 : 0.96) * (0.86 + 0.20 * rand());
    // Gentle outward S-curve instead of stiff vertical broomstick!
    const outwardLean = width * (0.14 + 0.12 * irregularity);
    const leanX = Math.cos(ringAng) * outwardLean + (rand() - 0.5) * 0.08;
    const leanZ = Math.sin(ringAng) * outwardLean + (rand() - 0.5) * 0.08;
    const culmR = clamp(stalkH * 0.016, 0.017, 0.034);

    const culmCurve: BezierPoints = {
      p0: [baseX, 0, baseZ],
      p1: [baseX + leanX * 0.28, stalkH * 0.34, baseZ + leanZ * 0.28],
      p2: [baseX + leanX * 0.78, stalkH * 0.70, baseZ + leanZ * 0.78],
      p3: [baseX + leanX, stalkH, baseZ + leanZ],
    };

    // Jointed culm with realistic nodal swellings
    appendCappedBezierTube(foliage, {
      curve: culmCurve,
      segments: lod === 0 ? 18 : 12,
      sides: lod === 0 ? 10 : 7,
      radiusStart: culmR * 1.18,
      radiusEnd: culmR * 0.36,
      colorStart: culmBaseColor,
      colorEnd: culmTopColor,
      radiusProfile: t => 1 + 0.12 * Math.pow(Math.max(0, Math.cos(t * Math.PI * 14)), 8),
      windStart: 0,
      windEnd: 0.65,
    });

    // Authentic diagonal adventitious brace roots anchoring cleanly to y = 0
    const braceNode = sampleBezierPoint(culmCurve, 0.075).position;
    const braceCount = lod === 2 ? 4 : 8;
    for (let br = 0; br < braceCount; br++) {
      const bAng = (br / braceCount) * TAU + s * 0.7;
      const spread = culmR * (2.6 + 1.1 * rand());
      appendClosedPole(soil, {
        start: [braceNode[0] + Math.cos(bAng) * culmR * 0.68, braceNode[1], braceNode[2] + Math.sin(bAng) * culmR * 0.68],
        end: [baseX + Math.cos(bAng) * spread, 0, baseZ + Math.sin(bAng) * spread],
        radiusStart: culmR * 0.24,
        radiusEnd: culmR * 0.14,
        sides: 5,
        segments: 3,
        colorStart: mixVectors(culmBaseColor, rootColor, 0.65),
        colorEnd: rootColor,
      });
    }

    // Long, gracefully arching corn leaves with soft outward drape (never rigid spear walls!)
    const leavesOnStalk = lod === 0 ? 9 : lod === 1 ? 7 : 5;
    for (let l = 0; l < leavesOnStalk; l++) {
      const lt = lerp(0.14, 0.87, l / Math.max(1, leavesOnStalk - 1));
      const pos = sampleBezierPoint(culmCurve, lt).position;
      const az = ringAng + l * (Math.PI * 0.86) + (rand() - 0.5) * 0.34;
      const leafLen = stalkH * lerp(0.40, 0.25, lt) * (0.80 + 0.32 * formFactor);
      const leafW = leafLen * 0.155;
      const dir = normalizeVector([Math.cos(az), lerp(0.50, 0.24, lt), Math.sin(az)]);

      appendHighResBotanicalLeaf(foliage, {
        origin: [pos[0] + Math.cos(az) * culmR * 0.58, pos[1], pos[2] + Math.sin(az) * culmR * 0.58],
        direction: dir,
        length: leafLen,
        width: leafW,
        shape: 'lanceolate',
        rows: leafRows,
        cols: leafCols,
        arch: 0.34,
        droop: 0.58 + 0.18 * (1 - lt),
        cup: 0.05,
        vFold: 0.16,
        twist: (l % 2 === 0 ? 1 : -1) * 0.24,
        colorBase: secondaryColor,
        colorTip: culmTopColor,
        midribColor: midribCream,
        windBase: lt * 0.3,
        windTip: clamp(lt * 0.65 + 0.3, 0.35, 0.98),
      });
    }

    // Prominent exposed corn ears facing outward so golden/purple kernels shine clearly!
    const earsOnStalk = isBaby ? (lod === 2 ? 2 : 3) : accentFactor > 0.4 ? 2 : 1;
    for (let e = 0; e < earsOnStalk; e++) {
      const et = isBaby ? 0.36 + e * 0.13 : 0.42 + e * 0.16;
      const node = sampleBezierPoint(culmCurve, et).position;
      // Angle ears outward from cluster center so they are framed cleanly and never buried inside
      const earAz = ringAng + (e === 0 ? 0.35 : -0.75) + (e === 2 ? 1.5 : 0);
      const earLen = stalkH * (isBaby ? 0.145 : 0.185) * (0.92 + 0.16 * rand());
      const earR = earLen * (isBaby ? 0.20 : 0.225);
      const earAxis = normalizeVector([Math.cos(earAz) * 0.62, 0.78, Math.sin(earAz) * 0.62]);
      const earOrigin = addVectors(node, [Math.cos(earAz) * culmR * 0.9, 0, Math.sin(earAz) * culmR * 0.9]);
      const earCenter = addVectors(earOrigin, scaleVector(earAxis, earLen * 0.52));

      // Plump kernel-textured cob (`corn-kernel` PBR + geometric kernel row beading)
      appendSeamlessLatheSolid(surface, {
        center: earCenter,
        axis: earAxis,
        height: earLen,
        rings: earRings,
        sides: earSides,
        radiusFn: (rt, angle) => {
          const cob = Math.pow(Math.sin(rt * Math.PI), 0.46) * (1.08 - 0.30 * Math.pow(rt, 1.3));
          const kernels = 1 + 0.045 * Math.sin(angle * 14) * Math.sin(rt * Math.PI * 18);
          return earR * cob * kernels;
        },
        colorFn: (rt, angle) => {
          const bead = 0.90 + 0.12 * Math.sin(angle * 14) * Math.sin(rt * Math.PI * 18);
          const kernelTone = mixVectors(scaleVector(primaryColor, 0.86), scaleVector(primaryColor, 1.08), Math.sin(rt * Math.PI * 0.85));
          return scaleVector(kernelTone, bead);
        },
        wind: et * 0.35,
      });

      // Peeling green husks: snug inner sheath around base + 3 outer husks peeling gracefully back to showcase kernels!
      const huskCount = lod === 2 ? 4 : 6;
      for (let h = 0; h < huskCount; h++) {
        const hAng = earAz + (h / huskCount) * TAU;
        const isPeelingBack = h < 3;
        const peelOut = isPeelingBack ? 0.76 : 0.26;
        const hDir = normalizeVector(addVectors(earAxis, [Math.cos(hAng) * peelOut, isPeelingBack ? -0.18 : 0.06, Math.sin(hAng) * peelOut]));
        appendHighResBotanicalLeaf(foliage, {
          origin: addVectors(earOrigin, [Math.cos(hAng) * earR * 0.48, 0, Math.sin(hAng) * earR * 0.48]),
          direction: hDir,
          length: earLen * (isPeelingBack ? 0.88 : 0.62),
          width: earR * 1.48,
          shape: 'lanceolate',
          rows: 6,
          cols: 3,
          arch: isPeelingBack ? 0.12 : 0.05,
          droop: isPeelingBack ? 0.62 : 0.08,
          cup: isPeelingBack ? 0.12 : 0.22,
          vFold: 0.06,
          colorBase: huskColor,
          colorTip: culmTopColor,
          windBase: et * 0.32,
          windTip: et * 0.50,
        });
      }

      // Flowing silky corn silk tuft cascading gracefully from the ear apex
      const earTip = addVectors(earCenter, scaleVector(earAxis, earLen * 0.48));
      const silkStrands = lod === 2 ? 5 : 10;
      for (let sk = 0; sk < silkStrands; sk++) {
        const skAng = earAz + (sk - (silkStrands - 1) * 0.5) * 0.36;
        const skDir = normalizeVector([Math.cos(skAng) * 0.72, -0.35 - 0.15 * rand(), Math.sin(skAng) * 0.72]);
        appendHighResBotanicalLeaf(petals, {
          origin: earTip,
          direction: skDir,
          length: earLen * (0.42 + 0.14 * rand()),
          width: earR * 0.14,
          shape: 'lanceolate',
          rows: 5,
          cols: 2,
          arch: 0.16,
          droop: 0.68,
          colorBase: silkColor,
          colorTip: accentColor,
          windBase: 0.45,
          windTip: 0.88,
        });
      }
    }

    // Feathery arching male pollen panicle (pendão) — graceful curved spikelets instead of stiff wire whisks!
    const topPos = sampleBezierPoint(culmCurve, 1).position;
    const mainTasselH = stalkH * 0.155;
    const tasselSpine: BezierPoints = {
      p0: topPos,
      p1: addVectors(topPos, [leanX * 0.12, mainTasselH * 0.42, leanZ * 0.12]),
      p2: addVectors(topPos, [leanX * 0.26, mainTasselH * 0.78, leanZ * 0.26]),
      p3: addVectors(topPos, [leanX * 0.38, mainTasselH, leanZ * 0.38]),
    };
    appendCappedBezierTube(petals, {
      curve: tasselSpine,
      segments: 6,
      sides: 5,
      radiusStart: 0.0046,
      radiusEnd: 0.0018,
      colorStart: scaleVector(accentColor, 0.88),
      colorEnd: scaleVector(accentColor, 1.10),
      windStart: 0.65,
      windEnd: 0.96,
    });

    const tasselBranches = lod === 2 ? 5 : 9;
    for (let tb = 0; tb < tasselBranches; tb++) {
      const tbT = lerp(0.14, 0.74, tb / Math.max(1, tasselBranches - 1));
      const tbStart = sampleBezierPoint(tasselSpine, tbT).position;
      const tbAng = tb * GOLDEN_ANGLE + s * 1.1;
      const tbLen = mainTasselH * lerp(0.86, 0.46, tbT);
      const branchCurve: BezierPoints = {
        p0: tbStart,
        p1: addVectors(tbStart, [Math.cos(tbAng) * tbLen * 0.42, tbLen * 0.32, Math.sin(tbAng) * tbLen * 0.42]),
        p2: addVectors(tbStart, [Math.cos(tbAng) * tbLen * 0.86, tbLen * 0.14, Math.sin(tbAng) * tbLen * 0.86]),
        p3: addVectors(tbStart, [Math.cos(tbAng) * tbLen * 1.12, -tbLen * 0.16, Math.sin(tbAng) * tbLen * 1.12]),
      };
      appendCappedBezierTube(petals, {
        curve: branchCurve,
        segments: 5,
        sides: 4,
        radiusStart: 0.0036,
        radiusEnd: 0.0014,
        colorStart: accentColor,
        colorEnd: scaleVector(accentColor, 1.14),
        radiusProfile: rt => 1 + 0.35 * Math.sin(rt * Math.PI * 10),
        windStart: 0.70,
        windEnd: 0.98,
      });
    }
  }
}

/** Shared centered brassica head builder used by standalone Broccoli and Cauliflower. */
function appendStandaloneBrassicaHead(
  ctx: VegBuildContext,
  mode: 'broccoli' | 'cauliflower' | 'romanesco' | 'sprouting-broccoli',
  headColor: Vector3Tuple,
  headHighlight: Vector3Tuple,
  scale: number,
  leafCountBonus = 0,
): void {
  const { recipe, rand, lod, surface, foliage, soil, secondaryColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const midribPale = srgbHexToLinear('#d4e8bc');
  const stalkLight = mixVectors(secondaryColor, srgbHexToLinear('#a8cc74'), 0.46);
  const leafCount = (lod === 0 ? 11 : lod === 1 ? 8 : 6) + leafCountBonus;
  const leafRows = lod === 0 ? 10 : 7;
  const leafCols = lod === 0 ? 6 : 4;

  const headRadius = width * 0.30 * scale;
  const stemHeight = height * (mode === 'cauliflower' ? 0.28 : mode === 'sprouting-broccoli' ? 0.50 : 0.42) * scale;
  const uprightCupping = mode === 'cauliflower';

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, stemHeight, 0],
    radiusStart: headRadius * 0.34,
    radiusEnd: headRadius * 0.44,
    sides: lod === 0 ? 12 : 8,
    segments: 5,
    colorStart: scaleVector(stalkLight, 0.84),
    colorEnd: stalkLight,
    chamferRatio: 0.14,
    barkFlutes: 6,
    barkAmplitude: 0.045,
  });

  for (let l = 0; l < leafCount; l++) {
    const ang = (l / leafCount) * TAU + 0.25;
    const layer = l % 2;
    const startR = headRadius * (layer === 0 ? 0.44 : 0.54);
    const leafOrigin: Vector3Tuple = [
      Math.cos(ang) * startR,
      stemHeight * (0.28 + layer * 0.24),
      Math.sin(ang) * startR,
    ];
    const pitch = uprightCupping ? lerp(0.44, 0.64, layer) : lerp(0.24, 0.46, layer);
    appendRoundedGardenLeaf(foliage, {
      origin: leafOrigin,
      direction: normalizeVector([Math.cos(ang), pitch, Math.sin(ang)]),
      length: headRadius * (1.52 + 0.26 * formFactor) * (layer === 0 ? 1.06 : 0.88),
      width: headRadius * (1.04 + 0.16 * formFactor),
      rows: leafRows,
      cols: lod === 0 ? 8 : leafCols,
      apexRoundness: 0.96,
      baseWidthRatio: 0.28,
      arch: 0.18,
      droop: uprightCupping ? 0.22 : 0.36,
      cup: uprightCupping ? 0.18 : 0.14,
      tipCurl: -0.06,
      vFold: 0.08,
      ruffleAmp: 0.075,
      ruffleFreq: 3.8,
      colorBase: scaleVector(secondaryColor, 0.84),
      colorTip: mixVectors(secondaryColor, srgbHexToLinear('#529264'), 0.25),
      midribColor: midribPale,
      windBase: 0.10,
      windTip: 0.42,
      seed: l * 2.1,
    });
  }

  const domeOriginY = stemHeight * 0.90;
  const rings = lod === 0 ? 8 : lod === 1 ? 6 : 5;
  const sides = lod === 0 ? 10 : lod === 1 ? 8 : 6;

  if (mode === 'romanesco') {
    const turretCount = clamp(Math.round(detailCount * (lod === 0 ? 4.2 : lod === 1 ? 2.6 : 1.5)), 16, 46);
    for (let f = 0; f < turretCount; f++) {
      const frac = (f + 0.35) / turretCount;
      const rNorm = Math.sqrt(frac);
      const phi = f * GOLDEN_ANGLE + 0.4;
      const domeArc = Math.cos(rNorm * Math.PI * 0.48);
      const fx = Math.cos(phi) * headRadius * rNorm * 0.92;
      const fz = Math.sin(phi) * headRadius * rNorm * 0.92;
      const fy = domeOriginY + headRadius * (0.20 + 0.65 * domeArc);
      const coneH = headRadius * lerp(0.62, 0.36, rNorm);
      const coneR = coneH * 0.46;
      const axis = normalizeVector([Math.cos(phi) * rNorm * 0.68, 1, Math.sin(phi) * rNorm * 0.68]);
      const col = mixVectors(headColor, headHighlight, 0.25 + 0.65 * domeArc);

      appendSeamlessLatheSolid(surface, {
        center: [fx + axis[0] * coneH * 0.38, fy + axis[1] * coneH * 0.38, fz + axis[2] * coneH * 0.38],
        axis,
        height: coneH,
        rings: lod === 0 ? 11 : 7,
        sides: lod === 0 ? 10 : 7,
        radiusFn: (rt, angle) => {
          const pyramid = Math.pow(Math.max(0.02, 1 - rt), 0.78) * Math.pow(Math.sin(clamp(rt * 3.5, 0, 1) * Math.PI * 0.5), 0.35);
          return coneR * pyramid * (1 + 0.16 * Math.sin(angle * 5 + rt * 18) * (1 - rt * 0.4));
        },
        colorFn: rt => mixVectors(scaleVector(col, 0.76), scaleVector(col, 1.18), Math.pow(rt, 0.72)),
        wind: 0.12,
      });
    }
    return;
  }

  if (mode === 'sprouting-broccoli') {
    const shootCount = lod === 0 ? 11 : lod === 1 ? 8 : 5;
    for (let s = 0; s < shootCount; s++) {
      const isCenter = s === 0;
      const az = s * GOLDEN_ANGLE + 0.3;
      const spread = isCenter ? 0.02 : headRadius * lerp(0.42, 0.98, s / shootCount);
      const topY = stemHeight + headRadius * (isCenter ? 1.24 : lerp(0.68, 1.10, rand()));
      const tip: Vector3Tuple = [Math.cos(az) * spread, topY, Math.sin(az) * spread];
      appendCappedBezierTube(foliage, {
        curve: {
          p0: [0, stemHeight * 0.72, 0],
          p1: [tip[0] * 0.42, lerp(stemHeight * 0.72, topY, 0.42), tip[2] * 0.42],
          p2: [tip[0] * 0.80, lerp(stemHeight * 0.72, topY, 0.78), tip[2] * 0.80],
          p3: tip,
        },
        segments: lod === 0 ? 7 : 5,
        sides: 6,
        radiusStart: headRadius * (isCenter ? 0.16 : 0.11),
        radiusEnd: headRadius * (isCenter ? 0.12 : 0.08),
        colorStart: stalkLight,
        colorEnd: mixVectors(stalkLight, headColor, 0.48),
      });
      const floretR = headRadius * (isCenter ? 0.34 : lerp(0.20, 0.28, rand()));
      const col = mixVectors(headColor, headHighlight, 0.25 + 0.45 * rand());
      appendSeamlessLatheSolid(surface, {
        center: [tip[0], tip[1] + floretR * 0.35, tip[2]],
        axis: normalizeVector([Math.cos(az) * 0.28, 1, Math.sin(az) * 0.28]),
        height: floretR * 1.32,
        rings,
        sides,
        radiusFn: (rt, angle) =>
          floretR * Math.pow(Math.sin(rt * Math.PI), 0.56) * (1 + 0.13 * Math.sin(angle * 7 + s) * Math.sin(rt * Math.PI * 5)),
        colorFn: rt => mixVectors(scaleVector(col, 0.76), scaleVector(col, 1.12), Math.pow(rt, 0.65)),
        wind: 0.18,
      });
    }
    return;
  }

  const mainFlorets = clamp(Math.round(detailCount * (lod === 0 ? 3.4 : lod === 1 ? 2.3 : 1.4)), 14, 38);
  for (let f = 0; f < mainFlorets; f++) {
    const frac = (f + 0.45) / mainFlorets;
    const rNorm = Math.sqrt(frac);
    const phi = f * GOLDEN_ANGLE + (mode === 'cauliflower' ? 2.1 : 0);
    const domeArc = Math.cos(rNorm * Math.PI * 0.46);
    const fx = Math.cos(phi) * headRadius * rNorm * 0.90;
    const fz = Math.sin(phi) * headRadius * rNorm * 0.90;
    const fy = domeOriginY + headRadius * (0.24 + 0.66 * domeArc);
    const floretR = headRadius * lerp(0.30, 0.22, rNorm) * (0.90 + 0.18 * rand());

    if (mode === 'broccoli') {
      appendClosedPole(foliage, {
        start: [0, stemHeight * 0.74, 0],
        end: [fx, fy - floretR * 0.25, fz],
        radiusStart: floretR * 0.26,
        radiusEnd: floretR * 0.20,
        sides: 5,
        segments: 2,
        colorStart: stalkLight,
        colorEnd: scaleVector(headColor, 0.85),
        capStart: false,
        capEnd: false,
      });
    }

    const axis = normalizeVector([Math.cos(phi) * rNorm * 0.52, 1, Math.sin(phi) * rNorm * 0.52]);
    const floretColor = mixVectors(headColor, headHighlight, 0.24 + 0.56 * domeArc + 0.16 * rand());

    appendSeamlessLatheSolid(surface, {
      center: [fx, fy, fz],
      axis,
      height: floretR * (mode === 'cauliflower' ? 1.24 : 1.32),
      rings,
      sides,
      radiusFn: (rt, angle) => {
        const cap = Math.pow(Math.sin(rt * Math.PI), 0.58) * (0.78 + 0.30 * Math.sin(rt * Math.PI * 0.78));
        return floretR * cap * (1 + 0.12 * Math.sin(angle * 7 + f * 1.7) * Math.sin(rt * Math.PI * 6));
      },
      colorFn: (rt, angle) => {
        const crevice = 0.92 + 0.10 * Math.sin(angle * 7 + f) * Math.sin(rt * Math.PI * 6);
        return scaleVector(mixVectors(scaleVector(floretColor, 0.72), scaleVector(floretColor, 1.08), Math.pow(rt, 0.68)), crevice);
      },
      wind: 0.14,
    });

    if (lod < 2) {
      const subCount = lod === 0 ? 4 : 2;
      for (let sb = 0; sb < subCount; sb++) {
        const sAng = (sb / subCount) * TAU + f * 1.3;
        const sOff = floretR * 0.54;
        const subR = floretR * 0.44;
        appendSeamlessLatheSolid(surface, {
          center: [fx + Math.cos(sAng) * sOff, fy + floretR * (0.36 + 0.14 * (sb % 2)), fz + Math.sin(sAng) * sOff],
          axis,
          height: subR * 1.25,
          rings: 5,
          sides: 7,
          radiusFn: (rt, angle) => subR * Math.pow(Math.sin(rt * Math.PI), 0.62) * (1 + 0.10 * Math.sin(angle * 5 + sb)),
          colorFn: rt => mixVectors(scaleVector(floretColor, 0.78), scaleVector(floretColor, 1.12), Math.pow(rt, 0.65)),
          wind: 0.14,
        });
      }
    }
  }
}

/** 3a. Standalone Broccoli — calabrese-broccoli | romanesco-fractal | purple-sprouting-broccoli. */
function buildBroccoli(ctx: VegBuildContext): void {
  const { subType, primaryColor, accentColor } = ctx;
  if (subType === 'romanesco-fractal') {
    appendStandaloneBrassicaHead(ctx, 'romanesco', primaryColor, accentColor, 1.04, 1);
  } else if (subType === 'purple-sprouting-broccoli') {
    appendStandaloneBrassicaHead(ctx, 'sprouting-broccoli', primaryColor, accentColor, 0.96, 2);
  } else {
    appendStandaloneBrassicaHead(ctx, 'broccoli', primaryColor, mixVectors(primaryColor, srgbHexToLinear('#5ab43e'), 0.34), 1.06, 0);
  }
}

/** 3b. Standalone Cauliflower — snowball-cauliflower | purple-cauliflower | cheddar-gold-cauliflower. */
function buildCauliflower(ctx: VegBuildContext): void {
  const { subType, primaryColor, accentColor } = ctx;
  const isPurple = subType === 'purple-cauliflower';
  const isGold = subType === 'cheddar-gold-cauliflower';
  const baseCol = scaleVector(primaryColor, isPurple ? 0.86 : isGold ? 0.90 : 0.94);
  const hiCol = isPurple
    ? mixVectors(primaryColor, srgbHexToLinear('#c89ce0'), 0.32)
    : isGold
      ? mixVectors(primaryColor, accentColor, 0.38)
      : mixVectors(primaryColor, srgbHexToLinear('#fffdf2'), 0.40);
  appendStandaloneBrassicaHead(ctx, 'cauliflower', baseCol, hiCol, isGold ? 1.02 : isPurple ? 0.98 : 1.08, isPurple ? 2 : isGold ? 1 : 0);
}

/** Shared centered solanaceous bush skeleton grounded at (0, 0, 0) for Eggplant and Bell Pepper. */
function buildNightshadeShrubSkeleton(
  ctx: VegBuildContext,
  bushH: number,
  isEggplantBush: boolean,
  branchBonus: number,
): Vector3Tuple[] {
  const { recipe, rand, lod, foliage, petals, soil, secondaryColor } = ctx;
  const { width, formFactor, accentFactor } = recipe.parameters;

  const woodStem = srgbHexToLinear('#5c4f34');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#6cb038'), 0.30);
  const violetFlower = srgbHexToLinear('#9c60c8');
  const whiteFlower = srgbHexToLinear('#f6f4ec');
  const leafRows = lod === 0 ? 8 : 5;
  const leafCols = lod === 0 ? 4 : 2;

  const fruitNodes: Vector3Tuple[] = [];
  const stemR = clamp(bushH * 0.032, 0.017, 0.032);

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, bushH * 0.28, 0],
    radiusStart: stemR * 1.48,
    radiusEnd: stemR * 0.88,
    sides: 9,
    segments: 5,
    colorStart: woodStem,
    colorEnd: scaleVector(secondaryColor, 0.72),
    barkFlutes: 5,
    barkAmplitude: 0.06,
  });

  const rootlets = lod === 2 ? 3 : 4;
  for (let r = 0; r < rootlets; r++) {
    const ra = (r / rootlets) * TAU + (isEggplantBush ? 0.3 : 1.0);
    appendClosedPole(soil, {
      start: [Math.cos(ra) * stemR * 0.45, bushH * 0.042, Math.sin(ra) * stemR * 0.45],
      end: [Math.cos(ra) * stemR * 1.95, 0, Math.sin(ra) * stemR * 1.95],
      radiusStart: stemR * 0.56,
      radiusEnd: stemR * 0.24,
      sides: 5,
      segments: 2,
      colorStart: woodStem,
      colorEnd: scaleVector(woodStem, 0.84),
    });
  }

  const branchCount = Math.max(4, (lod === 2 ? 5 : 7) + branchBonus);
  for (let b = 0; b < branchCount; b++) {
    const az = (b / branchCount) * TAU + (isEggplantBush ? 0.25 : 0.75);
    const spread = width * (isEggplantBush ? 0.34 : 0.30) * (0.78 + 0.30 * formFactor);
    const bH = bushH * (0.68 + 0.28 * rand());
    const curve: BezierPoints = {
      p0: [0, bushH * 0.24, 0],
      p1: [Math.cos(az) * spread * 0.44, bushH * 0.54, Math.sin(az) * spread * 0.44],
      p2: [Math.cos(az) * spread * 0.86, bH * 0.88, Math.sin(az) * spread * 0.86],
      p3: [Math.cos(az) * spread, bH, Math.sin(az) * spread],
    };
    appendCappedBezierTube(foliage, {
      curve,
      segments: 8,
      sides: 6,
      radiusStart: stemR * 0.60,
      radiusEnd: stemR * 0.22,
      colorStart: scaleVector(secondaryColor, 0.74),
      colorEnd: secondaryColor,
      windStart: 0.08,
      windEnd: 0.48,
    });

    fruitNodes.push(sampleBezierPoint(curve, 0.58).position);

    if (lod < 2 && b % 2 === 0) {
      const forkStart = sampleBezierPoint(curve, 0.48).position;
      const forkAng = az + 0.65;
      const forkLen = spread * 0.55;
      const forkCurve: BezierPoints = {
        p0: forkStart,
        p1: addVectors(forkStart, [Math.cos(forkAng) * forkLen * 0.5, bushH * 0.14, Math.sin(forkAng) * forkLen * 0.5]),
        p2: addVectors(forkStart, [Math.cos(forkAng) * forkLen * 0.9, bushH * 0.24, Math.sin(forkAng) * forkLen * 0.9]),
        p3: addVectors(forkStart, [Math.cos(forkAng) * forkLen, bushH * 0.28, Math.sin(forkAng) * forkLen]),
      };
      appendCappedBezierTube(foliage, {
        curve: forkCurve,
        segments: 5,
        sides: 5,
        radiusStart: stemR * 0.34,
        radiusEnd: stemR * 0.16,
        colorStart: secondaryColor,
        colorEnd: leafTip,
        windStart: 0.18,
        windEnd: 0.55,
      });
      for (const ft of [0.55, 0.95]) {
        const fpos = sampleBezierPoint(forkCurve, ft).position;
        appendHighResBotanicalLeaf(foliage, {
          origin: fpos,
          direction: normalizeVector([Math.cos(forkAng + (ft > 0.7 ? 0.5 : -0.5)), 0.22, Math.sin(forkAng + (ft > 0.7 ? 0.5 : -0.5))]),
          length: bushH * (isEggplantBush ? 0.24 : 0.20),
          width: bushH * (isEggplantBush ? 0.16 : 0.12),
          shape: isEggplantBush ? 'cordate' : 'ovate',
          rows: leafRows,
          cols: leafCols,
          arch: 0.18,
          droop: 0.34,
          cup: 0.10,
          vFold: 0.08,
          colorBase: secondaryColor,
          colorTip: leafTip,
          windBase: 0.28,
          windTip: 0.68,
        });
      }
    }

    const leavesPerBranch = lod === 0 ? 5 : 3;
    for (let l = 0; l < leavesPerBranch; l++) {
      const lt = lerp(0.24, 0.98, l / Math.max(1, leavesPerBranch - 1));
      const pos = sampleBezierPoint(curve, lt).position;
      const lAng = az + (l % 2 === 0 ? 0.74 : -0.74) + (rand() - 0.5) * 0.32;
      if (isEggplantBush) {
        appendRoundedGardenLeaf(foliage, {
          origin: pos,
          direction: normalizeVector([Math.cos(lAng), 0.22 + (rand() - 0.5) * 0.14, Math.sin(lAng)]),
          length: bushH * 0.26 * (0.85 + 0.22 * rand()),
          width: bushH * 0.19,
          rows: leafRows,
          cols: leafCols,
          apexRoundness: 0.52,
          baseWidthRatio: 0.30,
          arch: 0.18,
          droop: 0.34,
          cup: 0.08,
          vFold: 0.10,
          ruffleAmp: 0.05,
          ruffleFreq: 3.5,
          colorBase: scaleVector(secondaryColor, 0.92),
          colorTip: leafTip,
          midribColor: mixVectors(secondaryColor, srgbHexToLinear('#a8cf74'), 0.45),
          windBase: lt * 0.25,
          windTip: lt * 0.68,
          seed: b * 5 + l,
        });
      } else {
        appendHighResBotanicalLeaf(foliage, {
          origin: pos,
          direction: normalizeVector([Math.cos(lAng), 0.24 + (rand() - 0.5) * 0.14, Math.sin(lAng)]),
          length: bushH * 0.21 * (0.86 + 0.22 * rand()),
          width: bushH * 0.125,
          shape: 'ovate',
          rows: leafRows,
          cols: leafCols,
          arch: 0.18,
          droop: 0.32,
          cup: 0.10,
          vFold: 0.09,
          colorBase: secondaryColor,
          colorTip: leafTip,
          windBase: lt * 0.25,
          windTip: lt * 0.68,
        });
      }
    }

    if (b % 2 === 0 && accentFactor > 0.2) {
      const tip = sampleBezierPoint(curve, 0.95).position;
      appendSculptedStarFlower(petals, foliage, {
        center: addVectors(tip, [0, 0.024, 0]),
        normal: normalizeVector([Math.cos(az) * 0.4, 0.9, Math.sin(az) * 0.4]),
        radius: bushH * 0.045,
        petalCount: 5,
        petalColorBase: isEggplantBush ? violetFlower : whiteFlower,
        petalColorTip: isEggplantBush ? mixVectors(violetFlower, whiteFlower, 0.32) : whiteFlower,
        centerColor: srgbHexToLinear('#f2c018'),
        sepalColor: scaleVector(secondaryColor, 0.8),
        wind: 0.45,
      });
    }
  }
  return fruitNodes;
}

/** 5. Eggplant — black-beauty-eggplant | japanese-striped-eggplant | white-casper-eggplant. */
function buildEggplant(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, primaryColor, secondaryColor } = ctx;
  const { height, detailCount } = recipe.parameters;

  const isJapanese = subType === 'japanese-striped-eggplant';
  const isWhite = subType === 'white-casper-eggplant';
  const fruitRings = lod === 0 ? 15 : lod === 1 ? 10 : 7;
  const fruitSides = lod === 0 ? 20 : lod === 1 ? 14 : 8;
  const stripeCream = srgbHexToLinear('#dfc8e4');

  const nodes = buildNightshadeShrubSkeleton(ctx, height * (isJapanese ? 1.04 : isWhite ? 0.94 : 1.0), true, isJapanese ? 1 : isWhite ? -1 : 0);
  const fruitCount = Math.min(nodes.length, Math.max(4, Math.round(detailCount * (isJapanese ? 0.85 : 0.72))));
  const calyxBase = mixVectors(scaleVector(secondaryColor, 0.78), primaryColor, isWhite ? 0.06 : 0.22);

  for (let i = 0; i < fruitCount; i++) {
    const node = nodes[i]!;
    const eggLen = height * (isJapanese ? 0.33 : isWhite ? 0.22 : 0.27) * (0.92 + 0.16 * rand());
    const eggR = eggLen * (isJapanese ? 0.18 : isWhite ? 0.34 : 0.32);
    const pedEnd: Vector3Tuple = [node[0], node[1] - eggLen * 0.14, node[2]];

    appendClosedPole(foliage, {
      start: node,
      end: pedEnd,
      radiusStart: 0.0065,
      radiusEnd: 0.010,
      sides: 6,
      segments: 2,
      colorStart: secondaryColor,
      colorEnd: scaleVector(secondaryColor, 0.82),
    });

    const center: Vector3Tuple = [pedEnd[0], pedEnd[1] - eggLen * 0.46, pedEnd[2]];
    appendSeamlessLatheSolid(surface, {
      center,
      axis: normalizeVector([(rand() - 0.5) * 0.18, 1, (rand() - 0.5) * 0.18]),
      height: eggLen,
      rings: fruitRings,
      sides: fruitSides,
      radiusFn: rt => {
        const body = isJapanese
          ? Math.pow(Math.sin(rt * Math.PI), 0.54) * lerp(1.06, 0.66, Math.pow(rt, 1.2))
          : isWhite
            ? Math.pow(Math.sin(rt * Math.PI), 0.68) * lerp(1.10, 0.68, Math.pow(rt, 1.1))
            : Math.pow(Math.sin(rt * Math.PI), 0.64) * lerp(1.22, 0.50, Math.pow(rt, 1.05));
        return eggR * body;
      },
      colorFn: (rt, angle) => {
        let base = mixVectors(scaleVector(primaryColor, isWhite ? 0.88 : 0.78), scaleVector(primaryColor, isWhite ? 1.05 : 1.16), Math.sin(rt * Math.PI * 0.85));
        if (isJapanese) {
          const stripe = Math.pow(0.5 + 0.5 * Math.sin(angle * 7 + rt * 2.5), 4) * (1 - rt * 0.35);
          base = mixVectors(base, stripeCream, stripe * 0.34);
        }
        return base;
      },
      wind: 0.28,
    });

    for (let c = 0; c < 5; c++) {
      const ca = (c / 5) * TAU;
      appendHighResBotanicalLeaf(foliage, {
        origin: [pedEnd[0], pedEnd[1] - eggLen * 0.02, pedEnd[2]],
        direction: normalizeVector([Math.cos(ca) * 0.52, -0.85, Math.sin(ca) * 0.52]),
        length: eggLen * 0.30,
        width: eggR * 0.68,
        shape: 'lanceolate',
        rows: 5,
        cols: 2,
        cup: 0.14,
        droop: 0.08,
        colorBase: calyxBase,
        colorTip: secondaryColor,
      });
    }
  }
}

/** 6. Bell Pepper — red-bell-pepper | tricolor-bell-peppers | emerald-green-pepper. */
function buildBellPepper(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, primaryColor, secondaryColor, accentColor } = ctx;
  const { height, detailCount } = recipe.parameters;

  const isTricolor = subType === 'tricolor-bell-peppers';
  const isEmerald = subType === 'emerald-green-pepper';
  const goldenPepper = srgbHexToLinear('#f2b416');
  const orangePepper = srgbHexToLinear('#eb6e18');
  const fruitRings = lod === 0 ? 15 : lod === 1 ? 10 : 7;
  const fruitSides = lod === 0 ? 20 : lod === 1 ? 14 : 8;

  const nodes = buildNightshadeShrubSkeleton(ctx, height * (isTricolor ? 0.98 : isEmerald ? 0.92 : 0.95), false, isTricolor ? 1 : isEmerald ? -1 : 0);
  const fruitCount = Math.min(nodes.length, Math.max(4, Math.round(detailCount * (isTricolor ? 0.88 : 0.74))));

  for (let i = 0; i < fruitCount; i++) {
    const node = nodes[i]!;
    const pepColor = isTricolor
      ? i % 3 === 0 ? primaryColor : i % 3 === 1 ? goldenPepper : orangePepper
      : isEmerald
        ? primaryColor
        : i % 4 === 3 ? mixVectors(primaryColor, accentColor, 0.35) : primaryColor;
    const pepH = height * (isEmerald ? 0.175 : 0.19) * (0.92 + 0.16 * rand());
    const pepR = pepH * (isEmerald ? 0.49 : 0.46);
    const pedEnd: Vector3Tuple = [node[0], node[1] - pepH * 0.16, node[2]];

    appendCappedBezierTube(foliage, {
      curve: {
        p0: node,
        p1: [node[0] + 0.012, node[1] - pepH * 0.05, node[2] + 0.008],
        p2: [pedEnd[0] + 0.006, pedEnd[1] + pepH * 0.05, pedEnd[2]],
        p3: [pedEnd[0], pedEnd[1] - pepH * 0.02, pedEnd[2]],
      },
      segments: 5,
      sides: 6,
      radiusStart: 0.0065,
      radiusEnd: 0.0115,
      colorStart: secondaryColor,
      colorEnd: scaleVector(secondaryColor, 0.85),
    });

    appendSeamlessLatheSolid(foliage, {
      center: [pedEnd[0], pedEnd[1] - pepH * 0.03, pedEnd[2]],
      height: pepH * 0.08,
      rings: 4,
      sides: 10,
      radiusFn: (rt, angle) => pepR * 0.48 * Math.sin(rt * Math.PI) * (1 + 0.16 * Math.cos(angle * 5)),
      colorFn: () => scaleVector(secondaryColor, 0.88),
    });

    const lobePhase = rand() * TAU;
    appendSeamlessLatheSolid(surface, {
      center: [pedEnd[0], pedEnd[1] - pepH * 0.48, pedEnd[2]],
      axis: normalizeVector([(rand() - 0.5) * 0.14, 1, (rand() - 0.5) * 0.14]),
      height: pepH,
      rings: fruitRings,
      sides: fruitSides,
      topCavityDepth: pepH * 0.18,
      bottomCavityDepth: pepH * 0.16,
      radiusFn: (rt, angle) => {
        const sinT = Math.sin(rt * Math.PI);
        const blockyEnvelope = Math.pow(sinT, 0.34) * lerp(0.86, 1.05, Math.pow(rt, 0.7));
        const fourLobes = 1 + 0.175 * Math.cos(angle * 4 + lobePhase) * Math.pow(sinT, 0.6);
        const bottomFeet = rt < 0.25 ? 1 + 0.08 * Math.cos(angle * 4 + lobePhase) * (1 - rt / 0.25) : 1;
        return pepR * blockyEnvelope * fourLobes * bottomFeet;
      },
      colorFn: (rt, angle) => {
        const grooveShade = 0.90 + 0.12 * Math.cos(angle * 4 + lobePhase);
        return scaleVector(
          mixVectors(scaleVector(pepColor, 0.84), scaleVector(pepColor, 1.12), Math.sin(rt * Math.PI * 0.82)),
          grooveShade,
        );
      },
      wind: 0.26,
    });
  }
}

/** 7. Lettuce — crispy-green-lettuce | lollo-rosso-lettuce | butterhead-lettuce. */
function buildLettuce(ctx: VegBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const isLollo = subType === 'lollo-rosso-lettuce';
  const isButterhead = subType === 'butterhead-lettuce';

  const lettuceHeart = mixVectors(secondaryColor, srgbHexToLinear('#e4f4a8'), 0.46);
  const lettuceOuter = primaryColor;
  const lettuceMargin = isLollo ? accentColor : undefined;
  const leafRows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const leafCols = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  const letR = width * 0.34;

  // Grounded basal stem core (`soil`) + tender crisp pale inner rosette heart (`surface`)
  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, height * 0.10, 0],
    radiusStart: letR * 0.18,
    radiusEnd: letR * 0.24,
    sides: 8,
    segments: 2,
    colorStart: lettuceHeart,
    colorEnd: lettuceHeart,
  });

  appendSeamlessLatheSolid(surface, {
    center: [0, height * 0.20, 0],
    height: height * 0.30,
    rings: lod === 0 ? 9 : 6,
    sides: lod === 0 ? 12 : 8,
    radiusFn: (rt, angle) => letR * (isButterhead ? 0.36 : 0.28) * Math.pow(Math.sin(rt * Math.PI), 0.72) * (1 + 0.08 * Math.sin(angle * 4 + rt * 5)),
    colorFn: rt => mixVectors(lettuceHeart, lettuceOuter, rt * 0.45),
    wind: 0.06,
  });

  const baseCount = detailCount * (lod === 0 ? 2.6 : lod === 1 ? 1.85 : 1.15);
  const letLeaves = clamp(Math.round(baseCount + (isLollo ? 5 : isButterhead ? -4 : 0)), 14, 42);
  for (let i = 0; i < letLeaves; i++) {
    const frac = i / Math.max(1, letLeaves - 1);
    const phi = i * GOLDEN_ANGLE;
    const pitch = lerp(isButterhead ? 1.14 : 1.26, 0.20, Math.pow(frac, 0.80));
    const len = letR * lerp(0.56, isButterhead ? 1.24 : 1.38, frac) * (0.88 + 0.22 * formFactor);
    const w = len * lerp(isButterhead ? 1.06 : 0.92, isButterhead ? 1.22 : 1.14, frac);
    const dir = normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]);
    appendRoundedGardenLeaf(foliage, {
      origin: [Math.cos(phi) * letR * 0.10 * frac, height * 0.065, Math.sin(phi) * letR * 0.10 * frac],
      direction: dir,
      length: len,
      width: w,
      rows: leafRows,
      cols: leafCols,
      apexRoundness: 1.0,
      baseWidthRatio: 0.34,
      arch: isButterhead ? 0.22 : 0.18,
      droop: lerp(-0.14, isButterhead ? 0.22 : 0.30, frac),
      cup: lerp(isButterhead ? 0.36 : 0.28, isButterhead ? 0.22 : 0.14, frac),
      tipCurl: lerp(0.08, -0.06, frac),
      vFold: 0.05,
      ruffleAmp: isLollo ? lerp(0.09, 0.15, frac) : isButterhead ? lerp(0.02, 0.04, frac) : lerp(0.06, 0.11, frac),
      ruffleFreq: isLollo ? 5.2 : isButterhead ? 2.6 : 4.2,
      colorBase: lettuceHeart,
      colorTip: mixVectors(lettuceHeart, lettuceOuter, Math.pow(frac, 0.62)),
      marginColor: frac > 0.20 ? lettuceMargin : undefined,
      midribColor: lettuceHeart,
      windBase: 0.08,
      windTip: 0.40,
      seed: i * 1.9,
    });
  }
}

/** 8. Cabbage — purple-cabbage | green-savoy-cabbage | napa-emerald-cabbage. */
function buildCabbage(ctx: VegBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor } = ctx;
  const { width, formFactor } = recipe.parameters;

  const isSavoy = subType === 'green-savoy-cabbage';
  const isNapa = subType === 'napa-emerald-cabbage';

  const cabbageHeadColor = primaryColor;
  const cabbageVein = mixVectors(secondaryColor, srgbHexToLinear('#f0eed8'), 0.42);
  const leafRows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const leafCols = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  const cabR = width * (isNapa ? 0.22 : 0.27) * (0.90 + 0.18 * formFactor);
  const headHeight = cabR * (isNapa ? 2.48 : 1.78);

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, cabR * 0.28, 0],
    radiusStart: cabR * 0.28,
    radiusEnd: cabR * 0.32,
    sides: 8,
    segments: 2,
    colorStart: cabbageVein,
    colorEnd: cabbageVein,
  });

  appendSeamlessLatheSolid(surface, {
    center: [0, headHeight * 0.54, 0],
    height: headHeight,
    rings: lod === 0 ? 16 : 10,
    sides: lod === 0 ? 20 : 12,
    radiusFn: (rt, angle) => {
      const head = isNapa
        ? Math.pow(Math.sin(rt * Math.PI), 0.52) * (0.90 + 0.16 * Math.sin(rt * Math.PI * 0.85))
        : Math.pow(Math.sin(rt * Math.PI), 0.72) * (1.04 - 0.06 * Math.cos(rt * Math.PI));
      const savoyBump = isSavoy ? 0.045 * Math.sin(angle * 10 + rt * 14) : 0;
      const overlap = 1 + 0.048 * Math.sin(angle * 3 + rt * 5.2) + 0.022 * Math.cos(angle * 6 - rt * 3.8) + savoyBump;
      return cabR * head * overlap;
    },
    colorFn: (rt, angle) => {
      const vein = Math.pow(Math.max(0, Math.sin(angle * 6 + rt * 4.2)), 6) * 0.38;
      const base = mixVectors(scaleVector(cabbageHeadColor, 0.78), scaleVector(cabbageHeadColor, 1.08), Math.pow(rt, 0.75));
      return mixVectors(base, cabbageVein, vein);
    },
    wind: 0.06,
  });

  const wrapCount = lod === 2 ? 6 : isSavoy ? 12 : isNapa ? 9 : 10;
  for (let w = 0; w < wrapCount; w++) {
    const wa = (w / wrapCount) * TAU + 0.35;
    const isOuter = w % 2 === 0;
    const startDist = cabR * (isOuter ? 0.76 : 0.70);
    const startY = cabR * (isOuter ? 0.16 : 0.28);
    const dir = normalizeVector([
      Math.cos(wa) * (isNapa ? 0.56 : isOuter ? 0.92 : 0.76),
      isNapa ? 0.82 : isOuter ? 0.38 : 0.65,
      Math.sin(wa) * (isNapa ? 0.56 : isOuter ? 0.92 : 0.76),
    ]);
    appendRoundedGardenLeaf(foliage, {
      origin: [Math.cos(wa) * startDist, startY, Math.sin(wa) * startDist],
      direction: dir,
      length: cabR * (isNapa ? 2.10 : isOuter ? 1.56 : 1.26),
      width: cabR * (isNapa ? 1.22 : isOuter ? 1.58 : 1.38),
      rows: leafRows,
      cols: leafCols,
      apexRoundness: 1.0,
      baseWidthRatio: 0.42,
      arch: isOuter ? 0.22 : 0.26,
      droop: isNapa ? 0.14 : isOuter ? 0.38 : 0.16,
      cup: isOuter ? 0.18 : 0.26,
      tipCurl: isOuter ? -0.08 : 0.06,
      vFold: 0.04,
      ruffleAmp: isSavoy ? 0.11 : 0.065,
      ruffleFreq: isSavoy ? 5.2 : 3.6,
      colorBase: cabbageVein,
      colorTip: cabbageHeadColor,
      midribColor: cabbageVein,
      windBase: 0.06,
      windTip: 0.28,
      seed: w * 3.1 + 20,
    });
  }
}

/** 9. Kale — collard-butter-kale | tuscan-lacinato-kale | curly-red-kale. */
function buildKale(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const isTuscan = subType === 'tuscan-lacinato-kale';
  const isCurlyRed = subType === 'curly-red-kale';

  const kaleMidrib = isCurlyRed ? accentColor : mixVectors(secondaryColor, srgbHexToLinear('#e0ecc8'), 0.45);
  const leafRows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const leafCols = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  const kaleStemH = height * (isTuscan ? 0.30 : 0.22);

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, kaleStemH, 0],
    radiusStart: width * 0.044,
    radiusEnd: width * 0.036,
    sides: 8,
    segments: 3,
    colorStart: scaleVector(primaryColor, 0.72),
    colorEnd: kaleMidrib,
  });

  // Compact apical kale rosette crown bud (`surface`) at top of central stalk
  appendSeamlessLatheSolid(surface, {
    center: [0, kaleStemH + height * 0.055, 0],
    height: height * 0.12,
    rings: 6,
    sides: 10,
    radiusFn: (rt, angle) => width * 0.065 * Math.sin(rt * Math.PI) * (1 + 0.10 * Math.sin(angle * 5)),
    colorFn: rt => mixVectors(kaleMidrib, primaryColor, rt),
    wind: 0.10,
  });

  const baseLeaves = Math.round(detailCount * (lod === 0 ? 1.35 : lod === 1 ? 0.95 : 0.65));
  const kaleLeaves = clamp(baseLeaves + (isTuscan ? 2 : isCurlyRed ? 3 : 0), 8, 20);
  for (let k = 0; k < kaleLeaves; k++) {
    const frac = k / Math.max(1, kaleLeaves - 1);
    const phi = k * GOLDEN_ANGLE + 0.4;
    const petLen = height * lerp(0.24, 0.36, frac);
    const petEnd: Vector3Tuple = [
      Math.cos(phi) * petLen * 0.56,
      kaleStemH * lerp(0.45, 1.0, frac) + petLen * 0.80,
      Math.sin(phi) * petLen * 0.56,
    ];
    appendClosedPole(foliage, {
      start: [0, kaleStemH * lerp(0.40, 0.95, frac), 0],
      end: petEnd,
      radiusStart: 0.010,
      radiusEnd: 0.0068,
      sides: 5,
      segments: 2,
      colorStart: kaleMidrib,
      colorEnd: kaleMidrib,
    });
    const bladeDir = normalizeVector([Math.cos(phi) * 0.72, 0.68, Math.sin(phi) * 0.72]);
    appendRoundedGardenLeaf(foliage, {
      origin: petEnd,
      direction: bladeDir,
      length: height * (isTuscan ? 0.60 : isCurlyRed ? 0.44 : 0.52) * (0.88 + 0.20 * formFactor) * (0.90 + 0.18 * rand()),
      width: width * (isTuscan ? 0.22 : isCurlyRed ? 0.32 : 0.30),
      rows: leafRows,
      cols: leafCols,
      apexRoundness: 0.96,
      baseWidthRatio: 0.28,
      arch: 0.18,
      droop: isTuscan ? 0.30 : 0.36,
      cup: isCurlyRed ? 0.14 : 0.10,
      vFold: 0.08,
      ruffleAmp: isCurlyRed ? 0.15 : isTuscan ? 0.065 : 0.085,
      ruffleFreq: isCurlyRed ? 6.4 : 4.2,
      colorBase: scaleVector(primaryColor, 0.84),
      colorTip: primaryColor,
      marginColor: isCurlyRed ? accentColor : undefined,
      midribColor: kaleMidrib,
      windBase: 0.22,
      windTip: 0.66,
      seed: k * 2.7 + 40,
    });
  }
}

/** 10. Swiss Chard — rainbow-swiss-chard | ruby-red-chard | golden-stalk-chard. */
function buildChard(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const isRuby = subType === 'ruby-red-chard';
  const isGolden = subType === 'golden-stalk-chard';
  const goldStalk = srgbHexToLinear('#e8ac22');
  const pinkStalk = srgbHexToLinear('#d63864');
  const leafRows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const leafCols = lod === 0 ? 8 : lod === 1 ? 6 : 4;

  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, height * 0.12, 0],
    radiusStart: width * 0.054,
    radiusEnd: width * 0.046,
    sides: 8,
    segments: 2,
    colorStart: secondaryColor,
    colorEnd: secondaryColor,
  });

  const baseLeaves = Math.round(detailCount * (lod === 0 ? 1.25 : lod === 1 ? 0.90 : 0.62));
  const chardLeaves = clamp(baseLeaves + (isGolden ? 2 : isRuby ? -1 : 0), 7, 18);
  for (let ch = 0; ch < chardLeaves; ch++) {
    const frac = ch / Math.max(1, chardLeaves - 1);
    const phi = ch * GOLDEN_ANGLE + 0.5;
    const stalkCol = isRuby
      ? secondaryColor
      : isGolden
        ? secondaryColor
        : ch % 3 === 0 ? secondaryColor : ch % 3 === 1 ? goldStalk : pinkStalk;
    const petLen = height * lerp(0.30, isRuby ? 0.48 : 0.44, frac);
    const petEnd: Vector3Tuple = [
      Math.cos(phi) * petLen * 0.56,
      height * 0.08 + petLen * 0.86,
      Math.sin(phi) * petLen * 0.56,
    ];
    appendClosedPole(surface, {
      start: [Math.cos(phi) * 0.022, height * 0.04, Math.sin(phi) * 0.022],
      end: petEnd,
      radiusStart: isGolden ? 0.015 : 0.013,
      radiusEnd: isGolden ? 0.010 : 0.0085,
      sides: 6,
      segments: 3,
      colorStart: stalkCol,
      colorEnd: stalkCol,
    });
    appendRoundedGardenLeaf(foliage, {
      origin: petEnd,
      direction: normalizeVector([Math.cos(phi) * 0.68, 0.72, Math.sin(phi) * 0.68]),
      length: height * (0.46 + 0.12 * rand()) * (0.88 + 0.20 * formFactor),
      width: width * (isGolden ? 0.30 : 0.27),
      rows: leafRows,
      cols: leafCols,
      apexRoundness: 0.94,
      baseWidthRatio: 0.28,
      arch: 0.20,
      droop: 0.34,
      cup: 0.10,
      vFold: 0.08,
      ruffleAmp: 0.085,
      ruffleFreq: 4.2,
      colorBase: scaleVector(primaryColor, 0.80),
      colorTip: mixVectors(primaryColor, accentColor, 0.12),
      midribColor: stalkCol,
      windBase: 0.18,
      windTip: 0.64,
      seed: ch * 3.1,
    });
  }
}

/** Helper: appends one sculpted tapered carrot with taproot tail and airy pinnate fronds. */
function appendStandaloneCarrot(
  ctx: VegBuildContext,
  cx: number,
  cz: number,
  yaw: number,
  scale: number,
  carrotCol: Vector3Tuple,
  seedIdx: number,
): void {
  const { recipe, rand, lod, surface, foliage, soil, secondaryColor } = ctx;
  const { width, height } = recipe.parameters;
  const rings = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 16 : lod === 1 ? 10 : 8;
  const rootTailColor = srgbHexToLinear('#9e8662');

  const len = width * 0.42 * scale;
  const maxR = len * 0.16;
  const axis = normalizeVector([Math.cos(yaw), 0.14, Math.sin(yaw)]);
  const center: Vector3Tuple = [cx, maxR * 0.94, cz];

  appendSeamlessLatheSolid(surface, {
    center,
    axis,
    height: len,
    rings,
    sides,
    radiusFn: rt => {
      const taper = Math.pow(clamp(rt, 0.03, 1), 0.56) * Math.pow(Math.sin(Math.min(1, rt * 1.04) * Math.PI * 0.95), 0.32);
      const growthRings = 1 + 0.032 * Math.sin(rt * Math.PI * 18);
      return maxR * taper * growthRings;
    },
    colorFn: rt => {
      const ringBand = 0.93 + 0.07 * Math.sin(rt * Math.PI * 18);
      const base = mixVectors(scaleVector(carrotCol, 0.84), carrotCol, Math.pow(rt, 0.45));
      return rt > 0.90 ? mixVectors(base, secondaryColor, (rt - 0.90) * 4.5) : scaleVector(base, ringBand);
    },
  });

  const tipStart = addVectors(center, scaleVector(axis, -len * 0.49));
  appendCappedBezierTube(soil, {
    curve: {
      p0: tipStart,
      p1: addVectors(tipStart, scaleVector(axis, -len * 0.08)),
      p2: addVectors(tipStart, [-axis[0] * len * 0.15 + 0.014, -0.008, -axis[2] * len * 0.15 - 0.012]),
      p3: addVectors(tipStart, [-axis[0] * len * 0.22 + 0.020, -0.012, -axis[2] * len * 0.22 - 0.018]),
    },
    segments: 5,
    sides: 4,
    radiusStart: maxR * 0.14,
    radiusEnd: 0.0018,
    colorStart: carrotCol,
    colorEnd: rootTailColor,
  });

  const crown = addVectors(center, scaleVector(axis, len * 0.48));
  const frondCount = lod === 2 ? 3 : 5;
  for (let f = 0; f < frondCount; f++) {
    const fa = yaw + (f - (frondCount - 1) * 0.5) * 0.34;
    appendCompoundPinnateLeaf(foliage, foliage, {
      origin: crown,
      direction: normalizeVector([Math.cos(fa) * 0.82, 0.68 + 0.18 * rand(), Math.sin(fa) * 0.82]),
      length: height * 0.72 * scale,
      leafletPairs: lod === 0 ? 5 : 3,
      leafletLength: height * 0.092,
      leafletWidth: height * 0.038,
      leafletShape: 'serrated',
      rachisRadius: 0.0032,
      rachisDroop: 0.24,
      rowsPerLeaflet: 4,
      colsPerLeaflet: 2,
      colorBase: secondaryColor,
      colorTip: mixVectors(secondaryColor, srgbHexToLinear('#7ec43c'), 0.34),
      rachisColor: scaleVector(secondaryColor, 0.85),
      windBase: 0.15,
      windTip: 0.72,
      seed: seedIdx * 7 + f,
    });
  }
}

/** 11. Carrot — nantes-orange-carrot | rainbow-heirloom-carrots | purple-haze-carrot. */
function buildCarrot(ctx: VegBuildContext): void {
  const { recipe, subType, primaryColor, accentColor } = ctx;
  const { width } = recipe.parameters;
  const isRainbow = subType === 'rainbow-heirloom-carrots';
  const isPurple = subType === 'purple-haze-carrot';
  const purpleCol = srgbHexToLinear('#5c1f52');
  const yellowCol = srgbHexToLinear('#e8bc2c');
  const creamCol = srgbHexToLinear('#e8dfb8');

  if (isRainbow) {
    const specs: [number, number, number, number, Vector3Tuple][] = [
      [-width * 0.14, width * 0.06, 2.52, 1.08, primaryColor],
      [-width * 0.02, width * 0.18, 2.24, 0.98, purpleCol],
      [width * 0.12, -width * 0.04, 2.82, 0.96, yellowCol],
      [width * 0.16, width * 0.16, 1.98, 0.90, creamCol],
    ];
    for (let c = 0; c < specs.length; c++) {
      const [cx, cz, yaw, sc, col] = specs[c]!;
      appendStandaloneCarrot(ctx, cx, cz, yaw, sc, col, c);
    }
    return;
  }

  const specs: [number, number, number, number][] = isPurple
    ? [
        [-width * 0.12, width * 0.06, 2.46, 1.12],
        [width * 0.04, width * 0.16, 2.16, 0.98],
        [width * 0.14, -width * 0.08, 2.74, 0.94],
        [-width * 0.18, -width * 0.12, 2.92, 0.88],
      ]
    : [
        [-width * 0.10, width * 0.08, 2.48, 1.12],
        [width * 0.05, width * 0.18, 2.18, 0.98],
        [width * 0.14, -width * 0.06, 2.78, 0.92],
      ];
  for (let c = 0; c < specs.length; c++) {
    const [cx, cz, yaw, sc] = specs[c]!;
    const col = isPurple && c === 2 ? mixVectors(primaryColor, accentColor, 0.25) : primaryColor;
    appendStandaloneCarrot(ctx, cx, cz, yaw, sc, col, c);
  }
}

/** 12. Beetroot — detroit-crimson-beet | golden-burpee-beet | chioggia-striped-beet. */
function buildBeetroot(ctx: VegBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height } = recipe.parameters;
  const isGolden = subType === 'golden-burpee-beet';
  const isChioggia = subType === 'chioggia-striped-beet';

  const rings = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 16 : lod === 1 ? 10 : 8;
  const rootTailColor = srgbHexToLinear('#9e8662');
  const stripeWhite = srgbHexToLinear('#f6e8ec');

  const specs: [number, number, number][] = isChioggia
    ? [
        [0, 0.04, width * 0.165],
        [-width * 0.22, -width * 0.08, width * 0.132],
        [width * 0.22, -width * 0.06, width * 0.125],
        [0.04, -width * 0.22, width * 0.112],
      ]
    : isGolden
      ? [
          [-width * 0.06, 0.06, width * 0.175],
          [width * 0.18, -0.06, width * 0.138],
        ]
      : [
          [-width * 0.06, 0.06, width * 0.165],
          [width * 0.18, -0.04, width * 0.135],
          [-width * 0.18, -width * 0.14, width * 0.122],
        ];

  for (let idx = 0; idx < specs.length; idx++) {
    const [bx, bz, beetR] = specs[idx]!;
    const stemCol = isGolden ? accentColor : primaryColor;
    appendSeamlessLatheSolid(surface, {
      center: [bx, beetR * 0.96, bz],
      height: beetR * (isGolden ? 1.88 : 1.72),
      rings,
      sides,
      topCavityDepth: beetR * 0.08,
      radiusFn: rt => beetR * Math.pow(Math.sin(rt * Math.PI), 0.68) * (0.76 + 0.32 * Math.sin(rt * Math.PI * 0.85)),
      colorFn: rt => {
        if (isChioggia) {
          const band = 0.5 + 0.5 * Math.sin(rt * Math.PI * 10);
          return mixVectors(primaryColor, stripeWhite, band * 0.35);
        }
        return mixVectors(scaleVector(primaryColor, 0.68), primaryColor, Math.pow(rt, 0.7));
      },
    });
    appendCappedBezierTube(soil, {
      curve: {
        p0: [bx, beetR * 0.12, bz],
        p1: [bx + beetR * 0.35, beetR * 0.04, bz + beetR * 0.35],
        p2: [bx + beetR * 0.72, 0.008, bz + beetR * 0.50],
        p3: [bx + beetR * 0.98, 0.005, bz + beetR * 0.38],
      },
      segments: 5,
      sides: 4,
      radiusStart: beetR * 0.12,
      radiusEnd: 0.002,
      colorStart: primaryColor,
      colorEnd: rootTailColor,
    });
    const beetLeaves = lod === 2 ? 4 : 6;
    for (let b = 0; b < beetLeaves; b++) {
      const ba = (b / beetLeaves) * TAU + idx * 0.9 + 0.35;
      const petEnd: Vector3Tuple = [bx + Math.cos(ba) * beetR * 0.65, beetR * 1.65 + height * 0.16, bz + Math.sin(ba) * beetR * 0.65];
      appendClosedPole(foliage, {
        start: [bx, beetR * 1.58, bz],
        end: petEnd,
        radiusStart: 0.0065,
        radiusEnd: 0.0044,
        sides: 5,
        segments: 2,
        colorStart: stemCol,
        colorEnd: stemCol,
      });
      appendRoundedGardenLeaf(foliage, {
        origin: petEnd,
        direction: normalizeVector([Math.cos(ba) * 0.76, 0.64, Math.sin(ba) * 0.76]),
        length: height * 0.34,
        width: height * 0.25,
        rows: 7,
        cols: 4,
        apexRoundness: 0.84,
        baseWidthRatio: 0.32,
        arch: 0.16,
        droop: 0.32,
        cup: 0.08,
        ruffleAmp: 0.06,
        ruffleFreq: 4.0,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, stemCol, 0.22),
        midribColor: stemCol,
        seed: idx * 7 + b * 2.3,
      });
    }
  }
}

/** 13. Radish — french-breakfast-radish | cherry-belle-radish | watermelon-daikon-radish. */
function buildRadish(ctx: VegBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height } = recipe.parameters;
  const isCherry = subType === 'cherry-belle-radish';
  const isWatermelon = subType === 'watermelon-daikon-radish';
  const isFrench = !isCherry && !isWatermelon;

  const radishWhite = srgbHexToLinear('#f4efe8');
  const rings = lod === 0 ? 11 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 14 : lod === 1 ? 10 : 7;

  const count = isWatermelon ? 3 : isCherry ? 5 : 4;
  for (let r = 0; r < count; r++) {
    const ang = (r / count) * TAU + 0.45;
    const ringDist = r === 0 ? 0.02 : width * (isWatermelon ? 0.20 : 0.17);
    const rx = Math.cos(ang) * ringDist;
    const rz = Math.sin(ang) * ringDist;
    const radR = width * (isWatermelon ? 0.135 : isCherry ? 0.095 : 0.082) * (r === 0 ? 1.12 : 0.94);
    const radH = radR * (isFrench ? 3.15 : isWatermelon ? 2.15 : 1.94);

    appendSeamlessLatheSolid(surface, {
      center: [rx, radH * 0.52, rz],
      axis: normalizeVector([Math.cos(ang) * 0.16, 1, Math.sin(ang) * 0.16]),
      height: radH,
      rings,
      sides,
      radiusFn: rt =>
        isFrench
          ? radR * Math.pow(Math.sin(rt * Math.PI), 0.42) * lerp(0.84, 1.05, rt)
          : radR * Math.pow(Math.sin(rt * Math.PI), 0.74),
      colorFn: rt => {
        if (isWatermelon) {
          return rt > 0.62 ? mixVectors(radishWhite, accentColor, (rt - 0.62) / 0.38) : mixVectors(primaryColor, radishWhite, clamp(rt * 1.4, 0, 1));
        }
        return rt < (isFrench ? 0.36 : 0.24)
          ? mixVectors(radishWhite, primaryColor, rt / (isFrench ? 0.36 : 0.24))
          : mixVectors(primaryColor, accentColor, 0.22);
      },
    });

    appendClosedPole(soil, {
      start: [rx, 0.012, rz],
      end: [rx + Math.cos(ang) * radR * 0.9, 0.002, rz + Math.sin(ang) * radR * 0.9],
      radiusStart: 0.0032,
      radiusEnd: 0.001,
      sides: 4,
      segments: 2,
      colorStart: radishWhite,
      colorEnd: radishWhite,
    });

    const leaves = lod === 2 ? 3 : 5;
    for (let rl = 0; rl < leaves; rl++) {
      const ra = (rl / leaves) * TAU + r * 1.1;
      appendRoundedGardenLeaf(foliage, {
        origin: [rx, radH * 0.96, rz],
        direction: normalizeVector([Math.cos(ra) * 0.72, 0.68, Math.sin(ra) * 0.72]),
        length: height * (isWatermelon ? 0.34 : 0.28),
        width: height * (isWatermelon ? 0.20 : 0.15),
        rows: 5,
        cols: 3,
        apexRoundness: 0.85,
        droop: 0.32,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, srgbHexToLinear('#6fb838'), 0.26),
        seed: r * 5 + rl,
      });
    }
  }
}

/** 14. Potato — golden-yukon-potato | red-pontiac-potato | purple-peruvian-potato. */
function buildPotato(ctx: VegBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height } = recipe.parameters;
  const isRed = subType === 'red-pontiac-potato';
  const isPurple = subType === 'purple-peruvian-potato';

  const rings = lod === 0 ? 11 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 14 : lod === 1 ? 10 : 7;
  const count = isPurple ? 6 : isRed ? 5 : 4;

  // Fresh leafy potato haulm stems (`soil`) + compound foliage (`foliage`) emerging behind the harvested tubers
  const haulmCount = lod === 2 ? 2 : 3;
  for (let h = 0; h < haulmCount; h++) {
    const ha = (h - (haulmCount - 1) * 0.5) * 0.65 - Math.PI * 0.5;
    const hLen = height * (0.68 + (h % 2) * 0.14);
    const curve: BezierPoints = {
      p0: [Math.cos(ha) * 0.04, 0, Math.sin(ha) * 0.04],
      p1: [Math.cos(ha) * width * 0.12, hLen * 0.42, Math.sin(ha) * width * 0.12],
      p2: [Math.cos(ha) * width * 0.22, hLen * 0.78, Math.sin(ha) * width * 0.22],
      p3: [Math.cos(ha) * width * 0.26, hLen, Math.sin(ha) * width * 0.26],
    };
    appendCappedBezierTube(soil, {
      curve,
      segments: 6,
      sides: 5,
      radiusStart: 0.008,
      radiusEnd: 0.0038,
      colorStart: scaleVector(secondaryColor, 0.78),
      colorEnd: secondaryColor,
      windStart: 0,
      windEnd: 0.42,
    });
    const leafNodes = lod === 2 ? 2 : 3;
    for (let ln = 0; ln < leafNodes; ln++) {
      const lt = lerp(0.42, 0.96, ln / Math.max(1, leafNodes - 1));
      const pt = sampleBezierPoint(curve, lt).position;
      const la = ha + (ln % 2 === 0 ? 0.85 : -0.85);
      appendCompoundPinnateLeaf(foliage, foliage, {
        origin: pt,
        direction: normalizeVector([Math.cos(la) * 0.86, 0.34, Math.sin(la) * 0.86]),
        length: height * 0.36,
        leafletPairs: lod === 0 ? 3 : 2,
        leafletLength: height * 0.095,
        leafletWidth: height * 0.062,
        leafletShape: 'ovate',
        rachisRadius: 0.0028,
        rachisDroop: 0.28,
        rowsPerLeaflet: 4,
        colsPerLeaflet: 2,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, srgbHexToLinear('#72b838'), 0.28),
        rachisColor: scaleVector(secondaryColor, 0.85),
        windBase: 0.16,
        windTip: 0.56,
        seed: h * 7 + ln,
      });
    }
  }

  // Sculpted lumpy potato tubers with lenticel eyes (`surface`) grounded cleanly at (0, 0, 0)
  for (let p = 0; p < count; p++) {
    const ang = (p / count) * TAU + 0.35;
    const dist = p === 0 ? 0.02 : width * (isPurple ? 0.18 : 0.16);
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist + 0.04;
    const pr = width * (isPurple ? 0.072 : isRed ? 0.105 : 0.115) * (p === 0 ? 1.12 : 0.92);
    const pLen = pr * (isPurple ? 3.45 : isRed ? 2.15 : 2.55);

    appendSeamlessLatheSolid(surface, {
      center: [px, pr * 0.82, pz],
      axis: normalizeVector([Math.cos(ang + 1.1), 0.16, Math.sin(ang + 1.1)]),
      height: pLen,
      rings,
      sides,
      radiusFn: (rt, angle) =>
        pr * Math.pow(Math.sin(rt * Math.PI), 0.68) * (1 + 0.08 * Math.sin(angle * 2 + rt * 5 + p) + 0.05 * Math.cos(angle * 3 - rt * 4)),
      colorFn: (rt, angle) => {
        const eye = Math.sin(angle * 4 + rt * 9) > 0.90 ? 0.78 : 1.0;
        const base = mixVectors(scaleVector(primaryColor, 0.84), mixVectors(primaryColor, accentColor, 0.15), rt);
        return scaleVector(base, eye);
      },
    });
  }
}

/** 15. Onion — copper-yellow-onion | red-purple-onion | pearl-white-onion. */
function buildOnion(ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor } = ctx;
  const { width, height } = recipe.parameters;
  const isRed = subType === 'red-purple-onion';
  const isPearl = subType === 'pearl-white-onion';

  const rings = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const sides = lod === 0 ? 16 : lod === 1 ? 10 : 8;
  const rootTailColor = srgbHexToLinear('#9e8662');
  const whiskerTip = srgbHexToLinear('#f0e9db');

  const specs: [number, number, number, number][] = isPearl
    ? [
        [0, 0.04, width * 0.095, 4],
        [-width * 0.16, -0.02, width * 0.086, 4],
        [width * 0.16, 0.0, width * 0.088, 4],
        [-width * 0.08, -width * 0.16, width * 0.080, 3],
        [width * 0.10, -width * 0.15, width * 0.078, 3],
      ]
    : isRed
      ? [
          [-width * 0.06, 0.05, width * 0.165, 6],
          [width * 0.18, -0.06, width * 0.132, 5],
          [-width * 0.18, -0.14, width * 0.120, 4],
        ]
      : [
          [0, 0.04, width * 0.165, 6],
          [-width * 0.20, -0.08, width * 0.132, 5],
          [width * 0.20, -0.06, width * 0.128, 5],
        ];

  for (let idx = 0; idx < specs.length; idx++) {
    const [ox, oz, onR, shootCount] = specs[idx]!;
    const bulbHeight = onR * (isRed ? 1.72 : 1.98);
    appendSeamlessLatheSolid(surface, {
      center: [ox, bulbHeight * 0.50, oz],
      height: bulbHeight,
      rings,
      sides,
      radiusFn: rt => onR * Math.pow(Math.sin(rt * Math.PI), 0.68) * (1.10 - 0.42 * Math.pow(rt, 2.0)),
      colorFn: (rt, angle) => {
        const stripe = 0.90 + 0.11 * Math.sin(angle * 18);
        return scaleVector(mixVectors(scaleVector(primaryColor, 0.76), primaryColor, Math.sin(rt * Math.PI * 0.9)), stripe);
      },
    });

    const whiskerCount = lod === 2 ? 4 : 7;
    for (let w = 0; w < whiskerCount; w++) {
      const wa = (w / whiskerCount) * TAU;
      appendClosedPole(soil, {
        start: [ox + Math.cos(wa) * onR * 0.16, 0.012, oz + Math.sin(wa) * onR * 0.16],
        end: [ox + Math.cos(wa) * onR * 0.48, 0.002, oz + Math.sin(wa) * onR * 0.48],
        radiusStart: 0.0025,
        radiusEnd: 0.001,
        sides: 4,
        segments: 2,
        colorStart: rootTailColor,
        colorEnd: whiskerTip,
      });
    }

    for (let sh = 0; sh < shootCount; sh++) {
      const sa = (sh / shootCount) * TAU + idx * 0.7 + 0.4;
      const shH = height * (0.42 + 0.10 * (sh % 3));
      const outR = onR * (0.85 + 0.45 * rand());
      appendCappedBezierTube(foliage, {
        curve: {
          p0: [ox + Math.cos(sa) * onR * 0.10, bulbHeight * 0.88, oz + Math.sin(sa) * onR * 0.10],
          p1: [ox + Math.cos(sa) * outR * 0.35, bulbHeight * 0.88 + shH * 0.48, oz + Math.sin(sa) * outR * 0.35],
          p2: [ox + Math.cos(sa) * outR * 0.82, bulbHeight * 0.88 + shH * 0.88, oz + Math.sin(sa) * outR * 0.82],
          p3: [ox + Math.cos(sa) * outR * 1.25, bulbHeight * 0.88 + shH * 0.92, oz + Math.sin(sa) * outR * 1.25],
        },
        segments: 7,
        sides: 6,
        radiusStart: 0.0085,
        radiusEnd: 0.0020,
        colorStart: mixVectors(secondaryColor, srgbHexToLinear('#cde4a0'), 0.38),
        colorEnd: secondaryColor,
        windStart: 0.20,
        windEnd: 0.78,
      });
    }
  }
}

/** 16. Garlic — purple-stripe-garlic | softneck-white-garlic | elephant-garlic. */
function buildGarlic(ctx: VegBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height } = recipe.parameters;
  const isSoftneck = subType === 'softneck-white-garlic';
  const isElephant = subType === 'elephant-garlic';
  const rootTailColor = srgbHexToLinear('#9e8662');

  const specs: [number, number, number][] = isElephant
    ? [
        [-width * 0.08, 0.04, width * 0.195],
        [width * 0.18, -0.06, width * 0.158],
      ]
    : isSoftneck
      ? [
          [0, 0.04, width * 0.145],
          [-width * 0.19, -0.05, width * 0.125],
          [width * 0.19, -0.04, width * 0.120],
          [0.02, -width * 0.18, width * 0.115],
        ]
      : [
          [-width * 0.05, 0.05, width * 0.158],
          [width * 0.18, -0.05, width * 0.132],
          [-width * 0.18, -0.14, width * 0.122],
        ];

  const cloveLobes = isElephant ? 3 : 4; // abs(sin(angle * cloveLobes)) => 6 or 8 sculpted cloves
  for (let idx = 0; idx < specs.length; idx++) {
    const [gx, gz, garR] = specs[idx]!;
    appendSeamlessLatheSolid(surface, {
      center: [gx, garR * 0.84, gz],
      height: garR * 1.68,
      rings: lod === 0 ? 11 : 7,
      sides: lod === 0 ? 20 : 12,
      radiusFn: (rt, angle) => {
        const bulb = Math.pow(Math.sin(rt * Math.PI), 0.66) * (1.14 - 0.50 * Math.pow(rt, 2.2));
        const cloves = 1 + (isElephant ? 0.19 : 0.16) * Math.abs(Math.sin(angle * cloveLobes)) * Math.sin(rt * Math.PI);
        return garR * bulb * cloves;
      },
      colorFn: (rt, angle) => {
        const crease = Math.abs(Math.sin(angle * cloveLobes));
        const base = mixVectors(accentColor, primaryColor, 0.48 + 0.52 * crease);
        return scaleVector(base, 0.90 + 0.10 * rt);
      },
    });

    appendClosedPole(soil, {
      start: [gx, garR * 1.48, gz],
      end: [gx + 0.008, garR * 2.15, gz - 0.006],
      radiusStart: garR * 0.22,
      radiusEnd: garR * 0.14,
      sides: 7,
      segments: 3,
      colorStart: primaryColor,
      colorEnd: rootTailColor,
    });

    // Arching flat linear green garlic blades emerging cleanly from bulb neck (`foliage`)
    const bladeCount = lod === 2 ? 3 : 5;
    for (let b = 0; b < bladeCount; b++) {
      const ba = (b / bladeCount) * TAU + idx * 1.1;
      appendHighResBotanicalLeaf(foliage, {
        origin: [gx, garR * 1.82, gz],
        direction: normalizeVector([Math.cos(ba) * 0.54, 0.84, Math.sin(ba) * 0.54]),
        length: height * (isElephant ? 0.62 : 0.52),
        width: garR * (isElephant ? 0.42 : 0.30),
        shape: 'sword',
        rows: lod === 0 ? 7 : 4,
        cols: 2,
        arch: 0.24,
        droop: 0.34,
        vFold: 0.20,
        colorBase: mixVectors(primaryColor, secondaryColor, 0.65),
        colorTip: secondaryColor,
        windBase: 0.15,
        windTip: 0.68,
      });
    }
  }
}

/** Shared centered bamboo tipi legume trellis helper for standalone Green Bean & Pea Plant. */
function buildLegumeTrellisCore(
  ctx: VegBuildContext,
  options: {
    isPea: boolean;
    podLenFactor: number;
    podRadiusRatio: number;
    podCountScale: number;
    useYellowPods: boolean;
    extraTendrils: boolean;
  },
): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, formFactor, accentFactor, detailCount } = recipe.parameters;

  const bambooBase = srgbHexToLinear('#9a8a4e');
  const bambooTop = srgbHexToLinear('#cbb978');
  const twineCol = srgbHexToLinear('#705632');
  const leafTip = options.isPea
    ? mixVectors(secondaryColor, srgbHexToLinear('#84c86c'), 0.34)
    : mixVectors(secondaryColor, srgbHexToLinear('#74b83a'), 0.32);
  const podLight = mixVectors(primaryColor, srgbHexToLinear('#e8f2be'), 0.26);
  const tendrilCol = mixVectors(secondaryColor, srgbHexToLinear('#84c44e'), 0.45);

  const poleCount = 4;
  const apexY = height * 0.93;
  const poleR = clamp(width * 0.018, 0.014, 0.023);
  const poleBases: Vector3Tuple[] = [];
  const poleTops: Vector3Tuple[] = [];

  for (let p = 0; p < poleCount; p++) {
    const ang = (p / poleCount) * TAU + Math.PI * 0.25;
    const base: Vector3Tuple = [Math.cos(ang) * width * 0.36, 0, Math.sin(ang) * depth * 0.36];
    const top: Vector3Tuple = [-Math.cos(ang) * width * 0.065, height * 1.03, -Math.sin(ang) * depth * 0.065];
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
      uvVScale: 3.0,
    });

    for (let n = 1; n <= 4; n++) {
      const nt = n * 0.2;
      const np = mixVectors(base, top, nt);
      appendClosedPole(soil, {
        start: [np[0], np[1] - 0.008, np[2]],
        end: [np[0], np[1] + 0.008, np[2]],
        radiusStart: poleR * 1.20,
        radiusEnd: poleR * 1.20,
        sides: 8,
        segments: 1,
        colorStart: twineCol,
        colorEnd: twineCol,
      });
    }
  }

  for (const ringT of [0.28, 0.58]) {
    for (let p = 0; p < poleCount; p++) {
      const pNext = (p + 1) % poleCount;
      appendClosedPole(soil, {
        start: mixVectors(poleBases[p]!, poleTops[p]!, ringT),
        end: mixVectors(poleBases[pNext]!, poleTops[pNext]!, ringT),
        radiusStart: 0.0052,
        radiusEnd: 0.0052,
        sides: 5,
        segments: 2,
        colorStart: twineCol,
        colorEnd: scaleVector(twineCol, 1.08),
      });
    }
  }
  appendClosedPole(soil, {
    start: [0, apexY - 0.048, 0],
    end: [0, apexY + 0.048, 0],
    radiusStart: poleR * 2.65,
    radiusEnd: poleR * 2.50,
    sides: 12,
    segments: 3,
    colorStart: twineCol,
    colorEnd: scaleVector(twineCol, 1.12),
  });

  const podTarget = clamp(Math.round(detailCount * options.podCountScale), 8, 26);
  const clustersPerPole = Math.max(3, Math.round(podTarget / poleCount));
  const leafRows = lod === 0 ? 7 : 5;
  const leafCols = lod === 0 ? 4 : 3;

  for (let p = 0; p < poleCount; p++) {
    const base = poleBases[p]!;
    const top = poleTops[p]!;
    const helixSteps = lod === 0 ? 24 : 14;
    const turns = options.isPea ? 3.6 : 3.2;

    let prevPt: Vector3Tuple = [base[0], 0.01, base[2]];
    const vineNodes: Vector3Tuple[] = [];
    for (let s = 1; s <= helixSteps; s++) {
      const t = (s / helixSteps) * 0.90;
      const spine = mixVectors(base, top, t);
      const hAng = t * turns * TAU + p * 1.5;
      const offsetR = poleR * 1.52;
      const curPt: Vector3Tuple = [
        spine[0] + Math.cos(hAng) * offsetR,
        spine[1],
        spine[2] + Math.sin(hAng) * offsetR,
      ];
      appendClosedPole(foliage, {
        start: prevPt,
        end: curPt,
        radiusStart: 0.0072 * (1 - t * 0.42),
        radiusEnd: 0.0072 * (1 - t * 0.45),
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

    for (let n = 0; n < vineNodes.length; n++) {
      const node = vineNodes[n]!;
      const outDir = normalizeVector([node[0], 0.20, node[2]]);
      const outAng = Math.atan2(outDir[2], outDir[0]) + (n % 2 === 0 ? 0.36 : -0.36);
      const leafSize = width * (options.isPea ? 0.088 : 0.105) * (0.86 + 0.24 * formFactor) * (0.88 + 0.22 * rand());

      for (const sideAng of [0, 0.84, -0.84]) {
        const la = outAng + sideAng;
        appendRoundedGardenLeaf(foliage, {
          origin: node,
          direction: normalizeVector([Math.cos(la), 0.18 - Math.abs(sideAng) * 0.10, Math.sin(la)]),
          length: leafSize * (sideAng === 0 ? 1.12 : 0.88),
          width: leafSize * (sideAng === 0 ? 0.88 : 0.72),
          rows: leafRows,
          cols: leafCols,
          apexRoundness: options.isPea ? 0.90 : 0.58,
          baseWidthRatio: 0.34,
          arch: 0.16,
          droop: 0.38,
          cup: 0.09,
          vFold: 0.08,
          ruffleAmp: 0.04,
          ruffleFreq: 3.5,
          colorBase: secondaryColor,
          colorTip: leafTip,
          windBase: 0.22,
          windTip: 0.76,
          seed: p * 13 + n * 3 + sideAng,
        });
      }

      if (lod < 2 && (options.extraTendrils ? n % 2 === 0 : n % 3 === 1)) {
        const tAng = outAng + (n % 2 === 0 ? 1.15 : -1.15);
        appendSpiralTendril(
          foliage,
          node,
          [Math.cos(tAng), 0.24, Math.sin(tAng)],
          width * (options.extraTendrils ? 0.135 : 0.095),
          options.extraTendrils ? 3.2 : 2.2,
          0.015,
          tendrilCol,
          lod === 0 ? 14 : 9,
        );
      }
    }

    for (let cl = 0; cl < clustersPerPole; cl++) {
      const nodeIdx = clamp(Math.floor(((cl + 0.5) / clustersPerPole) * vineNodes.length), 1, vineNodes.length - 1);
      const node = vineNodes[nodeIdx]!;
      const podsInCluster = lod === 2 ? 1 : options.isPea ? 2 : 2 + (cl % 2);
      const baseOutA = Math.atan2(node[2], node[0]);

      for (let pd = 0; pd < podsInCluster; pd++) {
        const podLen = height * options.podLenFactor * (0.90 + 0.22 * rand());
        const podR = podLen * options.podRadiusRatio;
        const outA = baseOutA + (pd - (podsInCluster - 1) * 0.5) * 0.44 + (cl % 2 === 0 ? 0.18 : -0.18);
        const reach = width * (0.055 + 0.025 * pd);

        const podStart: Vector3Tuple = [
          node[0] + Math.cos(outA) * reach,
          node[1] - 0.018,
          node[2] + Math.sin(outA) * reach,
        ];
        appendClosedPole(foliage, {
          start: node,
          end: podStart,
          radiusStart: 0.0028,
          radiusEnd: 0.0022,
          sides: 4,
          segments: 2,
          colorStart: secondaryColor,
          colorEnd: secondaryColor,
        });

        const podCurve: BezierPoints = {
          p0: podStart,
          p1: [podStart[0] + Math.cos(outA) * 0.045, podStart[1] - podLen * 0.32, podStart[2] + Math.sin(outA) * 0.045],
          p2: [podStart[0] + Math.cos(outA) * 0.062, podStart[1] - podLen * 0.72, podStart[2] + Math.sin(outA) * 0.062],
          p3: [podStart[0] + Math.cos(outA) * 0.018, podStart[1] - podLen, podStart[2] + Math.sin(outA) * 0.018],
        };

        appendCappedBezierTube(surface, {
          curve: podCurve,
          segments: lod === 0 ? 12 : 7,
          sides: lod === 0 ? 9 : 6,
          radiusStart: podR * 0.55,
          radiusEnd: podR * 0.34,
          colorStart: primaryColor,
          colorEnd: options.useYellowPods ? scaleVector(primaryColor, 1.12) : podLight,
          radiusProfile: t => {
            const envelope = Math.pow(Math.sin(t * Math.PI), 0.42);
            const seedFreq = options.isPea ? 5 : 6;
            const seedAmp = options.isPea ? 0.24 : 0.18;
            return envelope * (1 + seedAmp * Math.sin(t * Math.PI * seedFreq));
          },
          windStart: 0.25,
          windEnd: 0.68,
        });
      }
    }

    if (accentFactor > 0.2) {
      for (let fl = Math.max(0, vineNodes.length - 4); fl < vineNodes.length; fl++) {
        const node = vineNodes[fl]!;
        const outDir = normalizeVector([node[0], 0.35, node[2]]);
        appendSculptedStarFlower(petals, foliage, {
          center: addVectors(node, scaleVector(outDir, 0.042)),
          normal: outDir,
          radius: width * 0.032,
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

/** 17. Green Bean — green-pole-beans | purple-wax-beans | golden-butter-beans. */
function buildGreenBean(ctx: VegBuildContext): void {
  const isPurple = ctx.subType === 'purple-wax-beans';
  const isGolden = ctx.subType === 'golden-butter-beans';
  buildLegumeTrellisCore(ctx, {
    isPea: false,
    podLenFactor: isPurple ? 0.155 : isGolden ? 0.135 : 0.145,
    podRadiusRatio: isGolden ? 0.118 : 0.105,
    podCountScale: isPurple ? 1.12 : isGolden ? 0.96 : 1.0,
    useYellowPods: isGolden,
    extraTendrils: false,
  });
}

/** 18. Pea Plant — sugar-snap-peas | snow-pea-trellis | purple-podded-peas. */
function buildPeaPlant(ctx: VegBuildContext): void {
  const isSnow = ctx.subType === 'snow-pea-trellis';
  const isPurple = ctx.subType === 'purple-podded-peas';
  buildLegumeTrellisCore(ctx, {
    isPea: true,
    podLenFactor: isSnow ? 0.112 : isPurple ? 0.102 : 0.095,
    podRadiusRatio: isSnow ? 0.125 : 0.155,
    podCountScale: isPurple ? 1.14 : isSnow ? 0.94 : 1.0,
    useYellowPods: false,
    extraTendrils: true,
  });
}

export function generateVegetablePropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as VegetableVariant;
  const subType = recipe.parameters.subType ?? '';
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `veg:${variant}:${subType}`));

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const ctx: VegBuildContext = {
    recipe,
    subType,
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
    case 'broccoli':
      buildBroccoli(ctx);
      break;
    case 'cauliflower':
      buildCauliflower(ctx);
      break;
    case 'eggplant':
      buildEggplant(ctx);
      break;
    case 'bell-pepper':
      buildBellPepper(ctx);
      break;
    case 'lettuce':
      buildLettuce(ctx);
      break;
    case 'cabbage':
      buildCabbage(ctx);
      break;
    case 'kale':
      buildKale(ctx);
      break;
    case 'chard':
      buildChard(ctx);
      break;
    case 'carrot':
      buildCarrot(ctx);
      break;
    case 'beetroot':
      buildBeetroot(ctx);
      break;
    case 'radish':
      buildRadish(ctx);
      break;
    case 'potato':
      buildPotato(ctx);
      break;
    case 'onion':
      buildOnion(ctx);
      break;
    case 'garlic':
      buildGarlic(ctx);
      break;
    case 'green-bean':
      buildGreenBean(ctx);
      break;
    case 'pea-plant':
      buildPeaPlant(ctx);
      break;
    case 'cucumber':
    case 'zucchini':
    case 'okra':
    case 'jilo':
    case 'cassava':
    case 'sweet-potato':
    case 'spinach':
    case 'arugula':
    case 'watercress':
    case 'leek':
    case 'scallion':
    case 'artichoke':
    case 'asparagus':
      buildComplementaryVegetable(variant, ctx);
      break;
    default:
      buildLegumeOrGrainProp(variant, ctx) || buildWorldVegetableProp(variant, ctx);
      break;
  }

  const all = [surface, foliage, petals, soil].filter(buf => buf.positions.length > 0 && buf.indices.length > 0);
  alignMeshesToGround(all);
  return all;
}
