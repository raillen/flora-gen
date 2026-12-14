import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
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
  subtractVectors,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';

export type OrnamentalFlowerVariant =
  | 'orchid'
  | 'hibiscus'
  | 'bromeliad'
  | 'bird-of-paradise'
  | 'heliconia';

export interface OrnamentalPropBuildContext {
  readonly recipe: NaturePropRecipe;
  readonly subType: string;
  readonly lod: 0 | 1 | 2;
  readonly rng: () => number;
  readonly stemMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly foliageMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly petalsMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly surfaceMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly primaryColor: Vector3Tuple;
  readonly secondaryColor: Vector3Tuple;
  readonly accentColor: Vector3Tuple;
}

// Calibrated linear-space botanical colors (always convert sRGB -> linear before mixing)
const LIN_WARM_CREAM = srgbHexToLinear('#f6f0de');
const LIN_POLLEN_GOLD = srgbHexToLinear('#f0b618');
const LIN_DEEP_RUBY = srgbHexToLinear('#5c0a1c');
const LIN_SILVER_ROOT = srgbHexToLinear('#8d9986');
const LIN_WOOD_BARK = srgbHexToLinear('#5c412c');
const LIN_WOOD_DARK = srgbHexToLinear('#3d291a');
const LIN_LEAF_BRIGHT = srgbHexToLinear('#5ea036');
const LIN_SILVER_BAND = srgbHexToLinear('#adc2b4');
const LIN_LIME_TIP = srgbHexToLinear('#8cc438');
const LIN_SPATHE_PURPLE = srgbHexToLinear('#56344a');
const LIN_BLUE_TONGUE = srgbHexToLinear('#2448d6');
const LIN_GOLD_RIM = srgbHexToLinear('#f2c822');

function tintColor(color: ReadonlyVector3Tuple, factor: number): Vector3Tuple {
  return [
    clamp(color[0] * factor, 0, 1.25),
    clamp(color[1] * factor, 0, 1.25),
    clamp(color[2] * factor, 0, 1.25),
  ];
}

interface CurvedPetalOptions {
  readonly origin: Vector3Tuple;
  readonly forward: Vector3Tuple;
  readonly upHint: Vector3Tuple;
  readonly length: number;
  readonly maxWidth: number;
  readonly archUp: number;
  readonly tipReflex: number;
  readonly cupping: number;
  readonly widthProfile: (v: number) => number;
  readonly baseColor: ReadonlyVector3Tuple;
  readonly midColor: ReadonlyVector3Tuple;
  readonly tipColor: ReadonlyVector3Tuple;
  readonly segsL: number;
  readonly segsW: number;
  readonly windBase: number;
  readonly windTip: number;
  readonly marginRuffle?: number;
  readonly ruffleFreq?: number;
  readonly tipRoundness?: number;
  readonly stripeColor?: ReadonlyVector3Tuple;
  readonly stripeMaskFn?: (u: number, v: number) => number;
  readonly seedPhase?: number;
}

/**
 * Doubly-curved botanical blade/petal/bract surface with finite-difference smooth normals,
 * optional ruffled margins, and custom color pattern masking (e.g., silver bromeliad bands,
 * hibiscus dark ruby throat, orchid painted labellum).
 */
function appendCurvedPetal(mesh: PlantMeshBuffers<PropMeshSlot>, opts: CurvedPetalOptions): void {
  const fwd = normalizeVector(opts.forward);
  const sideRaw = crossProduct(fwd, opts.upHint);
  const sideLen = Math.hypot(sideRaw[0], sideRaw[1], sideRaw[2]);
  const side = sideLen > 1e-5 ? normalizeVector(sideRaw) : createOrthonormalBasis(fwd).right;
  const up = normalizeVector(crossProduct(side, fwd));
  const start = mesh.positions.length / 3;

  const ruffle = opts.marginRuffle ?? 0;
  const ruffleFreq = opts.ruffleFreq ?? 10;
  const tipRound = opts.tipRoundness ?? 0;
  const phase = opts.seedPhase ?? 0;

  const evalLocal = (u: number, v: number): Vector3Tuple => {
    const s = (u - 0.5) * 2;
    const absS = Math.abs(s);
    const w = s * opts.maxWidth * 0.5 * opts.widthProfile(v);
    const roundPull = tipRound > 0 ? tipRound * v * v * s * s * opts.length : 0;
    const along = Math.max(0, opts.length * v - roundPull);
    const arch = opts.length * (opts.archUp * Math.sin(Math.PI * Math.pow(v, 0.85)) - opts.tipReflex * Math.pow(v, 2.2));
    const cup = opts.cupping * opts.maxWidth * (Math.pow(absS, 1.55) - 0.34) * Math.sin(Math.PI * clamp(v, 0.04, 0.96));
    const wave = ruffle > 0
      ? ruffle * opts.maxWidth * Math.pow(absS, 1.35) * Math.sin(v * Math.PI * ruffleFreq + phase + s * 2.4) * Math.sin(Math.PI * clamp(v, 0.08, 0.98))
      : 0;

    return addVectors(
      opts.origin,
      addVectors(
        scaleVector(fwd, along),
        addVectors(scaleVector(side, w), scaleVector(up, arch + cup + wave)),
      ),
    );
  };

  for (let i = 0; i <= opts.segsL; i++) {
    const v = i / opts.segsL;
    const baseGrad = v < 0.48
      ? mixVectors(opts.baseColor, opts.midColor, v / 0.48)
      : mixVectors(opts.midColor, opts.tipColor, (v - 0.48) / 0.52);
    const wind = lerp(opts.windBase, opts.windTip, v);

    for (let j = 0; j <= opts.segsW; j++) {
      const u = j / opts.segsW;
      const p = evalLocal(u, v);
      const du = 0.035;
      const dv = 0.035;
      const pU0 = evalLocal(clamp(u - du, 0, 1), v);
      const pU1 = evalLocal(clamp(u + du, 0, 1), v);
      const pV0 = evalLocal(u, clamp(v - dv, 0, 1));
      const pV1 = evalLocal(u, clamp(v + dv, 0, 1));
      const n = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));

      const midribShade = 1 - 0.055 * Math.exp(-Math.pow((u - 0.5) * 9, 2));
      let col = scaleVector(baseGrad, midribShade);

      if (opts.stripeColor && opts.stripeMaskFn) {
        const mask = clamp(opts.stripeMaskFn(u, v), 0, 1);
        if (mask > 0.01) {
          col = mixVectors(col, opts.stripeColor, mask);
        }
      }

      appendMeshVertex(mesh, p, n, u, v, col, wind);
    }
  }

  appendQuadGridIndices(mesh, start, opts.segsL, opts.segsW);
}

/**
 * 1. Orchid (Phalaenopsis, Cattleya, Dendrobium)
 * Sculpted zygomorphic orchid blooms (3 sepals, 2 broad lateral wings, 3-lobed painted labellum
 * + central column) along arching flower spikes, paired with fleshy basal leaves or ribbed
 * pseudobulbs / jointed dendrobium canes and silvery aerial velamen roots.
 */
