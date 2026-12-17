/**
 * Pure 3D geometry primitives for detached fruits, berries, vegetables, nuts,
 * grains, and harvested fungi (zero Three.js, zero DOM dependencies).
 */

import {
  appendCappedBezierTube,
  appendOutwardQuadGridIndices,
  recomputeSmoothGridNormals,
} from '../../core/geometry/botanical-primitives';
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
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import type { ProduceRipeness, PropMeshSlot } from '../../model/assets/nature-prop';
import { appendRoundedFruitLeaf } from './fruit-helpers';

export interface RipenessPalette {
  readonly skin: Vector3Tuple;
  readonly skinDark: Vector3Tuple;
  readonly flesh: Vector3Tuple;
  readonly accent: Vector3Tuple;
  readonly pit: Vector3Tuple;
  readonly mold: Vector3Tuple;
  readonly sagFactor: number;
  readonly moldStrength: number;
  readonly stemWilt: number;
}

export interface LocalFrame {
  readonly origin: Vector3Tuple;
  readonly right: Vector3Tuple;
  readonly up: Vector3Tuple;
  readonly forward: Vector3Tuple;
}

export function buildLocalFrame(
  origin: Vector3Tuple,
  yaw = 0,
  pitchX = 0,
  rollZ = 0,
): LocalFrame {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitchX);
  const sp = Math.sin(pitchX);
  const cr = Math.cos(rollZ);
  const sr = Math.sin(rollZ);

  // R = Ry(yaw) * Rx(pitchX) * Rz(rollZ)
  const right: Vector3Tuple = [
    cy * cr + sy * sp * sr,
    cp * sr,
    -sy * cr + cy * sp * sr,
  ];
  const up: Vector3Tuple = [
    -cy * sr + sy * sp * cr,
    cp * cr,
    sy * sr + cy * sp * cr,
  ];
  const forward: Vector3Tuple = [
    sy * cp,
    -sp,
    cy * cp,
  ];
  return {
    origin,
    right: normalizeVector(right),
    up: normalizeVector(up),
    forward: normalizeVector(forward),
  };
}

export function localToWorld(frame: LocalFrame, lx: number, ly: number, lz: number): Vector3Tuple {
  return [
    frame.origin[0] + frame.right[0] * lx + frame.up[0] * ly + frame.forward[0] * lz,
    frame.origin[1] + frame.right[1] * lx + frame.up[1] * ly + frame.forward[1] * lz,
    frame.origin[2] + frame.right[2] * lx + frame.up[2] * ly + frame.forward[2] * lz,
  ];
}

export function localDirToWorld(frame: LocalFrame, dx: number, dy: number, dz: number): Vector3Tuple {
  return normalizeVector([
    frame.right[0] * dx + frame.up[0] * dy + frame.forward[0] * dz,
    frame.right[1] * dx + frame.up[1] * dy + frame.forward[1] * dz,
    frame.right[2] * dx + frame.up[2] * dy + frame.forward[2] * dz,
  ]);
}

