import { appendCappedBezierTube as appendCoreCappedBezierTube, appendClosedPole } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, appendQuadGridIndices, createPlantMeshBuffers } from '../../core/geometry/mesh';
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
import type { FlowerVariant, NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { buildGlobalOrnamentalFlower } from './alchemical-world-flower-generator';
import { buildOrnamentalFlowerProp } from './ornamental-flowers';
import type { OrnamentalPropBuildContext } from './ornamental-flowers';
import { buildOrnamentalFoliageProp } from './ornamental-foliage';

interface FlowerTubeOptions {
  readonly radiusStart: number;
  readonly radiusEnd: number;
  readonly rings: number;
  readonly sides: number;
  readonly colorStart: ReadonlyVector3Tuple;
  readonly colorEnd: ReadonlyVector3Tuple;
  readonly windStart?: number;
  readonly windEnd?: number;
  readonly capStart?: boolean;
  readonly capEnd?: boolean;
}

function appendCappedBezierTube(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  options: FlowerTubeOptions,
): void {
  appendCoreCappedBezierTube(mesh, {
    curve: { p0: curve[0], p1: curve[1], p2: curve[2], p3: curve[3] },
    segments: Math.max(2, options.rings),
    sides: Math.max(3, options.sides),
    radiusStart: options.radiusStart,
    radiusEnd: options.radiusEnd,
    colorStart: options.colorStart,
    colorEnd: options.colorEnd,
    windStart: options.windStart ?? 0,
    windEnd: options.windEnd ?? 0,
    capStart: options.capStart ?? true,
    capEnd: options.capEnd ?? true,
  });
}

// Calibrated linear-space botanical accents (never mix raw sRGB floats!)
const LIN_WARM_CREAM = srgbHexToLinear('#f7f1e0');
const LIN_PURE_IVORY = srgbHexToLinear('#faf7ef');
const LIN_SUN_AMBER = srgbHexToLinear('#d97a0c');
const LIN_POLLEN_GOLD = srgbHexToLinear('#f0b618');
const LIN_LIME_THROAT = srgbHexToLinear('#88b836');
const LIN_STIGMA_PALE = srgbHexToLinear('#b8d672');
const LIN_ROSE_THORN = srgbHexToLinear('#6d2424');
const LIN_LEAF_HIGHLIGHT = srgbHexToLinear('#6aa43a');
const LIN_GLAUCOUS_TINT = srgbHexToLinear('#5d8d78');
const LIN_BURGUNDY_SPOT = srgbHexToLinear('#520d26');
const LIN_CHOCOLATE_SPOT = srgbHexToLinear('#38140a');
const LIN_PARROT_GOLD = srgbHexToLinear('#f4c41c');
const LIN_PARROT_GREEN = srgbHexToLinear('#4b9232');
const LIN_TULIP_DARK_HEART = srgbHexToLinear('#2d1222');
const LIN_WARM_SHADOW = srgbHexToLinear('#c8baa0');

interface FlowerBuildContext {
  readonly recipe: NaturePropRecipe;
  readonly subType: string;
  readonly lod: 0 | 1 | 2;
  readonly rng: () => number;
  readonly stemMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly foliageMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly petalsMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly surfaceMesh: PlantMeshBuffers<PropMeshSlot>;
  readonly petalPrimary: Vector3Tuple;
  readonly petalShade: Vector3Tuple;
  readonly petalHighlight: Vector3Tuple;
  readonly stemBase: Vector3Tuple;
  readonly stemMid: Vector3Tuple;
  readonly leafTip: Vector3Tuple;
  readonly accentColor: Vector3Tuple;
}

interface PetalSurfaceOptions {
  readonly origin: Vector3Tuple;
  readonly forward: Vector3Tuple;
  readonly upHint: Vector3Tuple;
  readonly length: number;
  readonly maxWidth: number;
  readonly archUp: number;
  readonly tipReflex: number;
  readonly cupping: number;
  readonly widthProfile: (v: number) => number;
  readonly baseColor: Vector3Tuple;
  readonly midColor: Vector3Tuple;
  readonly tipColor: Vector3Tuple;
  readonly segsL: number;
  readonly segsW: number;
  readonly windBase: number;
  readonly windTip: number;
  readonly tipRoundness?: number;
  readonly tipNotch?: number;
  readonly lipRoll?: number;
  readonly marginRuffle?: number;
  readonly ruffleFreq?: number;
  readonly axialTwist?: number;
  readonly midribRidge?: number;
  readonly rimColor?: Vector3Tuple;
  readonly rimWidth?: number;
  readonly speckleColor?: Vector3Tuple;
  readonly speckleStrength?: number;
  readonly flameColor?: Vector3Tuple;
  readonly keelColor?: Vector3Tuple;
  readonly seedPhase?: number;
}

/**
 * High-precision doubly-curved botanical petal or leaf surface with finite-difference
 * smooth normals, optional rose-style recurved rolled upper lip (`lipRoll`), ruffled margins
 * (`marginRuffle`), white/contrasting petal borders (`rimColor`), and nectar spots (`speckleColor`).
 */
function appendSculptedBlade(mesh: PlantMeshBuffers<PropMeshSlot>, opts: PetalSurfaceOptions): void {
  const fwd = normalizeVector(opts.forward);
  const sideRaw = crossProduct(fwd, opts.upHint);
  const sideLen = Math.hypot(sideRaw[0], sideRaw[1], sideRaw[2]);
  const side = sideLen > 1e-5
    ? normalizeVector(sideRaw)
    : createOrthonormalBasis(fwd).right;
  const up = normalizeVector(crossProduct(side, fwd));
  const start = mesh.positions.length / 3;

  const tipRound = opts.tipRoundness ?? 0;
  const tipNotch = opts.tipNotch ?? 0;
  const lipRoll = opts.lipRoll ?? 0;
  const ruffle = opts.marginRuffle ?? 0;
  const ruffleFreq = opts.ruffleFreq ?? 11;
  const twist = opts.axialTwist ?? 0;
  const midribRidge = opts.midribRidge ?? 0;
  const phase = opts.seedPhase ?? 0;

  const evalLocal = (u: number, v: number): Vector3Tuple => {
    const s = (u - 0.5) * 2; // -1..1 across petal width
    const absS = Math.abs(s);
    const w = s * opts.maxWidth * 0.5 * opts.widthProfile(v);
    const roundPull = tipRound > 0 ? tipRound * Math.pow(v, 2.0) * (s * s) * opts.length : 0;
    const notchPull = tipNotch > 0 ? tipNotch * Math.pow(v, 3.0) * Math.max(0, 1 - absS * 1.4) * opts.length : 0;

    // Rose/lily rolled lip pulls back smoothly near apex while dipping outward
    const lipT = lipRoll !== 0 && v > 0.62 ? (v - 0.62) / 0.38 : 0;
    const lipAlongPull = lipT > 0 ? lipRoll * lipT * lipT * 0.16 * opts.length * (0.45 + 0.55 * absS) : 0;
    const lipOutDip = lipT > 0 ? lipRoll * Math.pow(lipT, 1.8) * 0.34 * opts.length * (0.45 + 0.55 * (1 - absS * 0.25)) : 0;

    const along = Math.max(0, opts.length * v - roundPull - notchPull - lipAlongPull);
    const arch = opts.length * (opts.archUp * Math.sin(Math.PI * Math.pow(v, 0.84)) - opts.tipReflex * Math.pow(v, 2.35)) - lipOutDip;
    const cupFade = lipT > 0 ? 1 - lipT * 0.55 : 1;
    const cup = opts.cupping * opts.maxWidth * (Math.pow(absS, 1.55) - 0.32) * Math.sin(Math.PI * clamp(v, 0.04, 0.96)) * cupFade;

    const ruffleWave = ruffle > 0
      ? ruffle * opts.maxWidth * Math.pow(absS, 1.4) * Math.sin(v * Math.PI * ruffleFreq + phase + s * 2.2) * Math.sin(Math.PI * clamp(v, 0.08, 0.98))
      : 0;
    const keel = midribRidge !== 0
      ? midribRidge * opts.maxWidth * Math.exp(-Math.pow(absS * 4.5, 2)) * Math.sin(Math.PI * clamp(v, 0.05, 0.95))
      : 0;

    // Optional gentle axial twist along petal length (e.g. Parrot tulip)
    const twistAng = twist * v * v;
    const cosT = Math.cos(twistAng);
    const sinT = Math.sin(twistAng);
    const localSide = w * cosT - (cup + ruffleWave + keel) * sinT;
    const localUp = arch + w * sinT + (cup + ruffleWave + keel) * cosT;

    return addVectors(
      opts.origin,
      addVectors(
        scaleVector(fwd, along),
        addVectors(scaleVector(side, localSide), scaleVector(up, localUp)),
      ),
    );
  };

  for (let i = 0; i <= opts.segsL; i++) {
    const v = i / opts.segsL;
    let col = v < 0.45
      ? mixVectors(opts.baseColor, opts.midColor, v / 0.45)
      : mixVectors(opts.midColor, opts.tipColor, (v - 0.45) / 0.55);
    const wind = opts.windBase + (opts.windTip - opts.windBase) * v;

    for (let j = 0; j <= opts.segsW; j++) {
      const u = j / opts.segsW;
      const absS = Math.abs(u - 0.5) * 2;
      const p = evalLocal(u, v);
      const du = 0.035;
      const dv = 0.035;
      const pU0 = evalLocal(clamp(u - du, 0, 1), v);
      const pU1 = evalLocal(clamp(u + du, 0, 1), v);
      const pV0 = evalLocal(u, clamp(v - dv, 0, 1));
      const pV1 = evalLocal(u, clamp(v + dv, 0, 1));
      const n = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));

      // Delicate midrib & parallel striation shading
      const midribShade = 1 - 0.06 * Math.exp(-Math.pow((u - 0.5) * 9, 2));
      let vertexCol = scaleVector(col, midribShade);

      // Contrasting crisp rim (e.g. Stargazer Lily white border, Peony Tulip blush edge)
      if (opts.rimColor) {
        const rimW = opts.rimWidth ?? 0.24;
        const rimEdge = clamp((absS - (1 - rimW)) / rimW, 0, 1);
        const tipEdge = clamp((v - 0.86) / 0.14, 0, 1);
        const rimMask = clamp(Math.max(rimEdge * rimEdge, tipEdge * 0.85), 0, 1) * clamp(v * 3.0, 0, 1);
        if (rimMask > 0.01) {
          vertexCol = mixVectors(vertexCol, opts.rimColor, rimMask * 0.92);
        }
      }

      // Flame streaks (e.g. Parrot Tulip gold/emerald streaks)
      if (opts.flameColor && v > 0.22) {
        const flameWave = Math.sin(absS * 14 + v * 7 + phase) * 0.5 + 0.5;
        const flameMask = clamp((absS - 0.36) * 1.4, 0, 1) * clamp((v - 0.22) * 1.4, 0, 1) * flameWave;
        if (flameMask > 0.05) {
          vertexCol = mixVectors(vertexCol, opts.flameColor, clamp(flameMask * 0.78, 0, 0.82));
        }
      }
      if (opts.keelColor && absS < 0.26 && v < 0.72) {
        const keelMask = (1 - absS / 0.26) * (1 - v / 0.72);
        vertexCol = mixVectors(vertexCol, opts.keelColor, keelMask * 0.55);
      }

      // Botanical nectar freckles / raised papillae (e.g. Oriental & Tiger Lily)
      if (opts.speckleColor && v > 0.14 && v < 0.72 && absS < 0.72) {
        const strength = opts.speckleStrength ?? 0.78;
        const wave = Math.sin(v * 36 + u * 26 + phase) * Math.cos(v * 28 - u * 31 + phase * 0.7);
        if (wave > 0.42) {
          const dotMask = clamp((wave - 0.42) * 2.1, 0, 1) * strength;
          vertexCol = mixVectors(vertexCol, opts.speckleColor, dotMask);
        }
      }

      appendMeshVertex(mesh, p, n, u, v, vertexCol, wind);
    }
  }
  appendQuadGridIndices(mesh, start, opts.segsL, opts.segsW);
}

