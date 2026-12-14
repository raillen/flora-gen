import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
  appendOutwardQuadGridIndices,
  appendSeamlessLatheSolid,
  recomputeSmoothGridNormals,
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
  dotProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { PropMeshSlot } from '../../model/assets/nature-prop';
import type { OrnamentalPropBuildContext } from './ornamental-flowers';

export type OrnamentalFoliageVariant =
  | 'monstera'
  | 'snake-plant'
  | 'aloe-vera'
  | 'agave'
  | 'echeveria'
  | 'sempervivum'
  | 'sedum'
  | 'ornamental-bamboo';

// Calibrated linear-space botanical colors
const LIN_AERIAL_ROOT = srgbHexToLinear('#6d583c');
const LIN_CREAM_VARIEGATION = srgbHexToLinear('#efe8cc');
const LIN_LEAF_BRIGHT = srgbHexToLinear('#5aa236');
const LIN_DARK_SPINE = srgbHexToLinear('#3b2518');
const LIN_PALE_SPINE = srgbHexToLinear('#c6b688');
const LIN_BAMBOO_NODE_PALE = srgbHexToLinear('#c9be94');
const LIN_ALOE_CORAL = srgbHexToLinear('#eb6a24');
const LIN_ALOE_GOLD = srgbHexToLinear('#f2c028');
const LIN_WARM_CREAM = srgbHexToLinear('#f6f0de');

function tintColor(color: ReadonlyVector3Tuple, factor: number): Vector3Tuple {
  return [
    clamp(color[0] * factor, 0, 1.25),
    clamp(color[1] * factor, 0, 1.25),
    clamp(color[2] * factor, 0, 1.25),
  ];
}

/**
 * Closed watertight 3D thick succulent leaf (FrontSide solid!).
 * Supports both sharp wedge-triangular Aloe/Agave blades with concave top + keeled back
 * and plump spoon/teardrop Echeveria/Sempervivum rosette petals.
 */
function appendThickSucculentLeaf(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  options: {
    origin: Vector3Tuple;
    forward: Vector3Tuple;
    upHint: Vector3Tuple;
    length: number;
    maxWidth: number;
    thickness: number;
    archUp: number;
    tipCurve: number;
    concaveTop: number;
    widthProfile: (v: number) => number;
    thicknessProfile: (v: number) => number;
    baseColor: ReadonlyVector3Tuple;
    midColor: ReadonlyVector3Tuple;
    tipColor: ReadonlyVector3Tuple;
    edgeColor?: ReadonlyVector3Tuple;
    segsL: number;
    radialSteps: number;
    windBase: number;
    windTip: number;
  },
): void {
  const fwd = normalizeVector(options.forward);
  const sideRaw = crossProduct(fwd, options.upHint);
  const side = Math.hypot(sideRaw[0], sideRaw[1], sideRaw[2]) > 1e-5
    ? normalizeVector(sideRaw)
    : createOrthonormalBasis(fwd).right;
  const up = normalizeVector(crossProduct(side, fwd));

  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;
  const rows = options.segsL;
  const cols = options.radialSteps;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const isApex = r === rows;
    const wHalf = isApex ? 0 : options.maxWidth * 0.5 * options.widthProfile(v);
    const thick = isApex ? 0 : options.thickness * options.thicknessProfile(v);
    const along = options.length * v;
    const archY = options.length * (options.archUp * Math.sin(Math.PI * Math.pow(v, 0.85)) + options.tipCurve * v * v);
    const center = addVectors(options.origin, addVectors(scaleVector(fwd, along), scaleVector(up, archY)));
    const wind = lerp(options.windBase, options.windTip, v);

    const baseGrad = v < 0.55
      ? mixVectors(options.baseColor, options.midColor, v / 0.55)
      : mixVectors(options.midColor, options.tipColor, (v - 0.55) / 0.45);

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const angle = u * TAU; // 0 = +right edge, PI/2 = top center, PI = -left edge, 3PI/2 = keeled bottom
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const xLocal = cosA * wHalf;
      let yLocal: number;
      if (sinA >= 0) {
        // Upper face: gently concave channel in Aloe/Agave or softly rounded in Echeveria
        const centerFactor = Math.pow(sinA, 0.85);
        yLocal = thick * (0.38 * centerFactor - options.concaveTop * centerFactor * Math.sin(Math.PI * clamp(v, 0.08, 0.92)));
      } else {
        // Lower face: plump convex keeled underside
        yLocal = thick * sinA * 0.82;
      }

      const pos = addVectors(center, addVectors(scaleVector(side, xLocal), scaleVector(up, yLocal)));
      const radialN = isApex
        ? fwd
        : normalizeVector(addVectors(scaleVector(side, cosA * 0.85), scaleVector(up, sinA)));

      let col = baseGrad;
      if (options.edgeColor) {
        const edgeMask = Math.pow(Math.abs(cosA), 3.0) * clamp(v * 1.4, 0, 1);
        const tipMask = clamp((v - 0.76) / 0.24, 0, 1);
        col = mixVectors(col, options.edgeColor, clamp(Math.max(edgeMask * 0.55, tipMask * 0.85), 0, 1));
      }
      // Subtle shading difference between concave upper face & convex lower keel
      const keelShade = sinA < 0 ? 0.92 : 1.03;
      appendMeshVertex(mesh, pos, radialN, u, v, scaleVector(col, keelShade), wind);
    }
  }

  // Verify outward winding dynamically so thick FrontSide succulent leaves NEVER turn inside-out!
  const stride = cols + 1;
  const sampleRow = Math.min(1, rows - 1);
  const i0 = startVertex + sampleRow * stride;
  const i1 = i0 + 1;
  const i2 = i0 + stride;
  const p0: Vector3Tuple = [mesh.positions[i0 * 3]!, mesh.positions[i0 * 3 + 1]!, mesh.positions[i0 * 3 + 2]!];
  const p1: Vector3Tuple = [mesh.positions[i1 * 3]!, mesh.positions[i1 * 3 + 1]!, mesh.positions[i1 * 3 + 2]!];
  const p2: Vector3Tuple = [mesh.positions[i2 * 3]!, mesh.positions[i2 * 3 + 1]!, mesh.positions[i2 * 3 + 2]!];
  const nRef: Vector3Tuple = [mesh.normals[i0 * 3]!, mesh.normals[i0 * 3 + 1]!, mesh.normals[i0 * 3 + 2]!];
  const triN = crossProduct(subtractVectors(p1, p0), subtractVectors(p2, p0));
  if (dotProduct(triN, nRef) >= 0) {
    appendQuadGridIndices(mesh, startVertex, rows, cols);
  } else {
    appendOutwardQuadGridIndices(mesh, startVertex, rows, cols);
  }

  recomputeSmoothGridNormals(mesh, startVertex, startIndex, rows, cols, {
    weldPeriodicColumn: true,
    northPoleNormal: fwd,
  });
}

/**
 * 1. Monstera (Monstera deliciosa, Monstera adansonii, Monstera Thai Constellation Variegata)
 * TRUE 3D fenestrated leaves built with physical gaps/slits between sculpted lateral pinnae
 * lobes along a curved central midrib, supported by long arched petioles, a climbing woody/green
 * main stem, and trailing silvery-brown aerial roots!
 */