function buildOrchid(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isCattleya = subType === 'cattleya-royal';
  const isDendrobium = subType === 'dendrobium-nobile';

  const leafBase = tintColor(secondaryColor, 0.72);
  const leafTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.24);
  const stemStart = tintColor(secondaryColor, 0.68);
  const stemTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.16);
  const petalBase = isCattleya
    ? tintColor(primaryColor, 0.78)
    : isDendrobium
      ? mixVectors(LIN_WARM_CREAM, primaryColor, 0.35)
      : mixVectors(primaryColor, LIN_WARM_CREAM, 0.18);
  const petalTip = isDendrobium
    ? primaryColor
    : mixVectors(primaryColor, LIN_WARM_CREAM, 0.12);
  const lipColor = accentColor;
  const throatGold = isCattleya ? accentColor : LIN_POLLEN_GOLD;

  const segsL = lod === 0 ? 6 : lod === 1 ? 4 : 3;
  const segsW = lod === 0 ? 4 : 2;

  const appendOrchidBloom = (
    center: Vector3Tuple,
    facing: Vector3Tuple,
    diam: number,
    windW: number,
    phase: number,
  ): void => {
    const fwd = normalizeVector(facing);
    const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
    const right = normalizeVector(crossProduct(worldUp, fwd));
    const up = normalizeVector(crossProduct(fwd, right));
    const rad = diam * 0.5;

    // 3 Back Sepals (1 dorsal pointing up, 2 lower lateral sepals angled down-out)
    const sepalAngles = [Math.PI * 0.5, -Math.PI * 0.24, -Math.PI * 0.76];
    for (let s = 0; s < sepalAngles.length; s++) {
      const ang = sepalAngles[s]!;
      const radial = addVectors(scaleVector(right, Math.cos(ang)), scaleVector(up, Math.sin(ang)));
      const sDir = normalizeVector(addVectors(scaleVector(radial, 0.94), scaleVector(fwd, isCattleya ? 0.14 : 0.26)));
      appendCurvedPetal(petalsMesh, {
        origin: addVectors(center, scaleVector(fwd, -rad * 0.06)),
        forward: sDir,
        upHint: fwd,
        length: rad * (isCattleya ? 1.18 : 1.04),
        maxWidth: rad * (isCattleya ? 0.56 : 0.78),
        archUp: 0.10,
        tipReflex: isCattleya ? 0.20 : 0.12,
        cupping: 0.18,
        widthProfile: v =>
          v < 0.62
            ? 0.22 + 0.78 * Math.pow(Math.sin((v / 0.62) * Math.PI * 0.5), 0.75)
            : Math.sqrt(Math.max(0.001, 1 - Math.pow((v - 0.62) / 0.38, 2))),
        baseColor: mixVectors(petalBase, throatGold, 0.14),
        midColor: petalBase,
        tipColor: petalTip,
        segsL: Math.max(4, segsL),
        segsW: Math.max(3, segsW),
        windBase: windW,
        windTip: windW,
        tipRoundness: 0.22,
      });
    }

    // 2 Broad Rounded Butterfly Wing Petals (classic moth silhouette in Phalaenopsis, ruffled broad wings in Cattleya)
    for (const sideSign of [-1, 1] as const) {
      const wingAng = sideSign > 0 ? 0.12 : Math.PI - 0.12;
      const radial = addVectors(scaleVector(right, Math.cos(wingAng)), scaleVector(up, Math.sin(wingAng)));
      const wDir = normalizeVector(addVectors(scaleVector(radial, 0.88), scaleVector(fwd, 0.38)));
      appendCurvedPetal(petalsMesh, {
        origin: addVectors(center, scaleVector(fwd, 0.003)),
        forward: wDir,
        upHint: fwd,
        length: rad * (isCattleya ? 1.24 : 1.10),
        maxWidth: rad * (isCattleya ? 1.08 : isDendrobium ? 0.78 : 1.26),
        archUp: 0.14,
        tipReflex: isCattleya ? 0.16 : 0.06,
        cupping: 0.20,
        marginRuffle: isCattleya ? 0.13 : 0.03,
        ruffleFreq: isCattleya ? 9 : 6,
        seedPhase: phase + sideSign,
        widthProfile: v =>
          v < 0.64
            ? 0.24 + 0.76 * Math.pow(Math.sin((v / 0.64) * Math.PI * 0.5), 0.70)
            : Math.sqrt(Math.max(0.001, 1 - Math.pow((v - 0.64) / 0.36, 2))),
        baseColor: petalBase,
        midColor: petalBase,
        tipColor: petalTip,
        segsL: Math.max(5, segsL + 1),
        segsW: Math.max(3, segsW + 1),
        windBase: windW,
        windTip: windW,
        tipRoundness: isCattleya ? 0.20 : 0.30,
      });
    }

    // Iconic Sculpted 3-Lobed Painted Labellum (Lip) protruding forward & downward
    const lipDir = normalizeVector(addVectors(scaleVector(fwd, 0.78), scaleVector(up, -0.58)));
    appendCurvedPetal(petalsMesh, {
      origin: addVectors(center, scaleVector(fwd, rad * 0.06)),
      forward: lipDir,
      upHint: up,
      length: rad * (isCattleya ? 1.12 : 0.78),
      maxWidth: rad * (isCattleya ? 0.98 : 0.58),
      archUp: isCattleya ? 0.26 : 0.18,
      tipReflex: isCattleya ? 0.36 : 0.28,
      cupping: isCattleya ? 0.52 : 0.36,
      marginRuffle: isCattleya ? 0.20 : 0.08,
      ruffleFreq: 11,
      seedPhase: phase * 1.7,
      widthProfile: v => {
        if (isCattleya) {
          return 0.26 + 0.74 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.62));
        }
        // Classic Phalaenopsis/Dendrobium 3-lobed moth lip
        const sideLobes = Math.exp(-Math.pow((v - 0.34) / 0.20, 2)) * 0.95;
        const midLobe = Math.sin(Math.PI * clamp(v, 0.02, 0.98)) * 0.72;
        return clamp(Math.max(sideLobes, midLobe), 0.12, 1.0);
      },
      baseColor: isCattleya ? throatGold : isDendrobium ? lipColor : mixVectors(throatGold, lipColor, 0.45),
      midColor: isCattleya ? mixVectors(primaryColor, lipColor, 0.45) : lipColor,
      tipColor: isCattleya ? tintColor(primaryColor, 0.70) : tintColor(lipColor, 0.85),
      stripeColor: isCattleya ? throatGold : LIN_POLLEN_GOLD,
      stripeMaskFn: (u, v) => {
        const s = Math.abs((u - 0.5) * 2);
        return v < 0.62 ? clamp((1 - s * 1.8) * (1 - v / 0.62) * 0.85, 0, 1) : 0;
      },
      segsL,
      segsW,
      windBase: windW,
      windTip: windW,
    });

    // Central waxy Orchid Column (Gynostemium) tucked above the labellum throat
    appendSeamlessLatheSolid(petalsMesh, {
      center: addVectors(center, addVectors(scaleVector(fwd, rad * 0.18), scaleVector(up, rad * 0.06))),
      axis: fwd,
      height: rad * 0.34,
      rings: 4,
      sides: 6,
      radiusFn: t => rad * 0.11 * Math.sin(Math.PI * Math.pow(clamp(t, 0.05, 0.98), 0.7)),
      colorFn: t => mixVectors(LIN_WARM_CREAM, throatGold, t * 0.65),
      wind: windW,
    });
  };

  if (isDendrobium) {
    // Dendrobium nobile: cluster of upright segmented green canes with pairs of lateral blooms along upper nodes
    const caneCount = clamp(Math.round(depth) + 2, 3, 6);
    for (let c = 0; c < caneCount; c++) {
      const az = (c / caneCount) * TAU + (rng() - 0.5) * 0.35;
      const baseR = c === 0 ? 0.008 : 0.028 + rng() * 0.032;
      const caneH = height * (c === 0 ? 1.0 : lerp(0.68, 0.94, rng()));
      const spread = width * (c === 0 ? 0.14 : lerp(0.24, 0.46, rng()));
      const bx = Math.cos(az) * baseR;
      const bz = Math.sin(az) * baseR;
      const tx = bx + Math.cos(az) * spread;
      const tz = bz + Math.sin(az) * spread;

      const curve: BezierPoints = {
        p0: [bx, 0, bz],
        p1: [lerp(bx, tx, 0.25), caneH * 0.35, lerp(bz, tz, 0.25)],
        p2: [lerp(bx, tx, 0.72), caneH * 0.74, lerp(bz, tz, 0.72)],
        p3: [tx, caneH, tz],
      };

      const caneR = clamp(height * 0.015, 0.007, 0.013);
      const nodes = lod === 0 ? 8 : 6;
      appendCappedBezierTube(stemMesh, {
        curve,
        segments: lod === 0 ? 14 : 9,
        sides: lod === 0 ? 7 : 5,
        radiusStart: caneR * 0.85,
        radiusEnd: caneR * 0.62,
        colorStart: stemStart,
        colorEnd: stemTip,
        radiusProfile: t => {
          const seg = (t * nodes) % 1;
          const nodeBump = Math.exp(-Math.pow((seg - 0.5) / 0.10, 2)) * 0.24;
          return 0.88 + 0.18 * Math.sin(t * Math.PI) + nodeBump;
        },
        windStart: 0,
        windEnd: 0.72,
      });

      // Alternating strap leaves on lower & upper nodes + dense lateral bloom pairs along mid/upper cane
      const bloomNodes = lod === 0 ? 5 : lod === 1 ? 4 : 3;
      for (let n = 0; n < bloomNodes; n++) {
        const nt = lerp(0.24, 0.92, n / Math.max(1, bloomNodes - 1));
        const sample = sampleBezierPoint(curve, nt);
        const sideAng = az + (n % 2 === 0 ? 0.45 : -0.45) + (n * Math.PI * 0.5);
        const leafDir = normalizeVector([Math.cos(sideAng) * 0.92, 0.28, Math.sin(sideAng) * 0.92]);
        appendHighResBotanicalLeaf(foliageMesh, {
          origin: sample.position,
          direction: leafDir,
          length: height * lerp(0.22, 0.14, nt),
          width: height * 0.055,
          shape: 'lanceolate',
          rows: lod === 0 ? 6 : 4,
          cols: lod === 0 ? 4 : 2,
          arch: 0.14,
          droop: 0.22,
          cup: 0.12,
          vFold: 0.10,
          colorBase: leafBase,
          colorTip: leafTip,
          windBase: nt * 0.5,
          windTip: clamp(nt * 0.7 + 0.2, 0, 1),
        });

        if (nt > 0.35 && accentFactor > 0.25) {
          for (const pair of [-1, 1] as const) {
            const fAng = sideAng + pair * 1.15;
            const pedEnd = addVectors(sample.position, [Math.cos(fAng) * 0.036, 0.012, Math.sin(fAng) * 0.036]);
            appendClosedPole(stemMesh, {
              start: sample.position,
              end: pedEnd,
              radiusStart: 0.0028,
              radiusEnd: 0.0020,
              sides: 4,
              segments: 1,
              colorStart: stemTip,
              colorEnd: stemTip,
              capStart: false,
              capEnd: false,
              windStart: nt * 0.6,
              windEnd: nt * 0.72,
            });
            const bloomDiam = clamp(width * 0.24, 0.075, 0.125) * (0.86 + rng() * 0.24);
            appendOrchidBloom(
              pedEnd,
              normalizeVector([Math.cos(fAng) * 0.92, 0.34, Math.sin(fAng) * 0.92]),
              bloomDiam,
              nt * 0.75,
              c * 3.1 + n * 1.9 + pair,
            );
          }
        }
      }
    }
    return;
  }

  // Phalaenopsis or Cattleya basal structure:
  // 1. Silvery aerial velamen roots arching softly over y = 0
  const rootCount = lod === 0 ? 6 : 4;
  for (let r = 0; r < rootCount; r++) {
    const az = (r / rootCount) * TAU + 0.35 + (rng() - 0.5) * 0.4;
    const rLen = width * lerp(0.18, 0.30, rng());
    const rCurve: BezierPoints = {
      p0: [Math.cos(az) * 0.012, 0.024, Math.sin(az) * 0.012],
      p1: [Math.cos(az) * rLen * 0.42, 0.038 + rng() * 0.018, Math.sin(az) * rLen * 0.42],
      p2: [Math.cos(az) * rLen * 0.78, 0.014, Math.sin(az) * rLen * 0.78],
      p3: [Math.cos(az) * rLen, 0.004, Math.sin(az) * rLen],
    };
    appendCappedBezierTube(stemMesh, {
      curve: rCurve,
      segments: 5,
      sides: 5,
      radiusStart: 0.0042,
      radiusEnd: 0.0028,
      colorStart: LIN_SILVER_ROOT,
      colorEnd: mixVectors(LIN_SILVER_ROOT, stemTip, 0.35),
      windStart: 0,
      windEnd: 0.02,
    });
  }

  if (isCattleya) {
    // Ribbed fleshy club-shaped pseudobulbs crowned by thick leathery leaves
    const bulbCount = clamp(Math.round(depth) + 2, 3, 5);
    for (let b = 0; b < bulbCount; b++) {
      const az = (b / bulbCount) * TAU + 0.4;
      const dist = b === 0 ? 0.012 : 0.038 + rng() * 0.022;
      const bulbH = height * lerp(0.24, 0.34, rng());
      const bulbR = clamp(width * 0.048, 0.014, 0.026);
      const tilt = b === 0 ? 0.08 : 0.24;
      const axis = normalizeVector([Math.cos(az) * tilt, 1, Math.sin(az) * tilt]);
      const basePos: Vector3Tuple = [Math.cos(az) * dist, bulbH * 0.48, Math.sin(az) * dist];

      appendSeamlessLatheSolid(stemMesh, {
        center: basePos,
        axis,
        height: bulbH,
        rings: lod === 0 ? 8 : 5,
        sides: lod === 0 ? 10 : 6,
        radiusFn: (t, a) => bulbR * Math.sin(Math.PI * Math.pow(clamp(t, 0.02, 0.98), 0.72)) * (0.94 + 0.08 * Math.cos(a * 5)),
        colorFn: t => mixVectors(stemStart, stemTip, t),
        wind: 0.04,
      });

      const topPos = addVectors(basePos, scaleVector(axis, bulbH * 0.46));
      for (let l = 0; l < 2; l++) {
        const lAng = az + (l === 0 ? 0.35 : -0.65);
        const lDir = normalizeVector([Math.cos(lAng) * 0.72, 0.68, Math.sin(lAng) * 0.72]);
        appendHighResBotanicalLeaf(foliageMesh, {
          origin: topPos,
          direction: lDir,
          length: height * lerp(0.32, 0.42, rng()),
          width: width * 0.18,
          shape: 'ovate',
          rows: lod === 0 ? 7 : 5,
          cols: lod === 0 ? 4 : 2,
          arch: 0.16,
          droop: 0.28,
          cup: 0.14,
          vFold: 0.14,
          colorBase: leafBase,
          colorTip: leafTip,
          windBase: 0.08,
          windTip: 0.34,
        });
      }
    }
  } else {
    // Phalaenopsis: broad thick glossy oblong basal leaves fanning cleanly in two alternating ranks
    const leafCount = lod === 0 ? 6 : 4;
    for (let l = 0; l < leafCount; l++) {
      const rankSign = l % 2 === 0 ? 1 : -1;
      const tier = Math.floor(l / 2);
      const yaw = (rankSign > 0 ? 0.18 : Math.PI + 0.18) + (tier - 0.5) * 0.42 + (rng() - 0.5) * 0.18;
      const pitch = lerp(0.18, 0.56, l / Math.max(1, leafCount - 1));
      const leafDir = normalizeVector([Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]);
      const leafLen = width * lerp(0.56, 0.40, tier / 3) * (0.9 + rng() * 0.18);
      appendCurvedPetal(foliageMesh, {
        origin: [Math.cos(yaw) * 0.010, 0.016 + tier * 0.013, Math.sin(yaw) * 0.010],
        forward: leafDir,
        upHint: [0, 1, 0],
        length: leafLen,
        maxWidth: leafLen * 0.56,
        archUp: 0.16,
        tipReflex: 0.34,
        cupping: 0.18,
        widthProfile: v =>
          v < 0.72
            ? 0.34 + 0.66 * Math.pow(Math.sin((v / 0.72) * Math.PI * 0.5), 0.65)
            : Math.sqrt(Math.max(0.001, 1 - Math.pow((v - 0.72) / 0.28, 2))),
        baseColor: leafBase,
        midColor: secondaryColor,
        tipColor: leafTip,
        segsL: lod === 0 ? 8 : 5,
        segsW: lod === 0 ? 5 : 3,
        windBase: 0.03,
        windTip: 0.24,
        tipRoundness: 0.28,
      });
    }
  }

  // 2. Graceful arching flower spikes with cascading blooms + unopened apical flower buds
  const spikeCount = clamp(Math.round(depth), 1, 4);
  const bloomsPerSpike = isCattleya
    ? clamp(Math.round(detailCount * 0.45), 2, 4)
    : clamp(Math.round(detailCount * (lod === 2 ? 0.6 : 1)), 4, 10);

  for (let s = 0; s < spikeCount; s++) {
    const az = s === 0 ? 0.38 : (s / spikeCount) * TAU + 0.52 + (rng() - 0.5) * 0.32 * irregularity;
    const spikeH = height * (s === 0 ? 1.0 : lerp(0.76, 0.92, rng()));
    const cascadeReach = width * (isCattleya ? 0.34 : lerp(0.58, 0.86, formFactor));
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);

    const curve: BezierPoints = isCattleya
      ? {
          p0: [cosA * 0.014, height * 0.24, sinA * 0.014],
          p1: [cosA * cascadeReach * 0.35, spikeH * 0.65, sinA * cascadeReach * 0.35],
          p2: [cosA * cascadeReach * 0.72, spikeH * 0.92, sinA * cascadeReach * 0.72],
          p3: [cosA * cascadeReach, spikeH * 0.96, sinA * cascadeReach],
        }
      : {
          p0: [cosA * 0.012, 0.022, sinA * 0.012],
          p1: [cosA * cascadeReach * 0.16, spikeH * 0.74, sinA * cascadeReach * 0.16],
          p2: [cosA * cascadeReach * 0.64, spikeH * 1.12, sinA * cascadeReach * 0.64],
          p3: [cosA * cascadeReach * 1.08, spikeH * 0.72, sinA * cascadeReach * 1.08],
        };

    const spikeR = clamp(height * 0.0082, 0.0032, 0.0068);
    appendCappedBezierTube(stemMesh, {
      curve,
      segments: lod === 0 ? 14 : 9,
      sides: lod === 0 ? 6 : 5,
      radiusStart: spikeR,
      radiusEnd: spikeR * 0.42,
      colorStart: stemStart,
      colorEnd: stemTip,
      windStart: 0.04,
      windEnd: 0.88,
    });

    const spikeRight: Vector3Tuple = [-sinA, 0, cosA];
    const baseDiam = clamp(width * (isCattleya ? 0.44 : 0.30), 0.095, 0.21);

    for (let b = 0; b < bloomsPerSpike; b++) {
      const frac = b / Math.max(1, bloomsPerSpike - 1);
      const t = isCattleya ? lerp(0.68, 0.98, frac) : lerp(0.46, 0.92, frac);
      const sample = sampleBezierPoint(curve, t);
      const sideSign = b % 2 === 0 ? 1 : -1;
      const pedLen = baseDiam * (isCattleya ? 0.42 : 0.32);
      const pedDir = normalizeVector(
        addVectors(
          scaleVector(spikeRight, sideSign * (isCattleya ? 0.62 : 0.56)),
          [cosA * 0.56, isCattleya ? 0.46 : -0.18, sinA * 0.56],
        ),
      );
      const bloomPos = addVectors(sample.position, scaleVector(pedDir, pedLen));

      appendClosedPole(stemMesh, {
        start: sample.position,
        end: bloomPos,
        radiusStart: spikeR * 0.52,
        radiusEnd: spikeR * 0.36,
        sides: 4,
        segments: 2,
        colorStart: stemTip,
        colorEnd: stemTip,
        windStart: t * 0.72,
        windEnd: t * 0.88,
      });

      const isTerminalBud = !isCattleya && b === bloomsPerSpike - 1 && accentFactor < 0.98;
      if (isTerminalBud) {
        appendSeamlessLatheSolid(petalsMesh, {
          center: bloomPos,
          axis: pedDir,
          height: baseDiam * 0.36,
          rings: 5,
          sides: 7,
          radiusFn: rt => baseDiam * 0.14 * Math.sin(Math.PI * Math.pow(rt, 0.72)),
          colorFn: rt => mixVectors(stemTip, petalBase, clamp(rt * 1.4, 0, 1)),
          wind: 0.90,
        });
      } else {
        const bloomDiam = baseDiam * lerp(1.06, 0.78, frac);
        const faceDir = normalizeVector([
          cosA * 0.72 + spikeRight[0] * sideSign * 0.48,
          isCattleya ? 0.36 : 0.18 - frac * 0.22,
          sinA * 0.72 + spikeRight[2] * sideSign * 0.48,
        ]);
        appendOrchidBloom(bloomPos, faceDir, bloomDiam, lerp(0.55, 0.92, frac), s * 4.1 + b * 2.3);
      }
    }
  }
}