export function applyRipenessPalette(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  ripeness: ProduceRipeness,
): RipenessPalette {
  const rawSkin = srgbHexToLinear(primaryHex);
  const rawFlesh = srgbHexToLinear(secondaryHex);
  const rawAccent = srgbHexToLinear(accentHex);
  const unripeGreen = srgbHexToLinear('#5c962c');
  const overripeUmber = srgbHexToLinear('#542e18');
  const rottenOlive = srgbHexToLinear('#3d3a24');
  const moldPatch = srgbHexToLinear('#4f5c40');
  const pitBase = srgbHexToLinear('#4a2d18');

  if (ripeness === 'unripe') {
    const skin = mixVectors(rawSkin, unripeGreen, 0.56);
    const flesh = mixVectors(rawFlesh, srgbHexToLinear('#dce8b6'), 0.42);
    const accent = mixVectors(rawAccent, srgbHexToLinear('#3e7e24'), 0.35);
    return {
      skin,
      skinDark: scaleVector(skin, 0.68),
      flesh,
      accent,
      pit: mixVectors(pitBase, srgbHexToLinear('#b8aa7c'), 0.45),
      mold: moldPatch,
      sagFactor: 0.94,
      moldStrength: 0,
      stemWilt: 0,
    };
  }

  if (ripeness === 'overripe') {
    const skin = mixVectors(rawSkin, overripeUmber, 0.30);
    const flesh = mixVectors(rawFlesh, srgbHexToLinear('#c88a3c'), 0.24);
    const accent = mixVectors(rawAccent, srgbHexToLinear('#6e5828'), 0.45);
    return {
      skin,
      skinDark: scaleVector(skin, 0.56),
      flesh,
      accent,
      pit: scaleVector(pitBase, 0.85),
      mold: srgbHexToLinear('#4e3824'),
      sagFactor: 1.04,
      moldStrength: 0.22,
      stemWilt: 0.35,
    };
  }

  if (ripeness === 'rotten') {
    const skin = mixVectors(scaleVector(rawSkin, 0.52), rottenOlive, 0.66);
    const flesh = mixVectors(scaleVector(rawFlesh, 0.48), srgbHexToLinear('#564a30'), 0.64);
    const accent = mixVectors(scaleVector(rawAccent, 0.45), srgbHexToLinear('#443824'), 0.72);
    return {
      skin,
      skinDark: scaleVector(skin, 0.45),
      flesh,
      accent,
      pit: srgbHexToLinear('#2d2014'),
      mold: moldPatch,
      sagFactor: 1.12,
      moldStrength: 0.78,
      stemWilt: 0.85,
    };
  }

  return {
    skin: rawSkin,
    skinDark: scaleVector(rawSkin, 0.64),
    flesh: rawFlesh,
    accent: rawAccent,
    pit: pitBase,
    mold: moldPatch,
    sagFactor: 1.0,
    moldStrength: 0,
    stemWilt: 0,
  };
}

export interface ProduceSurfaceModOptions {
  readonly ribs?: number;
  readonly ribDepth?: number;
  readonly sharpRibs?: boolean;
  readonly grooveAngle?: number;
  readonly grooveDepth?: number;
  readonly bumpFreq?: number;
  readonly bumpAmp?: number;
  readonly dimpleTop?: number;
  readonly dimpleBottom?: number;
  readonly irregularity?: number;
  readonly seed?: number;
  readonly palette: RipenessPalette;
}

export interface ProduceLatheOptions extends ProduceSurfaceModOptions {
  readonly frame: LocalFrame;
  readonly height: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly rows: number;
  readonly cols: number;
  readonly halved?: boolean;
  readonly stripeCount?: number;
  readonly stripeColor?: Vector3Tuple;
  readonly blushColor?: Vector3Tuple;
  readonly radiusAt: (t: number) => number;
  readonly bendXAt?: (t: number) => number;
}

function evalProduceRadiusMod(t: number, phi: number, opts: ProduceSurfaceModOptions): number {
  const ribs = opts.ribs ?? 0;
  const ribDepth = opts.ribDepth ?? 0;
  const sharpRibs = Boolean(opts.sharpRibs);
  const grooveDepth = opts.grooveDepth ?? 0;
  const grooveAngle = opts.grooveAngle ?? Math.PI * 0.5;
  const bumpFreq = opts.bumpFreq ?? 0;
  const bumpAmp = opts.bumpAmp ?? 0;
  const irreg = opts.irregularity ?? 0.16;
  const seed = opts.seed ?? 1;

  const sinEnd = Math.sin(t * Math.PI);
  let mod = 1.0;
  if (ribs > 0 && ribDepth > 0) {
    const wave = Math.cos(phi * ribs);
    const shaped = sharpRibs
      ? Math.pow(Math.max(0, 0.5 + 0.5 * wave), 1.65) * 2 - 1
      : wave;
    mod += shaped * ribDepth * Math.pow(sinEnd, 0.65);
  }
  if (grooveDepth > 0) {
    const dPhi = Math.atan2(Math.sin(phi - grooveAngle), Math.cos(phi - grooveAngle));
    const groove = Math.exp(-(dPhi * dPhi) / 0.16);
    mod -= groove * grooveDepth * sinEnd;
  }
  if (bumpFreq > 0 && bumpAmp > 0) {
    const b = Math.sin(phi * bumpFreq + t * bumpFreq * 1.6 + seed) * Math.cos(t * bumpFreq * 2.1 - phi * (bumpFreq * 0.5));
    mod += b * bumpAmp * sinEnd;
  }
  if (irreg > 0.005) {
    const asym =
      Math.sin(phi * 2 + seed * 3.1) * 0.055 +
      Math.cos(phi * 3 - t * 4.2 + seed * 5.7) * 0.038 +
      Math.sin(t * 5.3 + phi + seed * 1.9) * 0.025;
    mod += asym * irreg * sinEnd;
  }
  // Slight gravity sag near the base when overripe/rotten
  if (opts.palette.sagFactor > 1.0) {
    const sag = (opts.palette.sagFactor - 1.0) * Math.exp(-Math.pow((t - 0.24) / 0.24, 2));
    mod += sag;
  }
  return Math.max(0.08, mod);
}