function buildMonstera(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isAdansonii = subType === 'monstera-adansonii';
  const isVariegata = subType === 'monstera-thai-variegata';

  const leafBase = tintColor(primaryColor, 0.78);
  const leafMid = primaryColor;
  const leafTip = mixVectors(primaryColor, LIN_LEAF_BRIGHT, 0.24);
  const stemStart = tintColor(secondaryColor, 0.74);
  const stemEnd = mixVectors(secondaryColor, primaryColor, 0.42);
  const creamTint = isVariegata ? accentColor : LIN_CREAM_VARIEGATION;

  /**
   * Builds one iconic fenestrated Monstera leaf: curved central midrib spine + solid basal heart
   * lobes + individual separated lateral pinnae ribs with real 3D open slits between them + apical lobe!
   */
  const appendFenestratedMonsteraLeaf = (
    origin: Vector3Tuple,
    direction: Vector3Tuple,
    leafLen: number,
    leafWidth: number,
    lobePairs: number,
    windBase: number,
    windTip: number,
    seedPhase: number,
  ): void => {
    const fwd = normalizeVector(direction);
    const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
    const right = normalizeVector(crossProduct(worldUp, fwd));
    const up = normalizeVector(crossProduct(fwd, right));

    const droop = isAdansonii ? 0.34 : 0.28;
    const arch = 0.16;

    const evalSpine = (t: number): { pos: Vector3Tuple; tangent: Vector3Tuple } => {
      const along = leafLen * t;
      const archY = leafLen * (arch * Math.sin(t * Math.PI * 0.92) - droop * t * t);
      const pos = addVectors(origin, addVectors(scaleVector(fwd, along), scaleVector(up, archY)));
      const dArch = leafLen * (arch * 0.92 * Math.PI * Math.cos(t * Math.PI * 0.92) - 2 * droop * t);
      const tangent = normalizeVector(addVectors(scaleVector(fwd, leafLen), scaleVector(up, dArch)));
      return { pos, tangent };
    };

    // Central raised vascular midrib spine running the length of the leaf
    const spineCurve: BezierPoints = {
      p0: origin,
      p1: evalSpine(0.33).pos,
      p2: evalSpine(0.67).pos,
      p3: evalSpine(0.96).pos,
    };
    appendCappedBezierTube(stemMesh, {
      curve: spineCurve,
      segments: lod === 0 ? 7 : 4,
      sides: 5,
      radiusStart: leafLen * 0.017,
      radiusEnd: leafLen * 0.004,
      colorStart: stemEnd,
      colorEnd: leafMid,
      windStart: windBase,
      windEnd: windTip,
    });

    // Broad continuous glossy cordate inner heart lamina web around midrib (prevents fern/fishbone look!)
    const stripRows = lod === 0 ? 10 : 6;
    const stripCols = lod === 0 ? 6 : 4;
    const stripStart = foliageMesh.positions.length / 3;
    const stripIdx = foliageMesh.indices.length;
    for (let r = 0; r <= stripRows; r++) {
      const v = r / stripRows;
      // Start slightly behind origin (-0.10..1.0) to form lush rounded cordate heart-ear lobes at base!
      const spineT = clamp(v * 1.04 - 0.04, 0, 1);
      const sp = evalSpine(spineT);
      const backPull = v < 0.16 ? (1 - v / 0.16) * leafLen * 0.11 : 0;
      const heartEnv = Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.52)) * (1.16 - 0.24 * v);
      const stripHalfW = leafWidth * (isAdansonii ? 0.34 : 0.36) * heartEnv;
      const wW = lerp(windBase, windTip, spineT);
      const isVarStrip = isVariegata && Math.sin(seedPhase * 3.1 + v * 5.2) > 0.55;
      for (let c = 0; c <= stripCols; c++) {
        const u = c / stripCols;
        const s = (u - 0.5) * 2;
        const absS = Math.abs(s);
        // Subtle cordate basal sinus indentation right at v=0, s=0 while ears curve smoothly outward
        const sinusBack = backPull * Math.pow(absS, 0.8);
        const cupY = (Math.pow(absS, 1.5) * 0.042 - 0.015) * leafWidth;
        const p = addVectors(
          addVectors(sp.pos, scaleVector(fwd, -sinusBack)),
          addVectors(scaleVector(right, s * stripHalfW), scaleVector(up, cupY)),
        );
        const baseC = mixVectors(leafBase, leafMid, v * 0.85);
        const col = isVarStrip && s > 0 ? mixVectors(baseC, creamTint, 0.58 * absS) : baseC;
        appendMeshVertex(foliageMesh, p, up, 0.5 + s * 0.36, v, col, wW);
      }
    }
    appendQuadGridIndices(foliageMesh, stripStart, stripRows, stripCols);
    recomputeSmoothGridNormals(foliageMesh, stripStart, stripIdx, stripRows, stripCols);

    // Broad sculpted outer finger lobes seamlessly continuing the glossy heart lamina with crisp 18-22% fenestration slits!
    const variegatedSectorSide = Math.sin(seedPhase * 3.7) > 0 ? 1 : -1;
    const variegatedStartIdx = Math.floor(((Math.sin(seedPhase * 5.3) * 0.5 + 0.5) * lobePairs) * 0.7);
    const lobeRows = lod === 0 ? 6 : 3;
    const lobeCols = lod === 0 ? 4 : 2;

    for (let i = 0; i < lobePairs; i++) {
      const frac = i / Math.max(1, lobePairs - 1); // 0 = basal heart ear, 1 = upper lobe near apex
      const tPos = lerp(0.08, 0.76, frac);
      const spineSample = evalSpine(tPos);
      // Wide rounded cordate Monstera silhouette envelope!
      const cordateEnv = Math.sin(Math.PI * Math.pow(clamp(tPos * 0.96 + 0.04, 0.04, 0.98), 0.52)) * (1.20 - 0.22 * tPos);
      const lobeLen = leafWidth * 0.44 * cordateEnv;
      // Wide overlapping lobes leaving crisp 18-22% open fenestration slits between outer fingers
      const pitchSpacing = (leafLen * 0.74) / Math.max(1, lobePairs);
      const lobeWidth = pitchSpacing * (isAdansonii ? 0.84 : 0.92) * (i === 0 ? 1.32 : 1.06);
      const localWind = lerp(windBase, windTip, tPos);

      for (const sideSign of [-1, 1] as const) {
        const forwardSweep = lerp(-0.26, 0.52, frac);
        const lobeDir = normalizeVector(
          addVectors(
            addVectors(scaleVector(right, sideSign * 0.94), scaleVector(spineSample.tangent, forwardSweep)),
            scaleVector(up, 0.04 - frac * 0.06),
          ),
        );
        // Anchor seamlessly inside the inner heart lamina web so there is zero detached fishbone look
        const anchorOut = leafWidth * 0.22 * cordateEnv;
        const lobeOrigin = addVectors(spineSample.pos, scaleVector(right, sideSign * anchorOut));

        const isVariegatedLobe = isVariegata && (
          (sideSign === variegatedSectorSide && i >= variegatedStartIdx && i <= variegatedStartIdx + 1)
          || ((i + (sideSign > 0 ? 1 : 0)) % 4 === 0 && accentFactor > 0.5)
        );
        const cBase = isVariegatedLobe ? mixVectors(leafMid, creamTint, 0.48) : leafMid;
        const cTip = isVariegatedLobe ? mixVectors(leafTip, creamTint, 0.88) : leafTip;
        const midribC = isVariegatedLobe ? creamTint : mixVectors(leafMid, LIN_LEAF_BRIGHT, 0.26);

        appendHighResBotanicalLeaf(foliageMesh, {
          origin: lobeOrigin,
          direction: lobeDir,
          length: lobeLen,
          width: lobeWidth,
          shape: 'ovate',
          rows: lobeRows,
          cols: lobeCols,
          arch: 0.12,
          droop: 0.24,
          cup: 0.08,
          vFold: 0.05,
          roll: sideSign * 0.06,
          colorBase: cBase,
          colorTip: cTip,
          midribColor: midribC,
          windBase: localWind,
          windTip: clamp(localWind + 0.18, 0, 1),
          splitSeed: seedPhase + i * 1.7 + sideSign,
        });
      }
    }

    // Broad pointed glossy heart apex lobe completing the silhouette seamlessly
    const tipSample = evalSpine(0.70);
    const tipVariegated = isVariegata && Math.cos(seedPhase * 4.1) > 0.2;
    appendHighResBotanicalLeaf(foliageMesh, {
      origin: tipSample.pos,
      direction: tipSample.tangent,
      length: leafLen * 0.40,
      width: leafWidth * 0.56,
      shape: 'ovate',
      rows: lobeRows,
      cols: lobeCols,
      arch: 0.10,
      droop: 0.24,
      cup: 0.10,
      vFold: 0.08,
      colorBase: tipVariegated ? mixVectors(leafMid, creamTint, 0.55) : leafMid,
      colorTip: tipVariegated ? creamTint : leafTip,
      windBase: lerp(windBase, windTip, 0.72),
      windTip,
    });
  };

  // Main climbing/clumping stems + trailing aerial roots grounded cleanly at y = 0
  const stemCount = isAdansonii ? clamp(Math.round(depth), 3, 6) : clamp(Math.round(depth * 0.65), 2, 4);
  const totalLeaves = clamp(Math.round(detailCount * (lod === 2 ? 0.58 : 1)), 7, 18);
  const leavesPerStem = Math.max(2, Math.round(totalLeaves / stemCount));

  for (let s = 0; s < stemCount; s++) {
    const az = s * GOLDEN_ANGLE + (rng() - 0.5) * 0.42 * irregularity;
    const baseDist = s === 0 ? 0.015 : 0.06 + rng() * 0.06;
    const stemH = height * (isAdansonii ? lerp(0.55, 0.96, rng()) : lerp(0.26, 0.44, rng()));
    const stemReach = width * (isAdansonii ? lerp(0.24, 0.44, rng()) : 0.14);
    const bx = Math.cos(az) * baseDist;
    const bz = Math.sin(az) * baseDist;

    const stemCurve: BezierPoints = {
      p0: [bx, 0, bz],
      p1: [bx + Math.cos(az) * stemReach * 0.35, stemH * 0.38, bz + Math.sin(az) * stemReach * 0.35],
      p2: [bx + Math.cos(az) * stemReach * 0.78, stemH * 0.75, bz + Math.sin(az) * stemReach * 0.78],
      p3: [bx + Math.cos(az) * stemReach, stemH, bz + Math.sin(az) * stemReach],
    };

    const stemR = clamp(height * (isAdansonii ? 0.010 : 0.017), 0.008, 0.024);
    appendCappedBezierTube(stemMesh, {
      curve: stemCurve,
      segments: lod === 0 ? 8 : 5,
      sides: lod === 0 ? 7 : 5,
      radiusStart: stemR * 1.18,
      radiusEnd: stemR * 0.76,
      colorStart: stemStart,
      colorEnd: stemEnd,
      windStart: 0,
      windEnd: 0.16,
    });

    // Hanging silvery-brown aerial roots anchoring Monstera to y = 0
    if (lod < 2) {
      const rootNodes = isAdansonii ? 2 : 3;
      for (let r = 0; r < rootNodes; r++) {
        const rt = lerp(0.32, 0.82, r / Math.max(1, rootNodes - 1));
        const anchor = sampleBezierPoint(stemCurve, rt).position;
        const rAng = az + r * 2.1 + 0.8;
        const outR = width * lerp(0.14, 0.24, rng());
        const rootCurve: BezierPoints = {
          p0: anchor,
          p1: [anchor[0] + Math.cos(rAng) * outR * 0.48, anchor[1] * 0.76, anchor[2] + Math.sin(rAng) * outR * 0.48],
          p2: [anchor[0] + Math.cos(rAng) * outR * 0.86, anchor[1] * 0.28, anchor[2] + Math.sin(rAng) * outR * 0.86],
          p3: [anchor[0] + Math.cos(rAng) * outR, 0.004, anchor[2] + Math.sin(rAng) * outR],
        };
        appendCappedBezierTube(stemMesh, {
          curve: rootCurve,
          segments: 6,
          sides: 4,
          radiusStart: 0.0052,
          radiusEnd: 0.0028,
          colorStart: LIN_AERIAL_ROOT,
          colorEnd: tintColor(LIN_AERIAL_ROOT, 0.78),
          windStart: rt * 0.12,
          windEnd: 0,
        });
      }
    }

    // Long arching petioles fanning outward into sculpted fenestrated Monstera leaves!
    for (let l = 0; l < leavesPerStem; l++) {
      const frac = l / Math.max(1, leavesPerStem - 1);
      const nodeT = lerp(0.20, 0.96, frac);
      const attach = sampleBezierPoint(stemCurve, nodeT).position;
      const leafYaw = az + l * GOLDEN_ANGLE + (rng() - 0.5) * 0.36 * irregularity;
      const cosY = Math.cos(leafYaw);
      const sinY = Math.sin(leafYaw);
      const petLen = height * (isAdansonii ? lerp(0.18, 0.28, rng()) : lerp(0.46, 0.72, frac * 0.5 + 0.5 * rng()));
      const petOut = width * (isAdansonii ? lerp(0.20, 0.44, formFactor) : lerp(0.26, 0.48, formFactor));
      const petTip: Vector3Tuple = [
        attach[0] + cosY * petOut,
        attach[1] + petLen * (isAdansonii ? 0.56 : 0.88),
        attach[2] + sinY * petOut,
      ];

      const petCurve: BezierPoints = {
        p0: attach,
        p1: [lerp(attach[0], petTip[0], 0.26), lerp(attach[1], petTip[1], 0.58), lerp(attach[2], petTip[2], 0.26)],
        p2: [lerp(attach[0], petTip[0], 0.68), petTip[1] * 1.04, lerp(attach[2], petTip[2], 0.68)],
        p3: petTip,
      };
      appendCappedBezierTube(stemMesh, {
        curve: petCurve,
        segments: lod === 0 ? 7 : 4,
        sides: 5,
        radiusStart: stemR * 0.56,
        radiusEnd: stemR * 0.30,
        colorStart: stemEnd,
        colorEnd: leafBase,
        windStart: nodeT * 0.14,
        windEnd: 0.48,
      });

      const leafSize = (isAdansonii ? width * 0.28 : width * 0.45) * lerp(0.86, 1.16, frac);
      // Tilt Monstera blades gently downward/outward so broad fenestrated hearts display dramatically!
      const leafDir = normalizeVector([cosY * 0.86, isAdansonii ? -0.34 : lerp(-0.32, -0.06, frac), sinY * 0.86]);
      const lobes = isAdansonii ? (lod === 0 ? 4 : 3) : (lod === 0 ? 5 : lod === 1 ? 4 : 3);
      appendFenestratedMonsteraLeaf(
        petTip,
        leafDir,
        leafSize,
        leafSize * (isAdansonii ? 0.78 : 0.94),
        lobes,
        0.46,
        0.86,
        s * 5.7 + l * 2.9,
      );
    }
  }
}