/**
 * 2. Hibiscus (Hibiscus rosa-sinensis)
 * Woody branching tropical shrub (`surface` / `soil` oak bark), glossy ovate serrated leaves,
 * 5 broad overlapping velvety petals (or ruffled multi-layer double blooms), dark ruby throat,
 * iconic long protruding staminal column with golden pollen anthers + 5 velvet stigma pads,
 * and tightly spiraled flower buds.
 */
function buildHibiscus(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isDouble = subType === 'double-peach-hibiscus';
  const isSunset = subType === 'tropical-sunset-hibiscus';

  const barkDark = LIN_WOOD_DARK;
  const barkMid = LIN_WOOD_BARK;
  const leafBase = tintColor(secondaryColor, 0.74);
  const leafTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.26);
  const throatColor = isSunset ? accentColor : isDouble ? accentColor : LIN_DEEP_RUBY;
  const petalMid = primaryColor;
  const petalTip = mixVectors(primaryColor, LIN_WARM_CREAM, isDouble ? 0.18 : 0.08);
  const pollenCol = isSunset ? LIN_POLLEN_GOLD : isDouble ? LIN_POLLEN_GOLD : accentColor;

  const appendHibiscusBloom = (
    center: Vector3Tuple,
    axis: Vector3Tuple,
    diam: number,
    windW: number,
    phase: number,
  ): void => {
    const up = normalizeVector(axis);
    const frame = createOrthonormalBasis(up);
    const rad = diam * 0.5;

    // Green 5-pointed calyx + slender epicalyx bracts behind bloom
    for (let c = 0; c < 5; c++) {
      const a = (c / 5) * TAU + phase;
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const cDir = normalizeVector(addVectors(scaleVector(radial, 0.85), scaleVector(up, -0.28)));
      appendCurvedPetal(foliageMesh, {
        origin: addVectors(center, scaleVector(up, -rad * 0.08)),
        forward: cDir,
        upHint: up,
        length: rad * 0.56,
        maxWidth: rad * 0.24,
        archUp: 0.08,
        tipReflex: 0.22,
        cupping: 0.10,
        widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.70)) * (1 - 0.35 * v),
        baseColor: leafBase,
        midColor: secondaryColor,
        tipColor: leafTip,
        segsL: 3,
        segsW: 2,
        windBase: windW,
        windTip: windW,
      });
    }

    // 5 Broad Overlapping Silky Petals (+ 2 inner ruffled whorls for Double Peach Hibiscus!)
    const layers = isDouble ? (lod === 2 ? 2 : 3) : 1;
    for (let layer = 0; layer < layers; layer++) {
      const layerFrac = layers > 1 ? layer / (layers - 1) : 0;
      const count = layer === 0 ? 5 : layer === 1 ? 6 : 5;
      for (let p = 0; p < count; p++) {
        const a = (p / count) * TAU + phase + layer * 0.54;
        const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
        const pitch = isDouble ? lerp(0.20, 0.88, layerFrac) : 0.22 + (1 - accentFactor) * 0.55;
        const pDir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(up, Math.sin(pitch))));
        const pLen = rad * lerp(1.06, 0.64, layerFrac);
        const pW = rad * lerp(1.24, 0.80, layerFrac);
        appendCurvedPetal(petalsMesh, {
          origin: addVectors(center, addVectors(scaleVector(radial, rad * 0.06), scaleVector(up, layer * rad * 0.06))),
          forward: pDir,
          upHint: up,
          length: pLen,
          maxWidth: pW,
          archUp: 0.15,
          tipReflex: isDouble ? 0.16 : 0.20,
          cupping: 0.20,
          marginRuffle: isDouble ? 0.18 : 0.11,
          ruffleFreq: isDouble ? 10 : 8,
          seedPhase: phase + p * 1.3 + layer * 2.1,
          // Iconic broad obovate fan-shaped overlapping hibiscus saucer petal (rounded outer rim, never pointy!)
          widthProfile: v =>
            v < 0.70
              ? 0.16 + 0.84 * Math.pow(v / 0.70, 0.76)
              : Math.sqrt(Math.max(0.001, 1 - Math.pow((v - 0.70) / 0.30, 2))),
          baseColor: throatColor,
          midColor: petalMid,
          tipColor: petalTip,
          stripeColor: throatColor,
          stripeMaskFn: (u, v) => {
            const s = Math.abs((u - 0.5) * 2);
            const eye = clamp((0.36 - v) / 0.36, 0, 1);
            const rays = (0.5 + 0.5 * Math.cos(s * Math.PI * 6)) * clamp((0.52 - v) / 0.35, 0, 1);
            return clamp(eye * 0.92 + rays * 0.35, 0, 1);
          },
          segsL: lod === 0 ? 7 : 5,
          segsW: lod === 0 ? 5 : 3,
          windBase: windW,
          windTip: windW,
          tipRoundness: 0.28,
        });
      }
    }

    // Iconic Long Protruding Staminal Column + Golden Pollen Anthers + 5 Velvet Stigma Pads!
    const colLen = rad * (isDouble ? 0.92 : 1.32);
    const colTip = addVectors(center, scaleVector(up, colLen));
    const colMid = addVectors(center, addVectors(scaleVector(up, colLen * 0.55), scaleVector(frame.right, rad * 0.08)));
    appendCappedBezierTube(petalsMesh, {
      curve: { p0: center, p1: colMid, p2: mixVectors(colMid, colTip, 0.6), p3: colTip },
      segments: 6,
      sides: 6,
      radiusStart: rad * 0.068,
      radiusEnd: rad * 0.036,
      colorStart: throatColor,
      colorEnd: petalMid,
      windStart: windW,
      windEnd: windW,
    });

    // Golden pollen-dusted stamen tuft near upper third of the staminal column
    const antherCount = lod === 0 ? 12 : 7;
    for (let an = 0; an < antherCount; an++) {
      const t = lerp(0.58, 0.88, an / Math.max(1, antherCount - 1));
      const ang = an * GOLDEN_ANGLE + phase;
      const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
      const anchor = addVectors(center, scaleVector(up, colLen * t));
      const tip = addVectors(anchor, addVectors(scaleVector(radial, rad * 0.16), scaleVector(up, rad * 0.04)));
      appendSeamlessLatheSolid(petalsMesh, {
        center: tip,
        axis: radial,
        height: rad * 0.12,
        rings: 3,
        sides: 5,
        radiusFn: rt => rad * 0.055 * Math.sin(rt * Math.PI),
        colorFn: () => pollenCol,
        wind: windW,
      });
    }

    // 5 Velvet crimson/gold stigma pads crowning the very tip of the column
    for (let st = 0; st < 5; st++) {
      const ang = (st / 5) * TAU + phase;
      const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
      const padPos = addVectors(colTip, addVectors(scaleVector(radial, rad * 0.085), scaleVector(up, rad * 0.04)));
      appendSeamlessLatheSolid(petalsMesh, {
        center: padPos,
        axis: up,
        height: rad * 0.09,
        rings: 3,
        sides: 6,
        radiusFn: rt => rad * 0.055 * Math.sin(rt * Math.PI),
        colorFn: () => (isSunset ? throatColor : LIN_DEEP_RUBY),
        wind: windW,
      });
    }
  };

  // Woody trunk base grounded cleanly at y = 0 + lush spreading multi-stem shrub canopy
  const trunkH = height * 0.16;
  const trunkR = clamp(height * 0.028, 0.014, 0.032);
  appendClosedPole(surfaceMesh, {
    start: [0, 0, 0],
    end: [0, trunkH, 0],
    radiusStart: trunkR * 1.28,
    radiusEnd: trunkR * 0.84,
    sides: lod === 0 ? 8 : 6,
    segments: 4,
    colorStart: barkDark,
    colorEnd: barkMid,
    barkFlutes: 5,
    barkAmplitude: 0.10,
    windStart: 0,
    windEnd: 0.06,
  });

  const branchCount = clamp(Math.round(depth) + 3, 5, 9);
  const bloomTarget = clamp(Math.round(detailCount * (lod === 2 ? 0.6 : 1)), 4, 12);
  const bloomDiamBase = clamp(width * 0.25, 0.14, 0.23);

  for (let b = 0; b < branchCount; b++) {
    const az = b * GOLDEN_ANGLE + (rng() - 0.5) * 0.38 * irregularity;
    const isCenter = b < Math.max(2, Math.round(branchCount * 0.36));
    const reach = width * (isCenter ? lerp(0.16, 0.30, rng()) : lerp(0.32, 0.52, formFactor));
    const bH = height * (isCenter ? lerp(0.84, 1.0, rng()) : lerp(0.58, 0.86, rng()));
    const bx = Math.cos(az) * reach;
    const bz = Math.sin(az) * reach;
    const sway = (b % 2 === 0 ? 1 : -1) * reach * 0.16;
    const perpX = -Math.sin(az) * sway;
    const perpZ = Math.cos(az) * sway;

    const curve: BezierPoints = {
      p0: [Math.cos(az) * trunkR * 0.4, trunkH * 0.68, Math.sin(az) * trunkR * 0.4],
      p1: [bx * 0.34 + perpX, lerp(trunkH, bH, 0.34), bz * 0.34 + perpZ],
      p2: [bx * 0.72 - perpX * 0.5, lerp(trunkH, bH, 0.74), bz * 0.72 - perpZ * 0.5],
      p3: [bx, bH, bz],
    };

    const brR = trunkR * (isCenter ? 0.56 : 0.44);
    appendCappedBezierTube(surfaceMesh, {
      curve,
      segments: lod === 0 ? 8 : 5,
      sides: lod === 0 ? 6 : 5,
      radiusStart: brR,
      radiusEnd: brR * 0.28,
      colorStart: barkMid,
      colorEnd: mixVectors(barkMid, leafBase, 0.56),
      windStart: 0.06,
      windEnd: 0.68,
    });

    // Dense glossy ovate serrated hibiscus leaves clothing the entire shrub from low stems up to blooms
    const leafCount = lod === 0 ? 12 : lod === 1 ? 8 : 5;
    for (let l = 0; l < leafCount; l++) {
      const lt = lerp(0.14, 0.94, l / Math.max(1, leafCount - 1));
      const sample = sampleBezierPoint(curve, lt);
      const lYaw = az + l * GOLDEN_ANGLE * 0.68 + (rng() - 0.5) * 0.35;
      const lDir = normalizeVector([Math.cos(lYaw) * 0.92, lerp(0.10, 0.46, lt), Math.sin(lYaw) * 0.92]);
      const lLen = clamp(width * 0.21, 0.10, 0.19) * lerp(1.16, 0.72, lt);
      appendHighResBotanicalLeaf(foliageMesh, {
        origin: sample.position,
        direction: lDir,
        length: lLen,
        width: lLen * 0.78,
        shape: 'serrated',
        rows: lod === 0 ? 6 : 4,
        cols: lod === 0 ? 4 : 2,
        arch: 0.16,
        droop: 0.26,
        cup: 0.08,
        vFold: 0.10,
        colorBase: leafBase,
        colorTip: leafTip,
        windBase: lt * 0.5,
        windTip: clamp(lt * 0.7 + 0.22, 0, 1),
        splitSeed: b * 3.7 + l,
      });
    }

    // Terminal bloom + optional axillary bloom/spiraled bud
    if (b < bloomTarget) {
      const tip = sampleBezierPoint(curve, 1);
      const bloomAxis = normalizeVector([Math.cos(az) * 0.68, 0.72, Math.sin(az) * 0.68]);
      appendHibiscusBloom(tip.position, bloomAxis, bloomDiamBase * (0.88 + rng() * 0.22), 0.78, b * 1.9);
    }

    if (lod < 2 && b % 2 === 0) {
      const mid = sampleBezierPoint(curve, 0.70);
      const sideAz = az + (b % 4 === 0 ? 1.05 : -1.05);
      const subTip = addVectors(mid.position, [Math.cos(sideAz) * width * 0.14, height * 0.12, Math.sin(sideAz) * width * 0.14]);
      appendClosedPole(stemMesh, {
        start: mid.position,
        end: subTip,
        radiusStart: brR * 0.36,
        radiusEnd: brR * 0.22,
        sides: 4,
        segments: 2,
        colorStart: mixVectors(barkMid, leafBase, 0.5),
        colorEnd: leafBase,
        windStart: 0.45,
        windEnd: 0.74,
      });
      if (b < bloomTarget - 2) {
        appendHibiscusBloom(
          subTip,
          normalizeVector([Math.cos(sideAz) * 0.80, 0.58, Math.sin(sideAz) * 0.80]),
          bloomDiamBase * 0.82,
          0.76,
          b * 3.3 + 0.8,
        );
      } else {
        // Spiraled closed hibiscus bud
        appendSeamlessLatheSolid(petalsMesh, {
          center: addVectors(subTip, [0, 0.025, 0]),
          axis: normalizeVector([Math.cos(sideAz) * 0.4, 0.9, Math.sin(sideAz) * 0.4]),
          height: bloomDiamBase * 0.42,
          rings: 5,
          sides: 7,
          radiusFn: rt => bloomDiamBase * 0.13 * Math.sin(Math.PI * Math.pow(rt, 0.65)),
          colorFn: rt => mixVectors(leafBase, petalMid, clamp((rt - 0.18) * 1.5, 0, 1)),
          wind: 0.72,
        });
      }
    }
  }
}

