import { createOrthonormalBasis } from '../../core/geometry/curve';
import { appendQuadGridIndices } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import { TAU } from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import { flowerDefaultsV5 } from '../../model/assets/tree';
import type { OrnamentalPreset, TreeRecipe } from '../../model/assets/tree';

export type FlowerGeometryBuffers = PlantMeshBuffers<'flowers' | 'corollas' | 'pedicels'>;

export interface OrnamentalFlowerSpec {
  readonly id: string;
  readonly base: Vector3Tuple;
  readonly direction: Vector3Tuple;
  readonly diameter: number;
  readonly opening: number;
  readonly tubeRatio: number;
  readonly rotation: number;
  readonly tint: number;
  readonly bud: boolean;
}

export type CorollaPalette = readonly [ReadonlyVector3Tuple, ReadonlyVector3Tuple, ReadonlyVector3Tuple];

interface Basis3 {
  readonly right: Vector3Tuple;
  readonly up: Vector3Tuple;
  readonly forward: Vector3Tuple;
}

interface PetalShapeParams {
  readonly azimuth: number;
  readonly length: number;
  readonly maxWidth: number;
  readonly baseWidth: number;
  readonly startZ: number;
  readonly radialOffset: number;
  readonly spreadAngle: number;
  readonly archCurl: number;
  readonly cupDepth: number;
  readonly tipNotch: number;
  readonly clawLength: number;
  readonly widthPeakV: number;
  readonly tipTaper: number;
  readonly tipRoundness?: number;
  readonly cols: number;
  readonly rows: number;
  readonly baseColor: ReadonlyVector3Tuple;
  readonly midColor: ReadonlyVector3Tuple;
  readonly tipColor: ReadonlyVector3Tuple;
  readonly speckleColor?: ReadonlyVector3Tuple;
  readonly speckleStrength?: number;
  readonly tint: number;
  readonly twistAngle?: number;
}

function pushLocalVertex(
  mesh: FlowerGeometryBuffers,
  base: ReadonlyVector3Tuple,
  frame: Basis3,
  lx: number,
  ly: number,
  lz: number,
  nlx: number,
  nly: number,
  nlz: number,
  u: number,
  v: number,
  r: number,
  g: number,
  b: number,
  weight: number,
): number {
  const [bx, by, bz] = base;
  const [rx, ry, rz] = frame.right;
  const [ux, uy, uz] = frame.up;
  const [fx, fy, fz] = frame.forward;

  let wx = rx * nlx + ux * nly + fx * nlz;
  let wy = ry * nlx + uy * nly + fy * nlz;
  let wz = rz * nlx + uz * nly + fz * nlz;
  const len = Math.hypot(wx, wy, wz);
  if (len > 1e-8) {
    const inv = 1 / len;
    wx *= inv;
    wy *= inv;
    wz *= inv;
  } else {
    wx = fx;
    wy = fy;
    wz = fz;
  }

  const index = mesh.positions.length / 3;
  mesh.positions.push(bx + rx * lx + ux * ly + fx * lz, by + ry * lx + uy * ly + fy * lz, bz + rz * lx + uz * ly + fz * lz);
  mesh.normals.push(wx, wy, wz);
  mesh.uvs.push(u, v);
  mesh.colors.push(r, g, b);
  mesh.weights.push(weight);
  return index;
}

/**
 * Generates a single 3D sculpted petal oriented at `azimuth` around the flower's forward axis.
 * Supports clawed bases (Flamboyant), apical V-notches (Sakura), backward reflexing (Paineira),
 * deep spoon-cupping (Magnólia), and rounded obovate star blades (Quaresmeira / Manacá).
 */