/** Smooth organic domed receptacle / rose hip / sunflower backing cup. */
function appendOrganicDome(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  radius: number,
  height: number,
  innerColor: Vector3Tuple,
  outerColor: Vector3Tuple,
  rings: number,
  sides: number,
  windWeight: number,
  urnFactor = 0,
): void {
  const frame = createOrthonormalBasis(axis);
  const start = mesh.positions.length / 3;

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    // Urn profile pinches gently near base/neck for realistic rose hip (hypanthium)
    const rad = urnFactor > 0
      ? radius * Math.sin(t * Math.PI * 0.88 + 0.12) * (1 + urnFactor * 0.22 * Math.sin(t * Math.PI))
      : radius * Math.sin(t * Math.PI * 0.54);
    const h = urnFactor > 0
      ? height * (1 - t)
      : height * Math.cos(t * Math.PI * 0.5) - (t > 0.86 ? height * 0.22 * ((t - 0.86) / 0.14) : 0);
    const col = mixVectors(innerColor, outerColor, Math.pow(t, 1.35));

    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const radialDir = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const bump = urnFactor > 0 ? 1 : 1 + 0.032 * Math.sin(a * 13 + t * 22) * Math.sin(t * Math.PI);
      const p = addVectors(
        center,
        addVectors(scaleVector(radialDir, rad * bump), scaleVector(frame.forward, h)),
      );
      const n = urnFactor > 0
        ? normalizeVector(addVectors(scaleVector(radialDir, 0.85), scaleVector(frame.forward, (0.5 - t) * 0.6)))
        : normalizeVector(addVectors(scaleVector(frame.forward, Math.cos(t * Math.PI * 0.44)), scaleVector(radialDir, Math.sin(t * Math.PI * 0.44))));
      appendMeshVertex(mesh, p, n, 0.5 + 0.48 * t * Math.cos(a), 0.5 + 0.48 * t * Math.sin(a), col, windWeight);
    }
  }

  // Verify outward winding against vertex normals so FrontSide domes (seed discs, receptacles, hips) are NEVER backface-culled!
  const stride = sides + 1;
  const sampleRow = Math.min(1, rings - 1);
  const i0 = start + sampleRow * stride;
  const i1 = i0 + 1;
  const i2 = i0 + stride;
  const p0: Vector3Tuple = [mesh.positions[i0 * 3]!, mesh.positions[i0 * 3 + 1]!, mesh.positions[i0 * 3 + 2]!];
  const p1: Vector3Tuple = [mesh.positions[i1 * 3]!, mesh.positions[i1 * 3 + 1]!, mesh.positions[i1 * 3 + 2]!];
  const p2: Vector3Tuple = [mesh.positions[i2 * 3]!, mesh.positions[i2 * 3 + 1]!, mesh.positions[i2 * 3 + 2]!];
  const nRef: Vector3Tuple = [mesh.normals[i2 * 3]!, mesh.normals[i2 * 3 + 1]!, mesh.normals[i2 * 3 + 2]!];
  const triN = crossProduct(subtractVectors(p1, p0), subtractVectors(p2, p0));
  const flipWinding = dotProduct(triN, nRef) < 0;

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = start + r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (flipWinding) {
        mesh.indices.push(a, c, b, b, c, d);
      } else {
        mesh.indices.push(a, b, c, b, d, c);
      }
    }
  }
}

/**
 * Populates a composite flower disc (Sunflower / Daisy / Gerbera / Chamomile) with 3D Fibonacci
 * phyllotaxis achenes and an active golden-pollen outer floret crown ring.
 */
function appendFibonacciFlorets(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  discRadius: number,
  domeHeight: number,
  floretCount: number,
  style: 'sunflower' | 'daisy' | 'gerbera' | 'chamomile',
  coreColor: Vector3Tuple,
  pollenRingColor: Vector3Tuple,
  windWeight: number,
): void {
  const frame = createOrthonormalBasis(axis);
  for (let i = 0; i < floretCount; i++) {
    const frac = (i + 0.5) / floretCount;
    const rNorm = Math.sqrt(frac);
    const theta = i * GOLDEN_ANGLE;
    const radialDir = addVectors(scaleVector(frame.right, Math.cos(theta)), scaleVector(frame.up, Math.sin(theta)));
    const radPos = discRadius * 0.94 * rNorm;
    const domeY = domeHeight * Math.cos(rNorm * Math.PI * (style === 'chamomile' ? 0.50 : 0.47));
    const basePos = addVectors(
      center,
      addVectors(scaleVector(radialDir, radPos), scaleVector(frame.forward, domeY)),
    );

    const isPollenCrown = (style === 'sunflower' || style === 'gerbera') && rNorm > 0.62 && rNorm < 0.94;
    const isOuterRim = style === 'sunflower' && rNorm >= 0.94;
    let baseCol = coreColor;
    let tipCol = scaleVector(coreColor, 1.18);

    if (style === 'sunflower') {
      if (isPollenCrown) {
        const vary = 0.25 + 0.35 * (Math.sin(i * 1.9) * 0.5 + 0.5);
        baseCol = mixVectors(coreColor, pollenRingColor, 0.62);
        tipCol = mixVectors(pollenRingColor, LIN_POLLEN_GOLD, vary);
      } else if (isOuterRim) {
        baseCol = scaleVector(coreColor, 0.72);
        tipCol = mixVectors(coreColor, LIN_SUN_AMBER, 0.36);
      } else {
        // Deep velvet dark center spiral with subtle bronze achene rhythm
        const seedTone = 0.66 + 0.32 * (((i * 7) % 5) / 4);
        baseCol = scaleVector(coreColor, seedTone * 0.85);
        tipCol = scaleVector(coreColor, seedTone * 1.24);
      }
    } else if (style === 'gerbera') {
      baseCol = isPollenCrown ? mixVectors(coreColor, pollenRingColor, 0.48) : scaleVector(coreColor, 0.78);
      tipCol = isPollenCrown ? mixVectors(pollenRingColor, LIN_POLLEN_GOLD, 0.45) : scaleVector(coreColor, 1.12);
    } else {
      // Daisy / Chamomile warm honey-gold button florets
      const centerDepth = clamp(rNorm * 0.9, 0, 1);
      baseCol = mixVectors(scaleVector(coreColor, 0.74), coreColor, centerDepth);
      tipCol = mixVectors(coreColor, LIN_POLLEN_GOLD, 0.28 + centerDepth * 0.26);
    }

    const pipR = discRadius * (
      style === 'sunflower' ? (isPollenCrown ? 0.056 : 0.048)
        : style === 'gerbera' ? 0.068
          : 0.092
    );
    const pipH = discRadius * (
      style === 'sunflower' ? (isPollenCrown ? 0.145 : 0.072)
        : style === 'gerbera' ? (isPollenCrown ? 0.14 : 0.085)
          : 0.11
    );
    const upDir = normalizeVector(addVectors(scaleVector(frame.forward, 0.90), scaleVector(radialDir, rNorm * 0.42)));
    const tipPos = addVectors(basePos, scaleVector(upDir, pipH));
    const pipFrame = createOrthonormalBasis(upDir);

    const tipIdx = mesh.positions.length / 3;
    appendMeshVertex(mesh, tipPos, upDir, 0.5, 1, tipCol, windWeight);
    const sides = 4;
    const ringStart = mesh.positions.length / 3;
    for (let s = 0; s < sides; s++) {
      const a = (TAU * s) / sides + theta;
      const dir = addVectors(scaleVector(pipFrame.right, Math.cos(a)), scaleVector(pipFrame.up, Math.sin(a)));
      const p = addVectors(basePos, scaleVector(dir, pipR));
      const n = normalizeVector(addVectors(scaleVector(dir, 0.74), scaleVector(upDir, 0.67)));
      appendMeshVertex(mesh, p, n, s / sides, 0, baseCol, windWeight);
    }
    const f0: Vector3Tuple = [
      mesh.positions[ringStart * 3]!,
      mesh.positions[ringStart * 3 + 1]!,
      mesh.positions[ringStart * 3 + 2]!,
    ];
    const f1: Vector3Tuple = [
      mesh.positions[(ringStart + 1) * 3]!,
      mesh.positions[(ringStart + 1) * 3 + 1]!,
      mesh.positions[(ringStart + 1) * 3 + 2]!,
    ];
    const faceOut = crossProduct(subtractVectors(f1, f0), subtractVectors(tipPos, f0));
    const flipPip = dotProduct(faceOut, upDir) < 0;
    for (let s = 0; s < sides; s++) {
      const a = ringStart + s;
      const b = ringStart + ((s + 1) % sides);
      if (flipPip) {
        mesh.indices.push(a, tipIdx, b);
      } else {
        mesh.indices.push(a, b, tipIdx);
      }
    }
  }
}

/** Overlapping calyx sepals or involucral bracts wrapping underneath the flower receptacle. */
function appendCalyxRing(
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  headBase: Vector3Tuple,
  headAxis: Vector3Tuple,
  radius: number,
  sepalCount: number,
  stemColor: Vector3Tuple,
  leafTipColor: Vector3Tuple,
  lod: 0 | 1 | 2,
  windWeight: number,
  layers = 1,
  reflex = 0.28,
): void {
  const frame = createOrthonormalBasis(headAxis);
  const segsL = lod === 0 ? 5 : 3;
  const segsW = lod === 0 ? 2 : 1;

  for (let layer = 0; layer < layers; layer++) {
    const layerRatio = layers > 1 ? layer / (layers - 1) : 0;
    const count = layer === 0 ? sepalCount : Math.max(5, Math.round(sepalCount * 0.85));
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count + 0.25 + layer * (Math.PI / count);
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const dir = normalizeVector(
        addVectors(
          scaleVector(radial, 0.86 - layerRatio * 0.14),
          scaleVector(frame.forward, -0.14 - layerRatio * 0.28),
        ),
      );
      appendSculptedBlade(foliageMesh, {
        origin: addVectors(headBase, scaleVector(frame.forward, -radius * (0.04 + layerRatio * 0.11))),
        forward: dir,
        upHint: frame.forward,
        length: radius * (0.68 + layerRatio * 0.16),
        maxWidth: radius * (0.25 - layerRatio * 0.04),
        archUp: 0.12,
        tipReflex: reflex + layerRatio * 0.14,
        cupping: -0.16,
        widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.70)) * (1 - 0.36 * v),
        baseColor: scaleVector(stemColor, 0.78),
        midColor: stemColor,
        tipColor: leafTipColor,
        segsL,
        segsW,
        windBase: windWeight,
        windTip: windWeight,
      });
    }
  }
}

/** Realistic closed or half-cracking side bud (rosebud, daisy bud, or sunflower bud). */
function appendFloralBud(
  ctx: FlowerBuildContext,
  attach: Vector3Tuple,
  yaw: number,
  pedicelLen: number,
  budRadius: number,
  style: 'rose' | 'daisy' | 'sunflower',
  windWeight: number,
): void {
  const { stemMesh, foliageMesh, petalsMesh, stemBase, stemMid, leafTip, petalPrimary, petalShade, lod } = ctx;
  const outDir: Vector3Tuple = [Math.cos(yaw), 0.92, Math.sin(yaw)];
  // Smooth S-curving side pedicel hugging the parent stem upward before gracefully arcing outward
  const p1 = addVectors(attach, [Math.cos(yaw) * pedicelLen * 0.22, pedicelLen * 0.46, Math.sin(yaw) * pedicelLen * 0.22]);
  const p2 = addVectors(attach, [Math.cos(yaw) * pedicelLen * 0.68, pedicelLen * 0.84, Math.sin(yaw) * pedicelLen * 0.68]);
  const tip = addVectors(attach, [Math.cos(yaw) * pedicelLen * 0.82, pedicelLen * 1.12, Math.sin(yaw) * pedicelLen * 0.82]);
  const pedR = Math.max(0.0018, budRadius * 0.16);

  appendCappedBezierTube(stemMesh, [attach, p1, p2, tip], {
    radiusStart: pedR * 1.12,
    radiusEnd: pedR * 0.78,
    rings: lod === 0 ? 6 : 3,
    sides: lod === 0 ? 6 : 4,
    colorStart: stemBase,
    colorEnd: stemMid,
    windStart: windWeight * 0.75,
    windEnd: windWeight,
  });

  const budAxis = normalizeVector(addVectors(scaleVector(normalizeVector(outDir), 0.28), [0, 0.96, 0]));
  const frame = createOrthonormalBasis(budAxis);
  const budH = budRadius * (style === 'rose' ? 2.05 : style === 'sunflower' ? 1.05 : 1.18);

  // Delicate slim teardrop green base cup
  appendOrganicDome(
    stemMesh,
    addVectors(tip, scaleVector(frame.forward, -budRadius * 0.10)),
    scaleVector(frame.forward, -1),
    budRadius * 0.56,
    budRadius * 0.68,
    scaleVector(stemMid, 0.82),
    stemMid,
    3,
    lod === 0 ? 8 : 6,
    windWeight,
    style === 'rose' ? 0.5 : 0,
  );

  // Peeking colorful tightly wrapped inner bud cone (negative archUp bulges OUTWARD when upHint = -radial!)
  const budLayers = style === 'rose' ? 5 : 4;
  for (let i = 0; i < budLayers; i++) {
    const a = (TAU * i) / budLayers + i * 0.35;
    const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
    const pDir = normalizeVector(addVectors(scaleVector(frame.forward, 0.97), scaleVector(radial, 0.14)));
    appendSculptedBlade(petalsMesh, {
      origin: addVectors(tip, scaleVector(radial, budRadius * 0.14)),
      forward: pDir,
      upHint: scaleVector(radial, -1),
      length: budH,
      maxWidth: budRadius * 1.26,
      archUp: -0.18,
      tipReflex: -0.26,
      cupping: 0.44,
      widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.62)),
      baseColor: petalShade,
      midColor: petalPrimary,
      tipColor: mixVectors(petalPrimary, LIN_WARM_CREAM, 0.14),
      segsL: lod === 0 ? 5 : 3,
      segsW: lod === 0 ? 3 : 2,
      windBase: windWeight,
      windTip: windWeight,
      tipRoundness: 0.16,
    });
  }

  // Clinging green sepals hugging the bud sides
  const sepalCount = style === 'sunflower' ? 7 : 5;
  for (let s = 0; s < sepalCount; s++) {
    const a = (TAU * s) / sepalCount + 0.2;
    const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
    const sDir = normalizeVector(addVectors(scaleVector(frame.forward, 0.92), scaleVector(radial, 0.32)));
    appendSculptedBlade(foliageMesh, {
      origin: addVectors(tip, scaleVector(radial, budRadius * 0.28)),
      forward: sDir,
      upHint: scaleVector(radial, -1),
      length: budH * (style === 'rose' ? 1.08 : 0.86),
      maxWidth: budRadius * 0.48,
      archUp: -0.10,
      tipReflex: style === 'rose' ? 0.28 : -0.10,
      cupping: 0.22,
      widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72)) * (1 - 0.42 * v),
      baseColor: stemBase,
      midColor: stemMid,
      tipColor: leafTip,
      segsL: 4,
      segsW: 2,
      windBase: windWeight,
      windTip: windWeight,
    });
  }
}

