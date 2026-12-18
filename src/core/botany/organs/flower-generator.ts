/**
 * Parametric Botanical Flower Generator — composable anatomical floral engine.
 *
 * Composes: peduncle, receptacle, sepals (calyx), petals (radial, bilateral/orchid,
 * tubular, composite/capitulum, multi-whorl rose), stamens (filaments + anthers),
 * pistil (style + stigma), and Fibonacci floral center.
 * Pure core module: zero DOM and zero Three.js dependencies.
 */

import type { AssetLod } from '../../../model/assets/contract';
import type { FlowerSymmetryType, ProductionProfileId } from '../../../model/assets/species-definition';
import { appendMeshVertex, createPlantMeshBuffers } from '../../geometry/mesh';
import type { PlantMeshBuffers } from '../../geometry/mesh';
import {
  appendParallelTransportTube,
  computeVertexTangents,
  recomputeSmoothNormals,
} from '../../geometry/organic-surfaces';
import {
  GOLDEN_ANGLE,
  TAU,
  clamp,
  crossProduct,
  lerp,
  mixVectors,
  normalizeVector,
  srgbHexToLinear,
} from '../../geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../geometry/vector';
import { createSeededRandom } from '../../random';
import { generatePhyllotaxis } from '../phyllotaxis';
import { appendParametricPetalToMesh } from './petal-generator';
import type { PetalShapeStyle } from './petal-generator';

export interface ParametricFlowerConfig {
  readonly symmetry: FlowerSymmetryType;
  readonly petalCount?: number;
  readonly whorls?: number;
  readonly petalShape?: PetalShapeStyle;
  readonly petalLengthMeters?: number;
  readonly petalWidthMeters?: number;
  readonly sepalCount?: number;
  readonly stamenCount?: number;
  readonly peduncleLengthMeters?: number;
  readonly petalColorHex?: string;
  readonly petalBaseColorHex?: string;
  readonly petalTipColorHex?: string;
  readonly centerColorHex?: string;
  readonly stemColorHex?: string;
  readonly profile?: ProductionProfileId;
  readonly lod?: AssetLod;
  readonly seed?: string;
  /** Optional attachment origin and blossom axis direction (defaults to [0,0,0] pointing +Y). */
  readonly origin?: ReadonlyVector3Tuple;
  readonly axis?: ReadonlyVector3Tuple;
}

export interface GeneratedFlowerResult {
  readonly stem: PlantMeshBuffers<'flower-stem'>;
  readonly sepals: PlantMeshBuffers<'flower-sepals'>;
  readonly petals: PlantMeshBuffers<'flower-petals'>;
  readonly center: PlantMeshBuffers<'flower-center'>;
  readonly petalTangents: Float32Array;
  readonly organSummary: {
    readonly petalCount: number;
    readonly sepalCount: number;
    readonly stamenCount: number;
  };
}

function appendSphericalBud<Slot extends string>(
  mesh: PlantMeshBuffers<Slot>,
  center: ReadonlyVector3Tuple,
  radiusX: number,
  radiusY: number,
  radiusZ: number,
  color: ReadonlyVector3Tuple,
  rings = 5,
  segments = 7,
  windWeight = 0.75,
): void {
  const start = mesh.positions.length / 3;
  const stride = segments + 1;
  for (let r = 0; r <= rings; r += 1) {
    const v = r / rings;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let s = 0; s <= segments; s += 1) {
      const u = s / segments;
      const theta = u * TAU;
      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);
      appendMeshVertex(
        mesh,
        [center[0] + nx * radiusX, center[1] + ny * radiusY, center[2] + nz * radiusZ],
        normalizeVector([nx, ny, nz]),
        u,
        v,
        color,
        windWeight,
      );
    }
  }
  for (let r = 0; r < rings; r += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = start + r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      mesh.indices.push(a, c, b, b, c, d);
    }
  }
}