/**
 * 2. Snake Plant (Dracaena trifasciata / Sansevieria)
 * Architectural clump of tall, upright, slightly cupped and gently spiraled sword blades
 * emerging cleanly from y = 0, paired with horizontal tiger-banded `sansevieria-band` PBR
 * and crisp golden-yellow vertical margins on `sansevieria-laurentii`!
 */
function buildSnakePlant(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, foliageMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isLaurentii = subType === 'sansevieria-laurentii';
  const isMoonshine = subType === 'sansevieria-moonshine';

  const baseDark = tintColor(secondaryColor, 0.80);
  const bodyMid = primaryColor;
  const bodyTip = isMoonshine ? mixVectors(primaryColor, accentColor, 0.34) : mixVectors(primaryColor, accentColor, 0.14);
  const marginBand = isLaurentii ? accentColor : isMoonshine ? secondaryColor : accentColor;

  const clumpCount = clamp(Math.round(depth), 1, 5);
  const totalBlades = clamp(Math.round(detailCount * (lod === 2 ? 0.6 : 1)), 8, 22);
  const rows = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const cols = lod === 0 ? 6 : lod === 1 ? 4 : 2;

  for (let i = 0; i < totalBlades; i++) {
    const clumpIdx = i % clumpCount;
    const clumpAz = (clumpIdx / clumpCount) * TAU + 0.4;
    const clumpDist = clumpIdx === 0 ? 0 : width * 0.15;
    const cx = Math.cos(clumpAz) * clumpDist;
    const cz = Math.sin(clumpAz) * clumpDist;

    const localIdx = Math.floor(i / clumpCount);
    const frac = i / Math.max(1, totalBlades - 1);
    const yaw = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.32 * irregularity;
    const spreadR = lerp(0.008, width * 0.18, Math.sqrt(frac));
    const bx = cx + Math.cos(yaw) * spreadR;
    const bz = cz + Math.sin(yaw) * spreadR;

    const bladeH = height * (localIdx === 0 ? lerp(0.86, 1.0, rng()) : lerp(0.56, 0.94, rng()));
    const bladeW = clamp(width * (isMoonshine ? 0.20 : 0.145), 0.052, 0.115) * lerp(1.08, 0.78, frac);
    const lean = lerp(0.04, 0.24, frac * (0.65 + 0.55 * formFactor));
    const twistTotal = (i % 2 === 0 ? 1 : -1) * lerp(0.18, 0.62, formFactor) * (0.7 + rng() * 0.6);

    const forward = normalizeVector([Math.cos(yaw) * lean, 1, Math.sin(yaw) * lean]);
    const rightBase = normalizeVector(crossProduct([0, 1, 0], [Math.cos(yaw), 0, Math.sin(yaw)]));
    const outBase = normalizeVector(crossProduct(forward, rightBase));

    const startVertex = foliageMesh.positions.length / 3;
    const startIndex = foliageMesh.indices.length;

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      // Classic ensiform Sansevieria sword silhouette: narrow channeled base -> wide parallel body -> crisp needle tip
      const widthEnv = v < 0.14
        ? 0.44 + 0.56 * Math.sin((v / 0.14) * Math.PI * 0.5)
        : v < 0.78
          ? 1.0 - (v - 0.14) * 0.14
          : Math.max(0.005, (1 - (v - 0.78) / 0.22) * 0.91);
      const halfW = bladeW * 0.5 * widthEnv;
      const along = bladeH * v;
      const gentleBow = bladeH * 0.065 * Math.sin(v * Math.PI * 0.9) * (0.5 + 0.5 * formFactor);
      const twistAng = twistTotal * v * v;
      const ct = Math.cos(twistAng);
      const st = Math.sin(twistAng);
      const rVec = addVectors(scaleVector(rightBase, ct), scaleVector(outBase, st));
      const uVec = addVectors(scaleVector(outBase, ct), scaleVector(rightBase, -st));
      const wind = Math.pow(v, 1.5) * 0.42;

      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const s = (u - 0.5) * 2;
        const absS = Math.abs(s);
        // Sculpted trough cupping (strongest near base, flattening smoothly toward sword apex)
        const cupDepth = bladeW * 0.20 * (1 - v * 0.78) * (absS * absS - 0.35);
        const pos = addVectors(
          [bx, 0, bz],
          addVectors(
            scaleVector(forward, along),
            addVectors(scaleVector(rVec, s * halfW), scaleVector(uVec, gentleBow + cupDepth)),
          ),
        );

        // Subtle horizontal mottled cross-banding in vertex color reinforcing the PBR tiger-band map
        const tigerWave = Math.sin(v * Math.PI * 16 + i * 2.3 + Math.sin(u * 4.5) * 0.9) * 0.5 + 0.5;
        let col = v < 0.35
          ? mixVectors(baseDark, bodyMid, v / 0.35)
          : mixVectors(bodyMid, bodyTip, (v - 0.35) / 0.65);
        if (!isMoonshine) {
          col = mixVectors(col, tintColor(bodyMid, 1.24), tigerWave * 0.20);
        }

        // Crisp golden-yellow outer vertical stripes on Laurentii, or fine dark rim on Moonshine
        if (isLaurentii) {
          const goldBand = clamp((absS - (1 - 0.28 * accentFactor)) / 0.14, 0, 1);
          col = mixVectors(col, marginBand, goldBand * 0.96);
        } else if (isMoonshine) {
          const fineRim = clamp((absS - 0.86) / 0.14, 0, 1);
          col = mixVectors(col, marginBand, fineRim * 0.68);
        }

        appendMeshVertex(foliageMesh, pos, uVec, u, v, col, wind);
      }
    }

    appendQuadGridIndices(foliageMesh, startVertex, rows, cols);
    recomputeSmoothGridNormals(foliageMesh, startVertex, startIndex, rows, cols);
  }
}