/** Graceful slender arched petiole + lush cordate (heart-shaped) serrated sunflower leaf. */
function appendSunflowerLeaf(
  ctx: FlowerBuildContext,
  attach: Vector3Tuple,
  yaw: number,
  leafLen: number,
  windBase: number,
  windTip: number,
): void {
  const { stemMesh, foliageMesh, stemBase, stemMid, leafTip, lod } = ctx;
  const petLen = leafLen * 0.42;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const p1: Vector3Tuple = [attach[0] + cosY * petLen * 0.34, attach[1] + petLen * 0.36, attach[2] + sinY * petLen * 0.34];
  const p2: Vector3Tuple = [attach[0] + cosY * petLen * 0.74, attach[1] + petLen * 0.48, attach[2] + sinY * petLen * 0.74];
  const bladeBase: Vector3Tuple = [attach[0] + cosY * petLen, attach[1] + petLen * 0.44, attach[2] + sinY * petLen];

  appendCappedBezierTube(stemMesh, [attach, p1, p2, bladeBase], {
    radiusStart: leafLen * 0.020,
    radiusEnd: leafLen * 0.012,
    rings: lod === 0 ? 5 : 3,
    sides: lod === 0 ? 6 : 4,
    colorStart: stemBase,
    colorEnd: stemMid,
    windStart: windBase,
    windEnd: lerp(windBase, windTip, 0.45),
  });

  // Launch smoothly continuing the petiole upward-outward tangent, then curve gently down (zero origami kink!)
  const bladeDir = normalizeVector([cosY * 0.94, 0.24, sinY * 0.94]);
  appendSculptedBlade(foliageMesh, {
    origin: addVectors(bladeBase, [-cosY * leafLen * 0.03, 0.002, -sinY * leafLen * 0.03]),
    forward: bladeDir,
    upHint: [0, 1, 0],
    length: leafLen * 0.86,
    maxWidth: leafLen * 0.74,
    archUp: 0.10,
    tipReflex: 0.38,
    cupping: 0.16,
    midribRidge: -0.04,
    marginRuffle: 0.03,
    ruffleFreq: 7,
    seedPhase: yaw * 2.1,
    widthProfile: v => {
      // Authentic soft heart-shaped (cordate) Helianthus blade with rounded basal lobes & serrated margins
      const baseRound = smoothClamp01(v / 0.16);
      const heartEnv = Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.62)) * (1.14 - 0.34 * v);
      const serr = 0.94 + 0.06 * Math.sin(v * Math.PI * 16);
      return (0.18 + 0.82 * baseRound) * heartEnv * serr;
    },
    baseColor: stemBase,
    midColor: stemMid,
    tipColor: leafTip,
    segsL: lod === 0 ? 10 : lod === 1 ? 6 : 4,
    segsW: lod === 0 ? 6 : lod === 1 ? 4 : 2,
    windBase: lerp(windBase, windTip, 0.4),
    windTip,
    tipRoundness: 0.08,
  });
}

function smoothClamp01(x: number): number {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Builds a complete Sunflower (Giant Mammoth, Teddy Bear Pompom, or Velvet Queen). */
function buildSunflower(ctx: FlowerBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isTeddy = subType === 'teddy-bear';
  const isVelvet = subType === 'velvet-queen';

  const stemCount = Math.max(1, Math.min(5, Math.round(depth)));
  const stemRings = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const stemSides = lod === 0 ? 9 : lod === 1 ? 6 : 5;
  const segsL = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const segsW = lod === 0 ? 5 : lod === 1 ? 3 : 2;

  const renderHead = (
    headPos: Vector3Tuple,
    headAxis: Vector3Tuple,
    diam: number,
    openAmt: number,
    windW: number,
    isSecondary: boolean,
  ): void => {
    const frame = createOrthonormalBasis(headAxis);
    const rad = diam * 0.5;
    const discR = rad * (isTeddy ? 0.34 : 0.46);
    const discH = discR * (isTeddy ? 0.42 : 0.24);

    // Fleshy green domed receptacle backing cup
    appendOrganicDome(
      stemMesh,
      addVectors(headPos, scaleVector(frame.forward, -discH * 0.14)),
      scaleVector(frame.forward, -1),
      discR * 1.12,
      discH * 1.35,
      scaleVector(ctx.stemMid, 0.76),
      ctx.stemMid,
      lod === 0 ? 6 : 4,
      lod === 0 ? 16 : 10,
      windW,
    );

    // 2 staggered rows of pointed green involucral phyllaries wrapping back rim
    appendCalyxRing(
      foliageMesh,
      headPos,
      headAxis,
      rad * 0.96,
      isSecondary ? 11 : 16,
      ctx.stemMid,
      ctx.leafTip,
      lod,
      windW,
      2,
      0.34,
    );

    if (!isTeddy) {
      // Textured dark seed-head disc + 3D Fibonacci achenes + raised golden pollen crown
      const discCore = scaleVector(ctx.accentColor, 0.62);
      const discOuter = mixVectors(ctx.accentColor, LIN_SUN_AMBER, 0.32);
      appendOrganicDome(
        surfaceMesh,
        addVectors(headPos, scaleVector(frame.forward, discH * 0.08)),
        frame.forward,
        discR,
        discH,
        discCore,
        discOuter,
        lod === 0 ? 6 : 4,
        lod === 0 ? 16 : 10,
        windW,
      );

      const floretCount = isSecondary
        ? (lod === 0 ? 48 : lod === 1 ? 24 : 12)
        : (lod === 0 ? 112 : lod === 1 ? 54 : 22);
      const pollenCol = isVelvet
        ? mixVectors(LIN_SUN_AMBER, LIN_POLLEN_GOLD, 0.55)
        : mixVectors(ctx.petalPrimary, LIN_POLLEN_GOLD, 0.48);
      appendFibonacciFlorets(
        surfaceMesh,
        addVectors(headPos, scaleVector(frame.forward, discH * 0.08)),
        frame.forward,
        discR,
        discH,
        floretCount,
        'sunflower',
        discCore,
        pollenCol,
        windW,
      );
    }

    // Ray petal rings: Teddy Bear fills entire dome into a plush chrysanthemum-like pompom!
    const layerCount = isTeddy ? (lod === 2 ? 3 : 5) : 2;
    const baseCount = Math.max(12, Math.round(detailCount * (isSecondary ? 0.78 : 1) * (lod === 2 ? 0.62 : 1)));

    for (let layer = 0; layer < layerCount; layer++) {
      const layerFrac = layerCount > 1 ? layer / (layerCount - 1) : 0; // 0 = outer, 1 = innermost
      const count = isTeddy
        ? Math.max(8, Math.round(baseCount * lerp(1.15, 0.42, layerFrac)))
        : layer === 0 ? baseCount : Math.max(10, Math.round(baseCount * 0.90));

      for (let i = 0; i < count; i++) {
        const angle = (TAU * i) / count + layer * (Math.PI / count + 0.22) + (rng() - 0.5) * 0.11 * irregularity;
        const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
        const pitch = isTeddy
          ? lerp(-0.08, 1.18, Math.pow(layerFrac, 0.92)) + (rng() - 0.5) * 0.12 * irregularity
          : (1 - openAmt) * 1.12 + (layer === 0 ? 0.12 : -0.06) + (rng() - 0.5) * 0.09 * irregularity;
        const dir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(frame.forward, Math.sin(pitch))));
        const ringRadius = isTeddy
          ? discR * lerp(0.95, 0.12, layerFrac)
          : discR * (layer === 0 ? 0.88 : 0.92);
        const zLift = isTeddy ? discH * lerp(0.10, 0.88, layerFrac) : (layer === 0 ? 0.008 : -0.004);
        const petalOrigin = addVectors(headPos, addVectors(scaleVector(radial, ringRadius), scaleVector(frame.forward, zLift)));
        const petalLen = rad * (isTeddy ? lerp(0.76, 0.34, layerFrac) : 0.74) * (0.90 + rng() * 0.18 * irregularity);
        const petalW = isTeddy
          ? rad * lerp(0.24, 0.14, layerFrac)
          : (TAU * discR) / count * 1.88;

        const baseCol = isVelvet
          ? scaleVector(ctx.petalPrimary, 0.46)
          : isTeddy
            ? mixVectors(ctx.accentColor, ctx.petalPrimary, 0.35 + (1 - layerFrac) * 0.35)
            : mixVectors(ctx.petalShade, LIN_SUN_AMBER, 0.44);
        const midCol = isVelvet
          ? ctx.petalPrimary
          : ctx.petalPrimary;
        const tipCol = isVelvet
          ? mixVectors(ctx.petalPrimary, LIN_POLLEN_GOLD, 0.52)
          : mixVectors(ctx.petalPrimary, LIN_POLLEN_GOLD, 0.24);

        appendSculptedBlade(petalsMesh, {
          origin: petalOrigin,
          forward: dir,
          upHint: frame.forward,
          length: petalLen,
          maxWidth: petalW,
          archUp: (isTeddy ? 0.24 : 0.11) * formFactor,
          tipReflex: (isTeddy ? 0.16 : 0.24) * formFactor * openAmt,
          cupping: isTeddy ? 0.28 : 0.18,
          midribRidge: 0.035,
          widthProfile: v => 0.26 + 0.74 * Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.72)) * (1.06 - 0.18 * v),
          baseColor: baseCol,
          midColor: midCol,
          tipColor: tipCol,
          segsL: isTeddy ? Math.max(3, segsL - 2) : segsL,
          segsW: isTeddy ? Math.max(2, segsW - 2) : segsW,
          windBase: windW,
          windTip: windW,
          tipRoundness: 0.09,
        });
      }
    }
  };

  for (let s = 0; s < stemCount; s++) {
    const isHero = s === 0;
    const a = (TAU * s) / Math.max(1, stemCount) + (rng() - 0.5) * 0.4;
    const spreadDist = isHero ? 0 : width * (0.28 + rng() * 0.28);
    const stemH = height * (isTeddy ? 0.78 : 1.0) * (isHero ? 1 : 0.74 + rng() * 0.20);
    const headDiam = width * (isTeddy ? 0.72 : isVelvet ? 0.84 : 1.0) * (isHero ? 1 : 0.78 + rng() * 0.16);
    const leanAngle = isHero ? Math.PI * 0.24 + (rng() - 0.5) * 0.24 : a;
    const leanMag = stemH * (0.14 + irregularity * 0.12 + (isHero ? 0 : 0.12));

    const basePos: Vector3Tuple = [Math.cos(a) * spreadDist * 0.34, 0, Math.sin(a) * spreadDist * 0.34];
    // Graceful botanical S-curve with natural slender nodding sunflower neck near the heavy blossom
    const p1: Vector3Tuple = [
      basePos[0] - Math.cos(leanAngle) * leanMag * 0.14,
      stemH * 0.36,
      basePos[2] - Math.sin(leanAngle) * leanMag * 0.14,
    ];
    const p2: Vector3Tuple = [
      basePos[0] + Math.cos(leanAngle) * leanMag * 0.58,
      stemH * 0.84,
      basePos[2] + Math.sin(leanAngle) * leanMag * 0.58,
    ];
    const topPos: Vector3Tuple = [
      basePos[0] + Math.cos(leanAngle) * leanMag * 1.18,
      stemH * 0.96,
      basePos[2] + Math.sin(leanAngle) * leanMag * 1.18,
    ];
    const stemCurve: CubicBezierCurve = [basePos, p1, p2, topPos];
    const stemR = Math.max(0.0065, headDiam * (isTeddy ? 0.040 : 0.042));

    appendCappedBezierTube(stemMesh, stemCurve, {
      radiusStart: stemR * 1.38,
      radiusEnd: stemR * 0.72,
      rings: stemRings,
      sides: stemSides,
      colorStart: ctx.stemBase,
      colorEnd: ctx.stemMid,
      windStart: 0,
      windEnd: 0.82,
    });

    // Broad cordate serrated sunflower leaves spiraling cleanly on arched petioles
    const leafCount = isTeddy ? 8 : 7;
    for (let l = 0; l < leafCount; l++) {
      const t = 0.14 + (l / leafCount) * 0.62;
      const attach = sampleCubicBezier(stemCurve, t);
      const leafYaw = l * GOLDEN_ANGLE + leanAngle + 0.7;
      const leafLen = stemH * (isTeddy ? 0.32 : 0.29) * (1.06 - t * 0.40);
      appendSunflowerLeaf(ctx, attach, leafYaw, leafLen, t * 0.45, clamp(t + 0.35, 0, 1));
    }

    // Main nodding sunflower head facing warmly toward the sun/camera
    const headAxis = normalizeVector([Math.cos(leanAngle) * 0.92, isTeddy ? 0.68 : 0.38, Math.sin(leanAngle) * 0.92]);
    renderHead(topPos, headAxis, headDiam, isHero ? accentFactor : clamp(accentFactor * 0.88, 0.3, 1), 0.86, false);

    // Branching secondary blooms for Teddy Bear & Velvet Queen, or a young nodding side bud for Giant Mammoth
    if (isTeddy || isVelvet) {
      const sideBranches = lod === 2 ? 1 : 2;
      for (let b = 0; b < sideBranches; b++) {
        const bt = 0.56 + b * 0.16;
        const bStart = sampleCubicBezier(stemCurve, bt);
        const bAng = leanAngle + (b === 0 ? 1.85 : -1.95) + (rng() - 0.5) * 0.3;
        const bLen = stemH * (0.28 - b * 0.04);
        const bTip: Vector3Tuple = [
          bStart[0] + Math.cos(bAng) * bLen * 0.82,
          bStart[1] + bLen * 0.78,
          bStart[2] + Math.sin(bAng) * bLen * 0.82,
        ];
        const bp1: Vector3Tuple = [bStart[0] + Math.cos(bAng) * bLen * 0.42, bStart[1] + bLen * 0.25, bStart[2] + Math.sin(bAng) * bLen * 0.42];
        const bp2: Vector3Tuple = [bStart[0] + Math.cos(bAng) * bLen * 0.76, bStart[1] + bLen * 0.62, bStart[2] + Math.sin(bAng) * bLen * 0.76];
        appendCappedBezierTube(stemMesh, [bStart, bp1, bp2, bTip], {
          radiusStart: stemR * 0.62,
          radiusEnd: stemR * 0.44,
          rings: 5,
          sides: 5,
          colorStart: ctx.stemBase,
          colorEnd: ctx.stemMid,
          windStart: bt * 0.7,
          windEnd: 0.88,
        });
        const sideAxis = normalizeVector([Math.cos(bAng) * 0.82, 0.58, Math.sin(bAng) * 0.82]);
        renderHead(bTip, sideAxis, headDiam * (isTeddy ? 0.72 : 0.66), clamp(accentFactor * 0.9, 0.35, 1), 0.90, true);
      }
    } else if (isHero && lod < 2) {
      const budNode = sampleCubicBezier(stemCurve, 0.68);
      appendFloralBud(ctx, budNode, leanAngle + 2.1, stemH * 0.18, headDiam * 0.13, 'sunflower', 0.82);
    }
  }
}