function buildLocalFrame(axis: ReadonlyVector3Tuple): {
  up: Vector3Tuple;
  right: Vector3Tuple;
  fwd: Vector3Tuple;
} {
  const up = normalizeVector(axis);
  const ref: Vector3Tuple = Math.abs(up[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(ref, up));
  const fwd = normalizeVector(crossProduct(up, right));
  return { up, right, fwd };
}

function toWorld(
  origin: ReadonlyVector3Tuple,
  frame: { up: Vector3Tuple; right: Vector3Tuple; fwd: Vector3Tuple },
  lx: number,
  ly: number,
  lz: number,
): Vector3Tuple {
  return [
    origin[0] + frame.right[0] * lx + frame.up[0] * ly + frame.fwd[0] * lz,
    origin[1] + frame.right[1] * lx + frame.up[1] * ly + frame.fwd[1] * lz,
    origin[2] + frame.right[2] * lx + frame.up[2] * ly + frame.fwd[2] * lz,
  ];
}

function toWorldDir(
  frame: { up: Vector3Tuple; right: Vector3Tuple; fwd: Vector3Tuple },
  lx: number,
  ly: number,
  lz: number,
): Vector3Tuple {
  return normalizeVector([
    frame.right[0] * lx + frame.up[0] * ly + frame.fwd[0] * lz,
    frame.right[1] * lx + frame.up[1] * ly + frame.fwd[1] * lz,
    frame.right[2] * lx + frame.up[2] * ly + frame.fwd[2] * lz,
  ]);
}

/** Appends a complete botanical flower into shared target buffers (used by both standalone Flower & Inflorescence generators). */
export function appendParametricFlowerToMeshes(
  targets: {
    readonly stem: PlantMeshBuffers<'flower-stem'>;
    readonly sepals: PlantMeshBuffers<'flower-sepals'>;
    readonly petals: PlantMeshBuffers<'flower-petals'>;
    readonly center: PlantMeshBuffers<'flower-center'>;
  },
  config: ParametricFlowerConfig,
): { petalCount: number; sepalCount: number; stamenCount: number } {
  const rng = createSeededRandom(`flower:${config.symmetry}:${config.seed ?? 'default'}`);
  const profile = config.profile ?? 'game';
  const lod = config.lod ?? 0;

  const origin = config.origin ?? [0, 0, 0];
  const frame = buildLocalFrame(config.axis ?? [0, 1, 0]);
  const petalLen = Math.max(0.008, config.petalLengthMeters ?? 0.048);
  const petalWid = Math.max(0.004, config.petalWidthMeters ?? petalLen * 0.65);
  const peduncleLen = Math.max(0, config.peduncleLengthMeters ?? petalLen * 1.4);

  const stemColor = srgbHexToLinear(config.stemColorHex ?? '#3f6e2d');
  const sepalColor = mixVectors(stemColor, srgbHexToLinear('#5c9038'), 0.35);
  const centerColor = srgbHexToLinear(config.centerColorHex ?? '#e8ad20');
  const antherColor = mixVectors(centerColor, srgbHexToLinear('#f6d448'), 0.45);

  // 1. Peduncle & receptacle
  const receptacleCenter = toWorld(origin, frame, 0, peduncleLen, 0);
  if (peduncleLen > 0.002) {
    const midBend = (rng() - 0.5) * peduncleLen * 0.12;
    const pedPoints: Vector3Tuple[] = [
      toWorld(origin, frame, 0, 0, 0),
      toWorld(origin, frame, midBend * 0.6, peduncleLen * 0.5, -midBend * 0.4),
      receptacleCenter,
    ];
    const baseR = Math.max(0.0014, petalLen * 0.07);
    appendParallelTransportTube(targets.stem, {
      points: pedPoints,
      radii: [baseR, baseR * 0.88, baseR * 1.25],
      radialSegments: profile === 'archviz' ? 8 : 5,
      colorStart: stemColor,
      colorEnd: sepalColor,
      windStart: 0.15,
      windEnd: 0.68,
      capStart: true,
      capEnd: true,
    });
  }

  const receptacleRadius =
    config.symmetry === 'composite'
      ? petalLen * 0.52
      : config.symmetry === 'multi-whorl'
        ? petalLen * 0.24
        : petalLen * 0.18;

  appendSphericalBud(
    targets.stem,
    toWorld(receptacleCenter, frame, 0, -receptacleRadius * 0.2, 0),
    receptacleRadius * 1.05,
    receptacleRadius * 0.62,
    receptacleRadius * 1.05,
    sepalColor,
    profile === 'archviz' ? 6 : 4,
    profile === 'archviz' ? 10 : 6,
    0.7,
  );

  // 2. Sepals (calyx whorl)
  const sepalCount = Math.max(0, Math.round(config.sepalCount ?? (config.symmetry === 'composite' ? 13 : 5)));
  const effectiveSepals = lod >= 2 ? Math.min(sepalCount, 5) : sepalCount;
  for (let s = 0; s < effectiveSepals; s += 1) {
    const angle = (s / Math.max(1, effectiveSepals)) * TAU + 0.35;
    const attach = toWorld(
      receptacleCenter,
      frame,
      Math.cos(angle) * receptacleRadius * 0.85,
      -receptacleRadius * 0.1,
      Math.sin(angle) * receptacleRadius * 0.85,
    );
    const dir = toWorldDir(frame, Math.cos(angle) * 0.92, -0.25, Math.sin(angle) * 0.92);
    appendParametricPetalToMesh(targets.sepals, {
      shape: 'pointed',
      lengthMeters: petalLen * 0.56,
      widthMeters: petalWid * 0.36,
      archUp: -0.15,
      tipCurl: 0.28,
      cupping: 0.12,
      baseColorHex: config.stemColorHex ?? '#3f6e2d',
      midColorHex: '#4f8236',
      tipColorHex: '#6fa144',
      profile,
      lod: Math.min(2, lod + 1) as AssetLod,
      seed: `${config.seed ?? 'f'}-sepal-${s}`,
      origin: attach,
      forward: dir,
      up: frame.up,
    });
  }

  // 3. Petals (architecture-specific composition)
  let emittedPetals = 0;
  const basePetalHex = config.petalBaseColorHex ?? config.petalColorHex ?? '#e84a76';
  const midPetalHex = config.petalColorHex ?? '#f25c84';
  const tipPetalHex = config.petalTipColorHex ?? config.petalColorHex ?? '#ffd4e0';

  if (config.symmetry === 'multi-whorl') {
    // Rose / peony layered spiral whorls opening from tight center to reflexed outer petals
    const totalPetals = Math.max(8, Math.round(config.petalCount ?? 24));
    const count = lod === 0 ? totalPetals : lod === 1 ? Math.round(totalPetals * 0.65) : Math.round(totalPetals * 0.4);
    for (let i = 0; i < count; i += 1) {
      const t = i / Math.max(1, count - 1);
      const angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.12;
      const radialOffset = receptacleRadius * (0.18 + t * 0.85);
      const pitch = lerp(0.18, 1.18, Math.pow(t, 0.85));
      const attach = toWorld(
        receptacleCenter,
        frame,
        Math.cos(angle) * radialOffset,
        (1 - t) * receptacleRadius * 0.35,
        Math.sin(angle) * radialOffset,
      );
      const dir = toWorldDir(frame, Math.cos(angle) * Math.sin(pitch), Math.cos(pitch), Math.sin(angle) * Math.sin(pitch));
      appendParametricPetalToMesh(targets.petals, {
        shape: config.petalShape ?? (t < 0.45 ? 'concave' : 'rounded'),
        lengthMeters: petalLen * lerp(0.55, 1.08, t),
        widthMeters: petalWid * lerp(0.52, 1.12, t),
        archUp: lerp(0.45, 0.16, t),
        tipCurl: lerp(0.08, 0.58, t),
        cupping: lerp(0.62, 0.18, t),
        ruffleStrength: 0.16,
        baseColorHex: basePetalHex,
        midColorHex: midPetalHex,
        tipColorHex: tipPetalHex,
        profile,
        lod,
        seed: `${config.seed ?? 'f'}-rose-${i}`,
        origin: attach,
        forward: dir,
        up: frame.up,
      });
      emittedPetals += 1;
    }
  } else if (config.symmetry === 'bilateral') {
    // Zygomorphic orchid / snapdragon: 3 outer sepals/tepals + 2 broad lateral wings + sculpted lower labellum
    const bilateralSpecs: readonly {
      angle: number;
      pitch: number;
      lenScale: number;
      widScale: number;
      shape: PetalShapeStyle;
      colorHex: string;
    }[] = [
      { angle: 0, pitch: 1.05, lenScale: 0.92, widScale: 0.62, shape: 'ovate', colorHex: midPetalHex },
      { angle: 2.15, pitch: 1.12, lenScale: 0.88, widScale: 0.55, shape: 'pointed', colorHex: midPetalHex },
      { angle: -2.15, pitch: 1.12, lenScale: 0.88, widScale: 0.55, shape: 'pointed', colorHex: midPetalHex },
      { angle: 1.18, pitch: 1.24, lenScale: 1.04, widScale: 0.96, shape: 'rounded', colorHex: tipPetalHex },
      { angle: -1.18, pitch: 1.24, lenScale: 1.04, widScale: 0.96, shape: 'rounded', colorHex: tipPetalHex },
      { angle: Math.PI, pitch: 1.38, lenScale: 0.72, widScale: 0.74, shape: 'ruffled', colorHex: config.centerColorHex ?? '#c92f7b' },
    ];
    for (let i = 0; i < bilateralSpecs.length; i += 1) {
      const spec = bilateralSpecs[i]!;
      const attach = toWorld(
        receptacleCenter,
        frame,
        Math.cos(spec.angle) * receptacleRadius * 0.45,
        0,
        Math.sin(spec.angle) * receptacleRadius * 0.45,
      );
      const dir = toWorldDir(
        frame,
        Math.cos(spec.angle) * Math.sin(spec.pitch),
        Math.cos(spec.pitch),
        Math.sin(spec.angle) * Math.sin(spec.pitch),
      );
      appendParametricPetalToMesh(targets.petals, {
        shape: spec.shape,
        lengthMeters: petalLen * spec.lenScale,
        widthMeters: petalWid * spec.widScale,
        archUp: i === 5 ? 0.35 : 0.16,
        tipCurl: i === 5 ? 0.48 : 0.22,
        cupping: i === 5 ? 0.5 : 0.18,
        ruffleStrength: i === 5 ? 0.42 : 0.1,
        baseColorHex: basePetalHex,
        midColorHex: spec.colorHex,
        tipColorHex: tipPetalHex,
        profile,
        lod,
        seed: `${config.seed ?? 'f'}-bi-${i}`,
        origin: attach,
        forward: dir,
        up: frame.up,
      });
      emittedPetals += 1;
    }
  } else if (config.symmetry === 'tubular') {
    // Trumpet / lily corolla: fused flared throat + reflexed petal lobes
    const count = Math.max(5, Math.round(config.petalCount ?? 6));
    const tubePts = [
      receptacleCenter,
      toWorld(receptacleCenter, frame, 0, petalLen * 0.38, 0),
      toWorld(receptacleCenter, frame, 0, petalLen * 0.72, 0),
    ];
    appendParallelTransportTube(targets.petals, {
      points: tubePts,
      radii: [receptacleRadius * 0.55, receptacleRadius * 1.1, receptacleRadius * 1.95],
      radialSegments: profile === 'archviz' ? 14 : 9,
      colorStart: srgbHexToLinear(basePetalHex),
      colorEnd: srgbHexToLinear(midPetalHex),
      windStart: 0.65,
      windEnd: 0.9,
      capStart: false,
      capEnd: false,
    });
    const rimOrigin = tubePts[2]!;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * TAU;
      const attach = toWorld(
        rimOrigin,
        frame,
        Math.cos(angle) * receptacleRadius * 1.85,
        0,
        Math.sin(angle) * receptacleRadius * 1.85,
      );
      const dir = toWorldDir(frame, Math.cos(angle) * 0.88, 0.46, Math.sin(angle) * 0.88);
      appendParametricPetalToMesh(targets.petals, {
        shape: config.petalShape ?? 'pointed',
        lengthMeters: petalLen * 0.65,
        widthMeters: petalWid * 0.82,
        archUp: 0.1,
        tipCurl: 0.52,
        cupping: 0.16,
        baseColorHex: midPetalHex,
        midColorHex: midPetalHex,
        tipColorHex: tipPetalHex,
        profile,
        lod,
        seed: `${config.seed ?? 'f'}-tub-${i}`,
        origin: attach,
        forward: dir,
        up: frame.up,
      });
      emittedPetals += 1;
    }
  } else if (config.symmetry === 'composite') {
    // Capitulum (sunflower / daisy): dense Fibonacci disc florets + ray petals around perimeter
    const rayCount = Math.max(12, Math.round(config.petalCount ?? 21));
    const effectiveRays = lod === 0 ? rayCount : lod === 1 ? Math.round(rayCount * 0.75) : Math.round(rayCount * 0.5);
    const whorls = Math.max(1, Math.min(2, config.whorls ?? 2));
    for (let w = 0; w < whorls; w += 1) {
      for (let i = 0; i < effectiveRays; i += 1) {
        const angle = (i / effectiveRays) * TAU + w * (Math.PI / effectiveRays) + (rng() - 0.5) * 0.05;
        const attach = toWorld(
          receptacleCenter,
          frame,
          Math.cos(angle) * receptacleRadius * (0.94 + w * 0.06),
          -w * receptacleRadius * 0.08,
          Math.sin(angle) * receptacleRadius * (0.94 + w * 0.06),
        );
        const pitch = 1.48 + w * 0.12 + (rng() - 0.5) * 0.08;
        const dir = toWorldDir(frame, Math.cos(angle) * Math.sin(pitch), Math.cos(pitch), Math.sin(angle) * Math.sin(pitch));
        appendParametricPetalToMesh(targets.petals, {
          shape: config.petalShape ?? 'elongated',
          lengthMeters: petalLen * (1 - w * 0.08),
          widthMeters: petalWid,
          archUp: 0.12,
          tipCurl: 0.22,
          cupping: 0.14,
          baseColorHex: basePetalHex,
          midColorHex: midPetalHex,
          tipColorHex: tipPetalHex,
          profile,
          lod,
          seed: `${config.seed ?? 'f'}-ray-${w}-${i}`,
          origin: attach,
          forward: dir,
          up: frame.up,
        });
        emittedPetals += 1;
      }
    }
  } else {
    // Radial classic flower (1–3 whorls)
    const count = Math.max(3, Math.round(config.petalCount ?? 5));
    const whorls = Math.max(1, Math.min(3, config.whorls ?? 1));
    for (let w = 0; w < whorls; w += 1) {
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * TAU + w * (Math.PI / count) + (rng() - 0.5) * 0.06;
        const pitch = lerp(0.86, 1.28, whorls === 1 ? 0.7 : w / (whorls - 1));
        const attach = toWorld(
          receptacleCenter,
          frame,
          Math.cos(angle) * receptacleRadius * (0.55 + w * 0.22),
          0,
          Math.sin(angle) * receptacleRadius * (0.55 + w * 0.22),
        );
        const dir = toWorldDir(frame, Math.cos(angle) * Math.sin(pitch), Math.cos(pitch), Math.sin(angle) * Math.sin(pitch));
        appendParametricPetalToMesh(targets.petals, {
          shape: config.petalShape ?? 'ovate',
          lengthMeters: petalLen * (1 - w * 0.1),
          widthMeters: petalWid * (1 - w * 0.08),
          archUp: 0.22,
          tipCurl: 0.26,
          cupping: 0.22,
          baseColorHex: basePetalHex,
          midColorHex: midPetalHex,
          tipColorHex: tipPetalHex,
          profile,
          lod,
          seed: `${config.seed ?? 'f'}-rad-${w}-${i}`,
          origin: attach,
          forward: dir,
          up: frame.up,
        });
        emittedPetals += 1;
      }
    }
  }

  // 4. Floral center: Fibonacci disc florets (composite) OR stamens + anthers + pistil
  let emittedStamens = 0;
  if (config.symmetry === 'composite') {
    const floretCount = Math.min(
      profile === 'archviz' ? 89 : lod === 0 ? 55 : 28,
      Math.max(13, config.stamenCount ?? 55),
    );
    const placements = generatePhyllotaxis({
      pattern: 'fibonacci-spiral',
      layout: 'dome',
      count: floretCount,
      span: receptacleRadius * 0.92,
      seed: `${config.seed ?? 'f'}-disc`,
    });
    const seedR = receptacleRadius * 0.13;
    for (const p of placements) {
      const worldCenter = toWorld(
        receptacleCenter,
        frame,
        p.position[0],
        p.position[1] * 0.28 + receptacleRadius * 0.05,
        p.position[2],
      );
      const c = mixVectors(centerColor, antherColor, clamp(p.t * 0.65, 0, 1));
      appendSphericalBud(targets.center, worldCenter, seedR, seedR * 1.15, seedR, c, 3, 5, 0.72);
      emittedStamens += 1;
    }
  } else {
    // Central pistil (ovary + style + stigma)
    const pistilLen = petalLen * 0.42;
    const pistilTop = toWorld(receptacleCenter, frame, 0, pistilLen, 0);
    appendParallelTransportTube(targets.center, {
      points: [receptacleCenter, pistilTop],
      radii: [petalLen * 0.05, petalLen * 0.032],
      radialSegments: 5,
      colorStart: sepalColor,
      colorEnd: centerColor,
      windStart: 0.7,
      windEnd: 0.85,
      capStart: false,
      capEnd: true,
    });
    appendSphericalBud(
      targets.center,
      pistilTop,
      petalLen * 0.065,
      petalLen * 0.055,
      petalLen * 0.065,
      antherColor,
      4,
      6,
      0.86,
    );

    const stamenCount = Math.max(0, Math.round(config.stamenCount ?? 8));
    const effectiveStamens = lod >= 2 ? Math.min(stamenCount, 4) : Math.min(stamenCount, 24);
    for (let i = 0; i < effectiveStamens; i += 1) {
      const angle = (i / Math.max(1, effectiveStamens)) * TAU + 0.2;
      const splay = 0.28 + (rng() - 0.5) * 0.14;
      const len = petalLen * (0.32 + rng() * 0.12);
      const startPt = toWorld(
        receptacleCenter,
        frame,
        Math.cos(angle) * receptacleRadius * 0.42,
        0,
        Math.sin(angle) * receptacleRadius * 0.42,
      );
      const midPt = toWorld(
        receptacleCenter,
        frame,
        Math.cos(angle) * (receptacleRadius * 0.42 + len * 0.55 * splay),
        len * 0.58,
        Math.sin(angle) * (receptacleRadius * 0.42 + len * 0.55 * splay),
      );
      const tipPt = toWorld(
        receptacleCenter,
        frame,
        Math.cos(angle) * (receptacleRadius * 0.42 + len * splay),
        len,
        Math.sin(angle) * (receptacleRadius * 0.42 + len * splay),
      );
      appendParallelTransportTube(targets.center, {
        points: [startPt, midPt, tipPt],
        radii: [petalLen * 0.014, petalLen * 0.011, petalLen * 0.009],
        radialSegments: 4,
        colorStart: mixVectors(centerColor, [0.95, 0.92, 0.8], 0.4),
        colorEnd: centerColor,
        windStart: 0.7,
        windEnd: 0.9,
        capStart: false,
        capEnd: false,
      });
      appendSphericalBud(
        targets.center,
        tipPt,
        petalLen * 0.036,
        petalLen * 0.052,
        petalLen * 0.028,
        antherColor,
        3,
        5,
        0.92,
      );
      emittedStamens += 1;
    }
  }

  return {
    petalCount: emittedPetals,
    sepalCount: effectiveSepals,
    stamenCount: emittedStamens,
  };
}

/** Generates a complete standalone botanical flower with smooth normals and glTF tangents. */
export function generateParametricFlower(config: ParametricFlowerConfig): GeneratedFlowerResult {
  const stem = createPlantMeshBuffers('flower-stem');
  const sepals = createPlantMeshBuffers('flower-sepals');
  const petals = createPlantMeshBuffers('flower-petals');
  const center = createPlantMeshBuffers('flower-center');

  const organSummary = appendParametricFlowerToMeshes({ stem, sepals, petals, center }, config);

  recomputeSmoothNormals(stem);
  recomputeSmoothNormals(sepals);
  recomputeSmoothNormals(petals);
  recomputeSmoothNormals(center);
  const petalTangents = computeVertexTangents(petals);

  return {
    stem,
    sepals,
    petals,
    center,
    petalTangents,
    organSummary,
  };
}