function appendSculptedPetal(
  mesh: FlowerGeometryBuffers,
  base: ReadonlyVector3Tuple,
  frame: Basis3,
  p: PetalShapeParams,
): void {
  const cosAz = Math.cos(p.azimuth);
  const sinAz = Math.sin(p.azimuth);
  // Petal local radial axis R = (cosAz, sinAz, 0), tangential axis T = (-sinAz, cosAz, 0), forward axis F = (0, 0, 1).
  const tx = -sinAz;
  const ty = cosAz;
  const twist = p.twistAngle ?? 0;
  const tipRoundness = p.tipRoundness ?? 0;

  const [c0r, c0g, c0b] = p.baseColor;
  const [c1r, c1g, c1b] = p.midColor;
  const [c2r, c2g, c2b] = p.tipColor;
  const hasSpeckle = p.speckleColor !== undefined && (p.speckleStrength ?? 0) > 0;
  const [spr, spg, spb] = p.speckleColor ?? p.baseColor;
  const spStrength = p.speckleStrength ?? 0;

  const start = mesh.positions.length / 3;
  const cols = p.cols;
  const rows = p.rows;

  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    // Longitudinal curve along petal midline: starts at spreadAngle from forward axis and bends by archCurl.
    const angle = p.spreadAngle + p.archCurl * v * v;
    const dist = p.length * v;
    // Integrate approximate curved centerline smoothly from base to tip.
    const effectiveAngle = p.spreadAngle + p.archCurl * (v * v) / 3;
    const rMid = p.radialOffset + dist * Math.sin(effectiveAngle);
    const zMid = p.startZ + dist * Math.cos(effectiveAngle);

    // Tangent along v (lengthwise) in the (R, F) plane
    const drDv = p.length * Math.sin(angle);
    const dzDv = p.length * Math.cos(angle);
    // Outward-facing normal perpendicular to petal midline in (R, F) plane
    const nMidR = Math.cos(angle);
    const nMidZ = -Math.sin(angle);

    // Width envelope with optional narrow basal claw (Flamboyant) and customizable peak position (obovate/strap/spoon).
    let widthFactor: number;
    if (v <= p.clawLength && p.clawLength > 0.01) {
      const cv = v / p.clawLength;
      widthFactor = p.baseWidth + (0.24 - p.baseWidth) * cv * cv;
    } else {
      const bv = p.clawLength > 0.01 ? (v - p.clawLength) / Math.max(0.01, 1 - p.clawLength) : v;
      const peak = p.widthPeakV;
      if (bv < peak) {
        const t = bv / Math.max(0.01, peak);
        const startW = p.clawLength > 0.01 ? 0.24 : p.baseWidth;
        widthFactor = startW + (1 - startW) * Math.sin(t * Math.PI * 0.5);
      } else if (tipRoundness > 0) {
        // Keep apical width broad while longitudinal corner pullback shapes a true rounded obovate fan arc.
        const t = (bv - peak) / Math.max(0.01, 1 - peak);
        const minTipW = 0.54 + Math.min(0.18, tipRoundness * 0.65);
        widthFactor = minTipW + (1 - minTipW) * Math.pow(Math.max(0, Math.cos(t * Math.PI * 0.5)), p.tipTaper);
      } else {
        const t = (bv - peak) / Math.max(0.01, 1 - peak);
        widthFactor = Math.pow(Math.max(0, Math.cos(t * Math.PI * 0.5)), p.tipTaper);
      }
    }
    const halfWidth = 0.5 * p.maxWidth * Math.max(0.02, widthFactor);

    const mixFactor = v < 0.45 ? v / 0.45 : (v - 0.45) / 0.55;
    const baseR = v < 0.45 ? c0r + (c1r - c0r) * mixFactor : c1r + (c2r - c1r) * mixFactor;
    const baseG = v < 0.45 ? c0g + (c1g - c0g) * mixFactor : c1g + (c2g - c1g) * mixFactor;
    const baseB = v < 0.45 ? c0b + (c1b - c0b) * mixFactor : c1b + (c2b - c1b) * mixFactor;
    const weight = v * v * 0.42;

    for (let col = 0; col <= cols; col++) {
      const u = col / cols;
      const s = u * 2 - 1; // -1..+1 across petal width
      const absS = Math.abs(s);

      // Rounded obovate tip curves outer corners (s = +-1) gently back along length so low-row petals never look triangular.
      const roundPull = tipRoundness > 0 ? tipRoundness * Math.pow(v, 2.2) * (s * s) * p.length : 0;
      // Sakura-style emarginate V-notch pulls the very center of the tip inward slightly.
      const notchPull = p.tipNotch > 0 ? p.tipNotch * Math.pow(v, 3) * (1 - absS) * p.length : 0;
      const totalPull = roundPull + notchPull;
      const lateral = s * halfWidth;
      // Cup concavity curves the edges slightly forward/inward along nMid.
      const cup = p.cupDepth * p.maxWidth * (s * s - 0.35) * Math.sin(Math.PI * v);
      const twistShift = twist * lateral * v;

      const rPos = rMid - totalPull * Math.sin(angle) + nMidR * (cup + twistShift);
      const zPos = zMid - totalPull * Math.cos(angle) + nMidZ * (cup + twistShift);

      const lx = cosAz * rPos + tx * lateral;
      const ly = sinAz * rPos + ty * lateral;
      const lz = zPos;

      // Analytic curved normal tilting gently with cup slope across s.
      const dCupDs = 2 * p.cupDepth * p.maxWidth * s * Math.sin(Math.PI * v);
      const slopeLat = halfWidth > 1e-5 ? dCupDs / halfWidth : 0;
      const nR = nMidR * Math.max(0.25, 1) - (drDv / Math.max(1e-5, p.length)) * 0.05;
      const nZ = nMidZ - (dzDv / Math.max(1e-5, p.length)) * 0.05;
      const nlx = cosAz * nR - tx * slopeLat;
      const nly = sinAz * nR - ty * slopeLat;
      const nlz = nZ;

      // Subtle midrib vein shading + optional throat/banner nectar freckles (Flamboyant & Paineira).
      let rCol = baseR;
      let gCol = baseG;
      let bCol = baseB;
      if (hasSpeckle && v > 0.14 && v < 0.72 && absS < 0.72) {
        const wave = Math.sin(v * 26 + s * 9) * Math.cos(v * 18 - s * 13);
        if (wave > 0.32) {
          const blend = Math.min(1, (wave - 0.32) * 1.45 * spStrength);
          rCol = rCol + (spr - rCol) * blend;
          gCol = gCol + (spg - gCol) * blend;
          bCol = bCol + (spb - bCol) * blend;
        }
      }
      const veinShade = p.tint * (0.94 + 0.06 * (1 - absS * 0.7));
      pushLocalVertex(mesh, base, frame, lx, ly, lz, nlx, nly, nlz, u, v, rCol * veinShade, gCol * veinShade, bCol * veinShade, weight);
    }
  }
  appendQuadGridIndices(mesh, start, rows, cols);
}

/**
 * Generates a slender curved 3D stamen filament with a tiny anther cap (2-quad ribbon prism).
 * Lightweight (~6 tris) so it can accent close-up views of Flamboyant, Sakura, Quaresmeira, Manacá, and Paineira.
 */
function appendStamen(
  mesh: FlowerGeometryBuffers,
  base: ReadonlyVector3Tuple,
  frame: Basis3,
  azimuth: number,
  length: number,
  spreadOut: number,
  curveUp: number,
  width: number,
  filamentColor: ReadonlyVector3Tuple,
  antherColor: ReadonlyVector3Tuple,
  startZ = 0,
): void {
  const cosAz = Math.cos(azimuth);
  const sinAz = Math.sin(azimuth);
  const tx = -sinAz;
  const ty = cosAz;
  const [fr, fg, fb] = filamentColor;
  const [ar, ag, ab] = antherColor;

  const start = mesh.positions.length / 3;
  const steps = 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = spreadOut * t + curveUp * t * t * 0.22;
    const z = startZ + length * t - curveUp * t * (1 - t) * 0.12;
    const w = i === steps ? width * 1.85 : width * (1 - 0.25 * t);
    const cr = i === steps ? ar : fr;
    const cg = i === steps ? ag : fg;
    const cb = i === steps ? ab : fb;
    const wt = t * t * 0.38;

    pushLocalVertex(mesh, base, frame, cosAz * r - tx * w, sinAz * r - ty * w, z, cosAz, sinAz, 0.4, 0, t, cr, cg, cb, wt);
    pushLocalVertex(mesh, base, frame, cosAz * r + tx * w, sinAz * r + ty * w, z, cosAz, sinAz, 0.4, 1, t, cr, cg, cb, wt);
  }
  appendQuadGridIndices(mesh, start, steps, 1);
}

/**
 * Generates a small closed cup/cone center (hypanthium or carpel cone) at the center of open blossoms.
 */