/**
 * 3. Bromeliad (Guzmania Scarlet, Aechmea Silver Urn, Neoregelia Blush)
 * Architectural funnel/tank rosette of curved glossy strap leaves (silver cross-banded in Aechmea,
 * crimson-blushed center in Neoregelia) crowned by a vivid glowing 3D star or pyramidal torch
 * of overlapping pointed bracts and nestled florets.
 */
function buildBromeliad(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isAechmea = subType === 'aechmea-silver-urn';
  const isNeoregelia = subType === 'neoregelia-blush';

  const leafDark = tintColor(secondaryColor, 0.72);
  const leafMid = secondaryColor;
  const leafTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.22);
  const bractBase = tintColor(primaryColor, 0.76);
  const bractTip = isAechmea ? mixVectors(primaryColor, LIN_WARM_CREAM, 0.18) : mixVectors(primaryColor, accentColor, 0.22);

  const rosetteCount = clamp(Math.round(depth), 1, 3);

  const buildSingleBromeliad = (
    offset: Vector3Tuple,
    scale: number,
    phase: number,
  ): void => {
    const rad = width * 0.50 * scale;
    const h = height * scale;
    const leafCount = clamp(Math.round(detailCount * (lod === 2 ? 0.58 : 1)), 12, 26);

    // 1. Tight overlapping funnel rosette of glossy strap leaves emerging from y = 0
    for (let i = 0; i < leafCount; i++) {
      const frac = i / Math.max(1, leafCount - 1); // 0 = outer arching, 1 = inner upright tank
      const yaw = i * GOLDEN_ANGLE + phase + (rng() - 0.5) * 0.16 * irregularity;
      const pitch = isNeoregelia
        ? lerp(0.18, 0.68, frac)
        : lerp(0.24, 1.04, Math.pow(frac, 0.88));
      const leafDir = normalizeVector([Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]);
      const leafLen = rad * lerp(1.18, 0.68, frac) * (0.92 + rng() * 0.14);
      const leafW = rad * lerp(0.32, 0.20, frac);
      const ringR = lerp(0.024, 0.008, frac) * scale;
      const origin: Vector3Tuple = [
        offset[0] + Math.cos(yaw) * ringR,
        offset[1] + 0.006 + frac * 0.042 * scale,
        offset[2] + Math.sin(yaw) * ringR,
      ];

      // Neoregelia has its iconic glowing crimson-magenta blush across the inner rosette heart!
      const isInnerBlush = isNeoregelia && frac > 0.42;
      const baseC = isInnerBlush
        ? mixVectors(leafDark, primaryColor, clamp((frac - 0.42) / 0.45, 0, 0.92))
        : leafDark;
      const midC = isInnerBlush && frac > 0.66
        ? mixVectors(leafMid, primaryColor, clamp((frac - 0.62) / 0.34, 0, 0.88))
        : leafMid;

      appendCurvedPetal(foliageMesh, {
        origin,
        forward: leafDir,
        upHint: [0, 1, 0],
        length: leafLen,
        maxWidth: leafW,
        archUp: lerp(0.24, 0.14, frac) * (0.8 + 0.35 * formFactor),
        tipReflex: isNeoregelia ? lerp(0.32, 0.12, frac) : lerp(0.46, 0.14, frac),
        cupping: 0.32,
        widthProfile: v =>
          (0.42 + 0.58 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.66))) * (1 - Math.pow(v, 3.0)),
        baseColor: baseC,
        midColor: midC,
        tipColor: isNeoregelia ? mixVectors(leafTip, primaryColor, 0.22) : leafTip,
        stripeColor: isAechmea ? LIN_SILVER_BAND : undefined,
        stripeMaskFn: isAechmea
          ? (_u, v) => {
              const band = Math.sin(v * Math.PI * 14 + phase) * 0.5 + 0.5;
              return smoothBand(band, 0.46, 0.88) * 0.62;
            }
          : undefined,
        segsL: lod === 0 ? 8 : 5,
        segsW: lod === 0 ? 4 : 2,
        windBase: 0.02,
        windTip: lerp(0.36, 0.18, frac),
        tipRoundness: 0.04,
      });
    }

    // 2. Central Scape & Vivid Inflorescence Bracts
    if (isNeoregelia) {
      // Nestled ring of tiny lilac-violet star florets gleaming inside the crimson cup tank
      const floretCount = lod === 0 ? 12 : 7;
      for (let f = 0; f < floretCount; f++) {
        const a = f * GOLDEN_ANGLE + phase;
        const dist = rad * (0.06 + (f / floretCount) * 0.16);
        const fPos: Vector3Tuple = [
          offset[0] + Math.cos(a) * dist,
          offset[1] + h * 0.34,
          offset[2] + Math.sin(a) * dist,
        ];
        appendSeamlessLatheSolid(petalsMesh, {
          center: fPos,
          axis: [Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2],
          height: rad * 0.14,
          rings: 4,
          sides: 6,
          radiusFn: rt => rad * 0.055 * Math.sin(Math.PI * rt),
          colorFn: rt => mixVectors(LIN_WARM_CREAM, accentColor, rt),
          wind: 0.12,
        });
      }
      return;
    }

    // Slim green-to-crimson inner scape wrapped completely in spiraling clasping leaf-bracts!
    const scapeTopY = offset[1] + h * (isAechmea ? 0.58 : 0.48);
    appendClosedPole(stemMesh, {
      start: [offset[0], offset[1] + 0.02, offset[2]],
      end: [offset[0], scapeTopY, offset[2]],
      radiusStart: rad * 0.044,
      radiusEnd: rad * 0.028,
      sides: 7,
      segments: 4,
      colorStart: leafDark,
      colorEnd: mixVectors(leafMid, bractBase, 0.50),
      windStart: 0,
      windEnd: 0.18,
    });

    // Overlapping spiraling clasping sheathing bracts climbing the scape from green rosette into flaming crown
    const sheathCount = lod === 0 ? 12 : lod === 1 ? 8 : 6;
    for (let sh = 0; sh < sheathCount; sh++) {
      const st = sh / Math.max(1, sheathCount - 1);
      const sa = sh * GOLDEN_ANGLE + phase + 0.6;
      const sy = offset[1] + lerp(h * 0.08, scapeTopY - h * 0.02, st);
      const sPitch = lerp(1.18, 0.72, st);
      const sDir = normalizeVector([Math.cos(sa) * Math.cos(sPitch), Math.sin(sPitch), Math.sin(sa) * Math.cos(sPitch)]);
      const sLen = rad * lerp(0.40, 0.48, st);
      const colorMix = clamp((st - 0.35) / 0.65, 0, 1);
      const targetMesh = colorMix > 0.45 ? petalsMesh : foliageMesh;
      appendCurvedPetal(targetMesh, {
        origin: [offset[0] + Math.cos(sa) * rad * 0.032, sy, offset[2] + Math.sin(sa) * rad * 0.032],
        forward: sDir,
        upHint: [0, 1, 0],
        length: sLen,
        maxWidth: sLen * 0.34,
        archUp: 0.10,
        tipReflex: lerp(0.14, 0.24, st),
        cupping: 0.34,
        widthProfile: v =>
          (0.38 + 0.62 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72))) * (1 - Math.pow(v, 2.8)),
        baseColor: mixVectors(leafMid, bractBase, colorMix * 0.85),
        midColor: mixVectors(leafTip, primaryColor, colorMix),
        tipColor: mixVectors(leafTip, bractTip, clamp(colorMix * 1.15, 0, 1)),
        segsL: lod === 0 ? 5 : 3,
        segsW: 2,
        windBase: st * 0.12,
        windTip: st * 0.24,
      });
    }

    if (isAechmea) {
      // Aechmea fasciata: sculptural hot-pink pyramidal torch of spiny bracts + royal-blue buds!
      const bractCount = lod === 0 ? 22 : lod === 1 ? 15 : 10;
      const torchH = h * 0.42;
      for (let b = 0; b < bractCount; b++) {
        const frac = b / Math.max(1, bractCount - 1);
        const a = b * GOLDEN_ANGLE + phase;
        const y = scapeTopY - torchH * 0.14 + frac * torchH;
        const pitch = lerp(0.18, 1.18, Math.pow(frac, 0.92));
        const bDir = normalizeVector([Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)]);
        const bLen = rad * lerp(0.46, 0.18, frac) * accentFactor;
        appendCurvedPetal(petalsMesh, {
          origin: [offset[0] + Math.cos(a) * rad * 0.05, y, offset[2] + Math.sin(a) * rad * 0.05],
          forward: bDir,
          upHint: [0, 1, 0],
          length: bLen,
          maxWidth: bLen * 0.48,
          archUp: 0.12,
          tipReflex: 0.18,
          cupping: 0.24,
          widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72)) * (1 - 0.30 * v),
          baseColor: bractBase,
          midColor: primaryColor,
          tipColor: bractTip,
          segsL: lod === 0 ? 5 : 3,
          segsW: 2,
          windBase: 0.18,
          windTip: 0.34,
        });

        // Electric-blue nestled buds tucked into mid/upper pink bracts
        if (b % 2 === 0 && frac > 0.15 && frac < 0.85) {
          const budPos: Vector3Tuple = [
            offset[0] + Math.cos(a + 0.2) * rad * lerp(0.16, 0.08, frac),
            y + torchH * 0.04,
            offset[2] + Math.sin(a + 0.2) * rad * lerp(0.16, 0.08, frac),
          ];
          appendSeamlessLatheSolid(petalsMesh, {
            center: budPos,
            axis: bDir,
            height: rad * 0.12,
            rings: 3,
            sides: 6,
            radiusFn: rt => rad * 0.046 * Math.sin(rt * Math.PI),
            colorFn: rt => mixVectors(primaryColor, accentColor, clamp(rt * 1.3, 0, 1)),
            wind: 0.28,
          });
        }
      }
    } else {
      // Guzmania lingulata: dramatic flaming multi-tiered scarlet star rosette!
      const bractCount = lod === 0 ? 24 : lod === 1 ? 16 : 11;
      for (let b = 0; b < bractCount; b++) {
        const frac = b / Math.max(1, bractCount - 1);
        const a = b * GOLDEN_ANGLE + phase;
        const y = scapeTopY + frac * h * 0.16;
        const pitch = lerp(0.14, 1.32, Math.pow(frac, 0.86));
        const bDir = normalizeVector([Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)]);
        const bLen = rad * lerp(0.58, 0.22, frac) * (0.85 + 0.25 * accentFactor);
        const isGoldHeart = frac > 0.72;
        appendCurvedPetal(petalsMesh, {
          origin: [offset[0] + Math.cos(a) * rad * 0.03, y, offset[2] + Math.sin(a) * rad * 0.03],
          forward: bDir,
          upHint: [0, 1, 0],
          length: bLen,
          maxWidth: bLen * 0.36,
          archUp: 0.16,
          tipReflex: lerp(0.28, 0.05, frac),
          cupping: 0.28,
          widthProfile: v => 0.24 + 0.76 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72)) * (1 - 0.26 * v),
          baseColor: isGoldHeart ? primaryColor : bractBase,
          midColor: isGoldHeart ? mixVectors(primaryColor, accentColor, 0.55) : primaryColor,
          tipColor: isGoldHeart ? accentColor : bractTip,
          segsL: lod === 0 ? 6 : 4,
          segsW: lod === 0 ? 3 : 2,
          windBase: 0.16,
          windTip: 0.36,
        });
      }
    }
  };

  buildSingleBromeliad([0, 0, 0], 1.0, 0.2);
  for (let o = 1; o < rosetteCount; o++) {
    const a = (o / Math.max(1, rosetteCount - 1)) * Math.PI * 1.35 + 0.75;
    const dist = width * 0.34;
    buildSingleBromeliad([Math.cos(a) * dist, 0, Math.sin(a) * dist], 0.66 + (o % 2) * 0.08, o * 2.1);
  }
}