/** Airy feathery bipinnate leaf segment for Wild Chamomile. */
function appendFeatheryChamomileLeaf(
  ctx: FlowerBuildContext,
  attach: Vector3Tuple,
  yaw: number,
  length: number,
  windBase: number,
  windTip: number,
): void {
  const { foliageMesh, stemBase, stemMid, leafTip, lod } = ctx;
  const dir = normalizeVector([Math.cos(yaw), 0.38, Math.sin(yaw)]);
  const side = normalizeVector(crossProduct(dir, [0, 1, 0]));
  const pairs = lod === 0 ? 4 : 2;
  for (let i = 0; i < pairs; i++) {
    const t = 0.24 + (i / pairs) * 0.68;
    const node = addVectors(attach, scaleVector(dir, length * t));
    const segLen = length * (0.48 - t * 0.22);
    for (const s of [-1, 1] as const) {
      const lDir = normalizeVector(addVectors(scaleVector(dir, 0.52), addVectors(scaleVector(side, s * 0.85), [0, -0.10, 0])));
      appendSculptedBlade(foliageMesh, {
        origin: node,
        forward: lDir,
        upHint: [0, 1, 0],
        length: segLen,
        maxWidth: segLen * 0.22,
        archUp: 0.14,
        tipReflex: 0.26,
        cupping: 0.12,
        widthProfile: v => Math.sin(Math.PI * clamp(v, 0.02, 0.98)),
        baseColor: stemBase,
        midColor: stemMid,
        tipColor: leafTip,
        segsL: 3,
        segsW: 1,
        windBase,
        windTip,
      });
    }
  }
}

/** Builds a complete Daisy (Shasta Classic, Gerbera Coral, or Oxeye Meadow Daisy). */
function buildDaisy(ctx: FlowerBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isGerbera = subType === 'gerbera-coral';
  const isOxeye = subType === 'oxeye-meadow-daisy';

  const stemCount = isOxeye
    ? Math.max(4, Math.min(7, Math.round(depth) + 2))
    : Math.max(1, Math.min(5, Math.round(depth)));
  const stemRings = lod === 0 ? 10 : lod === 1 ? 7 : 4;
  const stemSides = lod === 0 ? 7 : 5;
  const segsL = lod === 0 ? 7 : lod === 1 ? 4 : 3;
  const segsW = lod === 0 ? 4 : lod === 1 ? 2 : 2;

  // 1. Lush basal rosette of toothed/lobed leaves hugging y = 0 (eliminates bare stick look!)
  const basalCount = isGerbera ? (lod === 0 ? 11 : 7) : isOxeye ? (lod === 0 ? 9 : 5) : (lod === 0 ? 12 : 7);
  for (let b = 0; b < basalCount; b++) {
    const yaw = b * GOLDEN_ANGLE + (rng() - 0.5) * 0.25;
    const pitch = isGerbera ? lerp(0.18, 0.54, b / basalCount) : lerp(0.24, 0.72, b / basalCount);
    const leafLen = height * (isGerbera ? 0.52 : isOxeye ? 0.34 : 0.42) * (0.82 + rng() * 0.28);
    const leafW = leafLen * (isGerbera ? 0.44 : isOxeye ? 0.36 : 0.30);
    const origin: Vector3Tuple = [Math.cos(yaw) * 0.018, 0.012, Math.sin(yaw) * 0.018];
    const dir = normalizeVector([Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]);

    if (isOxeye) {
      appendFeatheryChamomileLeaf(ctx, origin, yaw, leafLen, 0.08, 0.42);
    } else {
      appendSculptedBlade(foliageMesh, {
        origin,
        forward: dir,
        upHint: [0, 1, 0],
        length: leafLen,
        maxWidth: leafW,
        archUp: isGerbera ? 0.18 : 0.20,
        tipReflex: isGerbera ? 0.34 : 0.28,
        cupping: 0.16,
        midribRidge: -0.04,
        widthProfile: v => {
          if (isGerbera) {
            // Deeply runcinate/scalloped Gerbera basal leaf
            if (v < 0.18) return 0.16 + (v / 0.18) * 0.22;
            const lobe = 0.72 + 0.28 * Math.sin((v - 0.18) * Math.PI * 8);
            return Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.68)) * lobe;
          }
          // Spatulate toothed Shasta daisy leaf (narrow petiole widening into rounded toothed blade)
          if (v < 0.26) return 0.14 + (v / 0.26) * 0.24;
          const u = (v - 0.26) / 0.74;
          const blade = Math.sin(Math.PI * Math.pow(clamp(u, 0.02, 0.98), 0.62));
          const tooth = 0.91 + 0.09 * Math.sin(u * Math.PI * 12);
          return blade * tooth;
        },
        baseColor: ctx.stemBase,
        midColor: ctx.stemMid,
        tipColor: ctx.leafTip,
        segsL: lod === 0 ? 8 : 5,
        segsW: lod === 0 ? 4 : 2,
        windBase: 0.05,
        windTip: 0.38,
        tipRoundness: 0.12,
      });
    }
  }

  const renderDaisyHead = (
    headPos: Vector3Tuple,
    headAxis: Vector3Tuple,
    diam: number,
    openAmt: number,
    windW: number,
  ): void => {
    const frame = createOrthonormalBasis(headAxis);
    const rad = diam * 0.5;
    const discR = rad * (isOxeye ? 0.34 : isGerbera ? 0.28 : 0.30);
    const discH = discR * (isOxeye ? 0.76 : isGerbera ? 0.32 : 0.44);

    // Calyx involucre wrapping underside
    appendCalyxRing(
      foliageMesh,
      headPos,
      headAxis,
      rad * 0.66,
      isGerbera ? 12 : 8,
      ctx.stemMid,
      ctx.leafTip,
      lod,
      windW,
      isGerbera ? 2 : 1,
      0.16,
    );

    const discInner = scaleVector(ctx.accentColor, isGerbera ? 0.62 : 0.84);
    const discOuter = isGerbera
      ? mixVectors(ctx.accentColor, LIN_SUN_AMBER, 0.35)
      : mixVectors(ctx.accentColor, LIN_POLLEN_GOLD, 0.24);
    appendOrganicDome(
      surfaceMesh,
      addVectors(headPos, scaleVector(frame.forward, discH * 0.06)),
      frame.forward,
      discR,
      discH,
      discInner,
      discOuter,
      lod === 0 ? 5 : 3,
      lod === 0 ? 14 : 9,
      windW,
    );

    const floretCount = lod === 0 ? (isGerbera ? 52 : 42) : lod === 1 ? 22 : 10;
    appendFibonacciFlorets(
      surfaceMesh,
      addVectors(headPos, scaleVector(frame.forward, discH * 0.06)),
      frame.forward,
      discR,
      discH,
      floretCount,
      isGerbera ? 'gerbera' : isOxeye ? 'chamomile' : 'daisy',
      discInner,
      mixVectors(ctx.accentColor, LIN_POLLEN_GOLD, 0.45),
      windW,
    );

    const layers = isGerbera ? 3 : isOxeye ? 1 : 2;
    const baseCount = isOxeye
      ? Math.max(10, Math.round(detailCount * 0.72 * (lod === 2 ? 0.65 : 1)))
      : isGerbera
        ? Math.max(18, Math.round(detailCount * 1.35 * (lod === 2 ? 0.65 : 1)))
        : Math.max(14, Math.round(detailCount * (lod === 2 ? 0.65 : 1)));

    for (let layer = 0; layer < layers; layer++) {
      const isInnerGerberaCollar = isGerbera && layer === 2;
      const count = isInnerGerberaCollar
        ? Math.max(14, Math.round(baseCount * 0.78))
        : layer === 0 ? baseCount : Math.max(10, Math.round(baseCount * 0.88));

      for (let i = 0; i < count; i++) {
        const angle = (TAU * i) / count + layer * (Math.PI / count + 0.14) + (rng() - 0.5) * 0.09 * irregularity;
        const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
        const pitch = isInnerGerberaCollar
          ? 0.48 + (rng() - 0.5) * 0.10
          : isOxeye
            ? -0.22 - (1 - openAmt) * -0.8 + (rng() - 0.5) * 0.10 * irregularity
            : (1 - openAmt) * 1.05 + (layer === 0 ? 0.08 : -0.05) + (rng() - 0.5) * 0.08 * irregularity;
        const dir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(frame.forward, Math.sin(pitch))));
        const petalOrigin = addVectors(
          headPos,
          addVectors(
            scaleVector(radial, discR * (isInnerGerberaCollar ? 0.78 : 0.86)),
            scaleVector(frame.forward, isInnerGerberaCollar ? discH * 0.28 : layer === 0 ? 0.005 : -0.003),
          ),
        );
        const petalLen = rad * (isInnerGerberaCollar ? 0.36 : isGerbera ? 0.88 : isOxeye ? 0.78 : 0.85) * (0.91 + rng() * 0.16 * irregularity);
        const petalW = isInnerGerberaCollar
          ? rad * 0.105
          : (TAU * discR) / count * (isGerbera ? 1.65 : isOxeye ? 1.34 : 1.68);

        const warmBase = isGerbera
          ? mixVectors(ctx.petalShade, ctx.accentColor, 0.24)
          : mixVectors(ctx.petalPrimary, LIN_WARM_SHADOW, 0.48);
        const midCol = isGerbera
          ? ctx.petalPrimary
          : mixVectors(ctx.petalPrimary, LIN_WARM_CREAM, 0.32);
        const tipCol = isGerbera
          ? mixVectors(ctx.petalPrimary, LIN_WARM_CREAM, 0.16)
          : mixVectors(LIN_PURE_IVORY, LIN_WARM_CREAM, 0.35);

        appendSculptedBlade(petalsMesh, {
          origin: petalOrigin,
          forward: dir,
          upHint: frame.forward,
          length: petalLen,
          maxWidth: petalW,
          archUp: (isOxeye ? 0.06 : 0.13) * formFactor,
          tipReflex: (isOxeye ? 0.34 : 0.19) * formFactor * openAmt,
          cupping: isInnerGerberaCollar ? 0.34 : 0.16,
          widthProfile: v => isGerbera
            ? 0.24 + 0.76 * Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.72)) * (1.05 - 0.18 * v)
            : 0.38 + 0.62 * Math.pow(Math.sin(Math.PI * clamp(v, 0.02, 0.98)), 0.50),
          baseColor: warmBase,
          midColor: midCol,
          tipColor: tipCol,
          segsL: isOxeye ? Math.max(3, segsL - 2) : segsL,
          segsW: isOxeye ? 2 : segsW,
          windBase: windW,
          windTip: windW,
          tipRoundness: isGerbera ? 0.10 : 0.22,
          tipNotch: !isGerbera && !isOxeye ? 0.028 : 0,
        });
      }
    }
  };

  // 2. Graceful slender arching stems + branching sprays (Chamomile) + side buds (Shasta)
  for (let s = 0; s < stemCount; s++) {
    const isHero = s === 0;
    const a = (TAU * s) / stemCount + (rng() - 0.5) * 0.42;
    const spread = isHero ? 0.015 : width * (0.26 + rng() * 0.30);
    const stemH = height * (isHero ? 1.0 : 0.72 + rng() * 0.24);
    const headDiam = width * (isOxeye ? 0.42 : isGerbera ? 1.18 : 1.0) * (isHero ? 1 : 0.78 + rng() * 0.18);
    const leanMag = stemH * (0.14 + irregularity * 0.20 + (isHero ? 0 : 0.14));

    const basePos: Vector3Tuple = [Math.cos(a) * spread * 0.25, 0, Math.sin(a) * spread * 0.25];
    const p1: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.28, stemH * 0.36, basePos[2] + Math.sin(a) * leanMag * 0.28];
    const p2: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.76, stemH * 0.76, basePos[2] + Math.sin(a) * leanMag * 0.76];
    const topPos: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag, stemH, basePos[2] + Math.sin(a) * leanMag];
    const stemCurve: CubicBezierCurve = [basePos, p1, p2, topPos];

    const stemR = Math.max(0.0026, headDiam * (isGerbera ? 0.028 : isOxeye ? 0.022 : 0.020));
    appendCappedBezierTube(stemMesh, stemCurve, {
      radiusStart: stemR * 1.25,
      radiusEnd: stemR * 0.72,
      rings: stemRings,
      sides: stemSides,
      colorStart: ctx.stemBase,
      colorEnd: ctx.stemMid,
      windStart: 0,
      windEnd: 0.85,
    });

    if (!isGerbera) {
      const stemLeafCount = isOxeye ? 4 : 3;
      for (let l = 0; l < stemLeafCount; l++) {
        const lt = 0.24 + (l / stemLeafCount) * 0.44;
        const attach = sampleCubicBezier(stemCurve, lt);
        const lyaw = l * GOLDEN_ANGLE + a + 0.6;
        const lLen = stemH * (isOxeye ? 0.24 : 0.22) * (1 - lt * 0.42);
        if (isOxeye) {
          appendFeatheryChamomileLeaf(ctx, attach, lyaw, lLen, lt * 0.5, clamp(lt + 0.3, 0, 1));
        } else {
          appendSculptedBlade(foliageMesh, {
            origin: attach,
            forward: normalizeVector([Math.cos(lyaw), 0.48, Math.sin(lyaw)]),
            upHint: [0, 1, 0],
            length: lLen,
            maxWidth: lLen * 0.28,
            archUp: 0.14,
            tipReflex: 0.28,
            cupping: 0.16,
            widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72)),
            baseColor: ctx.stemBase,
            midColor: ctx.stemMid,
            tipColor: ctx.leafTip,
            segsL: 5,
            segsW: 2,
            windBase: lt * 0.5,
            windTip: clamp(lt + 0.3, 0, 1),
          });
        }
      }
    }

    const faceAng = isHero ? Math.PI * 0.28 : a;
    const tiltAmt = isGerbera ? 0.62 : 0.54;
    const headAxis = normalizeVector([Math.cos(faceAng) * tiltAmt, 0.84, Math.sin(faceAng) * tiltAmt]);
    renderDaisyHead(topPos, headAxis, headDiam, isHero ? accentFactor : clamp(accentFactor * 0.9, 0.4, 1), 0.88);

    if (isOxeye) {
      const subBlooms = lod === 2 ? 1 : 2;
      for (let b = 0; b < subBlooms; b++) {
        const bt = 0.56 + b * 0.18;
        const bStart = sampleCubicBezier(stemCurve, bt);
        const bAng = a + (b === 0 ? 1.5 : -1.5) + (rng() - 0.5) * 0.5;
        const bLen = stemH * (0.26 + rng() * 0.08);
        const bTip: Vector3Tuple = [bStart[0] + Math.cos(bAng) * bLen * 0.72, bStart[1] + bLen * 0.86, bStart[2] + Math.sin(bAng) * bLen * 0.72];
        const bp1: Vector3Tuple = [bStart[0] + Math.cos(bAng) * bLen * 0.35, bStart[1] + bLen * 0.36, bStart[2] + Math.sin(bAng) * bLen * 0.35];
        const bp2: Vector3Tuple = [bStart[0] + Math.cos(bAng) * bLen * 0.68, bStart[1] + bLen * 0.70, bStart[2] + Math.sin(bAng) * bLen * 0.68];
        appendCappedBezierTube(stemMesh, [bStart, bp1, bp2, bTip], {
          radiusStart: stemR * 0.72,
          radiusEnd: stemR * 0.52,
          rings: 5,
          sides: 5,
          colorStart: ctx.stemBase,
          colorEnd: ctx.stemMid,
          windStart: bt * 0.7,
          windEnd: 0.92,
        });
        renderDaisyHead(bTip, normalizeVector([Math.cos(bAng) * 0.45, 0.90, Math.sin(bAng) * 0.45]), headDiam * 0.78, 0.94, 0.92);
      }
    } else if (!isGerbera && s < 2 && lod < 2) {
      const budNode = sampleCubicBezier(stemCurve, 0.56);
      appendFloralBud(ctx, budNode, a + 1.4, stemH * 0.24, headDiam * 0.105, 'daisy', 0.84);
    }
  }
}

