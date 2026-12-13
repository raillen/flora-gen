import {
  appendCappedBezierTube,
  appendClosedPole,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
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
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';

export interface FruitBuildContext {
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

export interface RoundedFruitLeafOptions {
  origin: Vector3Tuple;
  direction: Vector3Tuple;
  length: number;
  width: number;
  rows: number;
  cols: number;
  /** 0 = soft pointed oval (peach/avocado), 1 = broad rounded-obovate (strawberry/guava/cashew). */
  apexRoundness?: number;
  baseWidthRatio?: number;
  arch?: number;
  droop?: number;
  cup?: number;
  vFold?: number;
  /** Subtle serrated/crenulated margin undulation (0 = smooth, 0.14 = strawberry/bramble). */
  serrationAmp?: number;
  serrationCount?: number;
  twist?: number;
  roll?: number;
  colorBase: Vector3Tuple;
  colorTip: Vector3Tuple;
  midribColor?: Vector3Tuple;
  marginColor?: Vector3Tuple;
  windBase?: number;
  windTip?: number;
  seed?: number;
}

/**
 * Generates an organic oval/obovate/serrated botanical fruit leaf with full shoulders
 * and natural lateral curvature (avoiding flat triangle/origami leaf artifacts).
 */
export function appendRoundedFruitLeaf(mesh: MeshBuffers, opts: RoundedFruitLeafOptions): void {
  const rows = Math.max(4, Math.round(opts.rows));
  const cols = Math.max(2, Math.round(opts.cols));
  const roundness = clamp(opts.apexRoundness ?? 0.65, 0, 1);
  const baseRatio = clamp(opts.baseWidthRatio ?? 0.18, 0.06, 0.48);
  const arch = opts.arch ?? 0.14;
  const droop = opts.droop ?? 0.22;
  const cup = opts.cup ?? 0.08;
  const vFold = opts.vFold ?? 0.10;
  const serrationAmp = opts.serrationAmp ?? 0;
  const serrationCount = opts.serrationCount ?? 7;
  const twist = opts.twist ?? 0;
  const roll = opts.roll ?? 0;
  const seed = opts.seed ?? 0;
  const windBase = opts.windBase ?? 0.12;
  const windTip = opts.windTip ?? 0.60;

  const forward = normalizeVector(opts.direction);
  const worldUp: Vector3Tuple = Math.abs(forward[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  const baseRight = normalizeVector(crossProduct(worldUp, forward));
  const baseUp = normalizeVector(crossProduct(forward, baseRight));

  const cosRoll = Math.cos(roll);
  const sinRoll = Math.sin(roll);
  const right0 = addVectors(scaleVector(baseRight, cosRoll), scaleVector(baseUp, sinRoll));
  const up0 = addVectors(scaleVector(baseUp, cosRoll), scaleVector(baseRight, -sinRoll));

  const evalPoint = (uNorm: number, v: number): Vector3Tuple => {
    const absU = Math.abs(uNorm);
    const shoulderStart = lerp(0.46, 0.62, roundness);
    let widthProfile: number;
    if (v < shoulderStart) {
      const t = v / Math.max(0.01, shoulderStart);
      widthProfile = lerp(baseRatio, 1.0, Math.pow(Math.sin(t * Math.PI * 0.5), 0.72));
    } else {
      const capT = clamp((v - shoulderStart) / Math.max(0.01, 1 - shoulderStart), 0, 1);
      const exponent = lerp(1.55, 2.5, roundness);
      const roundedCap = Math.sqrt(Math.max(0, 1 - Math.pow(capT, exponent) * (1 - 0.08 * roundness)));
      widthProfile = lerp(0.06 + 0.18 * roundness, 1.0, roundedCap);
    }

    const teeth =
      serrationAmp > 0.005
        ? 1 +
          serrationAmp *
            Math.pow(absU, 1.35) *
            Math.sin(v * Math.PI) *
            (0.5 + 0.5 * Math.sin(v * Math.PI * serrationCount + seed))
        : 1;
    const halfW = opts.width * 0.5 * widthProfile * teeth;
    const lateral = uNorm * halfW;

    const apexMask = clamp((v - 0.54) / 0.46, 0, 1);
    const crestBack = opts.length * (0.14 * roundness) * Math.pow(absU, 2.0) * Math.pow(apexMask, 1.4);
    const along = v * opts.length - crestBack;

    const tw = twist * v;
    const cosTw = Math.cos(tw);
    const sinTw = Math.sin(tw);
    const rAxis = addVectors(scaleVector(right0, cosTw), scaleVector(up0, sinTw));
    const uAxis = addVectors(scaleVector(up0, cosTw), scaleVector(right0, -sinTw));

    const archY = Math.sin(v * Math.PI) * arch * opts.length;
    const droopY = -Math.pow(v, 2.05) * droop * opts.length;
    const foldY = absU * vFold * opts.width * 0.42;
    const cupY = (absU * absU - 0.25) * cup * opts.width * Math.sin(v * Math.PI);
    const veinRipple =
      serrationAmp > 0.005
        ? Math.sin(v * Math.PI * serrationCount * 0.75 + seed) * absU * 0.004 * opts.length
        : 0;
    const lift = archY + droopY + foldY + cupY + veinRipple;

    return addVectors(
      addVectors(opts.origin, scaleVector(forward, along)),
      addVectors(scaleVector(rAxis, lateral), scaleVector(uAxis, lift)),
    );
  };

  const startVertex = mesh.positions.length / 3;
  const positions: Vector3Tuple[] = [];
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    for (let col = 0; col <= cols; col++) {
      const uNorm = (col / cols) * 2 - 1;
      positions.push(evalPoint(uNorm, v));
    }
  }

  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    for (let col = 0; col <= cols; col++) {
      const u = col / cols;
      const uNorm = u * 2 - 1;
      const absU = Math.abs(uNorm);
      const idx = row * (cols + 1) + col;
      const prevCol = row * (cols + 1) + Math.max(0, col - 1);
      const nextCol = row * (cols + 1) + Math.min(cols, col + 1);
      const prevRow = Math.max(0, row - 1) * (cols + 1) + col;
      const nextRow = Math.min(rows, row + 1) * (cols + 1) + col;

      const tU = subtractVectors(positions[nextCol]!, positions[prevCol]!);
      const tV = subtractVectors(positions[nextRow]!, positions[prevRow]!);
      let normal = normalizeVector(crossProduct(tV, tU));
      if (normal[0] * up0[0] + normal[1] * up0[1] + normal[2] * up0[2] < 0) {
        normal = scaleVector(normal, -1);
      }

      let color = mixVectors(opts.colorBase, opts.colorTip, Math.pow(v, 0.85));
      if (opts.midribColor) {
        const midMask = Math.exp(-absU * 14) * (1 - v * 0.32);
        const lateralVein = Math.exp(-Math.abs(Math.sin((v * 5.2 - absU * 1.4) * Math.PI)) * 14) * 0.22;
        color = mixVectors(color, opts.midribColor, clamp(midMask * 0.72 + lateralVein, 0, 0.8));
      }
      if (opts.marginColor && absU > 0.74) {
        const edgeMask = clamp((absU - 0.74) / 0.26, 0, 1);
        color = mixVectors(color, opts.marginColor, edgeMask * 0.45);
      }

      const wind = lerp(windBase, windTip, v) * (0.85 + 0.15 * absU);
      appendMeshVertex(mesh, positions[idx]!, normal, u, v, color, wind);
    }
  }

  appendQuadGridIndices(mesh, startVertex, rows, cols);
}

/**
 * Generates a delicate helical climbing tendril for grape, melon, and passionfruit vines.
 */
export function appendHelicalTendril(
  mesh: MeshBuffers,
  options: {
    origin: Vector3Tuple;
    direction: Vector3Tuple;
    length: number;
    coilRadius: number;
    turns: number;
    radiusStart?: number;
    radiusEnd?: number;
    steps?: number;
    colorStart: Vector3Tuple;
    colorEnd: Vector3Tuple;
    wind?: number;
  },
): void {
  const dir = normalizeVector(options.direction);
  const upRef: Vector3Tuple = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(upRef, dir));
  const up = normalizeVector(crossProduct(dir, right));
  const steps = Math.max(6, options.steps ?? 12);
  const r0 = options.radiusStart ?? 0.0024;
  const r1 = options.radiusEnd ?? 0.0014;
  const wind = options.wind ?? 0.48;

  let prev = options.origin;
  for (let s = 1; s <= steps; s++) {
    const f = s / steps;
    const coilA = f * TAU * options.turns;
    const envelope = Math.sin(clamp((f - 0.12) / 0.88, 0, 1) * Math.PI);
    const cr = options.coilRadius * (0.28 + 0.72 * envelope);
    const along = options.length * f;
    const cur = addVectors(
      addVectors(options.origin, scaleVector(dir, along)),
      addVectors(scaleVector(right, Math.cos(coilA) * cr), scaleVector(up, Math.sin(coilA) * cr)),
    );
    appendClosedPole(mesh, {
      start: prev,
      end: cur,
      radiusStart: lerp(r0, r1, (s - 1) / steps),
      radiusEnd: lerp(r0, r1, f),
      sides: 4,
      segments: 1,
      colorStart: mixVectors(options.colorStart, options.colorEnd, (s - 1) / steps),
      colorEnd: mixVectors(options.colorStart, options.colorEnd, f),
      capStart: false,
      capEnd: s === steps,
      windStart: wind * 0.5,
      windEnd: wind,
    });
    prev = cur;
  }
}

/**
 * Generates a realistic 3D aggregate berry (blackberry or raspberry) composed of clustered
 * plump drupelets around a soft conical core with a small 5-point green calyx.
 */
export function appendAggregateBerry(
  surface: MeshBuffers,
  foliage: MeshBuffers,
  options: {
    origin: Vector3Tuple;
    axis?: Vector3Tuple;
    length: number;
    radius: number;
    drupeletCount: number;
    lod: 0 | 1 | 2;
    colorBase: Vector3Tuple;
    colorHighlight: Vector3Tuple;
    calyxColor: Vector3Tuple;
    wind?: number;
    seed?: number;
  },
): void {
  const axis = normalizeVector(options.axis ?? [0, -1, 0]);
  const upRef: Vector3Tuple = Math.abs(axis[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(upRef, axis));
  const fwd = normalizeVector(crossProduct(axis, right));
  const count = Math.max(5, Math.round(options.drupeletCount));
  const rings = options.lod === 0 ? 5 : 4;
  const sides = options.lod === 0 ? 7 : 5;
  const seed = options.seed ?? 0;
  const wind = options.wind ?? 0.35;

  // Inner dark core so no daylight leaks between drupelets
  const coreCenter = addVectors(options.origin, scaleVector(axis, options.length * 0.45));
  appendSeamlessLatheSolid(surface, {
    center: coreCenter,
    axis,
    height: options.length * 0.86,
    rings: 5,
    sides: 7,
    radiusFn: rt => options.radius * 0.62 * Math.pow(Math.sin(rt * Math.PI), 0.65),
    colorFn: () => scaleVector(options.colorBase, 0.72),
    wind,
  });

  // Layered spiral drupelets around the berry body
  const drupeR = options.radius * (count > 11 ? 0.38 : 0.44);
  for (let d = 0; d < count; d++) {
    const frac = (d + 0.5) / count;
    const phi = d * GOLDEN_ANGLE + seed;
    const axial = lerp(0.14, 0.94, frac) * options.length;
    const ringProfile = Math.pow(Math.sin(clamp(frac, 0.05, 0.96) * Math.PI), 0.62) * lerp(1.06, 0.52, frac);
    const radialOffset = options.radius * 0.64 * ringProfile;
    const radialVec = addVectors(scaleVector(right, Math.cos(phi)), scaleVector(fwd, Math.sin(phi)));
    const center = addVectors(
      addVectors(options.origin, scaleVector(axis, axial)),
      scaleVector(radialVec, radialOffset),
    );
    const drupeTint = mixVectors(options.colorBase, options.colorHighlight, 0.25 + 0.55 * (1 - frac));
    appendSeamlessLatheSolid(surface, {
      center,
      axis: normalizeVector(addVectors(radialVec, scaleVector(axis, 0.3))),
      height: drupeR * 1.9,
      rings,
      sides,
      radiusFn: rt => drupeR * Math.pow(Math.sin(rt * Math.PI), 0.72),
      colorFn: rt => mixVectors(scaleVector(drupeTint, 0.82), scaleVector(drupeTint, 1.12), rt),
      wind,
    });
  }

  // Snug 5-sepal calyx at the attachment point
  const calyxCount = options.lod === 2 ? 4 : 5;
  for (let s = 0; s < calyxCount; s++) {
    const sa = (s / calyxCount) * TAU + seed;
    const sDir = normalizeVector(
      addVectors(
        addVectors(scaleVector(right, Math.cos(sa) * 0.85), scaleVector(fwd, Math.sin(sa) * 0.85)),
        scaleVector(axis, 0.32),
      ),
    );
    appendRoundedFruitLeaf(foliage, {
      origin: options.origin,
      direction: sDir,
      length: options.radius * 1.15,
      width: options.radius * 0.44,
      rows: 4,
      cols: 2,
      apexRoundness: 0.2,
      arch: 0.06,
      droop: 0.14,
      colorBase: scaleVector(options.calyxColor, 0.82),
      colorTip: options.calyxColor,
      windBase: wind * 0.8,
      windTip: wind,
    });
  }
}

/**
 * Generates an unmistakable 3D Passiflora (passionflower) blossom:
 * 10 sculpted radial tepals, concentric filamentous purple/white corona ring,
 * and elevated central gynandrophore column with golden anthers + dark stigmas.
 */
export function appendPassionFlower3D(
  petals: MeshBuffers,
  foliage: MeshBuffers,
  options: {
    center: Vector3Tuple;
    normal: Vector3Tuple;
    radius: number;
    lod: 0 | 1 | 2;
    tepalColor: Vector3Tuple;
    coronaInnerColor: Vector3Tuple;
    coronaOuterColor: Vector3Tuple;
    columnColor: Vector3Tuple;
    antherColor: Vector3Tuple;
    wind?: number;
  },
): void {
  const normal = normalizeVector(options.normal);
  const upRef: Vector3Tuple = Math.abs(normal[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(upRef, normal));
  const fwd = normalizeVector(crossProduct(normal, right));
  const wind = options.wind ?? 0.42;

  // 10 radial tepals (alternating outer sepals + inner petals)
  const tepalCount = options.lod === 2 ? 8 : 10;
  for (let t = 0; t < tepalCount; t++) {
    const ang = (t / tepalCount) * TAU;
    const isOuter = t % 2 === 0;
    const radial = addVectors(scaleVector(right, Math.cos(ang)), scaleVector(fwd, Math.sin(ang)));
    const dir = normalizeVector(addVectors(radial, scaleVector(normal, isOuter ? -0.06 : 0.04)));
    appendRoundedFruitLeaf(petals, {
      origin: addVectors(options.center, scaleVector(normal, isOuter ? -0.002 : 0.002)),
      direction: dir,
      length: options.radius * (isOuter ? 1.04 : 0.96),
      width: options.radius * (isOuter ? 0.34 : 0.30),
      rows: options.lod === 0 ? 6 : 4,
      cols: options.lod === 0 ? 3 : 2,
      apexRoundness: 0.55,
      baseWidthRatio: 0.34,
      arch: 0.08,
      droop: isOuter ? 0.16 : 0.08,
      cup: 0.12,
      vFold: 0.06,
      colorBase: mixVectors(options.tepalColor, srgbHexToLinear('#f4f2ec'), 0.25),
      colorTip: options.tepalColor,
      windBase: wind * 0.7,
      windTip: wind,
    });
  }

  // Concentric filamentous banded corona — the iconic crown of the passionflower
  const filamentCount = options.lod === 0 ? 28 : options.lod === 1 ? 18 : 12;
  const coronaBase = addVectors(options.center, scaleVector(normal, options.radius * 0.07));
  for (let f = 0; f < filamentCount; f++) {
    const ang = (f / filamentCount) * TAU + 0.11;
    const radial = addVectors(scaleVector(right, Math.cos(ang)), scaleVector(fwd, Math.sin(ang)));
    const innerP = addVectors(coronaBase, scaleVector(radial, options.radius * 0.18));
    const midP = addVectors(
      addVectors(coronaBase, scaleVector(radial, options.radius * 0.46)),
      scaleVector(normal, options.radius * 0.08),
    );
    const outerP = addVectors(
      addVectors(coronaBase, scaleVector(radial, options.radius * 0.78)),
      scaleVector(normal, options.radius * 0.03),
    );
    appendClosedPole(petals, {
      start: innerP,
      end: midP,
      radiusStart: options.radius * 0.022,
      radiusEnd: options.radius * 0.017,
      sides: 4,
      segments: 1,
      colorStart: options.coronaInnerColor,
      colorEnd: mixVectors(options.coronaInnerColor, srgbHexToLinear('#f8f6f2'), 0.55),
      capStart: false,
      capEnd: false,
      windStart: wind * 0.8,
      windEnd: wind,
    });
    appendClosedPole(petals, {
      start: midP,
      end: outerP,
      radiusStart: options.radius * 0.017,
      radiusEnd: options.radius * 0.008,
      sides: 4,
      segments: 1,
      colorStart: mixVectors(options.coronaOuterColor, srgbHexToLinear('#f8f6f2'), 0.45),
      colorEnd: options.coronaOuterColor,
      capStart: false,
      capEnd: true,
      windStart: wind * 0.85,
      windEnd: wind,
    });
  }

  // Elevated central gynandrophore column + 5 golden anthers + 3 stigmas
  const colTop = addVectors(options.center, scaleVector(normal, options.radius * 0.42));
  appendClosedPole(foliage, {
    start: options.center,
    end: colTop,
    radiusStart: options.radius * 0.065,
    radiusEnd: options.radius * 0.045,
    sides: 6,
    segments: 2,
    colorStart: options.columnColor,
    colorEnd: mixVectors(options.columnColor, srgbHexToLinear('#d6e088'), 0.35),
    windStart: wind * 0.6,
    windEnd: wind,
  });

  const antherOrigin = addVectors(options.center, scaleVector(normal, options.radius * 0.28));
  for (let a = 0; a < 5; a++) {
    const aa = (a / 5) * TAU + 0.3;
    const radial = addVectors(scaleVector(right, Math.cos(aa)), scaleVector(fwd, Math.sin(aa)));
    const tip = addVectors(antherOrigin, scaleVector(radial, options.radius * 0.24));
    appendClosedPole(petals, {
      start: antherOrigin,
      end: tip,
      radiusStart: options.radius * 0.016,
      radiusEnd: options.radius * 0.036,
      sides: 5,
      segments: 2,
      colorStart: options.columnColor,
      colorEnd: options.antherColor,
      windStart: wind * 0.7,
      windEnd: wind,
    });
  }
  for (let st = 0; st < 3; st++) {
    const sa = (st / 3) * TAU + 0.8;
    const radial = addVectors(scaleVector(right, Math.cos(sa)), scaleVector(fwd, Math.sin(sa)));
    const tip = addVectors(
      addVectors(colTop, scaleVector(radial, options.radius * 0.18)),
      scaleVector(normal, options.radius * 0.08),
    );
    appendClosedPole(petals, {
      start: colTop,
      end: tip,
      radiusStart: options.radius * 0.018,
      radiusEnd: options.radius * 0.038,
      sides: 5,
      segments: 2,
      colorStart: options.coronaInnerColor,
      colorEnd: scaleVector(options.coronaInnerColor, 0.72),
      windStart: wind * 0.8,
      windEnd: wind,
    });
  }
}

/**
 * Generates a dramatic nocturnal Queen-of-the-Night dragonfruit blossom
 * with layered lime-gold outer sepals, broad creamy-white cupped petals,
 * and a dense burst of golden-yellow stamens.
 */
export function appendNocturnalPitayaFlower(
  petals: MeshBuffers,
  foliage: MeshBuffers,
  options: {
    center: Vector3Tuple;
    normal: Vector3Tuple;
    radius: number;
    lod: 0 | 1 | 2;
    petalColor: Vector3Tuple;
    sepalColor: Vector3Tuple;
    stamenColor: Vector3Tuple;
    wind?: number;
  },
): void {
  const normal = normalizeVector(options.normal);
  const upRef: Vector3Tuple = Math.abs(normal[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(upRef, normal));
  const fwd = normalizeVector(crossProduct(normal, right));
  const wind = options.wind ?? 0.32;

  // Scaled green-lime floral tube behind the open flower cup
  const tubeBack = addVectors(options.center, scaleVector(normal, -options.radius * 0.72));
  appendClosedPole(foliage, {
    start: tubeBack,
    end: options.center,
    radiusStart: options.radius * 0.16,
    radiusEnd: options.radius * 0.24,
    sides: 7,
    segments: 3,
    colorStart: scaleVector(options.sepalColor, 0.82),
    colorEnd: options.sepalColor,
    windStart: wind * 0.5,
    windEnd: wind * 0.8,
  });

  // Outer spiky-curved lime/yellow sepals
  const outerCount = options.lod === 0 ? 14 : options.lod === 1 ? 10 : 7;
  for (let s = 0; s < outerCount; s++) {
    const ang = (s / outerCount) * TAU;
    const radial = addVectors(scaleVector(right, Math.cos(ang)), scaleVector(fwd, Math.sin(ang)));
    const dir = normalizeVector(addVectors(radial, scaleVector(normal, 0.12)));
    appendRoundedFruitLeaf(petals, {
      origin: addVectors(options.center, scaleVector(normal, -options.radius * 0.06)),
      direction: dir,
      length: options.radius * 1.18,
      width: options.radius * 0.22,
      rows: options.lod === 0 ? 5 : 4,
      cols: 2,
      apexRoundness: 0.16,
      arch: 0.14,
      droop: 0.24,
      colorBase: options.sepalColor,
      colorTip: mixVectors(options.sepalColor, srgbHexToLinear('#e8d258'), 0.45),
      windBase: wind * 0.7,
      windTip: wind,
    });
  }

  // Broad creamy-white overlapping inner cup petals
  const innerCount = options.lod === 0 ? 12 : options.lod === 1 ? 9 : 6;
  for (let p = 0; p < innerCount; p++) {
    const ang = (p / innerCount) * TAU + 0.24;
    const radial = addVectors(scaleVector(right, Math.cos(ang)), scaleVector(fwd, Math.sin(ang)));
    const dir = normalizeVector(addVectors(scaleVector(radial, 0.86), scaleVector(normal, 0.52)));
    appendRoundedFruitLeaf(petals, {
      origin: options.center,
      direction: dir,
      length: options.radius * 0.96,
      width: options.radius * 0.36,
      rows: options.lod === 0 ? 6 : 4,
      cols: options.lod === 0 ? 3 : 2,
      apexRoundness: 0.62,
      baseWidthRatio: 0.32,
      arch: 0.12,
      droop: 0.12,
      cup: 0.18,
      colorBase: mixVectors(options.petalColor, options.stamenColor, 0.16),
      colorTip: options.petalColor,
      windBase: wind * 0.75,
      windTip: wind,
    });
  }

  // Dense burst of golden-yellow stamens & central star stigma
  const stamenCount = options.lod === 0 ? 16 : options.lod === 1 ? 10 : 7;
  for (let st = 0; st < stamenCount; st++) {
    const ang = (st / stamenCount) * TAU + 0.15;
    const radial = addVectors(scaleVector(right, Math.cos(ang)), scaleVector(fwd, Math.sin(ang)));
    const spread = 0.25 + (st % 2) * 0.24;
    const tip = addVectors(
      addVectors(options.center, scaleVector(radial, options.radius * spread)),
      scaleVector(normal, options.radius * (0.48 + (st % 2) * 0.16)),
    );
    appendClosedPole(petals, {
      start: options.center,
      end: tip,
      radiusStart: options.radius * 0.012,
      radiusEnd: options.radius * 0.024,
      sides: 4,
      segments: 1,
      colorStart: options.petalColor,
      colorEnd: options.stamenColor,
      capStart: false,
      windStart: wind * 0.8,
      windEnd: wind,
    });
  }
}

export interface FruitTreeCanopyOptions {
  baseX: number;
  baseZ: number;
  height: number;
  canopyRadius: number;
  trunkRadius: number;
  branchCount: number;
  lod: 0 | 1 | 2;
  rand: () => number;
  barkDark: Vector3Tuple;
  barkLight: Vector3Tuple;
  leafBase: Vector3Tuple;
  leafTip: Vector3Tuple;
  leafLength: number;
  leafWidth: number;
  leafRoundness?: number;
  leafSerration?: number;
  /** Optional shrub-like branching starting lower down the trunk. */
  crownStartRatio?: number;
  phaseOffset?: number;
}

export interface CanopyFruitAnchor {
  position: Vector3Tuple;
  outward: Vector3Tuple;
}

/**
 * Builds a lush, structurally convincing branching fruit tree or orchard shrub with
 * root flare, curved primary limbs, forked secondary twigs, and dense foliage clusters.
 * Returns well-spaced fruiting anchor points tucked naturally under the leafy outer canopy.
 */
export function appendFruitTreeCanopy(
  soil: MeshBuffers,
  foliage: MeshBuffers,
  opts: FruitTreeCanopyOptions,
): CanopyFruitAnchor[] {
  const anchors: CanopyFruitAnchor[] = [];
  const crownStart = clamp(opts.crownStartRatio ?? 0.34, 0.18, 0.52);
  const phase = opts.phaseOffset ?? 0;
  const trunkTopY = opts.height * (crownStart + 0.16);
  const leanX = Math.cos(phase + 0.9) * opts.canopyRadius * 0.12;
  const leanZ = Math.sin(phase + 0.9) * opts.canopyRadius * 0.12;

  const trunkCurve: BezierPoints = {
    p0: [opts.baseX, 0, opts.baseZ],
    p1: [opts.baseX + leanX * 0.4, trunkTopY * 0.38, opts.baseZ + leanZ * 0.4],
    p2: [opts.baseX + leanX * 0.85, trunkTopY * 0.74, opts.baseZ + leanZ * 0.85],
    p3: [opts.baseX + leanX, trunkTopY, opts.baseZ + leanZ],
  };

  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: opts.lod === 0 ? 12 : 8,
    sides: opts.lod === 0 ? 10 : 7,
    radiusStart: opts.trunkRadius * 1.42,
    radiusEnd: opts.trunkRadius * 0.76,
    colorStart: opts.barkDark,
    colorEnd: opts.barkLight,
    radiusProfile: (t, angle) => {
      const rootFlare = 1 + 0.38 * Math.exp(-t * 8.5) * (1 + 0.24 * Math.cos(angle * 4 + phase));
      return rootFlare;
    },
    uvVScale: 2.0,
  });

  // 3 visible surface buttress root toes anchoring trunk cleanly at y = 0
  if (opts.lod < 2) {
    for (let r = 0; r < 3; r++) {
      const ra = (r / 3) * TAU + phase;
      const rootLen = opts.trunkRadius * 3.1;
      appendCappedBezierTube(soil, {
        curve: {
          p0: [opts.baseX + Math.cos(ra) * opts.trunkRadius * 0.6, opts.trunkRadius * 1.6, opts.baseZ + Math.sin(ra) * opts.trunkRadius * 0.6],
          p1: [opts.baseX + Math.cos(ra) * rootLen * 0.45, opts.trunkRadius * 0.72, opts.baseZ + Math.sin(ra) * rootLen * 0.45],
          p2: [opts.baseX + Math.cos(ra) * rootLen * 0.82, opts.trunkRadius * 0.26, opts.baseZ + Math.sin(ra) * rootLen * 0.82],
          p3: [opts.baseX + Math.cos(ra) * rootLen, 0.004, opts.baseZ + Math.sin(ra) * rootLen],
        },
        segments: 5,
        sides: 5,
        radiusStart: opts.trunkRadius * 0.46,
        radiusEnd: opts.trunkRadius * 0.14,
        colorStart: opts.barkDark,
        colorEnd: scaleVector(opts.barkDark, 0.85),
      });
    }
  }

  const branchCount = Math.max(4, Math.round(opts.branchCount * (opts.lod === 0 ? 1 : opts.lod === 1 ? 0.8 : 0.65)));
  const leafRows = opts.lod === 0 ? 6 : 4;
  const leafCols = opts.lod === 0 ? 3 : 2;
  const midrib = mixVectors(opts.leafTip, srgbHexToLinear('#a2cf54'), 0.42);

  for (let b = 0; b < branchCount; b++) {
    const frac = b / Math.max(1, branchCount - 1);
    const phi = b * GOLDEN_ANGLE + phase;
    const isUpperCrown = b >= Math.floor(branchCount * 0.62);
    const attachT = lerp(0.56, 0.98, frac);
    const startPos = sampleBezierPoint(trunkCurve, attachT).position;
    const reach = opts.canopyRadius * (isUpperCrown ? lerp(0.52, 0.78, opts.rand()) : lerp(0.84, 1.08, opts.rand()));
    const tipY = opts.height * (isUpperCrown ? lerp(0.88, 1.02, opts.rand()) : lerp(0.68, 0.86, opts.rand()));
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    const bCurve: BezierPoints = {
      p0: startPos,
      p1: [startPos[0] + cosP * reach * 0.36, lerp(startPos[1], tipY, 0.42), startPos[2] + sinP * reach * 0.36],
      p2: [startPos[0] + cosP * reach * 0.78, lerp(startPos[1], tipY, 0.86), startPos[2] + sinP * reach * 0.78],
      p3: [startPos[0] + cosP * reach, tipY, startPos[2] + sinP * reach],
    };

    appendCappedBezierTube(soil, {
      curve: bCurve,
      segments: opts.lod === 0 ? 8 : 5,
      sides: opts.lod === 0 ? 6 : 5,
      radiusStart: opts.trunkRadius * (isUpperCrown ? 0.42 : 0.52),
      radiusEnd: opts.trunkRadius * 0.14,
      colorStart: opts.barkDark,
      colorEnd: opts.barkLight,
      windStart: 0.04,
      windEnd: 0.24,
    });

    // Save clean fruiting anchor beneath outer-mid primary limb
    const fruitPos = sampleBezierPoint(bCurve, 0.74).position;
    anchors.push({
      position: fruitPos,
      outward: normalizeVector([cosP, -0.18, sinP]),
    });

    // Mid-limb foliage clusters along primary branches so interior crown stays lush (zero bare sticks)
    const midNodes = opts.lod === 0 ? [0.46, 0.70] : [0.58];
    for (let mn = 0; mn < midNodes.length; mn++) {
      const mPos = sampleBezierPoint(bCurve, midNodes[mn]!).position;
      for (const side of [-1, 1] as const) {
        const ma = phi + side * (0.95 + 0.25 * opts.rand());
        appendRoundedFruitLeaf(foliage, {
          origin: mPos,
          direction: normalizeVector([Math.cos(ma), 0.28 + 0.22 * opts.rand(), Math.sin(ma)]),
          length: opts.leafLength * 1.12,
          width: opts.leafWidth * 1.12,
          rows: leafRows,
          cols: leafCols,
          apexRoundness: opts.leafRoundness ?? 0.58,
          serrationAmp: opts.leafSerration ?? 0,
          arch: 0.14,
          droop: 0.22,
          cup: 0.08,
          vFold: 0.10,
          roll: (opts.rand() - 0.5) * 0.4,
          colorBase: opts.leafBase,
          colorTip: opts.leafTip,
          midribColor: midrib,
          windBase: 0.18,
          windTip: 0.64,
          seed: b * 19 + mn * 7 + side,
        });
      }
    }

    // Forked secondary shoots carrying dense overlapping leaf sprays (no bare sticks!)
    const twigCount = opts.lod === 0 ? 3 : 2;
    for (let tw = 0; tw < twigCount; tw++) {
      const twT = lerp(0.40, 0.92, tw / Math.max(1, twigCount - 1));
      const twStart = sampleBezierPoint(bCurve, twT).position;
      const sideSign = tw % 2 === 0 ? 1 : -1;
      const twAng = phi + sideSign * (0.58 + 0.28 * opts.rand());
      const twLen = opts.canopyRadius * (0.28 + 0.16 * opts.rand());
      const twEnd: Vector3Tuple = [
        twStart[0] + Math.cos(twAng) * twLen,
        twStart[1] + twLen * (0.26 + 0.28 * opts.rand()),
        twStart[2] + Math.sin(twAng) * twLen,
      ];
      appendClosedPole(soil, {
        start: twStart,
        end: twEnd,
        radiusStart: opts.trunkRadius * 0.18,
        radiusEnd: opts.trunkRadius * 0.08,
        sides: 5,
        segments: 2,
        colorStart: opts.barkLight,
        colorEnd: scaleVector(opts.leafBase, 0.65),
        windStart: 0.14,
        windEnd: 0.34,
      });

      if (tw === 1 && !isUpperCrown) {
        anchors.push({
          position: mixVectors(twStart, twEnd, 0.68),
          outward: normalizeVector([Math.cos(twAng), -0.2, Math.sin(twAng)]),
        });
      }

      // Lush rosette spray of rounded botanical leaves along each twig
      const sprayLeaves = opts.lod === 0 ? 7 : opts.lod === 1 ? 5 : 3;
      for (let lf = 0; lf < sprayLeaves; lf++) {
        const lfT = lerp(0.22, 1.0, lf / Math.max(1, sprayLeaves - 1));
        const lfOrigin = mixVectors(twStart, twEnd, lfT);
        const lfAng = twAng + (lf - (sprayLeaves - 1) * 0.5) * 0.64;
        const pitch = lerp(0.06, 0.56, opts.rand());
        const sizeJit = 0.90 + 0.34 * opts.rand();
        appendRoundedFruitLeaf(foliage, {
          origin: lfOrigin,
          direction: normalizeVector([Math.cos(lfAng) * Math.cos(pitch), Math.sin(pitch), Math.sin(lfAng) * Math.cos(pitch)]),
          length: opts.leafLength * sizeJit,
          width: opts.leafWidth * sizeJit,
          rows: leafRows,
          cols: leafCols,
          apexRoundness: opts.leafRoundness ?? 0.58,
          serrationAmp: opts.leafSerration ?? 0,
          arch: 0.14,
          droop: 0.24 + 0.10 * opts.rand(),
          cup: 0.08,
          vFold: 0.10,
          roll: (opts.rand() - 0.5) * 0.45,
          colorBase: opts.leafBase,
          colorTip: opts.leafTip,
          midribColor: midrib,
          windBase: 0.22,
          windTip: 0.72,
          seed: b * 11 + tw * 5 + lf * 1.7,
        });
      }
    }

    // Terminal crown foliage cluster right at the primary branch tip
    const tipLeaves = opts.lod === 0 ? 5 : 3;
    for (let tl = 0; tl < tipLeaves; tl++) {
      const ta = phi + (tl - (tipLeaves - 1) * 0.5) * 0.68;
      appendRoundedFruitLeaf(foliage, {
        origin: bCurve.p3,
        direction: normalizeVector([Math.cos(ta), 0.22 + 0.24 * opts.rand(), Math.sin(ta)]),
        length: opts.leafLength * 1.12,
        width: opts.leafWidth * 1.12,
        rows: leafRows,
        cols: leafCols,
        apexRoundness: opts.leafRoundness ?? 0.58,
        serrationAmp: opts.leafSerration ?? 0,
        arch: 0.15,
        droop: 0.26,
        colorBase: opts.leafBase,
        colorTip: opts.leafTip,
        midribColor: midrib,
        windBase: 0.26,
        windTip: 0.78,
        seed: b * 17 + tl * 2.3,
      });
    }
  }

  return anchors;
}