function smoothBand(value: number, edge0: number, edge1: number): number {
  const t = clamp((value - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Helper to sculpt a hollow 3D boat-shaped bract (spathe for Strelitzia or lobster claw for Heliconia). */
function appendBoatBract(
  petalsMesh: PlantMeshBuffers<PropMeshSlot>,
  lod: 0 | 1 | 2,
  origin: Vector3Tuple,
  forward: Vector3Tuple,
  upHint: Vector3Tuple,
  length: number,
  boatWidth: number,
  baseCol: ReadonlyVector3Tuple,
  midCol: ReadonlyVector3Tuple,
  tipCol: ReadonlyVector3Tuple,
  rimCol: ReadonlyVector3Tuple,
  windW: number,
): void {
  const fwd = normalizeVector(forward);
  const sideRaw = crossProduct(fwd, upHint);
  const side = Math.hypot(sideRaw[0], sideRaw[1], sideRaw[2]) > 1e-5
    ? normalizeVector(sideRaw)
    : createOrthonormalBasis(fwd).right;
  const up = normalizeVector(crossProduct(side, fwd));
  const segsL = lod === 0 ? 7 : 4;
  const segsW = lod === 0 ? 6 : 4;
  const start = petalsMesh.positions.length / 3;

  const evalBoat = (u: number, v: number): Vector3Tuple => {
    const s = (u - 0.5) * 2;
    const absS = Math.abs(s);
    const env = Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.62)) * (1 - 0.22 * v);
    const halfOpen = boatWidth * 0.52 * env;
    const depthKeel = boatWidth * 0.72 * env;
    const along = length * v;
    const localSide = s * halfOpen * (0.72 + 0.28 * absS);
    const localUp = -depthKeel * (1 - absS * absS) + length * 0.12 * Math.sin(v * Math.PI);
    return addVectors(
      origin,
      addVectors(
        scaleVector(fwd, along),
        addVectors(scaleVector(side, localSide), scaleVector(up, localUp)),
      ),
    );
  };

  for (let i = 0; i <= segsL; i++) {
    const v = i / segsL;
    const baseC = v < 0.65
      ? mixVectors(baseCol, midCol, v / 0.65)
      : mixVectors(midCol, tipCol, (v - 0.65) / 0.35);
    for (let j = 0; j <= segsW; j++) {
      const u = j / segsW;
      const absS = Math.abs((u - 0.5) * 2);
      const p = evalBoat(u, v);
      const pU0 = evalBoat(clamp(u - 0.04, 0, 1), v);
      const pU1 = evalBoat(clamp(u + 0.04, 0, 1), v);
      const pV0 = evalBoat(u, clamp(v - 0.04, 0, 1));
      const pV1 = evalBoat(u, clamp(v + 0.04, 0, 1));
      const n = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));
      const rimMask = clamp((absS - 0.70) / 0.30, 0, 1);
      const col = mixVectors(baseC, rimCol, rimMask * 0.85);
      appendMeshVertex(petalsMesh, p, n, u, v, col, windW);
    }
  }
  appendQuadGridIndices(petalsMesh, start, segsL, segsW);
}