/** Builds a complete Tulip (Dutch Goblet, Parrot Flame, or Peony Double). */
function buildTulip(ctx: FlowerBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isParrot = subType === 'parrot-flame';
  const isPeony = subType === 'peony-double';

  // Glaucous blue-green tulip stem/foliage coloration
  const glaucousBase = mixVectors(ctx.stemBase, LIN_GLAUCOUS_TINT, 0.30);
  const glaucousMid = mixVectors(ctx.stemMid, LIN_GLAUCOUS_TINT, 0.28);
  const glaucousTip = mixVectors(ctx.leafTip, LIN_GLAUCOUS_TINT, 0.22);

  const stemCount = Math.max(1, Math.min(5, Math.round(depth)));
  const stemRings = lod === 0 ? 10 : lod === 1 ? 7 : 4;
  const stemSides = lod === 0 ? 8 : 5;
  const segsL = lod === 0 ? 9 : lod === 1 ? 6 : 4;
  const segsW = lod === 0 ? 6 : lod === 1 ? 4 : 2;

  for (let s = 0; s < stemCount; s++) {
    const isHero = s === 0;
    const a = (TAU * s) / Math.max(1, stemCount) + (rng() - 0.5) * 0.35;
    const spread = isHero ? 0 : width * (0.28 + rng() * 0.24);
    const stemH = height * (isHero ? 1.0 : 0.80 + rng() * 0.18);
    const headDiam = width * (isPeony ? 1.18 : isParrot ? 1.12 : 1.0) * (isHero ? 1 : 0.86 + rng() * 0.14);
    const rad = headDiam * 0.5;
    const leanMag = stemH * (0.10 + irregularity * 0.14 + (isHero ? 0 : 0.12));

    const basePos: Vector3Tuple = [Math.cos(a) * spread * 0.36, 0, Math.sin(a) * spread * 0.36];
    const p1: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.25, stemH * 0.35, basePos[2] + Math.sin(a) * leanMag * 0.25];
    const p2: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.72, stemH * 0.74, basePos[2] + Math.sin(a) * leanMag * 0.72];
    const topPos: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag, stemH, basePos[2] + Math.sin(a) * leanMag];
    const stemCurve: CubicBezierCurve = [basePos, p1, p2, topPos];

    const stemR = Math.max(0.0042, headDiam * 0.036);
    appendCappedBezierTube(stemMesh, stemCurve, {
      radiusStart: stemR * 1.24,
      radiusEnd: stemR * 0.84,
      rings: stemRings,
      sides: stemSides,
      colorStart: glaucousBase,
      colorEnd: glaucousMid,
      windStart: 0,
      windEnd: 0.78,
    });

    // Broad, smooth, tall glaucous clasping strap leaves rising cleanly along the lower 60% of the stem
    const leafCount = 3;
    for (let l = 0; l < leafCount; l++) {
      const lt = 0.02 + l * 0.07;
      const attach = sampleCubicBezier(stemCurve, lt);
      const leafYaw = a + (l - 1) * 1.95 + (rng() - 0.5) * 0.28;
      const leafLen = stemH * (0.76 - l * 0.08);
      const leafW = leafLen * (0.26 - l * 0.025);
      const dir = normalizeVector([Math.cos(leafYaw) * 0.28, 0.96, Math.sin(leafYaw) * 0.28]);

      appendSculptedBlade(foliageMesh, {
        origin: [attach[0], Math.max(0.004, attach[1]), attach[2]],
        forward: dir,
        upHint: [Math.cos(leafYaw) * -0.92, 0.38, Math.sin(leafYaw) * -0.92],
        length: leafLen,
        maxWidth: leafW,
        // With inward upHint, negative archUp bows gently outward while positive tipReflex arches gracefully out!
        archUp: -0.06,
        tipReflex: 0.24 + l * 0.06,
        cupping: 0.36,
        marginRuffle: 0.045,
        ruffleFreq: 3.5,
        seedPhase: s * 3 + l * 1.7,
        widthProfile: v => {
          if (v < 0.20) return 0.44 + (v / 0.20) * 0.54;
          return Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.99), 0.64));
        },
        baseColor: glaucousBase,
        midColor: glaucousMid,
        tipColor: glaucousTip,
        segsL: lod === 0 ? 10 : 5,
        segsW: lod === 0 ? 5 : 3,
        windBase: lt * 0.4,
        windTip: 0.56,
      });
    }

    // Tulip head orientation: gracefully upright following stem tangent
    const headAxis = normalizeVector([Math.cos(a) * 0.18, 1.0, Math.sin(a) * 0.18]);
    const frame = createOrthonormalBasis(headAxis);
    const openAmt = isHero ? accentFactor : clamp(accentFactor * (0.84 + rng() * 0.24), 0.22, 0.92);

    // Central 3-lobed pale-green ovary + 6 dark-anthered stamens tucked inside the goblet
    const ovaryTop = addVectors(topPos, scaleVector(frame.forward, rad * 0.64));
    appendCappedBezierTube(stemMesh, [topPos, mixVectors(topPos, ovaryTop, 0.4), mixVectors(topPos, ovaryTop, 0.8), ovaryTop], {
      radiusStart: rad * 0.10,
      radiusEnd: rad * 0.075,
      rings: 4,
      sides: 6,
      colorStart: glaucousMid,
      colorEnd: LIN_STIGMA_PALE,
      windStart: 0.78,
      windEnd: 0.80,
    });
    const stamenCount = lod === 2 ? 3 : 6;
    const antherCol = mixVectors(ctx.accentColor, LIN_TULIP_DARK_HEART, 0.58);
    for (let st = 0; st < stamenCount; st++) {
      const sa = (TAU * st) / stamenCount;
      const radial = addVectors(scaleVector(frame.right, Math.cos(sa)), scaleVector(frame.up, Math.sin(sa)));
      const sBase = addVectors(topPos, scaleVector(radial, rad * 0.11));
      const sTip = addVectors(topPos, addVectors(scaleVector(radial, rad * 0.15), scaleVector(frame.forward, rad * 0.58)));
      appendCappedBezierTube(surfaceMesh, [sBase, mixVectors(sBase, sTip, 0.45), mixVectors(sBase, sTip, 0.8), sTip], {
        radiusStart: rad * 0.022,
        radiusEnd: rad * 0.036,
        rings: 3,
        sides: 5,
        colorStart: ctx.accentColor,
        colorEnd: antherCol,
        windStart: 0.78,
        windEnd: 0.80,
      });
    }

    if (isPeony) {
      // Lavish 4-whorl Peony-Flowered Double Tulip (plump outward belly + inward-cupped lush peony bowl!)
      const tiers = lod === 2 ? 2 : 4;
      for (let tier = 0; tier < tiers; tier++) {
        const tf = tiers > 1 ? tier / (tiers - 1) : 0; // 0 = inner, 1 = outer
        const pCount = tier === 0 ? 4 : tier === 1 ? 5 : tier === 2 ? 6 : 6;
        for (let i = 0; i < pCount; i++) {
          const ang = (TAU * i) / pCount + tier * 0.58 + (rng() - 0.5) * 0.06 * irregularity;
          const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
          const spreadK = lerp(0.16, 0.48, tf) + openAmt * lerp(0.08, 0.24, tf);
          const dir = normalizeVector(addVectors(scaleVector(radial, spreadK), scaleVector(frame.forward, 1.0)));
          const origin = addVectors(topPos, addVectors(scaleVector(radial, rad * lerp(0.08, 0.24, tf)), scaleVector(frame.forward, (1 - tf) * rad * 0.08)));

          appendSculptedBlade(petalsMesh, {
            origin,
            forward: dir,
            upHint: scaleVector(radial, -1),
            length: rad * lerp(1.22, 1.50, tf),
            maxWidth: rad * lerp(0.78, 1.08, tf),
            // Negative archUp bulges the petal belly OUTWARD; negative tipReflex cups crown INWARD!
            archUp: lerp(-0.20, -0.24, tf),
            tipReflex: lerp(-0.24, -0.10, tf),
            cupping: lerp(0.46, 0.38, tf),
            marginRuffle: 0.03,
            ruffleFreq: 6,
            seedPhase: tier * 2.1 + i,
            widthProfile: v => {
              if (v < 0.52) return 0.32 + 0.68 * Math.sin((v / 0.52) * Math.PI * 0.5);
              const u = (v - 0.52) / 0.48;
              return 0.58 + 0.42 * Math.cos(u * Math.PI * 0.5);
            },
            baseColor: mixVectors(ctx.petalShade, ctx.accentColor, 0.24),
            midColor: ctx.petalPrimary,
            tipColor: mixVectors(ctx.petalPrimary, LIN_WARM_CREAM, 0.22),
            rimColor: LIN_WARM_CREAM,
            rimWidth: 0.16,
            segsL: Math.max(5, segsL - 1),
            segsW: Math.max(4, segsW - 1),
            windBase: 0.78,
            windTip: 0.84,
            tipRoundness: 0.22,
          });
        }
      }
    } else {
      // Classic Dutch Goblet OR Ruffled Parrot Flame Tulip (2 alternating 3-tepal whorls, zero self-intersection!)
      const count = Math.max(6, Math.round(detailCount));
      const innerCount = Math.ceil(count / 2);
      const outerCount = count - innerCount;

      const drawWhorl = (whorlCount: number, isOuter: boolean) => {
        for (let i = 0; i < whorlCount; i++) {
          const angle = (TAU * i) / whorlCount + (isOuter ? Math.PI / whorlCount : 0) + (rng() - 0.5) * 0.04 * irregularity;
          const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
          const spreadK = (isOuter ? 0.28 : 0.18) + openAmt * (isOuter ? 0.26 : 0.18);
          const dir = normalizeVector(addVectors(scaleVector(radial, spreadK), scaleVector(frame.forward, 1.0)));
          const origin = addVectors(topPos, scaleVector(radial, rad * (isOuter ? 0.20 : 0.10)));

          appendSculptedBlade(petalsMesh, {
            origin,
            forward: dir,
            upHint: scaleVector(radial, -1),
            length: rad * (isOuter ? 1.56 : 1.50),
            maxWidth: rad * (isParrot ? 1.18 : 1.12),
            // Negative archUp creates the iconic plump outward Dutch egg belly; negative tipReflex closes rim cleanly inward!
            archUp: isParrot ? -0.20 : -0.25 * (1.08 - openAmt * 0.20),
            tipReflex: isParrot
              ? 0.14 * formFactor
              : -0.28 * (1.12 - openAmt * 0.52),
            cupping: isParrot ? 0.34 : 0.44,
            marginRuffle: isParrot ? 0.11 : 0,
            ruffleFreq: isParrot ? 11 : 6,
            axialTwist: isParrot ? (isOuter ? 0.22 : -0.18) : 0,
            seedPhase: s * 5 + i * 2.3 + (isOuter ? 1.1 : 0),
            widthProfile: v => {
              // Sleek egg-shaped goblet profile: smooth rounded belly at v=0.45..0.62 tapering smoothly to rounded apex
              if (v < 0.50) return 0.30 + 0.70 * Math.sin((v / 0.50) * Math.PI * 0.5);
              const u = (v - 0.50) / 0.50;
              return 0.28 + 0.72 * Math.cos(u * Math.PI * 0.5);
            },
            baseColor: isParrot
              ? mixVectors(ctx.petalShade, LIN_PARROT_GOLD, 0.28)
              : mixVectors(ctx.petalShade, LIN_TULIP_DARK_HEART, 0.24),
            midColor: ctx.petalPrimary,
            tipColor: isParrot
              ? mixVectors(ctx.petalPrimary, LIN_PARROT_GOLD, 0.42)
              : mixVectors(ctx.petalPrimary, ctx.petalHighlight, 0.22),
            flameColor: isParrot ? LIN_PARROT_GOLD : undefined,
            keelColor: isParrot && isOuter ? LIN_PARROT_GREEN : undefined,
            segsL,
            segsW,
            windBase: 0.78,
            windTip: 0.84,
            tipRoundness: isParrot ? 0.14 : 0.20,
          });
        }
      };
      drawWhorl(innerCount, false);
      drawWhorl(outerCount, true);
    }
  }
}