/**
 * 3A. Aloe Vera (aloe-vera-medicinal | aloe-arborescens-coral | aloe-variegata-tiger)
 */
function buildAloeVera(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, petalsMesh, surfaceMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isCandelabra = subType === 'aloe-arborescens-coral';
  const isTiger = subType === 'aloe-variegata-tiger';

  const baseDark = tintColor(secondaryColor, 0.82);
  const bodyMid = primaryColor;
  const bodyTip = mixVectors(primaryColor, LIN_WARM_CREAM, isTiger ? 0.34 : 0.14);
  const spineColor = isTiger ? LIN_WARM_CREAM : LIN_PALE_SPINE;

  const buildAloeRosette = (
    offset: Vector3Tuple,
    scale: number,
    phase: number,
    includeSpike: boolean,
  ): void => {
    const rad = width * (isTiger ? 0.38 : 0.50) * scale;
    const h = height * scale;
    const leafCount = clamp(Math.round((isTiger ? detailCount * 0.85 : detailCount) * (lod === 2 ? 0.58 : 1)), 10, 26);

    let crownOrigin: Vector3Tuple = [offset[0], offset[1] + 0.015 * scale, offset[2]];
    if (isCandelabra) {
      const trunkH = h * 0.24;
      const trunkCurve: BezierPoints = {
        p0: [offset[0], offset[1], offset[2]],
        p1: [offset[0] + Math.cos(phase) * 0.03 * scale, trunkH * 0.45, offset[2] + Math.sin(phase) * 0.03 * scale],
        p2: [offset[0] + Math.cos(phase) * 0.05 * scale, trunkH * 0.82, offset[2] + Math.sin(phase) * 0.05 * scale],
        p3: [offset[0] + Math.cos(phase) * 0.04 * scale, trunkH, offset[2] + Math.sin(phase) * 0.04 * scale],
      };
      appendCappedBezierTube(surfaceMesh, {
        curve: trunkCurve,
        segments: 5,
        sides: 7,
        radiusStart: rad * 0.14,
        radiusEnd: rad * 0.11,
        colorStart: tintColor(baseDark, 0.72),
        colorEnd: baseDark,
        windStart: 0,
        windEnd: 0.04,
      });
      crownOrigin = trunkCurve.p3;
    }

    for (let i = 0; i < leafCount; i++) {
      const frac = i / Math.max(1, leafCount - 1);
      // Tiger Aloe forms iconic 3-ranked stacked geometric spiral; others use golden-angle rosette
      const yaw = isTiger
        ? (i % 3) * (TAU / 3) + frac * 0.55 + phase
        : i * GOLDEN_ANGLE + phase + (rng() - 0.5) * 0.14 * irregularity;
      const pitch = isTiger
        ? lerp(0.36, 1.30, Math.pow(frac, 0.80))
        : isCandelabra
          ? lerp(0.16, 1.24, Math.pow(frac, 0.88))
          : lerp(0.28, 1.32, Math.pow(frac, 0.84));
      const leafDir = normalizeVector([Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]);
      const leafLen = rad * (isTiger ? lerp(0.86, 0.42, frac) : lerp(1.06, 0.54, frac)) * (0.92 + rng() * 0.14);
      const leafW = rad * (isTiger ? lerp(0.34, 0.20, frac) : isCandelabra ? lerp(0.19, 0.11, frac) : lerp(0.22, 0.13, frac));
      const leafThick = leafW * (isTiger ? 0.64 : 0.56);
      const ringR = lerp(0.042, 0.008, frac) * scale;
      const lOrigin: Vector3Tuple = [
        crownOrigin[0] + Math.cos(yaw) * ringR,
        crownOrigin[1] + frac * (isTiger ? 0.09 : 0.04) * scale,
        crownOrigin[2] + Math.sin(yaw) * ringR,
      ];

      appendThickSucculentLeaf(surfaceMesh, {
        origin: lOrigin,
        forward: leafDir,
        upHint: [0, 1, 0],
        length: leafLen,
        maxWidth: leafW,
        thickness: leafThick,
        archUp: isCandelabra ? lerp(0.18, 0.06, frac) : lerp(0.12, 0.04, frac),
        tipCurve: isCandelabra ? lerp(-0.22, 0.04, frac) : lerp(0.06, 0.12, frac) * formFactor,
        concaveTop: isTiger ? 0.40 : 0.28,
        widthProfile: v => clamp((1 - Math.pow(v, 1.35)) * (0.72 + 0.38 * Math.sin(v * Math.PI * 0.85)), 0.02, 1.05),
        thicknessProfile: v => Math.pow(1 - clamp(v, 0, 0.99), 0.72),
        baseColor: baseDark,
        midColor: isTiger && i % 2 === 0 ? mixVectors(bodyMid, LIN_WARM_CREAM, 0.26) : bodyMid,
        tipColor: bodyTip,
        edgeColor: spineColor,
        segsL: lod === 0 ? 8 : 5,
        radialSteps: lod === 0 ? 8 : 6,
        windBase: 0.01,
        windTip: lerp(0.14, 0.06, frac),
      });

      if (!isTiger && lod < 2) {
        const right = normalizeVector(crossProduct(leafDir, [0, 1, 0]));
        const up = normalizeVector(crossProduct(right, leafDir));
        const teethPerSide = lod === 0 ? 5 : 3;
        for (let tIdx = 0; tIdx < teethPerSide; tIdx++) {
          const tv = lerp(0.22, 0.80, tIdx / Math.max(1, teethPerSide - 1));
          const halfW = leafW * 0.48 * clamp((1 - Math.pow(tv, 1.35)) * (0.72 + 0.38 * Math.sin(tv * Math.PI * 0.85)), 0.02, 1.05);
          const archY = leafLen * (lerp(0.12, 0.04, frac) * Math.sin(Math.PI * Math.pow(tv, 0.85)) + lerp(0.06, 0.12, frac) * formFactor * tv * tv);
          const centerPt = addVectors(lOrigin, addVectors(scaleVector(leafDir, leafLen * tv), scaleVector(up, archY)));
          for (const sideSign of [-1, 1] as const) {
            const toothBase = addVectors(centerPt, scaleVector(right, sideSign * halfW * 0.96));
            const toothDir = normalizeVector(addVectors(scaleVector(right, sideSign * 0.85), scaleVector(leafDir, 0.45)));
            const toothLen = leafW * 0.12;
            appendClosedPole(surfaceMesh, {
              start: toothBase,
              end: addVectors(toothBase, scaleVector(toothDir, toothLen)),
              radiusStart: toothLen * 0.32,
              radiusEnd: toothLen * 0.04,
              sides: 4,
              segments: 1,
              colorStart: spineColor,
              colorEnd: spineColor,
              capStart: false,
              windStart: 0.05,
              windEnd: 0.08,
            });
          }
        }
      }
    }

    if (includeSpike && accentFactor > 0.25) {
      const spikeCount = isCandelabra ? 2 : 1;
      for (let sp = 0; sp < spikeCount; sp++) {
        const sAng = phase + sp * 2.4;
        const spikeH = h * (isCandelabra ? 1.24 - sp * 0.12 : 1.18);
        const spikeCurve: BezierPoints = {
          p0: [crownOrigin[0], crownOrigin[1] + 0.03, crownOrigin[2]],
          p1: [crownOrigin[0] + Math.cos(sAng) * 0.025, spikeH * 0.38, crownOrigin[2] + Math.sin(sAng) * 0.025],
          p2: [crownOrigin[0] + Math.cos(sAng) * 0.045, spikeH * 0.72, crownOrigin[2] + Math.sin(sAng) * 0.045],
          p3: [crownOrigin[0] + Math.cos(sAng) * 0.035, spikeH, crownOrigin[2] + Math.sin(sAng) * 0.035],
        };
        appendCappedBezierTube(stemMesh, {
          curve: spikeCurve,
          segments: 8,
          sides: 6,
          radiusStart: 0.011 * scale,
          radiusEnd: 0.005 * scale,
          colorStart: baseDark,
          colorEnd: bodyMid,
          windStart: 0,
          windEnd: 0.56,
        });

        const floretCount = lod === 0 ? 22 : lod === 1 ? 14 : 8;
        for (let f = 0; f < floretCount; f++) {
          const frac = f / Math.max(1, floretCount - 1);
          const st = lerp(0.66, 0.99, frac);
          const pt = sampleBezierPoint(spikeCurve, st).position;
          const a = f * GOLDEN_ANGLE + phase;
          const outDir = normalizeVector([Math.cos(a) * 0.65, lerp(-0.76, 0.32, frac), Math.sin(a) * 0.65]);
          const fLen = clamp(h * 0.068, 0.032, 0.054) * lerp(1.12, 0.58, frac);
          const fPos = addVectors(pt, scaleVector(outDir, fLen * 0.55));
          appendSeamlessLatheSolid(petalsMesh, {
            center: fPos,
            axis: outDir,
            height: fLen,
            rings: 4,
            sides: 6,
            radiusFn: rt => fLen * 0.22 * Math.sin(Math.PI * Math.pow(clamp(rt, 0.04, 0.96), 0.72)),
            colorFn: rt => mixVectors(LIN_ALOE_CORAL, mixVectors(accentColor, LIN_ALOE_GOLD, isCandelabra ? 0.22 : 0.45), rt),
            wind: lerp(0.45, 0.64, frac),
          });
        }
      }
    }
  };

  buildAloeRosette([0, 0, 0], 1.0, 0.15, true);
  const pups = clamp(Math.round(depth) - 1 + (isCandelabra ? 1 : 0), 0, 4);
  for (let p = 0; p < pups; p++) {
    const a = (p / Math.max(1, pups)) * Math.PI * 1.45 + 0.85;
    const dist = width * (isTiger ? 0.32 : 0.38);
    buildAloeRosette([Math.cos(a) * dist, 0, Math.sin(a) * dist], 0.50 + (p % 2) * 0.08, p * 2.4 + 1.1, isCandelabra && p === 0);
  }
}