/**
 * 4. Bird-of-Paradise (Strelitzia reginae | Strelitzia nicolai white | Mandela's Gold)
 * Interlocking distichous fan of tall paddle leaves on sturdy petioles + boat-shaped spathe beak
 * erupting with pointed bird-plumage crest sepals and arrow-shaped tongue!
 */
function buildBirdOfParadise(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isGiantWhite = subType === 'strelitzia-nicolai-white';
  const isMandelaGold = subType === 'mandela-gold-strelitzia';

  const leafBase = tintColor(secondaryColor, 0.72);
  const leafTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.22);
  const stemStart = tintColor(secondaryColor, 0.68);
  const stemEnd = mixVectors(secondaryColor, LIN_LIME_TIP, 0.18);

  const leafCount = clamp(Math.round((isGiantWhite ? detailCount * 1.15 : detailCount) * (lod === 2 ? 0.58 : 1)), 7, 18);
  for (let i = 0; i < leafCount; i++) {
    const frac = i / Math.max(1, leafCount - 1);
    const yaw = (i % 2 === 0 ? 0.15 : Math.PI + 0.15) + (frac - 0.5) * (isGiantWhite ? 0.82 : 1.15) + (rng() - 0.5) * 0.24 * irregularity;
    const petioleH = height * lerp(isGiantWhite ? 0.44 : 0.36, isGiantWhite ? 0.76 : 0.66, 0.5 + 0.5 * Math.sin(i * 1.9));
    const reach = width * lerp(0.22, isGiantWhite ? 0.60 : 0.54, frac * 0.7 + 0.3 * formFactor);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const petCurve: BezierPoints = {
      p0: [cosY * 0.025, 0, sinY * 0.025],
      p1: [cosY * reach * 0.22, petioleH * 0.45, sinY * reach * 0.22],
      p2: [cosY * reach * 0.66, petioleH * 0.86, sinY * reach * 0.66],
      p3: [cosY * reach, petioleH, sinY * reach],
    };

    const petR = clamp(height * (isGiantWhite ? 0.013 : 0.011), 0.006, 0.017);
    appendCappedBezierTube(stemMesh, {
      curve: petCurve,
      segments: lod === 0 ? 7 : 5,
      sides: lod === 0 ? 6 : 5,
      radiusStart: petR * 1.35,
      radiusEnd: petR * 0.62,
      colorStart: stemStart,
      colorEnd: stemEnd,
      windStart: 0,
      windEnd: 0.42,
    });

    const bladeStart = sampleBezierPoint(petCurve, 1).position;
    const bladeLen = height * (isGiantWhite ? 0.44 : 0.36) * (0.86 + rng() * 0.24);
    const bladeW = bladeLen * (isGiantWhite ? 0.40 : 0.32);
    const bladeDir = normalizeVector([cosY * 0.76, isGiantWhite ? 0.56 : 0.64, sinY * 0.76]);

    appendHighResBotanicalLeaf(foliageMesh, {
      origin: bladeStart,
      direction: bladeDir,
      length: bladeLen,
      width: bladeW,
      shape: isGiantWhite ? 'tropical-split' : 'ovate',
      rows: lod === 0 ? 8 : 5,
      cols: lod === 0 ? 5 : 3,
      arch: 0.22,
      droop: isGiantWhite ? 0.34 : 0.26,
      cup: 0.14,
      vFold: 0.16,
      colorBase: leafBase,
      colorTip: leafTip,
      midribColor: mixVectors(stemEnd, LIN_WARM_CREAM, 0.22),
      windBase: 0.38,
      windTip: 0.84,
      splitSeed: i * 4.3,
    });
  }

  const scapeCount = clamp(Math.round(depth) + (isMandelaGold ? 1 : 0), 2, 6);
  for (let s = 0; s < scapeCount; s++) {
    const az = (s / scapeCount) * TAU + 0.42 + (rng() - 0.5) * 0.28 * irregularity;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const scapeH = height * (s === 0 ? 0.98 : lerp(0.76, 0.94, rng()));
    const reach = width * (s === 0 ? 0.16 : lerp(0.22, 0.42, rng()));

    const tipPos: Vector3Tuple = [cosA * reach, scapeH, sinA * reach];
    appendCappedBezierTube(stemMesh, {
      curve: {
        p0: [cosA * 0.018, 0, sinA * 0.018],
        p1: [cosA * reach * 0.25, scapeH * 0.36, sinA * reach * 0.25],
        p2: [cosA * reach * 0.72, scapeH * 0.76, sinA * reach * 0.72],
        p3: tipPos,
      },
      segments: lod === 0 ? 9 : 6,
      sides: 6,
      radiusStart: 0.011,
      radiusEnd: 0.0068,
      colorStart: stemStart,
      colorEnd: stemEnd,
      windStart: 0,
      windEnd: 0.74,
    });

    const beakLen = clamp(height * (isGiantWhite ? 0.22 : 0.18), 0.16, 0.32);
    const beakDir = normalizeVector([cosA * 0.96, 0.16, sinA * 0.96]);
    appendBoatBract(
      petalsMesh,
      lod,
      addVectors(tipPos, scaleVector(beakDir, -beakLen * 0.14)),
      beakDir,
      [0, 1, 0],
      beakLen,
      beakLen * (isGiantWhite ? 0.34 : 0.28),
      isGiantWhite ? LIN_SPATHE_PURPLE : stemEnd,
      mixVectors(stemEnd, LIN_SPATHE_PURPLE, 0.55),
      LIN_SPATHE_PURPLE,
      mixVectors(LIN_SPATHE_PURPLE, primaryColor, 0.45),
      0.78,
    );

    const crestCount = isMandelaGold ? 5 : isGiantWhite ? 4 : (accentFactor > 0.45 ? 4 : 3);
    const sideVec: Vector3Tuple = [-sinA, 0, cosA];
    for (let f = 0; f < crestCount; f++) {
      const fFrac = f / Math.max(1, crestCount - 1);
      const anchor = addVectors(tipPos, scaleVector(beakDir, beakLen * lerp(0.14, 0.60, fFrac)));
      const splay = (f % 2 === 0 ? 1 : -1) * (isGiantWhite ? 0.24 : 0.16);
      const crestDir = normalizeVector(
        addVectors(
          addVectors(scaleVector(beakDir, lerp(-0.14, 0.48, fFrac)), [0, lerp(0.98, 0.78, fFrac), 0]),
          scaleVector(sideVec, splay),
        ),
      );
      appendCurvedPetal(petalsMesh, {
        origin: anchor,
        forward: crestDir,
        upHint: beakDir,
        length: beakLen * lerp(0.90, 0.66, fFrac),
        maxWidth: beakLen * (isGiantWhite ? 0.24 : 0.20),
        archUp: 0.14,
        tipReflex: 0.12,
        cupping: 0.30,
        widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72)) * (1 - 0.32 * v),
        baseColor: isGiantWhite ? LIN_WARM_CREAM : mixVectors(primaryColor, LIN_GOLD_RIM, 0.25),
        midColor: primaryColor,
        tipColor: isGiantWhite ? primaryColor : mixVectors(primaryColor, LIN_GOLD_RIM, 0.36),
        segsL: lod === 0 ? 6 : 4,
        segsW: 3,
        windBase: 0.78,
        windTip: 0.88,
      });
    }

    const tongueOrigin = addVectors(tipPos, addVectors(scaleVector(beakDir, beakLen * 0.32), [0, beakLen * 0.04, 0]));
    const tongueDir = normalizeVector(addVectors(scaleVector(beakDir, 0.92), [0, 0.38, 0]));
    appendCurvedPetal(petalsMesh, {
      origin: tongueOrigin,
      forward: tongueDir,
      upHint: [0, 1, 0],
      length: beakLen * 0.64,
      maxWidth: beakLen * 0.22,
      archUp: 0.08,
      tipReflex: 0.06,
      cupping: 0.38,
      widthProfile: v => {
        const arrowBarb = v < 0.35 ? Math.sin((v / 0.35) * Math.PI * 0.5) : 1 - (v - 0.35) / 0.65;
        return clamp(arrowBarb * 0.95 + 0.05, 0.04, 1.0);
      },
      baseColor: mixVectors(accentColor, LIN_BLUE_TONGUE, 0.45),
      midColor: accentColor,
      tipColor: tintColor(accentColor, 1.15),
      segsL: 5,
      segsW: 3,
      windBase: 0.80,
      windTip: 0.88,
    });
  }
}