function evalProduceRowY(
  row: number,
  rows: number,
  height: number,
  dimpleTop: number,
  dimpleBottom: number,
): number {
  const t = row / rows;
  const baseY = t * height;
  const dimple =
    (row === rows ? -dimpleTop : row === rows - 1 ? -dimpleTop * 0.45 : 0) +
    (row === 0 ? dimpleBottom : row === 1 ? dimpleBottom * 0.42 : 0);
  return baseY + dimple * height;
}

/**
 * Emits a watertight full (360°) or true half-cut (180°) lathe shell for a detached fruit/crop,
 * with periodic normal welding, smooth pole normals, ribbing, bumps, stripes, and spoilage blotches.
 */
export function appendProduceLatheShell(mesh: MeshBuffers, opts: ProduceLatheOptions): void {
  const rows = Math.max(6, Math.round(opts.rows));
  const cols = Math.max(8, Math.round(opts.cols));
  const halved = Boolean(opts.halved);
  const phiStart = halved ? Math.PI : 0;
  const phiSpan = halved ? Math.PI : TAU;
  const dimpleTop = opts.dimpleTop ?? 0;
  const dimpleBottom = opts.dimpleBottom ?? 0;
  const seed = opts.seed ?? 1;
  const stripeCount = opts.stripeCount ?? 0;

  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;

  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const baseProfile = Math.max(0, opts.radiusAt(t));
    const isPole = row === 0 || row === rows;
    const ly = evalProduceRowY(row, rows, opts.height, dimpleTop, dimpleBottom);
    const bendX = opts.bendXAt ? opts.bendXAt(t) : 0;

    for (let col = 0; col <= cols; col++) {
      const u = col / cols;
      const phi = phiStart + u * phiSpan;
      const mod = isPole ? 1 : evalProduceRadiusMod(t, phi, opts);
      const rx = isPole ? 0 : baseProfile * opts.radiusX * mod;
      const rz = isPole ? 0 : baseProfile * opts.radiusZ * mod;
      const lx = bendX + Math.cos(phi) * rx;
      const lz = Math.sin(phi) * rz;

      const worldPos = localToWorld(opts.frame, lx, ly, lz);

      // Botanical vertex coloration (vertical shading, blush, stripes, spoilage mold blotches)
      let color = mixVectors(opts.palette.skinDark, opts.palette.skin, clamp(0.32 + t * 0.72, 0, 1));
      if (opts.blushColor && opts.palette.moldStrength < 0.5) {
        const blush = clamp(Math.sin(phi + seed) * 0.5 + 0.5, 0, 1) * Math.sin(t * Math.PI);
        color = mixVectors(color, opts.blushColor, blush * 0.42);
      }
      if (stripeCount > 0 && opts.stripeColor) {
        const sw = Math.sin(phi * stripeCount + Math.sin(t * 10 + seed) * 0.65);
        const stripeMask = clamp((sw - 0.15) * 1.4, 0, 1) * Math.sin(t * Math.PI);
        color = mixVectors(color, opts.stripeColor, stripeMask * 0.72);
      }
      if (opts.palette.moldStrength > 0.02) {
        const patch =
          Math.sin(phi * 3.0 + t * 7.0 + seed * 4.3) * 0.5 +
          Math.cos(phi * 5.0 - t * 9.0 + seed * 2.1) * 0.5;
        const moldMask = clamp((patch - 0.18) * 1.8, 0, 1) * opts.palette.moldStrength;
        color = mixVectors(color, opts.palette.mold, moldMask);
      }

      appendMeshVertex(mesh, worldPos, [0, 1, 0], u, t, color, 0);
    }
  }

  appendOutwardQuadGridIndices(mesh, startVertex, rows, cols);
  const southDir = localDirToWorld(opts.frame, 0, -1, 0);
  const northDir = localDirToWorld(opts.frame, 0, 1, 0);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, rows, cols, {
    weldPeriodicColumn: !halved,
    southPoleNormal: southDir,
    northPoleNormal: northDir,
  });
}