function appendCenterCone(
  mesh: FlowerGeometryBuffers,
  base: ReadonlyVector3Tuple,
  frame: Basis3,
  radius: number,
  height: number,
  sides: number,
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  startZ = 0,
): void {
  const [r0, g0, b0] = baseColor;
  const [r1, g1, b1] = tipColor;
  const tipIdx = pushLocalVertex(mesh, base, frame, 0, 0, startZ + height, 0, 0, 1, 0.5, 1, r1, g1, b1, 0.12);
  const ringStart = mesh.positions.length / 3;
  for (let s = 0; s < sides; s++) {
    const a = (TAU * s) / sides;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    pushLocalVertex(mesh, base, frame, radius * c, radius * sn, startZ, c * 0.8, sn * 0.8, 0.6, s / sides, 0, r0, g0, b0, 0.04);
  }
  for (let s = 0; s < sides; s++) {
    mesh.indices.push(ringStart + s, ringStart + ((s + 1) % sides), tipIdx);
  }
}

/**
 * Generates a plump pointed closed bud (used by polypetalous species and Magnólia when `flower.bud` is true).
 */
function appendClosedBud(
  mesh: FlowerGeometryBuffers,
  base: ReadonlyVector3Tuple,
  frame: Basis3,
  radius: number,
  length: number,
  sides: number,
  palette: CorollaPalette,
  tint: number,
): void {
  const [p0r, p0g, p0b] = palette[0];
  const [p1r, p1g, p1b] = palette[1];
  const [p2r, p2g, p2b] = palette[2];
  const rows = 3;
  const start = mesh.positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const rad = radius * Math.max(0.04, Math.sin(Math.PI * Math.pow(t, 0.78)));
    const z = length * t;
    const cr = (t < 0.5 ? p0r + (p1r - p0r) * t * 2 : p1r + (p2r - p1r) * (t - 0.5) * 2) * tint;
    const cg = (t < 0.5 ? p0g + (p1g - p0g) * t * 2 : p1g + (p2g - p1g) * (t - 0.5) * 2) * tint;
    const cb = (t < 0.5 ? p0b + (p1b - p0b) * t * 2 : p1b + (p2b - p1b) * (t - 0.5) * 2) * tint;
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * s) / sides;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      pushLocalVertex(mesh, base, frame, rad * c, rad * sn, z, c, sn, t > 0.5 ? 0.5 : -0.3, s / sides, t, cr, cg, cb, t * 0.25);
    }
  }
  appendQuadGridIndices(mesh, start, rows, sides);
}

/**
 * 1. IPÊ (Handroanthus / Tabebuia): Flared 5-lobed ruffled tubular trumpet with golden nectar throat.
 */