/**
 * 5. Heliconia (Heliconia rostrata pendulous | Heliconia bihai upright | Heliconia psittacorum parakeet)
 * Lush radial clump of tropical banana-like leaves with sculptural zigzag lobster-claw bracts!
 */
function buildHeliconia(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, detailCount } = recipe.parameters;
  const isBihai = subType === 'heliconia-bihai';
  const isParakeet = subType === 'heliconia-psittacorum';

  const leafBase = tintColor(secondaryColor, 0.72);
  const leafTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.22);
  const stemStart = tintColor(secondaryColor, 0.68);
  const stemEnd = mixVectors(secondaryColor, LIN_LIME_TIP, 0.18);

  const leafCount = clamp(Math.round((isParakeet ? detailCount * 1.15 : detailCount) * (lod === 2 ? 0.58 : 1)), 7, 18);
  for (let i = 0; i < leafCount; i++) {
    const frac = i / Math.max(1, leafCount - 1);
    const yaw = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.30 * irregularity;
    const petioleH = height * lerp(isParakeet ? 0.28 : 0.36, isParakeet ? 0.56 : 0.66, 0.5 + 0.5 * Math.sin(i * 1.9));
    const reach = width * lerp(0.22, 0.52, frac * 0.7 + 0.3 * formFactor);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const petCurve: BezierPoints = {
      p0: [cosY * 0.025, 0, sinY * 0.025],
      p1: [cosY * reach * 0.22, petioleH * 0.45, sinY * reach * 0.22],
      p2: [cosY * reach * 0.66, petioleH * 0.86, sinY * reach * 0.66],
      p3: [cosY * reach, petioleH, sinY * reach],
    };

    const petR = clamp(height * (isParakeet ? 0.0085 : 0.011), 0.005, 0.014);
    appendCappedBezierTube(stemMesh, {
      curve: petCurve,
      segments: lod === 0 ? 7 : 5,
      sides: lod === 0 ? 6 : 5,
      radiusStart: petR * 1.35,
      radiusEnd: petR * 0.62,
      colorStart: stemStart,
      colorEnd: stemEnd,
      windStart: 0,
      windEnd: 0.42,
    });

    const bladeStart = sampleBezierPoint(petCurve, 1).position;
    const bladeLen = height * (isParakeet ? 0.40 : 0.46) * (0.86 + rng() * 0.24);
    const bladeW = bladeLen * (isParakeet ? 0.24 : 0.35);
    const bladeDir = normalizeVector([cosY * 0.76, isBihai ? 0.66 : 0.54, sinY * 0.76]);

    appendHighResBotanicalLeaf(foliageMesh, {
      origin: bladeStart,
      direction: bladeDir,
      length: bladeLen,
      width: bladeW,
      shape: isParakeet ? 'lanceolate' : 'tropical-split',
      rows: lod === 0 ? 8 : 5,
      cols: lod === 0 ? 5 : 3,
      arch: 0.22,
      droop: isBihai ? 0.26 : 0.38,
      cup: 0.14,
      vFold: 0.16,
      colorBase: leafBase,
      colorTip: leafTip,
      midribColor: mixVectors(stemEnd, LIN_WARM_CREAM, 0.22),
      windBase: 0.38,
      windTip: 0.84,
      splitSeed: i * 4.3,
    });
  }

  const scapeCount = clamp(Math.round(depth) + (isParakeet ? 2 : 0), 2, 7);
  for (let s = 0; s < scapeCount; s++) {
    const az = (s / scapeCount) * TAU + 0.42 + (rng() - 0.5) * 0.28 * irregularity;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const scapeH = height * (s === 0 ? 0.98 : lerp(0.76, 0.94, rng()));
    const reach = width * (s === 0 ? 0.16 : lerp(0.22, 0.42, rng()));

    if (isBihai || isParakeet) {
      const torchBase: Vector3Tuple = [cosA * reach, scapeH * (isParakeet ? 0.64 : 0.54), sinA * reach];
      const torchTop: Vector3Tuple = [cosA * (reach * 1.12), scapeH * 0.98, sinA * (reach * 1.12)];
      appendCappedBezierTube(stemMesh, {
        curve: {
          p0: [cosA * 0.02, 0, sinA * 0.02],
          p1: [cosA * reach * 0.35, scapeH * 0.26, sinA * reach * 0.35],
          p2: [cosA * reach * 0.78, scapeH * 0.46, sinA * reach * 0.78],
          p3: torchBase,
        },
        segments: 7,
        sides: 6,
        radiusStart: isParakeet ? 0.0085 : 0.013,
        radiusEnd: isParakeet ? 0.0052 : 0.0085,
        colorStart: stemStart,
        colorEnd: isParakeet ? primaryColor : stemEnd,
        windStart: 0,
        windEnd: 0.46,
      });

      const claws = isParakeet ? (lod === 0 ? 5 : 4) : (lod === 0 ? 7 : 5);
      const sideVec: Vector3Tuple = [-sinA, 0, cosA];
      let prevPt = torchBase;
      for (let c = 0; c < claws; c++) {
        const frac = c / Math.max(1, claws - 1);
        const zigSign = c % 2 === 0 ? 1 : -1;
        const pt = addVectors(mixVectors(torchBase, torchTop, frac), scaleVector(sideVec, zigSign * (isParakeet ? 0.012 : 0.020)));
        if (c > 0) {
          appendClosedPole(petalsMesh, {
            start: prevPt,
            end: pt,
            radiusStart: isParakeet ? 0.0048 : 0.0075,
            radiusEnd: isParakeet ? 0.0036 : 0.0058,
            sides: 5,
            segments: 1,
            colorStart: primaryColor,
            colorEnd: primaryColor,
            windStart: lerp(0.48, 0.80, frac),
            windEnd: lerp(0.52, 0.84, frac),
          });
        }
        const clawDir = normalizeVector(addVectors(scaleVector(sideVec, zigSign * (isParakeet ? 0.64 : 0.84)), [0, isParakeet ? 0.76 : 0.54, 0]));
        const clawLen = clamp(height * (isParakeet ? 0.14 : 0.19), 0.10, 0.28) * lerp(1.14, 0.56, frac);
        appendBoatBract(
          petalsMesh,
          lod,
          pt,
          clawDir,
          [0, 1, 0],
          clawLen,
          clawLen * (isParakeet ? 0.24 : 0.36),
          tintColor(primaryColor, 0.84),
          primaryColor,
          mixVectors(primaryColor, accentColor, isParakeet ? 0.58 : 0.25),
          accentColor,
          lerp(0.52, 0.86, frac),
        );
        prevPt = pt;
      }
    } else {
      // Heliconia rostrata: hanging zigzag chain of scarlet-gold lobster claws
      const topPos: Vector3Tuple = [cosA * reach, scapeH * 0.84, sinA * reach];
      const dropEnd: Vector3Tuple = [cosA * (reach + width * 0.22), scapeH * 0.30, sinA * (reach + width * 0.22)];
      const scapeCurve: BezierPoints = {
        p0: [cosA * 0.02, 0, sinA * 0.02],
        p1: [cosA * reach * 0.35, scapeH * 0.58, sinA * reach * 0.35],
        p2: [cosA * reach * 0.85, scapeH * 1.02, sinA * reach * 0.85],
        p3: topPos,
      };
      appendCappedBezierTube(stemMesh, {
        curve: scapeCurve,
        segments: lod === 0 ? 9 : 6,
        sides: 6,
        radiusStart: 0.011,
        radiusEnd: 0.0065,
        colorStart: stemStart,
        colorEnd: mixVectors(primaryColor, stemEnd, 0.42),
        windStart: 0,
        windEnd: 0.68,
      });

      const claws = lod === 0 ? 9 : lod === 1 ? 7 : 5;
      const sideVec: Vector3Tuple = [-sinA, 0, cosA];
      let prevPt = topPos;
      for (let c = 0; c < claws; c++) {
        const frac = (c + 1) / claws;
        const zigSign = c % 2 === 0 ? 1 : -1;
        const basePt = mixVectors(topPos, dropEnd, frac);
        const zigPt = addVectors(basePt, scaleVector(sideVec, zigSign * 0.024));
        appendClosedPole(petalsMesh, {
          start: prevPt,
          end: zigPt,
          radiusStart: 0.0055,
          radiusEnd: 0.0042,
          sides: 5,
          segments: 2,
          colorStart: primaryColor,
          colorEnd: primaryColor,
          windStart: lerp(0.66, 0.90, frac),
          windEnd: lerp(0.68, 0.94, frac),
        });

        const clawDir = normalizeVector(
          addVectors(scaleVector(sideVec, zigSign * 0.86), [cosA * 0.22, -0.46, sinA * 0.22]),
        );
        const clawLen = clamp(height * 0.135, 0.11, 0.20) * lerp(1.12, 0.58, frac);
        appendBoatBract(
          petalsMesh,
          lod,
          zigPt,
          clawDir,
          [0, 1, 0],
          clawLen,
          clawLen * 0.34,
          tintColor(primaryColor, 0.82),
          primaryColor,
          accentColor,
          LIN_LIME_TIP,
          lerp(0.68, 0.95, frac),
        );
        prevPt = zigPt;
      }
    }
  }
}

export function buildOrnamentalFlowerProp(
  variant: OrnamentalFlowerVariant,
  ctx: OrnamentalPropBuildContext,
): void {
  switch (variant) {
    case 'orchid':
      buildOrchid(ctx);
      break;
    case 'hibiscus':
      buildHibiscus(ctx);
      break;
    case 'bromeliad':
      buildBromeliad(ctx);
      break;
    case 'bird-of-paradise':
      buildBirdOfParadise(ctx);
      break;
    case 'heliconia':
      buildHeliconia(ctx);
      break;
  }
}