/**
 * 3B. Agave (agave-americana-blue | agave-attenuata-swan | agave-victoriae-compact)
 */
function buildAgave(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, surfaceMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, detailCount } = recipe.parameters;
  const isSwanAgave = subType === 'agave-attenuata-swan';
  const isCompactQueen = subType === 'agave-victoriae-compact';

  const baseDark = tintColor(secondaryColor, 0.82);
  const bodyMid = primaryColor;
  const bodyTip = isCompactQueen
    ? mixVectors(primaryColor, LIN_DARK_SPINE, 0.48)
    : mixVectors(primaryColor, LIN_WARM_CREAM, isSwanAgave ? 0.24 : 0.12);
  const spineColor = isCompactQueen ? LIN_WARM_CREAM : isSwanAgave ? accentColor : LIN_DARK_SPINE;

  const buildAgaveRosette = (
    offset: Vector3Tuple,
    scale: number,
    phase: number,
  ): void => {
    const rad = width * (isCompactQueen ? 0.44 : 0.50) * scale;
    const h = height * scale;
    const leafCount = clamp(
      Math.round((isCompactQueen ? detailCount * 1.45 : detailCount) * (lod === 2 ? 0.56 : 1)),
      12,
      36,
    );

    let crownOrigin: Vector3Tuple = [offset[0], offset[1] + 0.015 * scale, offset[2]];
    if (isSwanAgave) {
      const trunkH = h * 0.28;
      const trunkCurve: BezierPoints = {
        p0: [offset[0], offset[1], offset[2]],
        p1: [offset[0] + 0.03 * scale, trunkH * 0.42, offset[2]],
        p2: [offset[0] + 0.06 * scale, trunkH * 0.82, offset[2] + 0.02 * scale],
        p3: [offset[0] + 0.05 * scale, trunkH, offset[2] + 0.02 * scale],
      };
      appendCappedBezierTube(surfaceMesh, {
        curve: trunkCurve,
        segments: 6,
        sides: 8,
        radiusStart: rad * 0.16,
        radiusEnd: rad * 0.13,
        colorStart: tintColor(baseDark, 0.80),
        colorEnd: baseDark,
        windStart: 0,
        windEnd: 0.04,
      });
      crownOrigin = trunkCurve.p3;
    }

    for (let i = 0; i < leafCount; i++) {
      const frac = i / Math.max(1, leafCount - 1);
      const yaw = i * GOLDEN_ANGLE + phase + (rng() - 0.5) * (isCompactQueen ? 0.04 : 0.14) * irregularity;
      const pitch = isCompactQueen
        ? lerp(0.18, 1.38, Math.pow(frac, 0.78))
        : isSwanAgave
          ? lerp(0.18, 1.12, Math.pow(frac, 0.86))
          : lerp(0.14, 1.24, Math.pow(frac, 0.90));
      const leafDir = normalizeVector([Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]);
      const leafLen = rad * (isCompactQueen ? lerp(0.84, 0.48, frac) : isSwanAgave ? lerp(1.06, 0.54, frac) : lerp(1.18, 0.62, frac)) * (0.92 + rng() * 0.12);
      const leafW = rad * (isCompactQueen ? lerp(0.24, 0.16, frac) : isSwanAgave ? lerp(0.38, 0.22, frac) : lerp(0.32, 0.18, frac));
      const leafThick = leafW * (isCompactQueen ? 0.62 : isSwanAgave ? 0.34 : 0.42);
      const ringR = lerp(0.045, 0.008, frac) * scale;
      const lOrigin: Vector3Tuple = [
        crownOrigin[0] + Math.cos(yaw) * ringR,
        crownOrigin[1] + frac * 0.04 * scale,
        crownOrigin[2] + Math.sin(yaw) * ringR,
      ];

      appendThickSucculentLeaf(surfaceMesh, {
        origin: lOrigin,
        forward: leafDir,
        upHint: [0, 1, 0],
        length: leafLen,
        maxWidth: leafW,
        thickness: leafThick,
        archUp: isCompactQueen ? 0.06 : isSwanAgave ? lerp(0.26, 0.12, frac) : lerp(0.20, 0.08, frac),
        tipCurve: isCompactQueen ? 0.18 : isSwanAgave ? lerp(-0.34, -0.06, frac) : lerp(-0.24, 0.06, frac),
        concaveTop: isCompactQueen ? 0.38 : isSwanAgave ? 0.22 : 0.32,
        widthProfile: v => {
          if (isSwanAgave) {
            return 0.48 + 0.52 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.65));
          }
          if (isCompactQueen) {
            return clamp((1 - Math.pow(v, 1.8)) * (0.86 + 0.24 * Math.sin(v * Math.PI)), 0.04, 1.0);
          }
          return clamp((1 - Math.pow(v, 1.35)) * (0.72 + 0.38 * Math.sin(v * Math.PI * 0.85)), 0.02, 1.05);
        },
        thicknessProfile: v => Math.pow(1 - clamp(v, 0, 0.99), 0.72),
        baseColor: baseDark,
        midColor: bodyMid,
        tipColor: bodyTip,
        edgeColor: spineColor,
        segsL: lod === 0 ? 8 : 5,
        radialSteps: lod === 0 ? 8 : 6,
        windBase: 0.01,
        windTip: isCompactQueen ? 0.03 : lerp(0.14, 0.06, frac),
      });

      if (!isSwanAgave && !isCompactQueen && lod < 2) {
        const right = normalizeVector(crossProduct(leafDir, [0, 1, 0]));
        const up = normalizeVector(crossProduct(right, leafDir));
        const teethPerSide = lod === 0 ? 5 : 3;
        for (let tIdx = 0; tIdx < teethPerSide; tIdx++) {
          const tv = lerp(0.22, 0.80, tIdx / Math.max(1, teethPerSide - 1));
          const halfW = leafW * 0.48 * clamp((1 - Math.pow(tv, 1.35)) * (0.72 + 0.38 * Math.sin(tv * Math.PI * 0.85)), 0.02, 1.05);
          const archY = leafLen * (lerp(0.20, 0.08, frac) * Math.sin(Math.PI * Math.pow(tv, 0.85)) + lerp(-0.24, 0.06, frac) * tv * tv);
          const centerPt = addVectors(lOrigin, addVectors(scaleVector(leafDir, leafLen * tv), scaleVector(up, archY)));
          for (const sideSign of [-1, 1] as const) {
            const toothBase = addVectors(centerPt, scaleVector(right, sideSign * halfW * 0.96));
            const toothDir = normalizeVector(addVectors(scaleVector(right, sideSign * 0.85), scaleVector(leafDir, 0.45)));
            const toothLen = leafW * 0.16;
            appendClosedPole(surfaceMesh, {
              start: toothBase,
              end: addVectors(toothBase, scaleVector(toothDir, toothLen)),
              radiusStart: toothLen * 0.32,
              radiusEnd: toothLen * 0.04,
              sides: 4,
              segments: 1,
              colorStart: LIN_DARK_SPINE,
              colorEnd: LIN_DARK_SPINE,
              capStart: false,
              windStart: 0.05,
              windEnd: 0.08,
            });
          }
        }
      }
    }
  };

  buildAgaveRosette([0, 0, 0], 1.0, 0.15);
  const pups = isCompactQueen ? 0 : clamp(Math.round(depth) - 1, 0, 3);
  for (let p = 0; p < pups; p++) {
    const a = (p / Math.max(1, pups)) * Math.PI * 1.4 + 0.85;
    const dist = width * 0.38;
    buildAgaveRosette([Math.cos(a) * dist, 0, Math.sin(a) * dist], 0.50 + (p % 2) * 0.08, p * 2.4 + 1.1);
  }
}