/** Appends a lush 5-leaflet pinnate compound rose leaf with arched petiole & serrated margins. */
function appendCompoundRoseLeaf(
  ctx: FlowerBuildContext,
  attach: Vector3Tuple,
  leafYaw: number,
  leafLen: number,
  windBase: number,
  windTip: number,
): void {
  const { stemMesh, foliageMesh, stemBase, stemMid, leafTip, lod } = ctx;
  const dir = normalizeVector([Math.cos(leafYaw), 0.26, Math.sin(leafYaw)]);
  const side = normalizeVector(crossProduct(dir, [0, 1, 0]));
  const rachisEnd = addVectors(attach, addVectors(scaleVector(dir, leafLen * 0.68), [0, -leafLen * 0.08, 0]));
  const lowerNode = addVectors(attach, addVectors(scaleVector(dir, leafLen * 0.28), [0, leafLen * 0.04, 0]));
  const upperNode = addVectors(attach, addVectors(scaleVector(dir, leafLen * 0.50), [0, leafLen * 0.02, 0]));

  appendCappedBezierTube(stemMesh, [attach, lowerNode, upperNode, rachisEnd], {
    radiusStart: leafLen * 0.018,
    radiusEnd: leafLen * 0.009,
    rings: 4,
    sides: 5,
    colorStart: stemBase,
    colorEnd: stemMid,
    windStart: windBase,
    windEnd: windTip,
  });

  const lSegsL = lod === 0 ? 6 : 3;
  const lSegsW = lod === 0 ? 4 : 2;
  const leafletProfile = (v: number): number => {
    const base = Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72));
    const serr = 0.91 + 0.09 * Math.sin(v * Math.PI * 16);
    return base * serr;
  };

  // Terminal leaflet
  appendSculptedBlade(foliageMesh, {
    origin: rachisEnd,
    forward: normalizeVector(addVectors(dir, [0, -0.22, 0])),
    upHint: [0, 1, 0],
    length: leafLen * 0.54,
    maxWidth: leafLen * 0.38,
    archUp: 0.12,
    tipReflex: 0.26,
    cupping: 0.14,
    midribRidge: -0.04,
    widthProfile: leafletProfile,
    baseColor: stemBase,
    midColor: stemMid,
    tipColor: leafTip,
    segsL: lSegsL,
    segsW: lSegsW,
    windBase,
    windTip,
    tipRoundness: 0.07,
  });

  // Two opposite pairs of glossy serrated lateral leaflets
  const nodePairs: readonly [Vector3Tuple, number][] = lod === 2
    ? [[upperNode, 0.44]]
    : [[upperNode, 0.44], [lowerNode, 0.34]];
  for (const [node, scale] of nodePairs) {
    for (const s of [-1, 1] as const) {
      const latDir = normalizeVector(addVectors(scaleVector(dir, 0.44), addVectors(scaleVector(side, s * 0.88), [0, -0.18, 0])));
      appendSculptedBlade(foliageMesh, {
        origin: node,
        forward: latDir,
        upHint: [0, 1, 0],
        length: leafLen * scale,
        maxWidth: leafLen * scale * 0.68,
        archUp: 0.10,
        tipReflex: 0.24,
        cupping: 0.14,
        midribRidge: -0.04,
        widthProfile: leafletProfile,
        baseColor: stemBase,
        midColor: stemMid,
        tipColor: leafTip,
        segsL: lSegsL,
        segsW: lSegsW,
        windBase,
        windTip,
        tipRoundness: 0.07,
      });
    }
  }
}

/** Builds a complete Rose (Hybrid Tea Classic, English David Austin, or White Iceberg Spray). */
function buildRose(ctx: FlowerBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isEnglish = subType === 'english-garden';
  const isIceberg = subType === 'white-iceberg';

  const stemCount = Math.max(1, Math.min(5, Math.round(depth)));
  const stemRings = lod === 0 ? 11 : lod === 1 ? 7 : 4;
  const stemSides = lod === 0 ? 8 : 5;
  const segsL = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const segsW = lod === 0 ? 5 : lod === 1 ? 3 : 2;

  const renderRoseHead = (
    headPos: Vector3Tuple,
    headAxis: Vector3Tuple,
    diam: number,
    openAmt: number,
    windW: number,
  ): void => {
    const frame = createOrthonormalBasis(headAxis);
    const rad = diam * 0.5;

    // 1. Plump urn-shaped green hypanthium (rose hip) underneath bloom
    appendOrganicDome(
      stemMesh,
      addVectors(headPos, scaleVector(frame.forward, -rad * 0.04)),
      scaleVector(frame.forward, -1),
      rad * 0.28,
      rad * 0.42,
      scaleVector(ctx.stemMid, 0.80),
      ctx.stemMid,
      4,
      lod === 0 ? 10 : 7,
      windW,
      0.55,
    );

    // 2. Five graceful long recurved calyx sepals fanning cleanly under the outer petals
    appendCalyxRing(
      foliageMesh,
      headPos,
      headAxis,
      rad * 0.92,
      5,
      ctx.stemMid,
      ctx.leafTip,
      lod,
      windW,
      1,
      0.48,
    );

    // 3. White Iceberg reveals a luminous crown of golden stamens at the open heart!
    if (isIceberg) {
      const stamN = lod === 2 ? 8 : 18;
      for (let st = 0; st < stamN; st++) {
        const ang = st * GOLDEN_ANGLE;
        const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
        const rOff = rad * (0.04 + 0.14 * Math.sqrt((st + 0.5) / stamN));
        const sBase = addVectors(headPos, addVectors(scaleVector(radial, rOff), scaleVector(frame.forward, rad * 0.10)));
        const sTip = addVectors(sBase, addVectors(scaleVector(radial, rad * 0.08), scaleVector(frame.forward, rad * 0.24)));
        appendClosedPole(surfaceMesh, {
          start: sBase,
          end: sTip,
          radiusStart: rad * 0.014,
          radiusEnd: rad * 0.028,
          sides: 4,
          segments: 2,
          colorStart: ctx.accentColor,
          colorEnd: LIN_POLLEN_GOLD,
          capStart: false,
          capEnd: true,
          windStart: windW,
          windEnd: windW,
        });
      }
    }

    // 4. Multi-zone botanical rose petal rosette (wide, lush, cupped & rolled — NEVER a narrow cone!)
    const totalPetals = isEnglish
      ? Math.max(30, Math.round(detailCount * 3.8 * (lod === 2 ? 0.55 : lod === 1 ? 0.78 : 1)))
      : isIceberg
        ? Math.max(20, Math.round(detailCount * 2.2 * (lod === 2 ? 0.58 : 1)))
        : Math.max(28, Math.round(detailCount * 3.2 * (lod === 2 ? 0.58 : lod === 1 ? 0.80 : 1)));

    for (let i = 0; i < totalPetals; i++) {
      const p = i / Math.max(1, totalPetals - 1); // 0 = center core, 1 = outermost guard petals
      const angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.11 * irregularity;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));

      // Smooth botanical opening curve: steep high-centered spiral goblet opening cleanly (NEVER a flat pancake!)
      let tilt: number;
      if (isEnglish) {
        // David Austin deep cupped rosette: tightly nestled center opening gently to ~56 deg
        tilt = 0.08 + Math.pow(p, 1.02) * (0.34 + openAmt * 0.54);
      } else if (isIceberg) {
        // Open floribunda bowl exposing golden stamen crown
        tilt = 0.32 + Math.pow(p, 0.88) * (0.44 + openAmt * 0.52);
      } else {
        // Classic Hybrid Tea: sculpted tall spiral velvet cone transitioning into cupped outer guard petals
        tilt = 0.06 + Math.pow(p, 1.14) * (0.36 + openAmt * 0.68);
      }

      const dir = normalizeVector(addVectors(scaleVector(radial, Math.sin(tilt)), scaleVector(frame.forward, Math.cos(tilt))));
      const ringR = rad * (isIceberg ? 0.14 + p * 0.28 : 0.04 + p * 0.34);
      const yOffset = rad * (0.12 * (1 - p * 0.88));
      const origin = addVectors(headPos, addVectors(scaleVector(radial, ringR), scaleVector(frame.forward, yOffset)));

      const pLen = rad * (isEnglish ? 0.66 + p * 0.48 : 0.74 + p * 0.52);
      const pWidth = rad * (isEnglish ? 0.54 + p * 0.58 : 0.58 + p * 0.64);

      // Deep velvety color gradation: rich dark shadow in the heart -> glowing primary -> soft velvet rim
      const baseCol = isIceberg
        ? mixVectors(ctx.petalPrimary, LIN_WARM_SHADOW, 0.36 - p * 0.14)
        : mixVectors(ctx.accentColor, ctx.petalShade, 0.24 + p * 0.66);
      const midCol = isIceberg
        ? ctx.petalPrimary
        : mixVectors(ctx.petalShade, ctx.petalPrimary, 0.28 + p * 0.72);
      const tipCol = isIceberg
        ? LIN_PURE_IVORY
        : mixVectors(ctx.petalPrimary, ctx.petalHighlight, p * 0.38);

      // Silky recurved upper lip roll on middle & outer petals (smooth, never jagged!)
      const lipRoll = isEnglish
        ? (p > 0.68 ? (p - 0.68) * 0.42 * formFactor : 0)
        : (p > 0.34 ? clamp((p - 0.34) * 0.92, 0, 0.62) * formFactor : 0);

      appendSculptedBlade(petalsMesh, {
        origin,
        forward: dir,
        upHint: scaleVector(radial, -1),
        length: pLen,
        maxWidth: pWidth,
        // Negative archUp cups the belly smoothly OUTWARD around the rose core (zero inward center collision!)
        archUp: isEnglish ? -0.22 * (1 - p * 0.15) : -0.18 * (1 - p * 0.20),
        tipReflex: isEnglish
          ? (p < 0.65 ? -0.22 : 0.04 * (p - 0.65))
          : (p < 0.32 ? -0.24 : 0.12 * (p - 0.32) * formFactor),
        cupping: (isEnglish ? 0.48 : 0.42) * (1 - p * 0.24),
        lipRoll,
        marginRuffle: isEnglish ? 0.035 : 0,
        ruffleFreq: isEnglish ? 7 : 5,
        seedPhase: i * 1.37,
        widthProfile: v => {
          // Smooth broad orbicular-obovate rose petal silhouette
          if (v < 0.50) return 0.28 + 0.72 * Math.sin((v / 0.50) * Math.PI * 0.5);
          const u = (v - 0.50) / 0.50;
          return 0.54 + 0.46 * Math.cos(u * Math.PI * 0.5);
        },
        baseColor: baseCol,
        midColor: midCol,
        tipColor: tipCol,
        segsL: isEnglish ? Math.max(5, segsL - 1) : segsL,
        segsW: isEnglish ? Math.max(4, segsW - 1) : segsW,
        windBase: windW,
        windTip: windW,
        tipRoundness: 0.24,
        tipNotch: 0,
      });
    }
  };

  for (let s = 0; s < stemCount; s++) {
    const isHero = s === 0;
    const a = (TAU * s) / Math.max(1, stemCount) + (rng() - 0.5) * 0.4;
    const spread = isHero ? 0.01 : width * (0.28 + rng() * 0.26);
    const stemH = height * (isHero ? 1.0 : 0.78 + rng() * 0.18);
    const headDiam = width * (isEnglish ? 0.92 : isIceberg ? 0.72 : 0.86) * (isHero ? 1 : 0.84 + rng() * 0.14);
    const leanMag = stemH * (0.12 + irregularity * 0.16 + (isHero ? 0 : 0.12));

    const basePos: Vector3Tuple = [Math.cos(a) * spread * 0.32, 0, Math.sin(a) * spread * 0.32];
    const p1: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.25, stemH * 0.35, basePos[2] + Math.sin(a) * leanMag * 0.25];
    const p2: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.74, stemH * 0.74, basePos[2] + Math.sin(a) * leanMag * 0.74];
    const topPos: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag, stemH, basePos[2] + Math.sin(a) * leanMag];
    const stemCurve: CubicBezierCurve = [basePos, p1, p2, topPos];

    // Slender woody-green rose cane
    const stemR = Math.max(0.0036, headDiam * 0.028);
    appendCappedBezierTube(stemMesh, stemCurve, {
      radiusStart: stemR * 1.28,
      radiusEnd: stemR * 0.76,
      rings: stemRings,
      sides: stemSides,
      colorStart: ctx.stemBase,
      colorEnd: ctx.stemMid,
      windStart: 0,
      windEnd: 0.80,
    });

    // Curved downward-hooked reddish-burgundy rose thorns
    if (lod < 2) {
      const thornCount = lod === 0 ? 8 : 4;
      for (let th = 0; th < thornCount; th++) {
        const thT = 0.14 + (th / thornCount) * 0.68;
        const thBase = sampleCubicBezier(stemCurve, thT);
        const thAng = th * GOLDEN_ANGLE + a;
        const thTip: Vector3Tuple = [
          thBase[0] + Math.cos(thAng) * stemR * 2.6,
          thBase[1] - stemR * 1.35,
          thBase[2] + Math.sin(thAng) * stemR * 2.6,
        ];
        appendClosedPole(stemMesh, {
          start: thBase,
          end: thTip,
          radiusStart: stemR * 0.52,
          radiusEnd: stemR * 0.06,
          sides: 4,
          segments: 2,
          colorStart: ctx.stemMid,
          colorEnd: LIN_ROSE_THORN,
          capStart: false,
          capEnd: true,
          windStart: thT * 0.5,
          windEnd: thT * 0.5,
        });
      }
    }

    // Lush 5-leaflet serrated compound rose leaves along stem
    const leafCount = 5;
    for (let l = 0; l < leafCount; l++) {
      const lt = 0.16 + (l / leafCount) * 0.56;
      const attach = sampleCubicBezier(stemCurve, lt);
      const leafYaw = l * GOLDEN_ANGLE + a + 0.5;
      const leafLen = stemH * 0.30 * (1.02 - lt * 0.28);
      appendCompoundRoseLeaf(ctx, attach, leafYaw, leafLen, lt * 0.5, clamp(lt + 0.35, 0, 1));
    }

    // Main bloom facing gracefully up/forward
    const headAxis = normalizeVector([Math.cos(a) * 0.30, 0.95, Math.sin(a) * 0.30]);
    renderRoseHead(topPos, headAxis, headDiam, isHero ? accentFactor : clamp(accentFactor * 0.86, 0.3, 1), 0.84);

    // Branching floribunda blooms for White Iceberg, or authentic tight side rosebud for Hybrid Tea / English!
    if (isIceberg) {
      const sprayCount = lod === 2 ? 1 : 2;
      for (let b = 0; b < sprayCount; b++) {
        const bt = 0.62 + b * 0.16;
        const bStart = sampleCubicBezier(stemCurve, bt);
        const bAng = a + (b === 0 ? 1.8 : -1.8) + (rng() - 0.5) * 0.4;
        const bLen = stemH * 0.24;
        const bTip: Vector3Tuple = [bStart[0] + Math.cos(bAng) * bLen * 0.76, bStart[1] + bLen * 0.82, bStart[2] + Math.sin(bAng) * bLen * 0.76];
        appendCappedBezierTube(stemMesh, [bStart, mixVectors(bStart, bTip, 0.45), mixVectors(bStart, bTip, 0.8), bTip], {
          radiusStart: stemR * 0.72,
          radiusEnd: stemR * 0.52,
          rings: 5,
          sides: 5,
          colorStart: ctx.stemBase,
          colorEnd: ctx.stemMid,
          windStart: bt * 0.7,
          windEnd: 0.88,
        });
        renderRoseHead(bTip, normalizeVector([Math.cos(bAng) * 0.48, 0.88, Math.sin(bAng) * 0.48]), headDiam * 0.84, 0.92, 0.88);
      }
      if (isHero && lod < 2) {
        appendFloralBud(ctx, sampleCubicBezier(stemCurve, 0.72), a + 2.8, stemH * 0.17, headDiam * 0.14, 'rose', 0.84);
      }
    } else if (lod < 2 && s < 2) {
      const budNode = sampleCubicBezier(stemCurve, 0.64 + s * 0.06);
      appendFloralBud(ctx, budNode, a + (s === 0 ? 1.85 : -1.85), stemH * 0.22, headDiam * 0.15, 'rose', 0.84);
    }
  }
}