function appendIpeTrumpet(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, opening, tubeRatio, tint, bud } = flower;
  const isV6OrNewer = recipe.generatorVersion >= 6;
  const fullCorollaMode = !bakeDetail && (recipe.parameters.flowerModel ?? flowerDefaultsV5.flowerModel) === 'corolla';
  const segments = isV6OrNewer && bakeDetail
    ? 40
    : fullCorollaMode
      ? (recipe.lod === 0 ? 10 : recipe.lod === 1 ? 8 : 5)
      : (recipe.lod === 0 ? 20 : 10);
  const rings = isV6OrNewer && bakeDetail
    ? 8
    : fullCorollaMode
      ? (recipe.lod === 0 ? 3 : 2)
      : (recipe.lod === 0 ? (isV6OrNewer ? 5 : 4) : 3);
  const baseRadius = diameter * 0.5;
  const length = diameter * 0.90 * tubeRatio * (bud ? 0.72 : 1);
  const ruffle = recipe.parameters.petalRuffle ?? flowerDefaultsV5.petalRuffle;

  const [bx, by, bz] = flower.base;
  const [rx, ry, rz] = frame.right;
  const [ux, uy, uz] = frame.up;
  const [fx, fy, fz] = frame.forward;
  const [p0r, p0g, p0b] = palette[0];
  const [p1r, p1g, p1b] = palette[1];
  const [p2r, p2g, p2b] = palette[2];

  const segCount = segments + 1;
  const cosA = new Float64Array(segCount);
  const sinA = new Float64Array(segCount);
  const cos5A = new Float64Array(segCount);
  const lobeWave = new Float64Array(segCount);
  const dLobeWave = new Float64Array(segCount);
  const zWave = new Float64Array(segCount);
  const dZWave = new Float64Array(segCount);
  const ang10 = new Float64Array(segCount);
  const ang7 = new Float64Array(segCount);
  for (let s = 0; s <= segments; s++) {
    const angle = (TAU * s) / segments;
    cosA[s] = Math.cos(angle);
    sinA[s] = Math.sin(angle);
    const c5 = Math.cos(5 * angle);
    const s5 = Math.sin(5 * angle);
    cos5A[s] = c5;
    lobeWave[s] = 0.14 * c5 + ruffle * 0.25 * Math.sin(11 * angle);
    dLobeWave[s] = -0.70 * s5 + ruffle * 2.75 * Math.cos(11 * angle);
    zWave[s] = 0.13 * c5 + ruffle * 0.4 * Math.sin(9 * angle);
    dZWave[s] = -0.65 * s5 + ruffle * 3.6 * Math.cos(9 * angle);
    ang10[s] = 10 * angle;
    ang7[s] = 7 * angle;
  }

  const start = mesh.positions.length / 3;
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const rim = Math.pow(t, 3.5);
    const dRimDt = t > 0 ? 3.5 * Math.pow(t, 2.5) : 0;
    const profile = bud
      ? 0.20 + 0.20 * Math.sin(Math.PI * t) - 0.18 * Math.pow(t, 7)
      : 0.14 + 0.15 * t + opening * 0.75 * Math.pow(t, 2.9);
    const dProfileDt = bud
      ? 0.20 * Math.PI * Math.cos(Math.PI * t) - 1.26 * Math.pow(t, 6)
      : 0.15 + (t > 0 ? opening * 0.75 * 2.9 * Math.pow(t, 1.9) : 0);

    const mixFactor = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    const baseR = t < 0.5 ? p0r + (p1r - p0r) * mixFactor : p1r + (p2r - p1r) * mixFactor;
    const baseG = t < 0.5 ? p0g + (p1g - p0g) * mixFactor : p1g + (p2g - p1g) * mixFactor;
    const baseB = t < 0.5 ? p0b + (p1b - p0b) * mixFactor : p1b + (p2b - p1b) * mixFactor;
    const weight = t * t * 0.42;
    const veinAtten = 1 - t * 0.45;
    const t035 = 0.35 * t;
    const t11 = 11 * t;

    for (let segment = 0; segment <= segments; segment++) {
      const cA = cosA[segment]!;
      const sA = sinA[segment]!;
      const lw = lobeWave[segment]!;
      const dlw = dLobeWave[segment]!;
      const zw = zWave[segment]!;
      const dzw = dZWave[segment]!;

      const lobe = bud ? 1 : 1 + rim * lw;
      const radius = baseRadius * profile * lobe;
      const z = length * t + (bud ? 0 : baseRadius * rim * zw);

      const drDa = bud ? 0 : baseRadius * profile * rim * dlw;
      const drDt = baseRadius * (dProfileDt * lobe + (bud ? 0 : profile * dRimDt * lw));
      const dxDa = drDa * cA - radius * sA;
      const dyDa = drDa * sA + radius * cA;
      const dzDa = bud ? 0 : baseRadius * rim * dzw;
      const dxDt = drDt * cA;
      const dyDt = drDt * sA;
      const dzDt = length + (bud ? 0 : baseRadius * dRimDt * zw);

      const taX = rx * dxDa + ux * dyDa + fx * dzDa;
      const taY = ry * dxDa + uy * dyDa + fy * dzDa;
      const taZ = rz * dxDa + uz * dyDa + fz * dzDa;
      const ttX = rx * dxDt + ux * dyDt + fx * dzDt;
      const ttY = ry * dxDt + uy * dyDt + fy * dzDt;
      const ttZ = rz * dxDt + uz * dyDt + fz * dzDt;

      let nx = taY * ttZ - taZ * ttY;
      let ny = taZ * ttX - taX * ttZ;
      let nz = taX * ttY - taY * ttX;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-8) {
        const inv = 1 / nLen;
        nx *= inv;
        ny *= inv;
        nz *= inv;
      } else {
        nx = fx;
        ny = fy;
        nz = fz;
      }

      const lx = radius * cA;
      const ly = radius * sA;
      const pigment = isV6OrNewer
        ? 1 - 0.055 * Math.pow(Math.abs(Math.sin(ang10[segment]! + t035)), 5) * veinAtten + 0.025 * Math.sin(ang7[segment]! + t11)
        : 1;
      const shade = tint * (0.94 + 0.06 * cos5A[segment]!) * pigment;

      mesh.positions.push(bx + rx * lx + ux * ly + fx * z, by + ry * lx + uy * ly + fy * z, bz + rz * lx + uz * ly + fz * z);
      mesh.normals.push(nx, ny, nz);
      mesh.uvs.push(segment / segments, t);
      mesh.colors.push(baseR * shade, baseG * shade, baseB * shade);
      mesh.weights.push(weight);
    }
  }
  appendQuadGridIndices(mesh, start, rings, segments);

  if (isV6OrNewer) {
    const throatScale = tint * 0.62;
    const tr = p0r * throatScale;
    const tg = p0g * throatScale;
    const tb = p0b * throatScale;
    const center = mesh.positions.length / 3;
    mesh.positions.push(bx, by, bz);
    mesh.normals.push(fx, fy, fz);
    mesh.uvs.push(0.5, 0.5);
    mesh.colors.push(tr, tg, tb);
    mesh.weights.push(0);

    const ring0Radius = baseRadius * (bud ? 0.20 : 0.14);
    for (let segment = 0; segment < segments; segment++) {
      const cA = cosA[segment]!;
      const sA = sinA[segment]!;
      const lx = ring0Radius * cA;
      const ly = ring0Radius * sA;
      mesh.positions.push(bx + rx * lx + ux * ly, by + ry * lx + uy * ly, bz + rz * lx + uz * ly);
      mesh.normals.push(fx, fy, fz);
      mesh.uvs.push(0.5 + 0.48 * cA, 0.5 + 0.48 * sA);
      mesh.colors.push(tr, tg, tb);
      mesh.weights.push(0);
    }
    for (let segment = 0; segment < segments; segment++) {
      mesh.indices.push(center, center + 1 + segment, center + 1 + ((segment + 1) % segments));
    }
  }

  if (bud) {
    const tipIdx = pushLocalVertex(mesh, flower.base, frame, 0, 0, length * 1.015, 0, 0, 1, 0.5, 1, p1r * tint, p1g * tint, p1b * tint, 0.42);
    for (let segment = 0; segment < segments; segment++) {
      const i = start + rings * (segments + 1) + segment;
      mesh.indices.push(i, i + 1, tipIdx);
    }
  }
}

/**
 * 2. JACARANDÁ-MIMOSO (Jacaranda mimosifolia):
 * Long, slender, arched/drooping tubular bell with distinctly bilabiate (two-lipped) 5-lobed mouth
 * (2 shorter upper reflexed lobes + 3 longer protruding lower lip lobes) and pale whitish throat.
 */
function appendJacarandaBell(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, opening, tubeRatio, tint, bud } = flower;
  if (bud) {
    appendClosedBud(mesh, flower.base, frame, diameter * 0.22, diameter * 1.05, bakeDetail ? 12 : 6, palette, tint);
    return;
  }

  const segments = bakeDetail ? 30 : recipe.lod === 0 ? 10 : recipe.lod === 1 ? 8 : 5;
  const rings = bakeDetail ? 8 : recipe.lod === 0 ? 4 : 2;
  const baseRadius = diameter * 0.34;
  const length = diameter * 1.38 * Math.max(0.85, tubeRatio);
  const archDrop = length * 0.26;
  const [p0r, p0g, p0b] = palette[0];
  const [p1r, p1g, p1b] = palette[1];
  const [p2r, p2g, p2b] = palette[2];
  // Pale pearl-lavender inner lip/throat contrast characteristic of Jacaranda mimosifolia.
  const lipR = Math.min(1, p2r * 0.72 + 0.28);
  const lipG = Math.min(1, p2g * 0.72 + 0.26);
  const lipB = Math.min(1, p2b * 0.78 + 0.22);

  const start = mesh.positions.length / 3;
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const rim = Math.pow(t, 4.0);
    // Slender tube through first 60%, gently inflated mid-belly, abrupt flared bilabiate rim at mouth.
    const belly = 0.22 + 0.26 * Math.sin(Math.PI * t * 0.88) + opening * 0.62 * rim;
    const bendY = -archDrop * t * t; // gentle graceful arch along local -up axis
    const baseZ = length * t;
    const weight = t * t * 0.42;

    for (let s = 0; s <= segments; s++) {
      const a = (TAU * s) / segments;
      const cA = Math.cos(a);
      const sA = Math.sin(a);
      // Bilabiate asymmetry: lower lip (sA < 0) extends farther forward and flares wider than upper 2-lobed lip.
      const lowerBias = Math.max(0, -sA);
      const lobe = 1 + rim * (0.20 * Math.cos(5 * a) + 0.24 * lowerBias);
      const rad = baseRadius * belly * lobe;
      const zLip = baseZ + rim * diameter * (0.22 * lowerBias + 0.08 * Math.cos(5 * a));

      const lx = rad * cA;
      const ly = bendY + rad * sA;
      const lz = zLip;

      // Color: deep violet-blue tube base -> vibrant lavender mid -> pale whitish lower lip highlight.
      const mix = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      let cr = t < 0.5 ? p0r + (p1r - p0r) * mix : p1r + (p2r - p1r) * mix;
      let cg = t < 0.5 ? p0g + (p1g - p0g) * mix : p1g + (p2g - p1g) * mix;
      let cb = t < 0.5 ? p0b + (p1b - p0b) * mix : p1b + (p2b - p1b) * mix;
      const throatGlow = lowerBias * rim * 0.58;
      cr = (cr + (lipR - cr) * throatGlow) * tint;
      cg = (cg + (lipG - cg) * throatGlow) * tint;
      cb = (cb + (lipB - cb) * throatGlow) * tint;

      pushLocalVertex(mesh, flower.base, frame, lx, ly, lz, cA, sA - 0.22 * t, 0.25 * rim - 0.15, s / segments, t, cr, cg, cb, weight);
    }
  }
  appendQuadGridIndices(mesh, start, rings, segments);
  appendCenterCone(mesh, flower.base, frame, baseRadius * 0.24, length * 0.08, Math.min(segments, 6), palette[0], palette[0], 0);
}