export type HalvedInteriorKind =
  | 'citrus'
  | 'stone'
  | 'pome'
  | 'seeded-ring'
  | 'cocoa-beans'
  | 'coconut-hollow'
  | 'rings'
  | 'star'
  | 'solid';

export interface HalvedCrossSectionOptions extends ProduceSurfaceModOptions {
  readonly frame: LocalFrame;
  readonly height: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly rows: number;
  readonly interior: HalvedInteriorKind;
  readonly radiusAt: (t: number) => number;
  readonly bendXAt?: (t: number) => number;
  readonly seedCount?: number;
  readonly seedColor?: Vector3Tuple;
  readonly pitScale?: [number, number, number];
  readonly hollowDepth?: number;
  readonly lod: 0 | 1 | 2;
}

/**
 * Emits the flat cut-face cap (`lz = 0`, facing `+forward`) plus protruding 3D anatomical
 * interior details (pit, seeds, cocoa beans, citrus segments, coconut hollow) on `petals`.
 */
export function appendHalvedCrossSection(
  fleshMesh: MeshBuffers,
  accentMesh: MeshBuffers,
  opts: HalvedCrossSectionOptions,
): void {
  const rows = Math.max(6, Math.round(opts.rows));
  const radialRings = opts.lod === 2 ? 4 : 6;
  const normalWorld = localDirToWorld(opts.frame, 0, 0, 1);
  const pithColor = mixVectors(opts.palette.flesh, srgbHexToLinear('#f6f2e4'), 0.62);
  const rindInner = mixVectors(opts.palette.skin, pithColor, 0.45);
  const seed = opts.seed ?? 1;
  const dimpleTop = opts.dimpleTop ?? 0;
  const dimpleBottom = opts.dimpleBottom ?? 0;

  // Build planar cross-section whose left (s=-1, phi=PI) and right (s=+1, phi=0) rims
  // match appendProduceLatheShell's exact dimples and radial modulation so seams are flush.
  const startVertex = fleshMesh.positions.length / 3;
  const cols = radialRings * 2;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const isPole = row === 0 || row === rows;
    const baseProfile = Math.max(0, opts.radiusAt(t));
    const rLeft = isPole ? 0 : baseProfile * opts.radiusX * evalProduceRadiusMod(t, Math.PI, opts);
    const rRight = isPole ? 0 : baseProfile * opts.radiusX * evalProduceRadiusMod(t, 0, opts);
    const ly = evalProduceRowY(row, rows, opts.height, dimpleTop, dimpleBottom);
    const bendX = opts.bendXAt ? opts.bendXAt(t) : 0;

    for (let col = 0; col <= cols; col++) {
      const u = col / cols;
      const s = u * 2 - 1; // -1 (left rind) .. 0 (center axis) .. +1 (right rind)
      const absS = Math.abs(s);
      const lx = bendX + lerp(-rLeft, rRight, u);

      // Slight concave recess for coconut hollow or cocoa/pumpkin cavity
      let lz = 0;
      if (opts.interior === 'coconut-hollow' && absS < 0.64) {
        const bowl = Math.sqrt(Math.max(0, 1 - Math.pow(absS / 0.64, 2))) * Math.sin(t * Math.PI);
        lz = -(opts.hollowDepth ?? opts.radiusZ * 0.42) * bowl;
      } else if (opts.interior === 'cocoa-beans' && absS < 0.68) {
        const bowl = Math.sqrt(Math.max(0, 1 - Math.pow(absS / 0.68, 2))) * Math.sin(t * Math.PI);
        lz = -(opts.hollowDepth ?? opts.radiusZ * 0.24) * bowl;
      } else if (opts.interior === 'citrus') {
        lz = 0.003 * Math.sin(t * Math.PI) * (1 - absS);
      }

      // Compute authentic interior cross-section color
      let color = opts.palette.flesh;
      if (absS > 0.88) {
        color = mixVectors(rindInner, opts.palette.skin, (absS - 0.88) / 0.12);
      } else if (absS > 0.78) {
        color = mixVectors(opts.palette.flesh, pithColor, (absS - 0.78) / 0.10);
      } else if (opts.interior === 'citrus') {
        const angle = Math.atan2((t - 0.5) * 2, s);
        const spoke = Math.abs(Math.sin(angle * 5));
        const membrane = spoke < 0.14 || absS < 0.12;
        color = membrane ? pithColor : mixVectors(opts.palette.flesh, scaleVector(opts.palette.flesh, 1.15), absS);
      } else if (opts.interior === 'rings') {
        const dist = Math.hypot(s, (t - 0.5) * 2);
        const ringBand = Math.sin(dist * 26) * 0.5 + 0.5;
        color = mixVectors(opts.palette.flesh, opts.palette.skin, ringBand * 0.36);
      } else if (opts.interior === 'coconut-hollow') {
        color = absS < 0.62 ? scaleVector(opts.palette.flesh, 0.72) : opts.palette.flesh;
      } else if (opts.interior === 'pome') {
        const coreDist = Math.hypot(s * 1.4, (t - 0.5) * 2.2);
        color = coreDist < 0.38 ? pithColor : opts.palette.flesh;
      } else if (opts.interior === 'cocoa-beans') {
        color = absS < 0.65 ? scaleVector(opts.palette.flesh, 0.78) : pithColor;
      } else {
        color = mixVectors(pithColor, opts.palette.flesh, clamp(0.45 + absS * 0.55, 0, 1));
      }

      if (opts.palette.moldStrength > 0.04) {
        const blotch = Math.sin(s * 7 + t * 9 + seed) * 0.5 + 0.5;
        color = mixVectors(color, opts.palette.mold, blotch * opts.palette.moldStrength * 0.62);
      }

      const worldPos = localToWorld(opts.frame, lx, ly, lz);
      appendMeshVertex(fleshMesh, worldPos, normalWorld, u, t, color, 0);
    }
  }
  appendQuadGridIndices(fleshMesh, startVertex, rows, cols);

  // Add protruding 3D anatomical interior organs on the cut plane
  const cy = opts.height * 0.48;
  const pitSegs = opts.lod === 2 ? 6 : 10;

  if (opts.interior === 'stone') {
    const [px, py, pz] = opts.pitScale ?? [opts.radiusX * 0.36, opts.height * 0.24, opts.radiusZ * 0.30];
    const pitFrame = buildLocalFrame(
      localToWorld(opts.frame, opts.bendXAt ? opts.bendXAt(0.48) : 0, cy - py, 0),
      0,
      0,
      0,
    );
    const alignedPitFrame: LocalFrame = {
      origin: pitFrame.origin,
      right: opts.frame.right,
      up: opts.frame.up,
      forward: opts.frame.forward,
    };
    appendSimpleEllipsoid(accentMesh, alignedPitFrame, px, py * 2, pz, pitSegs, pitSegs, opts.palette.pit, scaleVector(opts.palette.pit, 0.65));
  } else if (opts.interior === 'pome') {
    const pipColor = srgbHexToLinear('#2d1a0e');
    const pipR = opts.radiusX * 0.075;
    for (const side of [-1, 1]) {
      const pipOrigin = localToWorld(opts.frame, side * opts.radiusX * 0.16, cy - pipR * 1.4, pipR * 0.45);
      const pipFrame: LocalFrame = { origin: pipOrigin, right: opts.frame.right, up: opts.frame.up, forward: opts.frame.forward };
      appendSimpleEllipsoid(accentMesh, pipFrame, pipR * 0.85, pipR * 2.4, pipR * 0.65, 6, 5, pipColor, scaleVector(pipColor, 0.7));
    }
  } else if (opts.interior === 'seeded-ring') {
    const count = Math.min(opts.lod === 2 ? 8 : 16, opts.seedCount ?? 12);
    const sColor = opts.seedColor ?? srgbHexToLinear('#1e1612');
    const sRadius = opts.radiusX * 0.062;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + seed * 0.7;
      const ringFrac = 0.26 + ((i * 37) % 10) * 0.025;
      const lx = Math.cos(angle) * opts.radiusX * ringFrac;
      const ly = cy + Math.sin(angle) * opts.height * 0.24;
      const origin = localToWorld(opts.frame, lx, ly - sRadius, sRadius * 0.45);
      const sf: LocalFrame = { origin, right: opts.frame.right, up: opts.frame.up, forward: opts.frame.forward };
      appendSimpleEllipsoid(accentMesh, sf, sRadius * 0.85, sRadius * 1.9, sRadius * 0.65, 5, 4, sColor, scaleVector(sColor, 0.68));
    }
  } else if (opts.interior === 'cocoa-beans') {
    const beanCount = opts.lod === 2 ? 6 : 10;
    const beanColor = opts.seedColor ?? mixVectors(opts.palette.flesh, srgbHexToLinear('#f6f0dc'), 0.55);
    const beanW = opts.radiusX * 0.24;
    const beanH = opts.height * 0.12;
    for (let i = 0; i < beanCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rowT = 0.20 + (Math.floor(i / 2) / Math.max(1, Math.ceil(beanCount / 2) - 1)) * 0.58;
      const lx = side * opts.radiusX * 0.22;
      const ly = rowT * opts.height - beanH * 0.5;
      const origin = localToWorld(opts.frame, lx, ly, beanW * 0.15);
      const bf: LocalFrame = { origin, right: opts.frame.right, up: opts.frame.up, forward: opts.frame.forward };
      appendSimpleEllipsoid(accentMesh, bf, beanW, beanH, beanW * 0.58, 6, 5, beanColor, scaleVector(beanColor, 0.78));
    }
  }
}