/** Sculpted elongated 3-ribbed torpedo lily bud mounted on a curved pedicel. */
function appendLilyBud(
  ctx: FlowerBuildContext,
  attach: Vector3Tuple,
  yaw: number,
  pedicelLen: number,
  budLen: number,
  windWeight: number,
): void {
  const { stemMesh, petalsMesh, stemBase, stemMid, petalPrimary, lod } = ctx;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const p1: Vector3Tuple = [attach[0] + cosY * pedicelLen * 0.45, attach[1] + pedicelLen * 0.42, attach[2] + sinY * pedicelLen * 0.45];
  const p2: Vector3Tuple = [attach[0] + cosY * pedicelLen * 0.82, attach[1] + pedicelLen * 0.76, attach[2] + sinY * pedicelLen * 0.82];
  const tip: Vector3Tuple = [attach[0] + cosY * pedicelLen, attach[1] + pedicelLen * 0.88, attach[2] + sinY * pedicelLen];

  appendCappedBezierTube(stemMesh, [attach, p1, p2, tip], {
    radiusStart: budLen * 0.042,
    radiusEnd: budLen * 0.032,
    rings: 4,
    sides: 5,
    colorStart: stemBase,
    colorEnd: stemMid,
    windStart: windWeight * 0.85,
    windEnd: windWeight,
  });

  const budAxis = normalizeVector([cosY * 0.78, 0.62, sinY * 0.78]);
  const frame = createOrthonormalBasis(budAxis);
  const rings = lod === 0 ? 7 : 4;
  const sides = lod === 0 ? 9 : 6;
  const start = petalsMesh.positions.length / 3;
  const budBaseCol = mixVectors(stemMid, LIN_LIME_THROAT, 0.55);
  const budTipCol = mixVectors(petalPrimary, LIN_WARM_CREAM, 0.28);

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const rad = budLen * 0.22 * Math.sin(Math.PI * Math.pow(t, 0.72));
    const col = mixVectors(budBaseCol, budTipCol, Math.pow(t, 0.75));
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      // Characteristic 3-lobed triangular lily bud ribbing!
      const rib = 1 + 0.14 * Math.cos(a * 3) * Math.sin(Math.PI * t);
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const p = addVectors(tip, addVectors(scaleVector(frame.forward, t * budLen), scaleVector(radial, rad * rib)));
      const n = normalizeVector(addVectors(scaleVector(radial, 0.90), scaleVector(frame.forward, (0.45 - t) * 0.6)));
      appendMeshVertex(petalsMesh, p, n, s / sides, t, col, windWeight);
    }
  }
  appendQuadGridIndices(petalsMesh, start, rings, sides);
}

/** Graceful curved crescent-shaped versatile Lilium pollen anther (replaces blocky rectangles!). */
function appendCrescentAnther(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  tipPos: Vector3Tuple,
  antherDir: Vector3Tuple,
  upAxis: Vector3Tuple,
  length: number,
  radius: number,
  baseCol: Vector3Tuple,
  tipCol: Vector3Tuple,
  windWeight: number,
): void {
  const half = length * 0.5;
  const a0 = addVectors(tipPos, addVectors(scaleVector(antherDir, -half), scaleVector(upAxis, -radius * 0.9)));
  const a1 = addVectors(tipPos, addVectors(scaleVector(antherDir, -half * 0.38), scaleVector(upAxis, radius * 0.6)));
  const a2 = addVectors(tipPos, addVectors(scaleVector(antherDir, half * 0.38), scaleVector(upAxis, radius * 0.6)));
  const a3 = addVectors(tipPos, addVectors(scaleVector(antherDir, half), scaleVector(upAxis, -radius * 0.9)));

  appendCappedBezierTube(mesh, [a0, a1, a2, a3], {
    radiusStart: radius * 0.42,
    radiusEnd: radius * 0.42,
    rings: 4,
    sides: 5,
    colorStart: baseCol,
    colorEnd: tipCol,
    windStart: windWeight,
    windEnd: windWeight,
  });
}