/**
 * 3. FLAMBOYANT (Delonix regia):
 * 5 separate clawed spoon-petals — 4 wide scarlet spreading petals + 1 larger upright banner (standard) petal
 * patterned in creamy yellow-white with crimson speckles, plus long curved crimson stamens.
 */
function appendFlamboyantBlossom(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, opening, tint, bud } = flower;
  if (bud) {
    appendClosedBud(mesh, flower.base, frame, diameter * 0.22, diameter * 0.58, bakeDetail ? 10 : 6, palette, tint);
    return;
  }

  const cols = bakeDetail ? 6 : recipe.lod === 0 ? 4 : recipe.lod === 1 ? 2 : 1;
  const rows = bakeDetail ? 6 : recipe.lod === 0 ? 3 : 2;
  const hasCustomColor = Boolean(recipe.parameters.flowerColor);
  const petalLen = diameter * 0.62;
  const spread = 1.05 + (opening - 0.85) * 0.35;

  // Upright standard/banner petal (index 0 at azimuth = PI/2): larger, creamy-yellow with crimson freckles.
  const bannerBase: ReadonlyVector3Tuple = [0.98, 0.86, 0.26];
  const bannerMid: ReadonlyVector3Tuple = hasCustomColor
    ? [Math.min(1, palette[2][0] * 0.42 + 0.58), Math.min(1, palette[2][1] * 0.42 + 0.54), Math.min(1, palette[2][2] * 0.42 + 0.36)]
    : [1.0, 0.92, 0.48];
  const bannerTip: ReadonlyVector3Tuple = hasCustomColor ? palette[1] : [0.95, 0.14, 0.03];

  for (let i = 0; i < 5; i++) {
    const isBanner = i === 0;
    const azimuth = Math.PI * 0.5 + (i * TAU) / 5;
    appendSculptedPetal(mesh, flower.base, frame, {
      azimuth,
      length: isBanner ? petalLen * 1.16 : petalLen,
      maxWidth: isBanner ? diameter * 0.46 : diameter * 0.40,
      baseWidth: 0.10,
      startZ: diameter * 0.03,
      radialOffset: diameter * 0.02,
      spreadAngle: isBanner ? spread * 0.78 : spread,
      archCurl: isBanner ? 0.30 : 0.44,
      cupDepth: isBanner ? -0.10 : 0.06,
      tipNotch: 0,
      clawLength: 0.34, // Signature Delonix regia narrow stalk-like petal claw!
      widthPeakV: 0.66,
      tipTaper: 0.40,
      tipRoundness: 0.16,
      cols,
      rows,
      baseColor: isBanner ? bannerBase : palette[0],
      midColor: isBanner ? bannerMid : palette[1],
      tipColor: isBanner ? bannerTip : palette[2],
      speckleColor: [0.82, 0.04, 0.02],
      speckleStrength: isBanner ? 0.92 : 0,
      tint,
    });
  }

  // Long curved protruding scarlet stamens (only at LOD0 / bakeDetail for clean performance).
  if (recipe.lod === 0 || bakeDetail) {
    const stamenCount = bakeDetail ? 8 : 4;
    const antherColor: ReadonlyVector3Tuple = [0.98, 0.78, 0.14];
    for (let s = 0; s < stamenCount; s++) {
      const az = -Math.PI * 0.5 + ((s - (stamenCount - 1) * 0.5) / Math.max(1, stamenCount - 1)) * 1.3;
      appendStamen(
        mesh,
        flower.base,
        frame,
        az,
        diameter * 0.52,
        diameter * 0.16,
        diameter * 0.22,
        diameter * 0.015,
        palette[1],
        antherColor,
        diameter * 0.02,
      );
    }
  }
}

/**
 * 4. CEREJEIRA / SAKURA (Prunus serrulata):
 * Wide flat saucer of 5 separated rounded pale-pink petals, each featuring the signature Sakura apical V-notch
 * (emarginate tip), dark rose-crimson hypanthium eye, and radiating golden stamen crown.
 */