/**
 * Emits a closed smooth ellipsoid anchored at `ly = 0..height` inside `frame`.
 */
export function appendSimpleEllipsoid(
  mesh: MeshBuffers,
  frame: LocalFrame,
  radiusX: number,
  height: number,
  radiusZ: number,
  rows: number,
  cols: number,
  colorTop: Vector3Tuple,
  colorBottom: Vector3Tuple,
): void {
  const r = Math.max(4, Math.round(rows));
  const c = Math.max(6, Math.round(cols));
  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;

  for (let row = 0; row <= r; row++) {
    const t = row / r;
    const theta = t * Math.PI;
    const ring = row === 0 || row === r ? 0 : Math.sin(theta);
    const ly = (0.5 - 0.5 * Math.cos(theta)) * height;
    const color = mixVectors(colorBottom, colorTop, t);
    for (let col = 0; col <= c; col++) {
      const u = col / c;
      const phi = u * TAU;
      const lx = Math.cos(phi) * radiusX * ring;
      const lz = Math.sin(phi) * radiusZ * ring;
      const pos = localToWorld(frame, lx, ly, lz);
      appendMeshVertex(mesh, pos, [0, 1, 0], u, t, color, 0);
    }
  }

  appendOutwardQuadGridIndices(mesh, startVertex, r, c);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, r, c, {
    weldPeriodicColumn: true,
    southPoleNormal: localDirToWorld(frame, 0, -1, 0),
    northPoleNormal: localDirToWorld(frame, 0, 1, 0),
  });
}