/** Shared Fibonacci phyllotaxis succulent rosette builder used by Echeveria and Sempervivum. */
function appendFibonacciSucculentRosette(
  ctx: OrnamentalPropBuildContext,
  center: Vector3Tuple,
  radius: number,
  rosetteHeight: number,
  petalCount: number,
  phase: number,
  tiltVec: Vector3Tuple,
  pointedMode: boolean,
  broadSpoon: boolean,
): void {
  const { recipe, lod, rng, surfaceMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { irregularity, formFactor, accentFactor } = recipe.parameters;
  const coreBase = tintColor(secondaryColor, 0.84);
  const midWax = primaryColor;
  const tipBlush = accentColor;
  const upAxis = normalizeVector(tiltVec);
  const frame = createOrthonormalBasis(upAxis);

  for (let i = 0; i < petalCount; i++) {
    const frac = i / Math.max(1, petalCount - 1);
    const a = i * GOLDEN_ANGLE + phase;
    const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
    const pitch = lerp(1.36, 0.14, Math.pow(frac, 0.72));
    const leafDir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(upAxis, Math.sin(pitch))));
    const leafLen = radius * lerp(0.32, 0.92, Math.pow(frac, 0.62)) * (0.94 + rng() * 0.12 * irregularity);
    const leafW = leafLen * (pointedMode ? 0.56 : broadSpoon ? 0.90 : 0.78);
    const leafThick = leafLen * (pointedMode ? 0.26 : broadSpoon ? 0.34 : 0.38);

    const attachR = radius * lerp(0.02, 0.24, frac);
    const attachH = rosetteHeight * lerp(0.46, 0.06, frac);
    const origin = addVectors(center, addVectors(scaleVector(radial, attachR), scaleVector(upAxis, attachH)));

    appendThickSucculentLeaf(surfaceMesh, {
      origin,
      forward: leafDir,
      upHint: upAxis,
      length: leafLen,
      maxWidth: leafW,
      thickness: leafThick,
      archUp: lerp(0.10, 0.22, frac) * formFactor,
      tipCurve: lerp(0.24, 0.04, frac),
      concaveTop: pointedMode ? 0.12 : 0.18,
      widthProfile: v => {
        if (pointedMode) {
          return Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.78)) * (1.06 - 0.18 * v);
        }
        const spoon = Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.50)), 0.74);
        return clamp(spoon * (0.65 + 0.50 * Math.sin(v * Math.PI * 0.85)), 0.04, 1.08);
      },
      thicknessProfile: v => 0.55 + 0.45 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.65)),
      baseColor: coreBase,
      midColor: midWax,
      tipColor: mixVectors(midWax, tipBlush, clamp(accentFactor * (pointedMode ? 0.94 : 0.76), 0, 1)),
      edgeColor: tipBlush,
      segsL: lod === 0 ? 6 : 4,
      radialSteps: lod === 0 ? 8 : 6,
      windBase: 0,
      windTip: 0.04,
    });
  }
}

/** 4A. Echeveria (echeveria-elegans | echeveria-perle-violet | echeveria-black-prince). */
function buildEcheveria(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, petalsMesh, primaryColor, accentColor } = ctx;
  const { width, height, depth, accentFactor, detailCount } = recipe.parameters;
  const isPerle = subType === 'echeveria-perle-violet';
  const isBlackPrince = subType === 'echeveria-black-prince';

  const heroPetals = clamp(Math.round((isBlackPrince ? detailCount * 1.15 : detailCount) * (lod === 2 ? 0.55 : 1)), 18, 40);
  const heroRad = width * (isPerle ? 0.46 : 0.40);
  appendFibonacciSucculentRosette(ctx, [0, 0.012, 0], heroRad, height * 0.85, heroPetals, 0.2, [0.06, 1, 0.04], isBlackPrince, isPerle);

  const offsets = isPerle ? Math.max(1, Math.min(2, Math.round(depth) - 1)) : clamp(Math.round(depth), 2, 5);
  for (let o = 0; o < offsets; o++) {
    const a = (o / Math.max(1, offsets)) * TAU + 0.5 + (rng() - 0.5) * 0.32;
    const dist = heroRad * lerp(0.84, 1.16, rng());
    const offRad = heroRad * lerp(0.42, 0.64, rng());
    const tilt: Vector3Tuple = [Math.cos(a) * 0.34, 1, Math.sin(a) * 0.34];
    appendFibonacciSucculentRosette(ctx, [Math.cos(a) * dist, 0.008, Math.sin(a) * dist], offRad, height * 0.56, Math.max(12, Math.round(heroPetals * 0.62)), o * 1.9 + 0.7, tilt, isBlackPrince, isPerle);
  }

  // Graceful curving coral flower stalk on Echeveria Perle & Black Prince when blooming
  if ((isPerle || isBlackPrince) && accentFactor > 0.35) {
    const fCurve: BezierPoints = {
      p0: [0.02, height * 0.35, 0.01],
      p1: [0.06, height * 1.05, 0.04],
      p2: [0.14, height * 1.48, 0.08],
      p3: [0.22, height * 1.24, 0.11],
    };
    appendCappedBezierTube(stemMesh, {
      curve: fCurve,
      segments: 8,
      sides: 5,
      radiusStart: 0.0042,
      radiusEnd: 0.0022,
      colorStart: primaryColor,
      colorEnd: accentColor,
      windStart: 0.05,
      windEnd: 0.42,
    });
    const blooms = lod === 0 ? 5 : 3;
    for (let f = 0; f < blooms; f++) {
      const ft = lerp(0.58, 0.98, f / Math.max(1, blooms - 1));
      const pt = sampleBezierPoint(fCurve, ft).position;
      appendSeamlessLatheSolid(petalsMesh, {
        center: addVectors(pt, [0, -0.012, 0]),
        axis: [0.2, -1, 0.1],
        height: 0.030,
        rings: 4,
        sides: 6,
        radiusFn: rt => 0.012 * Math.sin(Math.PI * Math.pow(rt, 0.7)),
        colorFn: rt => mixVectors(accentColor, LIN_ALOE_GOLD, rt * 0.65),
        wind: 0.40,
      });
    }
  }
}