function appendSakuraBlossom(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, opening, tint, bud } = flower;
  if (bud) {
    appendClosedBud(mesh, flower.base, frame, diameter * 0.24, diameter * 0.42, bakeDetail ? 10 : 6, palette, tint);
    return;
  }

  // 4 cols x 3 rows at LOD0 produces smooth double-rounded heart lobes flanking the crisp Sakura V-notch at u=0.5.
  const cols = bakeDetail ? 6 : recipe.lod === 0 ? 4 : 2;
  const rows = bakeDetail ? 5 : recipe.lod === 0 ? 3 : 2;
  const petalLen = diameter * 0.54;
  const spread = 1.18 + (opening - 0.85) * 0.25;

  for (let i = 0; i < 5; i++) {
    const azimuth = (i * TAU) / 5;
    appendSculptedPetal(mesh, flower.base, frame, {
      azimuth,
      length: petalLen,
      maxWidth: diameter * 0.46,
      baseWidth: 0.18,
      startZ: diameter * 0.02,
      radialOffset: diameter * 0.025,
      spreadAngle: spread,
      archCurl: 0.16,
      cupDepth: 0.11,
      tipNotch: 0.20, // Iconic Sakura emarginate heart-notch at every petal tip!
      clawLength: 0,
      widthPeakV: 0.64,
      tipTaper: 0.38,
      tipRoundness: 0.18,
      cols,
      rows,
      baseColor: palette[0],
      midColor: palette[1],
      tipColor: palette[2],
      tint,
    });
  }

  // Deep rose-crimson center eye + delicate golden stamen ring.
  appendCenterCone(mesh, flower.base, frame, diameter * 0.09, diameter * 0.06, 5, palette[0], [0.95, 0.78, 0.20], diameter * 0.01);
  if (recipe.lod === 0 || bakeDetail) {
    const stamenCount = bakeDetail ? 10 : 5;
    const filamentColor: ReadonlyVector3Tuple = [0.96, 0.66, 0.74];
    const antherColor: ReadonlyVector3Tuple = [0.98, 0.82, 0.18];
    for (let s = 0; s < stamenCount; s++) {
      const az = (s * TAU) / stamenCount + 0.31;
      appendStamen(
        mesh,
        flower.base,
        frame,
        az,
        diameter * 0.24,
        diameter * 0.13,
        diameter * 0.05,
        diameter * 0.014,
        filamentColor,
        antherColor,
        diameter * 0.02,
      );
    }
  }
}

/**
 * 5 & 6. QUARESMEIRA (Pleroma granulosum) & MANACÁ-DA-SERRA (Pleroma mutabile) — Melastomataceae:
 * 5 large, wide, flat-spreading separated obovate petals radiating from a luminous pale star eye,
 * accented by curved elbowed/sickle-shaped (falciform) stamens protruding forward.
 */
function appendMelastomaStar(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
  isManaca: boolean,
): void {
  const { diameter, opening, tint, bud } = flower;
  if (bud) {
    appendClosedBud(mesh, flower.base, frame, diameter * 0.24, diameter * 0.46, bakeDetail ? 10 : 6, palette, tint);
    return;
  }

  const cols = bakeDetail ? 6 : recipe.lod === 0 ? 4 : recipe.lod === 1 ? 2 : 1;
  const rows = bakeDetail ? 5 : recipe.lod === 0 ? 3 : 2;
  const petalLen = diameter * 0.56;
  const spread = (isManaca ? 1.14 : 1.24) + (opening - 0.85) * 0.25;
  // Manacá has a soft pale cream-yellow star eye; Quaresmeira has a vivid magenta-white basal eye.
  const eyeColor: ReadonlyVector3Tuple = isManaca
    ? [0.94, 0.90, 0.68]
    : [Math.min(1, palette[1][0] * 0.85 + 0.24), Math.min(1, palette[1][1] * 0.65 + 0.16), Math.min(1, palette[2][2] * 0.92 + 0.12)];

  for (let i = 0; i < 5; i++) {
    const azimuth = (i * TAU) / 5;
    appendSculptedPetal(mesh, flower.base, frame, {
      azimuth,
      length: petalLen,
      maxWidth: diameter * (isManaca ? 0.49 : 0.46),
      baseWidth: 0.16,
      startZ: diameter * 0.02,
      radialOffset: diameter * 0.02,
      spreadAngle: spread,
      archCurl: isManaca ? 0.14 : 0.22,
      cupDepth: isManaca ? 0.10 : 0.06,
      tipNotch: 0,
      clawLength: 0.10,
      widthPeakV: 0.68,
      tipTaper: 0.36, // Broad, softly rounded obovate-orbicular Melastomataceae petals
      tipRoundness: 0.22,
      cols,
      rows,
      baseColor: eyeColor,
      midColor: palette[1],
      tipColor: palette[2],
      tint,
      twistAngle: isManaca ? 0.04 : 0.06,
    });
  }

  appendCenterCone(mesh, flower.base, frame, diameter * 0.08, diameter * 0.06, 5, palette[0], eyeColor, diameter * 0.01);

  if (recipe.lod === 0 || bakeDetail) {
    const stamenCount = bakeDetail ? 10 : 6;
    const filamentColor: ReadonlyVector3Tuple = isManaca ? [0.96, 0.90, 0.56] : [0.84, 0.54, 0.94];
    const antherColor: ReadonlyVector3Tuple = isManaca ? [0.92, 0.72, 0.18] : [0.36, 0.04, 0.58];
    for (let s = 0; s < stamenCount; s++) {
      // Dimorphic alternating long and medium curved falciform stamens (classic Pleroma / Melastomataceae trait)
      const isLong = s % 2 === 0;
      const az = (s * TAU) / stamenCount + 0.22;
      appendStamen(
        mesh,
        flower.base,
        frame,
        az,
        diameter * (isManaca ? (isLong ? 0.34 : 0.24) : (isLong ? 0.46 : 0.30)),
        diameter * (isManaca ? 0.14 : (isLong ? 0.22 : 0.14)),
        diameter * (isManaca ? 0.14 : (isLong ? 0.28 : 0.16)),
        diameter * 0.015,
        filamentColor,
        antherColor,
        diameter * 0.02,
      );
    }
  }
}

/**
 * 7. MAGNÓLIA (Magnolia × soulangeana):
 * Large, fleshy, upright goblet / tulip chalice composed of 2 concentric whorls of spoon-shaped tepals
 * (outer whorl rose-blushed and slightly spreading + inner whorl taller, upright, luminous creamy-ivory),
 * enclosing a prominent central elongated carpel cone.
 */