/**
 * Emits an organic curved woody stem at the fruit crown plus an optional small leaf or star calyx.
 */
export function appendProduceStemAndCalyx(
  stemMesh: MeshBuffers,
  foliageMesh: MeshBuffers,
  frame: LocalFrame,
  topY: number,
  fruitRadius: number,
  accentFactor: number,
  palette: RipenessPalette,
  options: {
    readonly stemLength?: number;
    readonly stemRadius?: number;
    readonly addLeaf?: boolean;
    readonly calyxLobes?: number;
    readonly crownLeaves?: number;
    readonly lod: 0 | 1 | 2;
    readonly seed?: number;
  },
): void {
  if (accentFactor <= 0.04) return;
  const stemLen = (options.stemLength ?? fruitRadius * 0.65) * (0.65 + accentFactor * 0.45);
  const stemRad = options.stemRadius ?? fruitRadius * 0.075;
  const wilt = palette.stemWilt;
  const seed = options.seed ?? 1;
  const woodColor = mixVectors(srgbHexToLinear('#5c4128'), palette.accent, 0.25);

  if (stemLen > 0.004) {
    const p0 = localToWorld(frame, 0, topY - stemRad * 0.8, 0);
    const p1 = localToWorld(frame, stemLen * 0.10, topY + stemLen * 0.45, 0);
    const p2 = localToWorld(frame, stemLen * (0.28 + wilt * 0.35), topY + stemLen * (0.86 - wilt * 0.28), stemLen * 0.06);
    const p3 = localToWorld(frame, stemLen * (0.42 + wilt * 0.48), topY + stemLen * (1.0 - wilt * 0.48), stemLen * 0.12);
    appendCappedBezierTube(stemMesh, {
      curve: { p0, p1, p2, p3 },
      segments: options.lod === 2 ? 4 : 6,
      sides: options.lod === 2 ? 5 : 7,
      radiusStart: stemRad,
      radiusEnd: stemRad * 0.72,
      colorStart: scaleVector(woodColor, 0.78),
      colorEnd: woodColor,
      windStart: 0,
      windEnd: 0,
    });
  }

  if (options.addLeaf && accentFactor > 0.25) {
    const leafOrigin = localToWorld(frame, stemLen * 0.16, topY + stemLen * 0.48, 0);
    const leafDir = localDirToWorld(frame, -0.82, 0.42 - wilt * 0.55, 0.38);
    appendRoundedFruitLeaf(foliageMesh, {
      origin: leafOrigin,
      direction: leafDir,
      length: fruitRadius * (0.92 + accentFactor * 0.25),
      width: fruitRadius * 0.48,
      rows: options.lod === 2 ? 4 : 6,
      cols: 2,
      apexRoundness: 0.48,
      arch: 0.18,
      droop: 0.24 + wilt * 0.36,
      vFold: 0.14,
      colorBase: scaleVector(palette.accent, 0.78),
      colorTip: palette.accent,
      windBase: 0,
      windTip: 0.12,
      seed,
    });
  }

  const lobes = options.calyxLobes ?? 0;
  if (lobes > 0) {
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * TAU + seed * 0.4;
      const origin = localToWorld(frame, Math.cos(a) * fruitRadius * 0.06, topY + 0.002, Math.sin(a) * fruitRadius * 0.06);
      const dir = localDirToWorld(frame, Math.cos(a) * 0.94, 0.22 - wilt * 0.25, Math.sin(a) * 0.94);
      appendRoundedFruitLeaf(foliageMesh, {
        origin,
        direction: dir,
        length: fruitRadius * (0.48 + accentFactor * 0.16),
        width: fruitRadius * 0.24,
        rows: 4,
        cols: 2,
        apexRoundness: 0.28,
        arch: 0.08,
        droop: 0.36,
        vFold: 0.10,
        colorBase: scaleVector(palette.accent, 0.75),
        colorTip: palette.accent,
        windBase: 0,
        windTip: 0.05,
        seed: seed + i,
      });
    }
  }

  const crownLeaves = options.crownLeaves ?? 0;
  if (crownLeaves > 0) {
    const actualCount = options.lod === 2 ? Math.max(8, Math.round(crownLeaves * 0.6)) : crownLeaves;
    for (let i = 0; i < actualCount; i++) {
      const frac = i / Math.max(1, actualCount - 1);
      const angle = i * GOLDEN_ANGLE + seed;
      const pitch = lerp(0.28, 0.92, frac);
      const spread = Math.cos(pitch);
      const origin = localToWorld(
        frame,
        Math.cos(angle) * fruitRadius * 0.16 * (1 - frac * 0.6),
        topY - fruitRadius * 0.05 + frac * fruitRadius * 0.08,
        Math.sin(angle) * fruitRadius * 0.16 * (1 - frac * 0.6),
      );
      const dir = localDirToWorld(frame, Math.cos(angle) * spread, Math.sin(pitch), Math.sin(angle) * spread);
      appendRoundedFruitLeaf(foliageMesh, {
        origin,
        direction: dir,
        length: fruitRadius * lerp(1.15, 0.68, frac) * (0.75 + accentFactor * 0.3),
        width: fruitRadius * lerp(0.22, 0.14, frac),
        rows: options.lod === 2 ? 4 : 6,
        cols: 2,
        apexRoundness: 0.08,
        arch: 0.12,
        droop: lerp(0.24, 0.06, frac) + wilt * 0.28,
        vFold: 0.20,
        colorBase: scaleVector(palette.accent, 0.72),
        colorTip: mixVectors(palette.accent, srgbHexToLinear('#6ea63a'), 0.25),
        windBase: 0,
        windTip: 0.10,
        seed: seed + i * 3,
      });
    }
  }
}