/** Builds a complete Lily (Stargazer Oriental, Easter Trumpet, or Tiger Lily). */
function buildLily(ctx: FlowerBuildContext): void {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;
  const isStargazer = subType === 'stargazer-oriental';
  const isTrumpet = subType === 'easter-trumpet';
  const isTiger = subType === 'tiger-lily';

  const stemCount = Math.max(1, Math.min(5, Math.round(depth)));
  const stemRings = lod === 0 ? 11 : lod === 1 ? 7 : 4;
  const stemSides = lod === 0 ? 8 : 5;
  const segsL = lod === 0 ? 9 : lod === 1 ? 6 : 4;
  const segsW = lod === 0 ? 5 : lod === 1 ? 3 : 2;

  const renderLilyBloom = (
    headPos: Vector3Tuple,
    headAxis: Vector3Tuple,
    diam: number,
    openAmt: number,
    windW: number,
  ): void => {
    const frame = createOrthonormalBasis(headAxis);
    const rad = diam * 0.5;
    const tepalCount = Math.max(6, Math.round(detailCount));
    const throatCol = isTiger
      ? mixVectors(ctx.petalPrimary, LIN_SUN_AMBER, 0.35)
      : mixVectors(LIN_LIME_THROAT, ctx.stemMid, 0.25);

    for (let i = 0; i < tepalCount; i++) {
      const isOuter = i % 2 === 1;
      const angle = (TAU * i) / tepalCount + (rng() - 0.5) * 0.06 * irregularity;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));

      // Trumpet lily keeps a tight narrow throat before flaring; Tiger lily flares & recurves past 125°!
      const flare = isTrumpet
        ? 0.20 + openAmt * 0.34 + (isOuter ? 0.06 : 0)
        : isTiger
          ? 0.44 + openAmt * 0.72 + (isOuter ? 0.08 : 0)
          : 0.34 + openAmt * 0.62 + (isOuter ? 0.08 : 0);
      const dir = normalizeVector(addVectors(scaleVector(radial, flare), scaleVector(frame.forward, isTrumpet ? 1.05 : 0.78)));
      const origin = addVectors(headPos, scaleVector(radial, rad * (isOuter ? 0.08 : 0.05)));

      appendSculptedBlade(petalsMesh, {
        origin,
        forward: dir,
        upHint: frame.forward,
        length: rad * (isTrumpet ? 1.62 : 1.46),
        maxWidth: rad * (isOuter ? 0.62 : 0.78),
        archUp: isTrumpet ? 0.24 : isTiger ? 0.16 : 0.20,
        tipReflex: (isTiger ? 1.05 : isTrumpet ? 0.48 : 0.62) * formFactor * openAmt,
        cupping: isTrumpet ? 0.30 : 0.22,
        midribRidge: 0.05,
        marginRuffle: isStargazer ? 0.065 : isTrumpet ? 0.025 : 0.03,
        ruffleFreq: 8,
        seedPhase: i * 1.4,
        widthProfile: v => {
          if (isTrumpet) {
            if (v < 0.38) return 0.26 + (v / 0.38) * 0.38;
            return Math.sin(Math.PI * Math.pow(clamp((v - 0.14) / 0.86, 0.01, 0.99), 0.62));
          }
          return Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.62));
        },
        baseColor: throatCol,
        midColor: ctx.petalPrimary,
        tipColor: isStargazer
          ? mixVectors(ctx.petalPrimary, LIN_PURE_IVORY, 0.32)
          : isTrumpet
            ? LIN_PURE_IVORY
            : mixVectors(ctx.petalPrimary, LIN_POLLEN_GOLD, 0.18),
        rimColor: isStargazer ? LIN_PURE_IVORY : undefined,
        rimWidth: 0.28,
        speckleColor: isTiger ? LIN_CHOCOLATE_SPOT : isStargazer ? LIN_BURGUNDY_SPOT : undefined,
        speckleStrength: isTiger ? 0.92 : 0.76,
        segsL,
        segsW,
        windBase: windW,
        windTip: windW,
        tipRoundness: 0.05,
      });
    }

    // Protruding curved pistil + 3-lobed pale-green stigma
    const pistilLen = rad * (isTrumpet ? 1.24 : isTiger ? 1.28 : 1.08);
    const pistilMid = addVectors(headPos, addVectors(scaleVector(frame.forward, pistilLen * 0.56), scaleVector(frame.up, -rad * 0.06)));
    const stigmaTip = addVectors(headPos, addVectors(scaleVector(frame.forward, pistilLen), scaleVector(frame.up, rad * 0.08)));
    appendCappedBezierTube(stemMesh, [headPos, pistilMid, mixVectors(pistilMid, stigmaTip, 0.65), stigmaTip], {
      radiusStart: rad * 0.020,
      radiusEnd: rad * 0.018,
      rings: 4,
      sides: 5,
      colorStart: throatCol,
      colorEnd: LIN_STIGMA_PALE,
      windStart: windW,
      windEnd: windW,
    });
    appendOrganicDome(
      stemMesh,
      stigmaTip,
      frame.forward,
      rad * 0.056,
      rad * 0.044,
      LIN_STIGMA_PALE,
      scaleVector(LIN_STIGMA_PALE, 0.84),
      2,
      6,
      windW,
    );

    // 6 graceful slender sweeping stamens + slender crescent-shaped cinnamon/gold pollen anthers
    const stamenCount = lod === 2 ? 3 : 6;
    const filamentCol = isTrumpet ? LIN_PURE_IVORY : mixVectors(LIN_PURE_IVORY, ctx.petalPrimary, 0.25);
    const antherColA = ctx.accentColor;
    const antherColB = mixVectors(ctx.accentColor, LIN_POLLEN_GOLD, 0.28);

    for (let st = 0; st < stamenCount; st++) {
      const angle = (TAU * st) / stamenCount + 0.28;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      const tangent = addVectors(scaleVector(frame.right, -Math.sin(angle)), scaleVector(frame.up, Math.cos(angle)));
      const reach = rad * (isTiger ? 1.18 : isTrumpet ? 1.08 : 0.96);
      const splay = rad * (isTiger ? 0.44 : 0.32) * openAmt;
      const tip = addVectors(headPos, addVectors(scaleVector(frame.forward, reach), scaleVector(radial, splay)));
      const mid = addVectors(headPos, addVectors(scaleVector(frame.forward, reach * 0.56), scaleVector(radial, splay * 0.34)));

      appendCappedBezierTube(surfaceMesh, [headPos, mid, mixVectors(mid, tip, 0.65), tip], {
        radiusStart: rad * 0.013,
        radiusEnd: rad * 0.0085,
        rings: 4,
        sides: 4,
        colorStart: throatCol,
        colorEnd: filamentCol,
        windStart: windW,
        windEnd: windW,
      });

      const antherDir = normalizeVector(addVectors(scaleVector(tangent, 0.78), scaleVector(radial, 0.62)));
      appendCrescentAnther(
        surfaceMesh,
        tip,
        antherDir,
        frame.forward,
        rad * 0.16,
        rad * 0.024,
        antherColA,
        antherColB,
        windW,
      );
    }
  };

  for (let s = 0; s < stemCount; s++) {
    const isHero = s === 0;
    const a = (TAU * s) / Math.max(1, stemCount) + (rng() - 0.5) * 0.4;
    const spread = isHero ? 0.01 : width * (0.28 + rng() * 0.26);
    const stemH = height * (isHero ? 1.0 : 0.80 + rng() * 0.16);
    const headDiam = width * (isHero ? 0.94 : 0.80 + rng() * 0.14);
    const leanMag = stemH * (0.09 + irregularity * 0.14 + (isHero ? 0 : 0.10));

    const basePos: Vector3Tuple = [Math.cos(a) * spread * 0.32, 0, Math.sin(a) * spread * 0.32];
    const p1: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.25, stemH * 0.36, basePos[2] + Math.sin(a) * leanMag * 0.25];
    const p2: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag * 0.72, stemH * 0.74, basePos[2] + Math.sin(a) * leanMag * 0.72];
    const topPos: Vector3Tuple = [basePos[0] + Math.cos(a) * leanMag, stemH * 0.88, basePos[2] + Math.sin(a) * leanMag];
    const stemCurve: CubicBezierCurve = [basePos, p1, p2, topPos];

    // Slender firm lily cane
    const stemR = Math.max(0.0038, headDiam * 0.026);
    appendCappedBezierTube(stemMesh, stemCurve, {
      radiusStart: stemR * 1.28,
      radiusEnd: stemR * 0.74,
      rings: stemRings,
      sides: stemSides,
      colorStart: ctx.stemBase,
      colorEnd: ctx.stemMid,
      windStart: 0,
      windEnd: 0.76,
    });

    // Lush spiraled whorls of glossy lance-shaped lily leaves climbing the stem!
    const leafCount = lod === 0 ? 15 : lod === 1 ? 10 : 6;
    for (let l = 0; l < leafCount; l++) {
      const lt = 0.10 + (l / leafCount) * 0.66;
      const attach = sampleCubicBezier(stemCurve, lt);
      const leafYaw = l * GOLDEN_ANGLE + a + 0.4;
      const leafLen = stemH * (0.28 - lt * 0.10);
      const leafW = leafLen * (isTiger ? 0.16 : 0.24);

      appendSculptedBlade(foliageMesh, {
        origin: attach,
        forward: normalizeVector([Math.cos(leafYaw) * 0.86, 0.50 - lt * 0.12, Math.sin(leafYaw) * 0.86]),
        upHint: [0, 1, 0],
        length: leafLen,
        maxWidth: leafW,
        archUp: 0.16,
        tipReflex: 0.36,
        cupping: 0.16,
        midribRidge: -0.04,
        widthProfile: v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.99), 0.64)),
        baseColor: ctx.stemBase,
        midColor: ctx.stemMid,
        tipColor: ctx.leafTip,
        segsL: lod === 0 ? 6 : 4,
        segsW: lod === 0 ? 3 : 2,
        windBase: lt * 0.45,
        windTip: clamp(lt + 0.32, 0, 1),
      });

      // Authentic dark mahogany axillary stem bulbils tucked in upper leaf axils of Tiger Lily!
      if (isTiger && lod === 0 && l > 5 && l % 2 === 0) {
        const bulbilPos: Vector3Tuple = [
          attach[0] + Math.cos(leafYaw) * stemR * 1.4,
          attach[1] + stemR * 0.9,
          attach[2] + Math.sin(leafYaw) * stemR * 1.4,
        ];
        appendOrganicDome(
          surfaceMesh,
          bulbilPos,
          normalizeVector([Math.cos(leafYaw), 0.7, Math.sin(leafYaw)]),
          stemR * 0.95,
          stemR * 1.35,
          LIN_CHOCOLATE_SPOT,
          scaleVector(LIN_CHOCOLATE_SPOT, 1.35),
          2,
          5,
          lt * 0.45,
        );
      }
    }

    // Multi-bloom candelabra umbel: 2-3 open dramatic blooms + 2 ribbed torpedo buds per stem!
    const bloomCount = isHero ? (lod === 2 ? 2 : 3) : (lod === 2 ? 1 : 2);
    for (let b = 0; b < bloomCount; b++) {
      const bt = lerp(0.76, 0.98, bloomCount > 1 ? b / (bloomCount - 1) : 1);
      const bStart = sampleCubicBezier(stemCurve, bt);
      const bAng = a + (b * TAU) / bloomCount + 0.35;
      const pedLen = headDiam * (0.42 + (1 - bt) * 0.35);
      const bTip: Vector3Tuple = [
        bStart[0] + Math.cos(bAng) * pedLen * 0.85,
        bStart[1] + pedLen * (isTiger ? 0.55 : 0.82),
        bStart[2] + Math.sin(bAng) * pedLen * 0.85,
      ];
      appendCappedBezierTube(stemMesh, [bStart, mixVectors(bStart, bTip, 0.45), mixVectors(bStart, bTip, 0.78), bTip], {
        radiusStart: stemR * 0.64,
        radiusEnd: stemR * 0.46,
        rings: 4,
        sides: 5,
        colorStart: ctx.stemBase,
        colorEnd: ctx.stemMid,
        windStart: bt * 0.76,
        windEnd: 0.88,
      });

      const bloomAxis = normalizeVector([
        Math.cos(bAng) * (isTiger ? 0.78 : isTrumpet ? 0.86 : 0.72),
        isTiger ? -0.24 : isTrumpet ? 0.38 : 0.68, // Tiger lily nods gracefully; Stargazer gazes up/out!
        Math.sin(bAng) * (isTiger ? 0.78 : isTrumpet ? 0.86 : 0.72),
      ]);
      renderLilyBloom(
        bTip,
        bloomAxis,
        headDiam * (b === 0 ? 1.0 : 0.86),
        clamp(accentFactor * (0.90 + rng() * 0.14), 0.4, 1),
        0.90,
      );
    }

    // 1-2 elongated 3-ribbed lily buds crowning the apex of the candelabra!
    if (lod < 2) {
      const budCount = isHero ? 2 : 1;
      for (let bd = 0; bd < budCount; bd++) {
        const bdAng = a + bd * 2.4 + 1.1;
        appendLilyBud(ctx, topPos, bdAng, headDiam * 0.32, headDiam * (0.42 - bd * 0.06), 0.90);
      }
    }
  }
}

export function generateFlowerPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as FlowerVariant;
  const subType = params.subType ?? '';

  const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petalsMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const surfaceMesh = createPlantMeshBuffers<PropMeshSlot>('surface');

  const petalPrimary = srgbHexToLinear(params.primaryColor);
  const petalShade = scaleVector(petalPrimary, 0.68);
  const petalHighlight = mixVectors(petalPrimary, LIN_WARM_CREAM, 0.16);
  const stemMid = srgbHexToLinear(params.secondaryColor);
  const stemBase = scaleVector(stemMid, 0.68);
  const leafTip = mixVectors(stemMid, LIN_LEAF_HIGHLIGHT, 0.28);
  const accentColor = srgbHexToLinear(params.accentColor);

  const ctx: FlowerBuildContext = {
    recipe,
    subType,
    lod: recipe.lod,
    rng: createAssetRandom(deriveAssetSeed(recipe.seed, `flower-${variant}-${subType || 'default'}`)),
    stemMesh,
    foliageMesh,
    petalsMesh,
    surfaceMesh,
    petalPrimary,
    petalShade,
    petalHighlight,
    stemBase,
    stemMid,
    leafTip,
    accentColor,
  };

  switch (variant) {
    case 'sunflower':
      buildSunflower(ctx);
      break;
    case 'daisy':
      buildDaisy(ctx);
      break;
    case 'tulip':
      buildTulip(ctx);
      break;
    case 'rose':
      buildRose(ctx);
      break;
    case 'lily':
      buildLily(ctx);
      break;
    case 'orchid':
    case 'hibiscus':
    case 'bromeliad':
    case 'bird-of-paradise':
    case 'heliconia': {
      const ornCtx: OrnamentalPropBuildContext = {
        recipe,
        subType,
        lod: recipe.lod,
        rng: ctx.rng,
        stemMesh,
        foliageMesh,
        petalsMesh,
        surfaceMesh,
        primaryColor: petalPrimary,
        secondaryColor: stemMid,
        accentColor,
      };
      buildOrnamentalFlowerProp(variant, ornCtx);
      break;
    }
    case 'monstera':
    case 'snake-plant':
    case 'aloe-vera':
    case 'agave':
    case 'echeveria':
    case 'sempervivum':
    case 'sedum':
    case 'ornamental-bamboo': {
      const ornCtx: OrnamentalPropBuildContext = {
        recipe,
        subType,
        lod: recipe.lod,
        rng: ctx.rng,
        stemMesh,
        foliageMesh,
        petalsMesh,
        surfaceMesh,
        primaryColor: petalPrimary,
        secondaryColor: stemMid,
        accentColor,
      };
      buildOrnamentalFoliageProp(variant, ornCtx);
      break;
    }
    default: {
      const globalCtx: OrnamentalPropBuildContext = {
        recipe,
        subType,
        lod: recipe.lod,
        rng: ctx.rng,
        stemMesh,
        foliageMesh,
        petalsMesh,
        surfaceMesh,
        primaryColor: petalPrimary,
        secondaryColor: stemMid,
        accentColor,
      };
      buildGlobalOrnamentalFlower(variant, globalCtx);
      break;
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [];
  if (stemMesh.positions.length > 0) meshes.push(stemMesh);
  if (foliageMesh.positions.length > 0) meshes.push(foliageMesh);
  if (petalsMesh.positions.length > 0) meshes.push(petalsMesh);
  if (surfaceMesh.positions.length > 0) meshes.push(surfaceMesh);

  alignMeshesToGround(meshes);
  return meshes;
}