function appendMagnoliaGoblet(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, opening, tint, bud } = flower;
  if (bud) {
    appendClosedBud(mesh, flower.base, frame, diameter * 0.28, diameter * 0.72, bakeDetail ? 12 : 6, palette, tint);
    return;
  }

  const cols = bakeDetail ? 6 : recipe.lod === 0 ? 4 : recipe.lod === 1 ? 2 : 1;
  const rows = bakeDetail ? 6 : recipe.lod === 0 ? 3 : 2;
  const outerCount = 3;
  const innerCount = recipe.lod === 2 && !bakeDetail ? 3 : 5;
  const cupOpen = 0.36 + (opening - 0.72) * 0.34;

  // Creamy ivory inner tepal glow contrasted against rose-wine basal blush (honors custom flowerColor on base/outer).
  const ivoryTip: ReadonlyVector3Tuple = recipe.parameters.flowerColor
    ? palette[2]
    : [1.0, 0.98, 0.95];
  const blushMid: ReadonlyVector3Tuple = palette[1];

  // Outer whorl: 3 broad, plush, rounded spoon-shaped fleshy tepals
  for (let i = 0; i < outerCount; i++) {
    const azimuth = (i * TAU) / outerCount;
    appendSculptedPetal(mesh, flower.base, frame, {
      azimuth,
      length: diameter * 0.66,
      maxWidth: diameter * 0.48,
      baseWidth: 0.30,
      startZ: 0,
      radialOffset: diameter * 0.06,
      spreadAngle: cupOpen + 0.34,
      archCurl: -0.24, // Curves INWARD like a plush tulip chalice!
      cupDepth: 0.24,
      tipNotch: 0,
      clawLength: 0,
      widthPeakV: 0.62,
      tipTaper: 0.36, // Softly rounded fleshy Magnolia × soulangeana spoon tip!
      tipRoundness: 0.20,
      cols,
      rows,
      baseColor: palette[0],
      midColor: blushMid,
      tipColor: ivoryTip,
      tint,
    });
  }

  // Inner whorl: 5 taller, upright deeply cupped spoon tepals
  for (let i = 0; i < innerCount; i++) {
    const azimuth = (i * TAU) / innerCount + Math.PI / innerCount;
    appendSculptedPetal(mesh, flower.base, frame, {
      azimuth,
      length: diameter * 0.72,
      maxWidth: diameter * 0.42,
      baseWidth: 0.28,
      startZ: diameter * 0.02,
      radialOffset: diameter * 0.035,
      spreadAngle: cupOpen + 0.08,
      archCurl: -0.30,
      cupDepth: 0.26,
      tipNotch: 0,
      clawLength: 0,
      widthPeakV: 0.64,
      tipTaper: 0.38,
      tipRoundness: 0.20,
      cols,
      rows,
      baseColor: blushMid,
      midColor: ivoryTip,
      tipColor: ivoryTip,
      tint,
    });
  }

  // Prominent upright central carpel cone (gynoecium) ringed by golden stamen base.
  appendCenterCone(mesh, flower.base, frame, diameter * 0.09, diameter * 0.30, 6, [0.92, 0.74, 0.24], [0.76, 0.80, 0.38], diameter * 0.03);
}

/**
 * 8. PAINEIRA (Ceiba speciosa):
 * Exotic 5-pointed star with 5 long, narrow, gracefully BACKWARD-RECURVED (reflexed) strap-obovate petals
 * — rose-magenta outer blades fading to creamy-yellow throat speckled with burgundy spots —
 * and a signature long protruding central staminal column ending in a golden anther crown.
 */
function appendPaineiraBlossom(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, opening, tint, bud } = flower;
  if (bud) {
    appendClosedBud(mesh, flower.base, frame, diameter * 0.24, diameter * 0.66, bakeDetail ? 10 : 6, palette, tint);
    return;
  }

  const cols = bakeDetail ? 6 : recipe.lod === 0 ? 4 : recipe.lod === 1 ? 2 : 1;
  const rows = bakeDetail ? 6 : recipe.lod === 0 ? 4 : 2;
  const petalLen = diameter * 0.74;
  const spread = 0.82 + (opening - 0.85) * 0.28;
  // Paineira's unmistakable creamy-yellow inner throat with dark burgundy-brown nectar spots.
  const creamThroat: ReadonlyVector3Tuple = [0.96, 0.90, 0.54];
  const burgundySpeckle: ReadonlyVector3Tuple = [0.34, 0.04, 0.10];

  for (let i = 0; i < 5; i++) {
    const azimuth = (i * TAU) / 5;
    appendSculptedPetal(mesh, flower.base, frame, {
      azimuth,
      length: petalLen,
      maxWidth: diameter * 0.28, // Long, slender strap-like petals
      baseWidth: 0.24,
      startZ: diameter * 0.03,
      radialOffset: diameter * 0.03,
      spreadAngle: spread,
      archCurl: 0.96, // Dramatic backward reflexing curve like Ceiba speciosa / Hibiscus lily!
      cupDepth: -0.06,
      tipNotch: 0,
      clawLength: 0,
      widthPeakV: 0.62,
      tipTaper: 0.65,
      cols,
      rows,
      baseColor: creamThroat,
      midColor: palette[1],
      tipColor: palette[2],
      speckleColor: burgundySpeckle,
      speckleStrength: 0.85,
      tint,
    });
  }

  // Signature fused central staminal column jutting straight forward with a golden 5-anther head.
  const colRadius = diameter * 0.034;
  const colLen = diameter * 0.54;
  appendCenterCone(mesh, flower.base, frame, colRadius, colLen, 5, creamThroat, [0.94, 0.76, 0.22], diameter * 0.02);
  if (recipe.lod === 0 || bakeDetail) {
    appendCenterCone(mesh, flower.base, frame, colRadius * 2.2, diameter * 0.08, 5, [0.98, 0.82, 0.16], [0.92, 0.62, 0.10], colLen * 0.92);
  }
}

/**
 * 9. ACÁCIA / MIMOSA (Acacia dealbata):
 * Globose fuzzy golden pom-pom flower heads (capitula) — NO flat petals!
 * Combines a warm amber core with radiating golden stamen-tuft spikes so each ball reads as a soft,
 * feathery Mimosa pom-pom while staying light on triangles (~56–68 tris per anchor at LOD0).
 */
const ACACIA_SPIKE_DIRS: readonly (readonly [number, number, number])[] = [
  [0, 0, 1],
  [0, 0, -1],
  [0.894, 0, 0.447],
  [0.276, 0.851, 0.447],
  [-0.724, 0.526, 0.447],
  [-0.724, -0.526, 0.447],
  [0.276, -0.851, 0.447],
  [-0.894, 0, -0.447],
  [-0.276, -0.851, -0.447],
  [0.724, -0.526, -0.447],
  [0.724, 0.526, -0.447],
  [-0.276, 0.851, -0.447],
];