/**
 * Emits 3D pyramidal spikes, curved scales, or hairy filaments distributed across a fruit shell
 * (used by Durian, Soursop/Graviola, Dragonfruit flame scales, and Rambutan).
 */
export function appendProduceSurfaceSpikes(
  mesh: MeshBuffers,
  frame: LocalFrame,
  height: number,
  radiusX: number,
  radiusZ: number,
  radiusAt: (t: number) => number,
  options: {
    readonly count: number;
    readonly spikeLength: number;
    readonly spikeBaseRadius: number;
    readonly colorBase: Vector3Tuple;
    readonly colorTip: Vector3Tuple;
    readonly halved?: boolean;
    readonly upwardTilt?: number;
    readonly lod: 0 | 1 | 2;
    readonly seed?: number;
  },
): void {
  const count = options.lod === 2 ? Math.max(10, Math.round(options.count * 0.5)) : options.count;
  const sides = options.lod === 2 ? 4 : 5;
  const seed = options.seed ?? 1;
  const upward = options.upwardTilt ?? 0.25;

  for (let i = 0; i < count; i++) {
    const frac = (i + 0.5) / count;
    const t = 0.14 + frac * 0.74;
    const rawPhi = (i * GOLDEN_ANGLE + seed * 2.3) % TAU;
    if (options.halved && rawPhi < Math.PI) continue;
    const rProf = radiusAt(t);
    const lx = Math.cos(rawPhi) * radiusX * rProf * 0.94;
    const lz = Math.sin(rawPhi) * radiusZ * rProf * 0.94;
    const ly = t * height;

    const baseCenter = localToWorld(frame, lx, ly, lz);
    const outDir = localDirToWorld(frame, Math.cos(rawPhi), upward, Math.sin(rawPhi));
    const tipPos = addVectors(baseCenter, scaleVector(outDir, options.spikeLength));

    const worldUp: Vector3Tuple = Math.abs(outDir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const sideA = normalizeVector(crossProduct(worldUp, outDir));
    const sideB = normalizeVector(crossProduct(outDir, sideA));

    const baseStart = mesh.positions.length / 3;
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * TAU;
      const offset = addVectors(
        scaleVector(sideA, Math.cos(a) * options.spikeBaseRadius),
        scaleVector(sideB, Math.sin(a) * options.spikeBaseRadius),
      );
      const bp = addVectors(baseCenter, offset);
      const nrm = normalizeVector(addVectors(offset, scaleVector(outDir, options.spikeBaseRadius * 0.5)));
      appendMeshVertex(mesh, bp, nrm, s / sides, 0, options.colorBase, 0);
    }
    const tipIdx = appendMeshVertex(mesh, tipPos, outDir, 0.5, 1, options.colorTip, 0);

    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      mesh.indices.push(baseStart + s, baseStart + next, tipIdx);
    }
  }
}

/**
 * Grounds all non-empty prop mesh buffers so the exact minimum Y sits flush at `y = 0`
 * and horizontal bounds stay centered around `(0, 0)`.
 */
export function groundProduceBuffersToZeroY(buffers: readonly PlantMeshBuffers<PropMeshSlot>[]): void {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const buf of buffers) {
    for (let i = 0; i < buf.positions.length; i += 3) {
      const x = buf.positions[i]!;
      const y = buf.positions[i + 1]!;
      const z = buf.positions[i + 2]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  if (!Number.isFinite(minY)) return;
  const shiftX = -0.5 * (minX + maxX);
  const shiftY = -minY;
  const shiftZ = -0.5 * (minZ + maxZ);

  for (const buf of buffers) {
    for (let i = 0; i < buf.positions.length; i += 3) {
      buf.positions[i] = buf.positions[i]! + shiftX;
      buf.positions[i + 1] = buf.positions[i + 1]! + shiftY;
      buf.positions[i + 2] = buf.positions[i + 2]! + shiftZ;
    }
  }
}