/** 4B. Sempervivum (sempervivum-ruby-cluster | sempervivum-cobweb | sempervivum-emerald). */
function buildSempervivum(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh } = ctx;
  const { width, height, depth, detailCount } = recipe.parameters;
  const isCobweb = subType === 'sempervivum-cobweb';
  const isEmerald = subType === 'sempervivum-emerald';

  const heroPetals = clamp(Math.round((isCobweb ? detailCount * 0.92 : detailCount * 1.08) * (lod === 2 ? 0.55 : 1)), 18, 38);
  const heroRad = width * (isCobweb ? 0.28 : isEmerald ? 0.38 : 0.34);
  appendFibonacciSucculentRosette(ctx, [0, 0.012, 0], heroRad, height * (isCobweb ? 0.76 : 0.85), heroPetals, 0.2, [0.05, 1, 0.03], true, false);

  const offsets = clamp(Math.round(depth) + (isCobweb ? 3 : isEmerald ? 1 : 2), 3, 8);
  for (let o = 0; o < offsets; o++) {
    const a = (o / offsets) * TAU + 0.4 + (rng() - 0.5) * 0.28;
    const dist = heroRad * lerp(0.76, 1.18, rng());
    const offRad = heroRad * (isCobweb ? lerp(0.45, 0.68, rng()) : lerp(0.38, 0.60, rng()));
    const tilt: Vector3Tuple = [Math.cos(a) * 0.36, 1, Math.sin(a) * 0.36];
    appendFibonacciSucculentRosette(ctx, [Math.cos(a) * dist, 0.008, Math.sin(a) * dist], offRad, height * 0.54, Math.max(12, Math.round(heroPetals * 0.62)), o * 1.9 + 0.7, tilt, true, false);
  }

  // Delicate cobweb arachnoid silk threads criss-crossing the crown of Sempervivum arachnoideum!
  if (isCobweb && lod < 2) {
    const threads = lod === 0 ? 12 : 6;
    for (let t = 0; t < threads; t++) {
      const a1 = (t / threads) * TAU;
      const a2 = a1 + 1.85;
      const r = heroRad * 0.58;
      appendClosedPole(stemMesh, {
        start: [Math.cos(a1) * r, height * 0.56, Math.sin(a1) * r],
        end: [Math.cos(a2) * r, height * 0.58, Math.sin(a2) * r],
        radiusStart: 0.0014,
        radiusEnd: 0.0014,
        sides: 4,
        segments: 1,
        colorStart: LIN_WARM_CREAM,
        colorEnd: LIN_WARM_CREAM,
      });
    }
  }
}

/** 4C. Sedum (sedum-burrito-blue | sedum-morganianum-lime | sedum-rubrotinctum-ruby). */
function buildSedum(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, stemMesh, surfaceMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, detailCount } = recipe.parameters;
  const isDonkeyTail = subType === 'sedum-morganianum-lime';
  const isJellyBean = subType === 'sedum-rubrotinctum-ruby';

  const coreBase = tintColor(secondaryColor, 0.84);
  const midWax = primaryColor;
  const tipTint = isJellyBean ? accentColor : LIN_WARM_CREAM;

  const baseStems = clamp(Math.round(depth * 2.2) + (isJellyBean ? 2 : 0), 6, 14);
  const stemCount = lod === 0 ? baseStems : lod === 1 ? Math.max(5, Math.round(baseStems * 0.72)) : Math.max(4, Math.round(baseStems * 0.52));

  for (let s = 0; s < stemCount; s++) {
    const frac = s / Math.max(1, stemCount - 1);
    const a = s * GOLDEN_ANGLE + 0.32;
    const isInner = s < Math.max(2, Math.round(stemCount * 0.35));
    const reach = width * (isJellyBean ? lerp(0.16, 0.42, frac) : isDonkeyTail ? lerp(0.30, 0.68, frac) : lerp(0.24, 0.56, frac));
    const peakH = height * (isJellyBean ? lerp(0.95, 0.58, frac) : isInner ? lerp(0.86, 0.62, frac) : lerp(0.56, 0.36, frac));
    const endH = isJellyBean ? peakH * 0.84 : 0.025;

    const sCurve: BezierPoints = {
      p0: [Math.cos(a) * 0.022, 0.012, Math.sin(a) * 0.022],
      p1: [Math.cos(a) * reach * 0.38, peakH, Math.sin(a) * reach * 0.38],
      p2: [Math.cos(a) * reach * 0.78, lerp(peakH, endH, 0.55), Math.sin(a) * reach * 0.78],
      p3: [Math.cos(a) * reach, endH, Math.sin(a) * reach],
    };

    appendCappedBezierTube(stemMesh, {
      curve: sCurve,
      segments: lod === 0 ? 7 : 5,
      sides: 5,
      radiusStart: 0.0052,
      radiusEnd: 0.0032,
      colorStart: coreBase,
      colorEnd: midWax,
      windStart: 0.02,
      windEnd: 0.14,
    });

    const beadsBase = clamp(Math.round(detailCount * (isDonkeyTail ? 1.15 : isJellyBean ? 0.75 : 0.95)), 12, 26);
    const beads = lod === 0 ? beadsBase : lod === 1 ? Math.max(8, Math.round(beadsBase * 0.66)) : Math.max(5, Math.round(beadsBase * 0.44));
    for (let b = 0; b < beads; b++) {
      const bt = lerp(0.10, 0.98, b / Math.max(1, beads - 1));
      const sample = sampleBezierPoint(sCurve, bt);
      const basis = createOrthonormalBasis(sample.tangent);
      const ba = b * GOLDEN_ANGLE + s * 1.4;
      const radial = addVectors(scaleVector(basis.right, Math.cos(ba)), scaleVector(basis.up, Math.sin(ba)));
      const beadDir = normalizeVector(addVectors(scaleVector(radial, isJellyBean ? 0.86 : 0.76), scaleVector(sample.tangent, isDonkeyTail ? 0.65 : 0.52)));
      const beadLen = width * (isDonkeyTail ? 0.105 : isJellyBean ? 0.095 : 0.082) * lerp(1.06, 0.78, bt);
      const beadRadFactor = isDonkeyTail ? 0.24 : isJellyBean ? 0.36 : 0.34;
      appendSeamlessLatheSolid(surfaceMesh, {
        center: addVectors(sample.position, scaleVector(beadDir, beadLen * 0.48)),
        axis: beadDir,
        height: beadLen,
        rings: 4,
        sides: 6,
        radiusFn: rt => beadLen * beadRadFactor * Math.sin(Math.PI * Math.pow(clamp(rt, 0.04, 0.96), isDonkeyTail ? 0.85 : 0.70)),
        colorFn: rt => mixVectors(midWax, tipTint, isJellyBean ? Math.pow(rt, 1.4) * 0.88 : rt * 0.26),
        wind: bt * 0.14,
      });
    }
  }
}