function appendAcaciaPomPoms(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  frame: Basis3,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail: boolean,
): void {
  const { diameter, tint, bud } = flower;
  const [p0r, p0g, p0b] = palette[0];
  const [p1r, p1g, p1b] = palette[1];
  const [p2r, p2g, p2b] = palette[2];

  // Emit 2 clustered fluffy Mimosa capitula per anchor (1 at LOD2 or bud) for airy raceme clusters at half the poly budget.
  const puffOffsets: readonly (readonly [number, number, number, number])[] = bud
    ? [[0, 0, diameter * 0.16, 0.55]]
    : recipe.lod === 2 && !bakeDetail
      ? [[0, 0, diameter * 0.22, 0.90]]
      : [
          [diameter * 0.08, diameter * 0.05, diameter * 0.28, 0.82],
          [-diameter * 0.22, -diameter * 0.12, diameter * 0.14, 0.68],
        ];

  const latSteps = bakeDetail ? 6 : recipe.lod === 0 ? 3 : 2;
  const lonSteps = bakeDetail ? 10 : recipe.lod === 0 ? 5 : 4;
  const spikeCount = bud ? 0 : bakeDetail ? 12 : recipe.lod === 0 ? 10 : recipe.lod === 1 ? 6 : 0;

  for (let pIdx = 0; pIdx < puffOffsets.length; pIdx++) {
    const [ox, oy, oz, scale] = puffOffsets[pIdx]!;
    const coreRadius = diameter * 0.25 * scale;
    const spikeLen = diameter * 0.42 * scale;
    const spikeWidth = diameter * 0.11 * scale;
    const start = mesh.positions.length / 3;

    // Warm golden-ochre fluffy inner core
    for (let lat = 0; lat <= latSteps; lat++) {
      const v = lat / latSteps;
      const phi = v * Math.PI;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      for (let lon = 0; lon <= lonSteps; lon++) {
        const u = lon / lonSteps;
        const theta = u * TAU;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const cr = (p0r * 0.55 + p1r * 0.45) * tint;
        const cg = (p0g * 0.55 + p1g * 0.45) * tint;
        const cb = (p0b * 0.55 + p1b * 0.45) * tint;
        pushLocalVertex(
          mesh,
          flower.base,
          frame,
          ox + coreRadius * sinPhi * cosT,
          oy + coreRadius * sinPhi * sinT,
          oz + coreRadius * cosPhi,
          sinPhi * cosT,
          sinPhi * sinT,
          cosPhi,
          u,
          v,
          cr,
          cg,
          cb,
          0.32,
        );
      }
    }
    appendQuadGridIndices(mesh, start, latSteps, lonSteps);

    // Radiating feathery stamen-tuft spikes give the unmistakable downy, fuzzy Acacia/Mimosa pom-pom silhouette!
    for (let s = 0; s < spikeCount; s++) {
      const [dx, dy, dz] = ACACIA_SPIKE_DIRS[s % ACACIA_SPIKE_DIRS.length]!;
      // Build a tiny tangent perpendicular to (dx, dy, dz) for a bright 1-triangle radiating stamen tuft
      let tx = -dy;
      let ty = dx;
      let tz = 0;
      const tLen = Math.hypot(tx, ty);
      if (tLen > 1e-4) {
        tx /= tLen;
        ty /= tLen;
      } else {
        tx = 1;
        ty = 0;
      }
      const b0 = pushLocalVertex(
        mesh,
        flower.base,
        frame,
        ox + dx * coreRadius * 0.65 - tx * spikeWidth,
        oy + dy * coreRadius * 0.65 - ty * spikeWidth,
        oz + dz * coreRadius * 0.65 - tz * spikeWidth,
        dx,
        dy,
        dz,
        0,
        0,
        p1r * tint,
        p1g * tint,
        p1b * tint,
        0.34,
      );
      const b1 = pushLocalVertex(
        mesh,
        flower.base,
        frame,
        ox + dx * coreRadius * 0.65 + tx * spikeWidth,
        oy + dy * coreRadius * 0.65 + ty * spikeWidth,
        oz + dz * coreRadius * 0.65 + tz * spikeWidth,
        dx,
        dy,
        dz,
        1,
        0,
        p1r * tint,
        p1g * tint,
        p1b * tint,
        0.34,
      );
      const tip = pushLocalVertex(
        mesh,
        flower.base,
        frame,
        ox + dx * spikeLen,
        oy + dy * spikeLen,
        oz + dz * spikeLen,
        dx,
        dy,
        dz,
        0.5,
        1,
        p2r * tint,
        p2g * tint,
        p2b * tint,
        0.42,
      );
      mesh.indices.push(b0, b1, tip);
    }
  }
}

/**
 * Dispatches 3D flower geometry generation to the botanically accurate morphology for each ornamental species.
 */
export function appendSpeciesCorollaGeometry(
  mesh: FlowerGeometryBuffers,
  flower: OrnamentalFlowerSpec,
  palette: CorollaPalette,
  recipe: TreeRecipe,
  bakeDetail = false,
): void {
  const frame = createOrthonormalBasis(flower.direction, flower.rotation);
  const ornamental: OrnamentalPreset = recipe.parameters.ornamental ?? 'ipe-yellow';

  switch (ornamental) {
    case 'jacaranda':
      appendJacarandaBell(mesh, flower, frame, palette, recipe, bakeDetail);
      return;
    case 'flamboyant':
      appendFlamboyantBlossom(mesh, flower, frame, palette, recipe, bakeDetail);
      return;
    case 'cherry':
      appendSakuraBlossom(mesh, flower, frame, palette, recipe, bakeDetail);
      return;
    case 'quaresmeira':
      appendMelastomaStar(mesh, flower, frame, palette, recipe, bakeDetail, false);
      return;
    case 'manaca':
      appendMelastomaStar(mesh, flower, frame, palette, recipe, bakeDetail, true);
      return;
    case 'magnolia':
      appendMagnoliaGoblet(mesh, flower, frame, palette, recipe, bakeDetail);
      return;
    case 'paineira':
      appendPaineiraBlossom(mesh, flower, frame, palette, recipe, bakeDetail);
      return;
    case 'acacia':
      appendAcaciaPomPoms(mesh, flower, frame, palette, recipe, bakeDetail);
      return;
    case 'ipe-yellow':
    case 'ipe-pink':
    case 'ipe-purple':
    case 'ipe-white':
    default:
      appendIpeTrumpet(mesh, flower, frame, palette, recipe, bakeDetail);
  }
}