/**
 * 5. Ornamental Bamboo (Bambusa Emerald Clump, Phyllostachys Golden, Phyllostachys Nigra Black)
 * Dense architectural grove of 6–12 gently curving segmented bamboo culms (`soil` / `wood-bamboo` PBR)
 * with distinct raised double-lip 3D nodal rings at every internode, paired delicate side twigs
 * emerging from upper nodes, and airy weeping fans of slender lance-shaped bamboo leaves!
 */
function buildOrnamentalBamboo(ctx: OrnamentalPropBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isGolden = subType === 'phyllostachys-golden';
  const isBlack = subType === 'phyllostachys-nigra';

  const culmBase = tintColor(primaryColor, isBlack ? 0.72 : 0.84);
  const culmMid = primaryColor;
  const culmTop = isBlack ? mixVectors(primaryColor, secondaryColor, 0.25) : mixVectors(primaryColor, accentColor, 0.22);
  const nodeRingColor = isBlack ? accentColor : LIN_BAMBOO_NODE_PALE;

  const leafBase = tintColor(secondaryColor, 0.78);
  const leafTip = mixVectors(secondaryColor, LIN_LEAF_BRIGHT, 0.28);

  const culmCount = clamp(Math.round(depth * (lod === 2 ? 0.62 : 1)), 4, 12);
  const culmSides = lod === 0 ? 8 : lod === 1 ? 6 : 5;
  const leafDensityScale = clamp(detailCount / 16, 0.6, 1.4);

  for (let c = 0; c < culmCount; c++) {
    const frac = c / Math.max(1, culmCount - 1);
    const isCenter = c < Math.max(2, Math.round(culmCount * 0.35));
    const az = c * GOLDEN_ANGLE + (rng() - 0.5) * 0.36 * irregularity;
    const baseDist = isCenter ? (0.025 + rng() * 0.055) : lerp(0.08, width * 0.24, frac);
    const bx = Math.cos(az) * baseDist;
    const bz = Math.sin(az) * baseDist;

    const culmH = height * (isCenter ? lerp(0.86, 1.0, rng()) : lerp(0.62, 0.90, rng()));
    const archReach = width * (isCenter ? lerp(0.14, 0.28, formFactor) : lerp(0.28, 0.52, formFactor));
    const tx = bx + Math.cos(az) * archReach;
    const tz = bz + Math.sin(az) * archReach;

    const culmCurve: BezierPoints = {
      p0: [bx, 0, bz],
      p1: [lerp(bx, tx, 0.14), culmH * 0.36, lerp(bz, tz, 0.14)],
      p2: [lerp(bx, tx, 0.54), culmH * 0.78, lerp(bz, tz, 0.54)],
      p3: [tx, culmH, tz],
    };

    const culmR = clamp(height * 0.0115 * (isCenter ? 1.12 : 0.82), 0.014, 0.036);
    const internodes = lod === 0 ? 9 : 7;

    // Segmented bamboo culm with distinct raised double-lip 3D nodal ridges!
    appendCappedBezierTube(stemMesh, {
      curve: culmCurve,
      segments: lod === 0 ? internodes * 3 : internodes * 2,
      sides: culmSides,
      radiusStart: culmR,
      radiusEnd: culmR * 0.32,
      colorStart: culmBase,
      colorEnd: culmTop,
      radiusProfile: (t, angle) => {
        const segPhase = (t * internodes) % 1;
        const sheathRidge = Math.exp(-Math.pow((segPhase - 0.46) / 0.055, 2)) * 0.18;
        const nodalRidge = Math.exp(-Math.pow((segPhase - 0.56) / 0.045, 2)) * 0.15;
        // Subtle flattened sulcus groove along alternating internodes (iconic Phyllostachys detail)
        const sulcus = isGolden ? -0.04 * Math.pow(Math.max(0, Math.cos(angle)), 4) : 0;
        return 1.0 + sheathRidge + nodalRidge + sulcus;
      },
      windStart: 0,
      windEnd: 0.76,
    });

    // Crisp pale nodal collar bands + paired upper branches & weeping bamboo leaf fans!
    for (let n = 1; n < internodes; n++) {
      const nt = (n + 0.5) / internodes;
      if (nt > 0.96) continue;
      const sample = sampleBezierPoint(culmCurve, nt);
      const localR = lerp(culmR, culmR * 0.32, nt);

      // Subtle distinct pale ring band at every culm node (especially dramatic on Black Bamboo!)
      if (lod < 2) {
        appendSeamlessLatheSolid(stemMesh, {
          center: sample.position,
          axis: sample.tangent,
          height: localR * 0.65,
          rings: 3,
          sides: culmSides,
          radiusFn: rt => localR * (1.16 + 0.08 * Math.sin(rt * Math.PI)),
          colorFn: () => nodeRingColor,
          wind: nt * 0.68,
        });
      }

      // Paired delicate bamboo twigs sprouting from upper ~65% of culm nodes
      if (nt < 0.34) continue;
      const sideBaseAng = az + (n % 2 === 0 ? 0.55 : Math.PI + 0.55);
      const pairCount = nt > 0.48 && lod < 2 ? 2 : 1;

      for (let p = 0; p < pairCount; p++) {
        const twigAng = sideBaseAng + (p === 0 ? -0.34 : 0.34) + (rng() - 0.5) * 0.25;
        const twigLen = width * lerp(0.32, 0.16, (nt - 0.34) / 0.66) * (0.82 + rng() * 0.32);
        const twigDir = normalizeVector([Math.cos(twigAng) * 0.84, lerp(0.56, 0.24, nt), Math.sin(twigAng) * 0.84]);
        const twigEnd = addVectors(sample.position, scaleVector(twigDir, twigLen));
        const twigMid = addVectors(mixVectors(sample.position, twigEnd, 0.52), [0, twigLen * 0.12, 0]);

        appendCappedBezierTube(stemMesh, {
          curve: { p0: sample.position, p1: twigMid, p2: mixVectors(twigMid, twigEnd, 0.65), p3: twigEnd },
          segments: 4,
          sides: 4,
          radiusStart: localR * 0.26,
          radiusEnd: localR * 0.10,
          colorStart: culmMid,
          colorEnd: leafBase,
          windStart: nt * 0.66,
          windEnd: clamp(nt * 0.82 + 0.16, 0, 1),
        });

        // Lush airy fan of 6–8 slender lanceolate weeping bamboo leaves per twig!
        const fanLeaves = Math.max(4, Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 3) * leafDensityScale * accentFactor));
        const leafLen = clamp(height * 0.082, 0.14, 0.25);
        for (let lf = 0; lf < fanLeaves; lf++) {
          const lt = lerp(0.32, 1.0, lf / Math.max(1, fanLeaves - 1));
          const attach = mixVectors(twigMid, twigEnd, clamp((lt - 0.32) / 0.68, 0, 1));
          const spreadAng = twigAng + ((lf % 2 === 0 ? 1 : -1) * 0.58) + (lf - fanLeaves * 0.5) * 0.16;
          const lfDir = normalizeVector([Math.cos(spreadAng) * 0.92, -0.16 + (rng() - 0.5) * 0.26, Math.sin(spreadAng) * 0.92]);
          appendHighResBotanicalLeaf(foliageMesh, {
            origin: attach,
            direction: lfDir,
            length: leafLen * lerp(0.86, 1.14, rng()),
            width: leafLen * 0.20,
            shape: 'lanceolate',
            rows: lod === 0 ? 5 : 3,
            cols: 2,
            arch: 0.14,
            droop: 0.34,
            cup: 0.06,
            vFold: 0.08,
            colorBase: leafBase,
            colorTip: leafTip,
            windBase: nt * 0.72,
            windTip: clamp(nt * 0.88 + 0.12, 0, 1),
          });
        }
      }
    }
  }
}

export function buildOrnamentalFoliageProp(
  variant: OrnamentalFoliageVariant,
  ctx: OrnamentalPropBuildContext,
): void {
  switch (variant) {
    case 'monstera':
      buildMonstera(ctx);
      break;
    case 'snake-plant':
      buildSnakePlant(ctx);
      break;
    case 'aloe-vera':
      buildAloeVera(ctx);
      break;
    case 'agave':
      buildAgave(ctx);
      break;
    case 'echeveria':
      buildEcheveria(ctx);
      break;
    case 'sempervivum':
      buildSempervivum(ctx);
      break;
    case 'sedum':
      buildSedum(ctx);
      break;
    case 'ornamental-bamboo':
      buildOrnamentalBamboo(ctx);
      break;
  }
}
