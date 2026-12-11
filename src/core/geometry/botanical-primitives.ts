import {
  createOrthonormalBasis,
  sampleCubicBezier,
  sampleCubicBezierTangent,
} from './curve';
import type { CubicBezierCurve } from './curve';
import { appendMeshVertex, appendQuadGridIndices } from './mesh';
import type { MeshBuffers } from './mesh';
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
  subtractVectors,
} from './vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from './vector';

export interface BezierPoints {
  p0: Vector3Tuple;
  p1: Vector3Tuple;
  p2: Vector3Tuple;
  p3: Vector3Tuple;
}

export function sampleBezierPoint(
  curve: BezierPoints,
  t: number,
): { position: Vector3Tuple; tangent: Vector3Tuple } {
  const tuple: CubicBezierCurve = [curve.p0, curve.p1, curve.p2, curve.p3];
  return {
    position: sampleCubicBezier(tuple, t),
    tangent: sampleCubicBezierTangent(tuple, t),
  };
}

/**
 * Emits quad-grid indices with outward winding for FrontSide solids where rows ascend
 * along the axis/curve while columns advance counter-clockwise around the axis.
 */
export function appendOutwardQuadGridIndices(
  mesh: MeshBuffers,
  startVertex: number,
  rows: number,
  columns: number,
): void {
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const first = startVertex + row * (columns + 1) + col;
      const nextRow = first + columns + 1;
      mesh.indices.push(first, nextRow, first + 1, first + 1, nextRow, nextRow + 1);
    }
  }
}

/**
 * Computes area-weighted smooth normals for a grid slice, welding periodic seam columns
 * and optionally locking north/south pole rings to smooth cap axes so fruits and stems
 * never exhibit vertical shading seams or pinched pole artifacts.
 */
export function recomputeSmoothGridNormals(
  mesh: MeshBuffers,
  startVertex: number,
  startIndex: number,
  rows: number,
  columns: number,
  options: {
    weldPeriodicColumn?: boolean;
    southPoleNormal?: ReadonlyVector3Tuple;
    northPoleNormal?: ReadonlyVector3Tuple;
  } = {},
): void {
  const vertexCount = (rows + 1) * (columns + 1);
  const accumX = new Float32Array(vertexCount);
  const accumY = new Float32Array(vertexCount);
  const accumZ = new Float32Array(vertexCount);

  for (let i = startIndex; i < mesh.indices.length; i += 3) {
    const ia = mesh.indices[i]!;
    const ib = mesh.indices[i + 1]!;
    const ic = mesh.indices[i + 2]!;
    const ax = mesh.positions[ia * 3]!;
    const ay = mesh.positions[ia * 3 + 1]!;
    const az = mesh.positions[ia * 3 + 2]!;
    const bx = mesh.positions[ib * 3]!;
    const by = mesh.positions[ib * 3 + 1]!;
    const bz = mesh.positions[ib * 3 + 2]!;
    const cx = mesh.positions[ic * 3]!;
    const cy = mesh.positions[ic * 3 + 1]!;
    const cz = mesh.positions[ic * 3 + 2]!;

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;

    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;

    const la = ia - startVertex;
    const lb = ib - startVertex;
    const lc = ic - startVertex;
    if (la >= 0 && la < vertexCount) {
      accumX[la] = accumX[la]! + nx;
      accumY[la] = accumY[la]! + ny;
      accumZ[la] = accumZ[la]! + nz;
    }
    if (lb >= 0 && lb < vertexCount) {
      accumX[lb] = accumX[lb]! + nx;
      accumY[lb] = accumY[lb]! + ny;
      accumZ[lb] = accumZ[lb]! + nz;
    }
    if (lc >= 0 && lc < vertexCount) {
      accumX[lc] = accumX[lc]! + nx;
      accumY[lc] = accumY[lc]! + ny;
      accumZ[lc] = accumZ[lc]! + nz;
    }
  }

  if (options.weldPeriodicColumn) {
    for (let row = 0; row <= rows; row++) {
      const left = row * (columns + 1);
      const right = left + columns;
      const sx = accumX[left]! + accumX[right]!;
      const sy = accumY[left]! + accumY[right]!;
      const sz = accumZ[left]! + accumZ[right]!;
      accumX[left] = sx;
      accumY[left] = sy;
      accumZ[left] = sz;
      accumX[right] = sx;
      accumY[right] = sy;
      accumZ[right] = sz;
    }
  }

  if (options.southPoleNormal) {
    const [px, py, pz] = normalizeVector(options.southPoleNormal);
    for (let col = 0; col <= columns; col++) {
      accumX[col] = px;
      accumY[col] = py;
      accumZ[col] = pz;
    }
  }

  if (options.northPoleNormal) {
    const [px, py, pz] = normalizeVector(options.northPoleNormal);
    const base = rows * (columns + 1);
    for (let col = 0; col <= columns; col++) {
      accumX[base + col] = px;
      accumY[base + col] = py;
      accumZ[base + col] = pz;
    }
  }

  for (let local = 0; local < vertexCount; local++) {
    const nx = accumX[local]!;
    const ny = accumY[local]!;
    const nz = accumZ[local]!;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-10) {
      const global = (startVertex + local) * 3;
      mesh.normals[global] = nx / len;
      mesh.normals[global + 1] = ny / len;
      mesh.normals[global + 2] = nz / len;
    }
  }
}

/**
 * Checks whether a revolved ring built from (right * cos + bitangent * sin) along `axis`
 * needs outward or standard quad winding so FrontSide meshes NEVER turn inside-out.
 */
function emitSolidGridIndices(
  mesh: MeshBuffers,
  startVertex: number,
  rows: number,
  columns: number,
  axis: ReadonlyVector3Tuple,
  right: ReadonlyVector3Tuple,
  bitangent: ReadonlyVector3Tuple,
): void {
  // At angle=0: +col moves toward +bitangent; +row moves toward +axis.
  // Desired outward normal at angle=0 is +right.
  // Triangle (first, nextRow, first+1) has normal (+axis) x (+bitangent).
  const triOut = crossProduct(axis, bitangent);
  const outwardMatches = dotProduct(triOut, right) >= 0;
  if (outwardMatches) {
    appendOutwardQuadGridIndices(mesh, startVertex, rows, columns);
  } else {
    appendQuadGridIndices(mesh, startVertex, rows, columns);
  }
}

/**
 * Appends a flat closed disk cap with clean planar normals so poles, stakes, trunks,
 * and stems never display hollow V-notches or sharp pinched tips.
 */
export function appendFlatDiskCap(
  mesh: MeshBuffers,
  center: ReadonlyVector3Tuple,
  outwardNormal: ReadonlyVector3Tuple,
  radius: number,
  sides: number,
  color: ReadonlyVector3Tuple,
  windWeight: number,
): void {
  if (radius <= 1e-6 || sides < 3) return;
  const normal = normalizeVector(outwardNormal);
  // createOrthonormalBasis returns { forward: normal, right, up } where right and up span the perpendicular disk plane!
  const { right, up: bitangent } = createOrthonormalBasis(normal);
  const centerIdx = appendMeshVertex(mesh, center, normal, 0.5, 0.5, color, windWeight);
  const rimStart = mesh.positions.length / 3;

  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * TAU;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const radial = addVectors(scaleVector(right, cosA), scaleVector(bitangent, sinA));
    const pos = addVectors(center, scaleVector(radial, radius));
    appendMeshVertex(mesh, pos, normal, 0.5 + cosA * 0.45, 0.5 + sinA * 0.45, color, windWeight);
  }

  const v0 = addVectors(center, scaleVector(right, radius));
  const v1 = addVectors(
    center,
    addVectors(
      scaleVector(right, Math.cos(TAU / sides) * radius),
      scaleVector(bitangent, Math.sin(TAU / sides) * radius),
    ),
  );
  const triNormal = crossProduct(subtractVectors(v0, center), subtractVectors(v1, center));
  const flip = dotProduct(triNormal, normal) < 0;

  for (let i = 0; i < sides; i++) {
    if (flip) {
      mesh.indices.push(centerIdx, rimStart + i + 1, rimStart + i);
    } else {
      mesh.indices.push(centerIdx, rimStart + i, rimStart + i + 1);
    }
  }
}

export interface ClosedPoleOptions {
  start: ReadonlyVector3Tuple;
  end: ReadonlyVector3Tuple;
  radiusStart: number;
  radiusEnd: number;
  sides: number;
  segments?: number;
  colorStart: ReadonlyVector3Tuple;
  colorEnd: ReadonlyVector3Tuple;
  capStart?: boolean;
  capEnd?: boolean;
  chamferRatio?: number;
  barkFlutes?: number;
  barkAmplitude?: number;
  bendOffset?: ReadonlyVector3Tuple;
  windStart?: number;
  windEnd?: number;
  uvVScale?: number;
}

/**
 * Watertight tapered cylindrical pole / post / stake / woody stem with optional
 * organic bark fluting and chamfered flat disk end-caps.
 */
export function appendClosedPole(mesh: MeshBuffers, options: ClosedPoleOptions): void {
  const {
    start,
    end,
    radiusStart,
    radiusEnd,
    sides,
    segments = 6,
    colorStart,
    colorEnd,
    capStart = true,
    capEnd = true,
    chamferRatio = 0.14,
    barkFlutes = 0,
    barkAmplitude = 0,
    bendOffset = [0, 0, 0],
    windStart = 0,
    windEnd = 0,
    uvVScale = 1,
  } = options;

  const delta = subtractVectors(end, start);
  const totalLen = Math.hypot(delta[0], delta[1], delta[2]);
  if (totalLen < 1e-6) return;
  const axis = scaleVector(delta, 1 / totalLen);
  const { right, up: bitangent } = createOrthonormalBasis(axis);

  interface RingSpec {
    t: number;
    rScale: number;
    colorMix: number;
  }
  const rings: RingSpec[] = [];
  const hasStartChamfer = capStart && chamferRatio > 0 && radiusStart > 1e-4;
  const hasEndChamfer = capEnd && chamferRatio > 0 && radiusEnd > 1e-4;
  const startBevelT = Math.min(0.06, (radiusStart * chamferRatio) / totalLen);
  const endBevelT = Math.min(0.06, (radiusEnd * chamferRatio) / totalLen);

  if (hasStartChamfer) {
    rings.push({ t: 0, rScale: 1 - chamferRatio * 0.72, colorMix: 0 });
  }
  for (let s = 0; s <= segments; s++) {
    let t = s / segments;
    if (hasStartChamfer && s === 0) t = startBevelT;
    if (hasEndChamfer && s === segments) t = 1 - endBevelT;
    rings.push({ t, rScale: 1, colorMix: t });
  }
  if (hasEndChamfer) {
    rings.push({ t: 1, rScale: 1 - chamferRatio * 0.72, colorMix: 1 });
  }

  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;
  const rows = rings.length - 1;

  for (let row = 0; row <= rows; row++) {
    const spec = rings[row]!;
    const t = spec.t;
    const arch = Math.sin(t * Math.PI);
    const center = addVectors(mixVectors(start, end, t), scaleVector(bendOffset, arch));
    const baseRadius = lerp(radiusStart, radiusEnd, t) * spec.rScale;
    const baseColor = mixVectors(colorStart, colorEnd, spec.colorMix);
    const wind = lerp(windStart, windEnd, t);

    for (let col = 0; col <= sides; col++) {
      const u = col / sides;
      const angle = u * TAU;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const flute =
        barkFlutes > 0 && barkAmplitude > 0
          ? 1 + Math.sin(angle * barkFlutes + t * 5.2) * barkAmplitude * (0.65 + 0.35 * Math.cos(t * Math.PI * 2))
          : 1;
      const r = baseRadius * flute;
      const radial = addVectors(scaleVector(right, cosA), scaleVector(bitangent, sinA));
      const pos = addVectors(center, scaleVector(radial, r));
      const shade = 0.94 + 0.06 * Math.sin(angle * Math.max(2, barkFlutes || 3) + t * 4);
      const color = scaleVector(baseColor, shade);
      appendMeshVertex(mesh, pos, radial, u, t * uvVScale, color, wind);
    }
  }

  emitSolidGridIndices(mesh, startVertex, rows, sides, axis, right, bitangent);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, rows, sides, { weldPeriodicColumn: true });

  if (capStart && radiusStart > 1e-5) {
    const capR = hasStartChamfer ? radiusStart * (1 - chamferRatio * 0.72) : radiusStart;
    appendFlatDiskCap(mesh, start, scaleVector(axis, -1), capR, sides, scaleVector(colorStart, 0.88), windStart);
  }
  if (capEnd && radiusEnd > 1e-5) {
    const capR = hasEndChamfer ? radiusEnd * (1 - chamferRatio * 0.72) : radiusEnd;
    appendFlatDiskCap(mesh, end, axis, capR, sides, scaleVector(colorEnd, 0.96), windEnd);
  }
}

export interface CappedBezierTubeOptions {
  curve: BezierPoints;
  segments: number;
  sides: number;
  radiusStart: number;
  radiusEnd: number;
  colorStart: ReadonlyVector3Tuple;
  colorEnd: ReadonlyVector3Tuple;
  radiusProfile?: (t: number, angle: number) => number;
  windStart?: number;
  windEnd?: number;
  capStart?: boolean;
  capEnd?: boolean;
  uvVScale?: number;
}

/**
 * Parallel-transport (Bishop frame) Bezier tube with smooth seam normals and clean closed end-caps.
 * Eliminates Frenet twist flips and open hollow tips on vines, trunks, branches, and stems.
 */
export function appendCappedBezierTube(mesh: MeshBuffers, options: CappedBezierTubeOptions): void {
  const {
    curve,
    segments,
    sides,
    radiusStart,
    radiusEnd,
    colorStart,
    colorEnd,
    radiusProfile,
    windStart = 0,
    windEnd = 0,
    capStart = true,
    capEnd = true,
    uvVScale = 1,
  } = options;

  const points: Vector3Tuple[] = [];
  const tangents: Vector3Tuple[] = [];
  for (let s = 0; s <= segments; s++) {
    const sample = sampleBezierPoint(curve, s / segments);
    points.push(sample.position);
    tangents.push(normalizeVector(sample.tangent));
  }

  const rights: Vector3Tuple[] = [];
  const bitangents: Vector3Tuple[] = [];
  const firstBasis = createOrthonormalBasis(tangents[0]!);
  rights.push(firstBasis.right);
  bitangents.push(firstBasis.up);

  for (let s = 1; s <= segments; s++) {
    const tCur = tangents[s]!;
    const prevRight = rights[s - 1]!;
    const projected = subtractVectors(prevRight, scaleVector(tCur, dotProduct(prevRight, tCur)));
    const projLen = Math.hypot(projected[0], projected[1], projected[2]);
    const nextRight = projLen > 1e-6 ? scaleVector(projected, 1 / projLen) : createOrthonormalBasis(tCur).right;
    const nextBitangent = normalizeVector(crossProduct(tCur, nextRight));
    rights.push(nextRight);
    bitangents.push(nextBitangent);
  }

  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;

  for (let s = 0; s <= segments; s++) {
    const t = s / segments;
    const center = points[s]!;
    const right = rights[s]!;
    const bitangent = bitangents[s]!;
    const baseRadius = lerp(radiusStart, radiusEnd, t);
    const color = mixVectors(colorStart, colorEnd, t);
    const wind = lerp(windStart, windEnd, t);

    for (let col = 0; col <= sides; col++) {
      const u = col / sides;
      const angle = u * TAU;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const r = baseRadius * (radiusProfile ? radiusProfile(t, angle) : 1);
      const radial = addVectors(scaleVector(right, cosA), scaleVector(bitangent, sinA));
      const pos = addVectors(center, scaleVector(radial, r));
      appendMeshVertex(mesh, pos, radial, u, t * uvVScale, color, wind);
    }
  }

  emitSolidGridIndices(mesh, startVertex, segments, sides, tangents[0]!, rights[0]!, bitangents[0]!);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, segments, sides, { weldPeriodicColumn: true });

  if (capStart && radiusStart > 1e-5) {
    appendFlatDiskCap(
      mesh,
      points[0]!,
      scaleVector(tangents[0]!, -1),
      radiusStart * (radiusProfile ? radiusProfile(0, 0) : 1),
      sides,
      scaleVector(colorStart, 0.9),
      windStart,
    );
  }
  if (capEnd && radiusEnd > 1e-5) {
    appendFlatDiskCap(
      mesh,
      points[segments]!,
      tangents[segments]!,
      radiusEnd * (radiusProfile ? radiusProfile(1, 0) : 1),
      sides,
      scaleVector(colorEnd, 0.96),
      windEnd,
    );
  }
}

export interface SeamlessLatheOptions {
  center: ReadonlyVector3Tuple;
  axis?: ReadonlyVector3Tuple;
  height: number;
  rings: number;
  sides: number;
  radiusFn: (t: number, angle: number) => number;
  colorFn: (t: number, angle: number) => ReadonlyVector3Tuple;
  yOffsetFn?: (t: number, angle: number) => number;
  topCavityDepth?: number;
  bottomCavityDepth?: number;
  wind?: number;
  cosineSpacing?: boolean;
}

/**
 * High-precision seamless revolved botanical solid (tomatoes, grapes, eggplants, peppers,
 * pumpkins, melons, apples, strawberries, mushroom caps). Uses cosine latitude spacing,
 * periodic seam welding, and locked pole normals to eliminate vertical creases and pinching.
 */
export function appendSeamlessLatheSolid(mesh: MeshBuffers, options: SeamlessLatheOptions): void {
  const {
    center,
    axis = [0, 1, 0],
    height,
    rings,
    sides,
    radiusFn,
    colorFn,
    yOffsetFn,
    topCavityDepth = 0,
    bottomCavityDepth = 0,
    wind = 0,
    cosineSpacing = true,
  } = options;

  const up = normalizeVector(axis);
  const { right, up: bitangent } = createOrthonormalBasis(up);
  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const rawT = row / rings;
    const t = cosineSpacing ? 0.5 - 0.5 * Math.cos(rawT * Math.PI) : rawT;
    const isPole = row === 0 || row === rings;
    const topDimple = topCavityDepth > 0 ? topCavityDepth * Math.pow(clamp((t - 0.72) / 0.28), 2.1) : 0;
    const bottomDimple = bottomCavityDepth > 0 ? bottomCavityDepth * Math.pow(clamp((0.24 - t) / 0.24), 2.1) : 0;

    for (let col = 0; col <= sides; col++) {
      const u = col / sides;
      const angle = u * TAU;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const radius = isPole ? 0 : Math.max(0, radiusFn(t, angle));
      const extraY = yOffsetFn ? yOffsetFn(t, angle) : 0;
      const y = (t - 0.5) * height + extraY - topDimple + bottomDimple;
      const radial = addVectors(scaleVector(right, cosA), scaleVector(bitangent, sinA));
      const pos = addVectors(addVectors(center, scaleVector(up, y)), scaleVector(radial, radius));
      const initialNormal = isPole ? scaleVector(up, row === 0 ? -1 : 1) : radial;
      const color = colorFn(t, angle);
      appendMeshVertex(mesh, pos, initialNormal, u, rawT, color, wind);
    }
  }

  emitSolidGridIndices(mesh, startVertex, rings, sides, up, right, bitangent);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: scaleVector(up, -1),
    northPoleNormal: up,
  });
}

export type BotanicalLeafShape =
  | 'ovate'
  | 'serrated'
  | 'lanceolate'
  | 'cordate'
  | 'ruffled'
  | 'tropical-split'
  | 'sword';

export interface BotanicalLeafBladeOptions {
  origin: ReadonlyVector3Tuple;
  direction: ReadonlyVector3Tuple;
  length: number;
  width: number;
  shape: BotanicalLeafShape;
  rows?: number;
  cols?: number;
  arch?: number;
  droop?: number;
  cup?: number;
  vFold?: number;
  twist?: number;
  roll?: number;
  colorBase: ReadonlyVector3Tuple;
  colorTip: ReadonlyVector3Tuple;
  midribColor?: ReadonlyVector3Tuple;
  windBase?: number;
  windTip?: number;
  splitSeed?: number;
}

function evaluateLeafWidthProfile(shape: BotanicalLeafShape, v: number, splitSeed: number): number {
  const clampedV = clamp(v, 0, 1);
  switch (shape) {
    case 'lanceolate':
      return Math.pow(Math.sin(Math.PI * Math.pow(clampedV, 0.72)), 0.85);
    case 'sword':
      return clamp((1 - clampedV * 0.88) * (0.45 + 0.55 * Math.pow(Math.min(1, clampedV / 0.14), 0.5)), 0.02, 1);
    case 'cordate': {
      const baseLobe = Math.pow(Math.sin(Math.PI * Math.pow(clampedV, 0.52)), 0.78);
      const heartFlare = 1 + 0.24 * Math.exp(-Math.pow((clampedV - 0.22) / 0.16, 2));
      return clamp(baseLobe * heartFlare * (1 - 0.14 * clampedV), 0.02, 1.15);
    }
    case 'ruffled': {
      const fan = Math.pow(Math.sin(Math.PI * Math.pow(clampedV, 0.62)), 0.72);
      const crest = 0.72 + 0.42 * Math.sin(Math.PI * clamp((clampedV - 0.18) / 0.82));
      const scallop = 1 + 0.09 * Math.sin(clampedV * Math.PI * 8 + splitSeed);
      return clamp(fan * crest * scallop, 0.04, 1.18);
    }
    case 'serrated': {
      const body = Math.pow(Math.sin(Math.PI * Math.pow(clampedV, 0.68)), 0.82);
      const softTeeth = 1 + 0.065 * Math.sin(clampedV * Math.PI * 7.5 + splitSeed * 0.5) * Math.sin(clampedV * Math.PI);
      return clamp(body * softTeeth, 0.02, 1.08);
    }
    case 'tropical-split': {
      const paddle = Math.pow(Math.sin(Math.PI * Math.pow(clampedV, 0.65)), 0.65);
      let splitCut = 1;
      for (let s = 0; s < 4; s++) {
        const splitPos = 0.22 + s * 0.19 + ((splitSeed * (s + 1.3)) % 0.08);
        const dist = Math.abs(clampedV - splitPos);
        if (dist < 0.032) {
          splitCut = Math.min(splitCut, 0.36 + (dist / 0.032) * 0.64);
        }
      }
      return clamp(paddle * splitCut, 0.02, 1.05);
    }
    case 'ovate':
    default:
      return Math.pow(Math.sin(Math.PI * Math.pow(clampedV, 0.66)), 0.80);
  }
}

/**
 * High-tesselation curved botanical leaf blade with realistic V-midrib, transverse cupping,
 * organic droop, twist, and centered UV mapping (u=0.5 midrib, v=0..1 base-to-tip) aligned
 * directly with the procedural leaf-vein normal/albedo map.
 */
export function appendHighResBotanicalLeaf(mesh: MeshBuffers, options: BotanicalLeafBladeOptions): void {
  const {
    origin,
    direction,
    length,
    width,
    shape,
    rows = 10,
    cols = 6,
    arch = 0.14,
    droop = 0.22,
    cup = 0.08,
    vFold = 0.07,
    twist = 0,
    roll = 0,
    colorBase,
    colorTip,
    midribColor,
    windBase = 0.15,
    windTip = 0.9,
    splitSeed = 0,
  } = options;

  const forward = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(forward[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  let right = normalizeVector(crossProduct(worldUp, forward));
  let up = normalizeVector(crossProduct(forward, right));

  if (Math.abs(roll) > 1e-4) {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const rolledRight = addVectors(scaleVector(right, cr), scaleVector(up, sr));
    const rolledUp = addVectors(scaleVector(up, cr), scaleVector(right, -sr));
    right = rolledRight;
    up = rolledUp;
  }

  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;
  const veinTint = midribColor ?? mixVectors(colorBase, [0.55, 0.65, 0.24], 0.35);

  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    const widthFactor = evaluateLeafWidthProfile(shape, v, splitSeed);
    const halfWidth = width * 0.5 * widthFactor;
    const along = length * v;
    const archY = length * (arch * Math.sin(v * Math.PI * 0.92) - droop * v * v);
    const wind = lerp(windBase, windTip, Math.pow(v, 1.3));
    const localTwist = twist * v;
    const ct = Math.cos(localTwist);
    const st = Math.sin(localTwist);
    const rVec = addVectors(scaleVector(right, ct), scaleVector(up, st));
    const uVec = addVectors(scaleVector(up, ct), scaleVector(right, -st));

    for (let col = 0; col <= cols; col++) {
      const u = col / cols;
      const side = (u - 0.5) * 2;
      const absSide = Math.abs(side);

      const midribLift = width * vFold * absSide * Math.sin(Math.PI * Math.pow(v, 0.72));
      const cupLift = width * cup * side * side * Math.sin(Math.PI * v);
      const ruffleWave =
        shape === 'ruffled'
          ? width * 0.14 * Math.pow(absSide, 1.4) * Math.sin(v * Math.PI * 7 + side * 2.8 + splitSeed) * Math.sin(v * Math.PI)
          : shape === 'serrated'
            ? width * 0.032 * absSide * Math.sin(v * Math.PI * 5 + splitSeed) * Math.sin(v * Math.PI)
            : 0;

      const pos = addVectors(
        origin,
        addVectors(
          scaleVector(forward, along),
          addVectors(
            scaleVector(rVec, side * halfWidth),
            scaleVector(uVec, archY + midribLift + cupLift + ruffleWave),
          ),
        ),
      );

      let color = mixVectors(colorBase, colorTip, Math.pow(v, 0.85));
      const midribWeight = Math.exp(-Math.pow(absSide / 0.16, 2)) * (1 - 0.35 * v);
      color = mixVectors(color, veinTint, midribWeight * 0.42);
      const edgeDarken = 1 - 0.08 * absSide * absSide;
      appendMeshVertex(mesh, pos, uVec, u, v, scaleVector(color, edgeDarken), wind);
    }
  }

  appendQuadGridIndices(mesh, startVertex, rows, cols);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, rows, cols, { weldPeriodicColumn: false });
}

export interface PalmateLeafOptions {
  origin: ReadonlyVector3Tuple;
  direction: ReadonlyVector3Tuple;
  radius: number;
  lobes?: number;
  rings?: number;
  angularSteps?: number;
  droop?: number;
  cup?: number;
  veinDepth?: number;
  colorCenter: ReadonlyVector3Tuple;
  colorMargin: ReadonlyVector3Tuple;
  veinColor?: ReadonlyVector3Tuple;
  windBase?: number;
  windTip?: number;
  roll?: number;
  seedPhase?: number;
}

/**
 * High-resolution 3D sculpted 5-lobed palmate botanical leaf (grapevine, pumpkin, melon, squash, ivy).
 */
export function appendPalmateBotanicalLeaf(mesh: MeshBuffers, options: PalmateLeafOptions): void {
  const {
    origin,
    direction,
    radius,
    lobes = 5,
    rings = 6,
    angularSteps = 36,
    droop = 0.24,
    cup = 0.08,
    veinDepth = 0.045,
    colorCenter,
    colorMargin,
    veinColor,
    windBase = 0.22,
    windTip = 0.88,
    roll = 0,
    seedPhase = 0,
  } = options;

  const forward = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(forward[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  let right = normalizeVector(crossProduct(worldUp, forward));
  let up = normalizeVector(crossProduct(forward, right));
  if (Math.abs(roll) > 1e-4) {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const nr = addVectors(scaleVector(right, cr), scaleVector(up, sr));
    const nu = addVectors(scaleVector(up, cr), scaleVector(right, -sr));
    right = nr;
    up = nu;
  }

  const angleSpan = Math.PI * 1.78;
  const startVertex = mesh.positions.length / 3;
  const startIndex = mesh.indices.length;
  const veinTint = veinColor ?? mixVectors(colorCenter, [0.58, 0.68, 0.26], 0.42);

  const lobeAngles =
    lobes === 5
      ? [0, 0.64, -0.64, 1.32, -1.32]
      : lobes === 3
        ? [0, 0.95, -0.95]
        : Array.from({ length: lobes }, (_, i) => ((i / Math.max(1, lobes - 1)) - 0.5) * angleSpan * 0.82);
  const lobeWeights =
    lobes === 5
      ? [1.06, 0.94, 0.94, 0.72, 0.72]
      : lobes === 3
        ? [1.05, 0.86, 0.86]
        : lobeAngles.map(a => 0.78 + 0.25 * Math.cos(a * 0.85));

  for (let row = 0; row <= rings; row++) {
    const rFrac = row / rings;
    const wind = lerp(windBase, windTip, rFrac);

    for (let col = 0; col <= angularSteps; col++) {
      const colFrac = col / angularSteps;
      const theta = (colFrac - 0.5) * angleSpan;

      let lobeEnvelope = 0.42;
      let veinAffinity = 0;
      for (let l = 0; l < lobeAngles.length; l++) {
        const dTheta = theta - lobeAngles[l]!;
        const lobeBoost = Math.exp(-Math.pow(dTheta / 0.36, 2)) * lobeWeights[l]!;
        lobeEnvelope = Math.max(lobeEnvelope, 0.44 + 0.56 * lobeBoost);
        veinAffinity = Math.max(veinAffinity, Math.exp(-Math.pow(dTheta / 0.085, 2)));
      }
      const crenate = 1 + 0.042 * Math.sin(theta * 17 + seedPhase) * Math.pow(rFrac, 1.5);
      const localRadius = radius * rFrac * lobeEnvelope * crenate;

      const localFwd = Math.cos(theta) * localRadius;
      const localSide = Math.sin(theta) * localRadius;

      const cupZ = radius * cup * Math.sin(rFrac * Math.PI * 0.85);
      const droopZ = -radius * droop * Math.pow(rFrac, 1.85) * (0.75 + 0.25 * lobeEnvelope);
      const veinValley = -radius * veinDepth * veinAffinity * Math.sin(rFrac * Math.PI * 0.92);
      const marginRipple = radius * 0.032 * Math.sin(theta * 6 + seedPhase) * rFrac * rFrac;

      const pos = addVectors(
        origin,
        addVectors(
          scaleVector(forward, localFwd + radius * 0.22),
          addVectors(
            scaleVector(right, localSide),
            scaleVector(up, cupZ + droopZ + veinValley + marginRipple),
          ),
        ),
      );

      let color = mixVectors(colorCenter, colorMargin, Math.pow(rFrac, 0.85));
      color = mixVectors(color, veinTint, veinAffinity * (1 - 0.45 * rFrac) * 0.45);
      const u = clamp(0.5 + (localSide / (radius * 2.1)), 0.02, 0.98);
      const v = clamp(0.15 + (localFwd + radius * 0.55) / (radius * 1.8), 0.02, 0.98);
      appendMeshVertex(mesh, pos, up, u, v, color, wind);
    }
  }

  appendQuadGridIndices(mesh, startVertex, rings, angularSteps);
  recomputeSmoothGridNormals(mesh, startVertex, startIndex, rings, angularSteps, { weldPeriodicColumn: false });
}

export interface CompoundPinnateLeafOptions {
  origin: ReadonlyVector3Tuple;
  direction: ReadonlyVector3Tuple;
  length: number;
  leafletPairs: number;
  leafletLength: number;
  leafletWidth: number;
  leafletShape?: BotanicalLeafShape;
  rachisRadius?: number;
  rachisDroop?: number;
  rowsPerLeaflet?: number;
  colsPerLeaflet?: number;
  colorBase: ReadonlyVector3Tuple;
  colorTip: ReadonlyVector3Tuple;
  rachisColor: ReadonlyVector3Tuple;
  windBase?: number;
  windTip?: number;
  seed?: number;
}

/**
 * Complete botanical compound pinnate leaf: curved arching rachis + paired lateral leaflets + terminal leaflet.
 */
export function appendCompoundPinnateLeaf(
  foliageMesh: MeshBuffers,
  stemMesh: MeshBuffers,
  options: CompoundPinnateLeafOptions,
): void {
  const {
    origin,
    direction,
    length,
    leafletPairs,
    leafletLength,
    leafletWidth,
    leafletShape = 'serrated',
    rachisRadius = Math.max(0.004, length * 0.018),
    rachisDroop = 0.26,
    rowsPerLeaflet = 8,
    colsPerLeaflet = 4,
    colorBase,
    colorTip,
    rachisColor,
    windBase = 0.2,
    windTip = 0.92,
    seed = 0,
  } = options;

  const fwd = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  const right = normalizeVector(crossProduct(worldUp, fwd));
  const up = normalizeVector(crossProduct(fwd, right));

  const p0: Vector3Tuple = [origin[0], origin[1], origin[2]];
  const p1 = addVectors(origin, addVectors(scaleVector(fwd, length * 0.35), scaleVector(up, length * 0.08)));
  const p2 = addVectors(origin, addVectors(scaleVector(fwd, length * 0.72), scaleVector(up, -length * rachisDroop * 0.45)));
  const p3 = addVectors(origin, addVectors(scaleVector(fwd, length), scaleVector(up, -length * rachisDroop)));
  const rachisCurve: BezierPoints = { p0, p1, p2, p3 };

  appendCappedBezierTube(stemMesh, {
    curve: rachisCurve,
    segments: Math.max(5, leafletPairs * 2),
    sides: 5,
    radiusStart: rachisRadius,
    radiusEnd: rachisRadius * 0.32,
    colorStart: rachisColor,
    colorEnd: colorBase,
    windStart: windBase,
    windEnd: windTip,
    capStart: true,
    capEnd: true,
  });

  for (let i = 0; i < leafletPairs; i++) {
    const t = 0.24 + (i / Math.max(1, leafletPairs)) * 0.62;
    const sample = sampleBezierPoint(rachisCurve, t);
    const tangent = normalizeVector(sample.tangent);
    const localRight = normalizeVector(crossProduct(worldUp, tangent));
    const localUp = normalizeVector(crossProduct(tangent, localRight));
    const sizeProfile = 0.68 + 0.38 * Math.sin((t * 0.85 + 0.1) * Math.PI);
    const localWind = lerp(windBase, windTip, t);

    for (const side of [-1, 1] as const) {
      const jitter = Math.sin(seed * 7.3 + i * 3.1 + side * 1.9);
      const leafDir = normalizeVector(
        addVectors(
          scaleVector(localRight, side * 0.84),
          addVectors(scaleVector(tangent, 0.46 + jitter * 0.08), scaleVector(localUp, 0.12 - t * 0.18)),
        ),
      );
      const attach = addVectors(sample.position, scaleVector(localRight, side * rachisRadius * 0.7));
      appendHighResBotanicalLeaf(foliageMesh, {
        origin: attach,
        direction: leafDir,
        length: leafletLength * sizeProfile * (0.92 + 0.12 * Math.abs(jitter)),
        width: leafletWidth * sizeProfile,
        shape: leafletShape,
        rows: rowsPerLeaflet,
        cols: colsPerLeaflet,
        arch: 0.12,
        droop: 0.24 + t * 0.12,
        cup: 0.07,
        vFold: 0.08,
        twist: side * 0.14 * jitter,
        roll: side * 0.12,
        colorBase,
        colorTip,
        windBase: localWind,
        windTip: Math.min(1, localWind + 0.22),
        splitSeed: seed + i * 2.1 + side,
      });
    }
  }

  const tipSample = sampleBezierPoint(rachisCurve, 1);
  appendHighResBotanicalLeaf(foliageMesh, {
    origin: tipSample.position,
    direction: normalizeVector(tipSample.tangent),
    length: leafletLength * 1.12,
    width: leafletWidth * 1.06,
    shape: leafletShape,
    rows: rowsPerLeaflet,
    cols: colsPerLeaflet,
    arch: 0.10,
    droop: 0.28,
    cup: 0.08,
    vFold: 0.08,
    colorBase,
    colorTip,
    windBase: windTip * 0.85,
    windTip,
    splitSeed: seed + 13.7,
  });
}

export interface SculptedStarFlowerOptions {
  center: ReadonlyVector3Tuple;
  normal: ReadonlyVector3Tuple;
  radius: number;
  petalCount: number;
  petalColorBase: ReadonlyVector3Tuple;
  petalColorTip: ReadonlyVector3Tuple;
  centerColor: ReadonlyVector3Tuple;
  sepalColor?: ReadonlyVector3Tuple;
  reflex?: number;
  cup?: number;
  wind?: number;
  rows?: number;
  cols?: number;
}

/**
 * Multi-petal 3D botanical blossom with curved petals, optional green calyx sepals,
 * and a raised golden stamen/anther center.
 */
export function appendSculptedStarFlower(
  petalMesh: MeshBuffers,
  foliageMesh: MeshBuffers,
  options: SculptedStarFlowerOptions,
): void {
  const {
    center,
    normal,
    radius,
    petalCount,
    petalColorBase,
    petalColorTip,
    centerColor,
    sepalColor,
    reflex = 0.08,
    cup = 0.14,
    wind = 0.45,
    rows = 5,
    cols = 4,
  } = options;

  const up = normalizeVector(normal);
  const { right, up: bitangent } = createOrthonormalBasis(up);

  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * TAU;
    const radial = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(bitangent, Math.sin(angle)));
    const petalDir = normalizeVector(addVectors(scaleVector(radial, 0.94), scaleVector(up, 0.24 - reflex)));
    appendHighResBotanicalLeaf(petalMesh, {
      origin: addVectors(center, scaleVector(radial, radius * 0.08)),
      direction: petalDir,
      length: radius * 0.95,
      width: radius * (petalCount <= 5 ? 0.62 : 0.42),
      shape: 'ovate',
      rows,
      cols,
      arch: 0.16,
      droop: reflex * 0.65,
      cup,
      vFold: 0.04,
      colorBase: petalColorBase,
      colorTip: petalColorTip,
      midribColor: petalColorBase,
      windBase: wind * 0.8,
      windTip: wind,
    });
  }

  if (sepalColor) {
    const sepalCount = Math.min(5, petalCount);
    for (let i = 0; i < sepalCount; i++) {
      const angle = ((i + 0.5) / sepalCount) * TAU;
      const radial = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(bitangent, Math.sin(angle)));
      const sepalDir = normalizeVector(addVectors(scaleVector(radial, 0.92), scaleVector(up, -0.26)));
      appendHighResBotanicalLeaf(foliageMesh, {
        origin: addVectors(center, scaleVector(up, -radius * 0.08)),
        direction: sepalDir,
        length: radius * 0.58,
        width: radius * 0.22,
        shape: 'lanceolate',
        rows: 4,
        cols: 2,
        arch: 0.05,
        droop: 0.18,
        cup: 0.04,
        vFold: 0.05,
        colorBase: sepalColor,
        colorTip: sepalColor,
        windBase: wind * 0.75,
        windTip: wind * 0.9,
      });
    }
  }

  appendSeamlessLatheSolid(petalMesh, {
    center: addVectors(center, scaleVector(up, radius * 0.12)),
    axis: up,
    height: radius * 0.28,
    rings: 6,
    sides: 8,
    radiusFn: t => radius * 0.24 * Math.sin(Math.PI * Math.pow(t, 0.72)),
    colorFn: t => mixVectors(scaleVector(centerColor, 0.85), scaleVector(centerColor, 1.12), t),
    wind,
  });
}

export interface GrapeClusterOptions {
  origin: ReadonlyVector3Tuple;
  length: number;
  shoulderRadius: number;
  berryCount: number;
  berryRings: number;
  berrySides: number;
  primaryColor: ReadonlyVector3Tuple;
  bloomColor: ReadonlyVector3Tuple;
  stemColor: ReadonlyVector3Tuple;
  wind?: number;
  seedPhase?: number;
}

/**
 * Authentic botanical conical grape cluster: branching woody rachis + pedicels +
 * tightly-packed, smooth high-tesselation oval berries with waxy pruína bloom shading.
 */
export function appendBranchingGrapeCluster(
  fruitMesh: MeshBuffers,
  stemMesh: MeshBuffers,
  options: GrapeClusterOptions,
): void {
  const {
    origin,
    length,
    shoulderRadius,
    berryCount,
    berryRings,
    berrySides,
    primaryColor,
    bloomColor,
    stemColor,
    wind = 0.28,
    seedPhase = 0,
  } = options;

  const rachisEnd: Vector3Tuple = [origin[0], origin[1] - length * 0.86, origin[2]];
  appendClosedPole(stemMesh, {
    start: [origin[0], origin[1] + length * 0.14, origin[2]],
    end: rachisEnd,
    radiusStart: Math.max(0.0055, shoulderRadius * 0.085),
    radiusEnd: Math.max(0.0025, shoulderRadius * 0.032),
    sides: 6,
    segments: 5,
    colorStart: stemColor,
    colorEnd: scaleVector(stemColor, 0.85),
    windStart: wind * 0.4,
    windEnd: wind,
  });

  const baseBerryRadius = clamp(shoulderRadius * 0.29, 0.011, 0.026);
  for (let i = 0; i < berryCount; i++) {
    const frac = i / Math.max(1, berryCount - 1);
    const yFrac = Math.pow(frac, 0.82);
    const coneEnvelope = Math.pow(1 - yFrac, 0.72) * (0.42 + 0.58 * Math.sin(Math.min(1, yFrac * 3.4) * Math.PI * 0.5));
    const angle = i * GOLDEN_ANGLE + seedPhase;
    const layer = i % 3 === 0 && yFrac < 0.72 ? 0.52 : 0.94 + 0.12 * Math.sin(i * 4.3 + seedPhase);
    const radialDist = shoulderRadius * coneEnvelope * layer;
    const berrySize = baseBerryRadius * (1.06 - 0.24 * yFrac + 0.08 * Math.sin(i * 5.7 + seedPhase));

    const bx = origin[0] + Math.cos(angle) * radialDist;
    const by = origin[1] - 0.015 - yFrac * length * 0.92;
    const bz = origin[2] + Math.sin(angle) * radialDist;

    if (radialDist > berrySize * 0.75 && i % 2 === 0) {
      const rachisAttach: Vector3Tuple = [origin[0], Math.min(origin[1], by + berrySize * 0.65), origin[2]];
      appendClosedPole(stemMesh, {
        start: rachisAttach,
        end: [bx, by + berrySize * 0.75, bz],
        radiusStart: Math.max(0.002, berrySize * 0.14),
        radiusEnd: Math.max(0.0018, berrySize * 0.11),
        sides: 4,
        segments: 1,
        colorStart: stemColor,
        colorEnd: stemColor,
        capStart: false,
        capEnd: false,
        windStart: wind * 0.7,
        windEnd: wind,
      });
    }

    const tiltX = Math.cos(angle) * 0.22;
    const tiltZ = Math.sin(angle) * 0.22;
    const berryAxis = normalizeVector([tiltX, 1, tiltZ]);
    const bloomMix = 0.14 + 0.24 * (0.5 + 0.5 * Math.sin(i * 2.9 + seedPhase));
    const berryBase = mixVectors(primaryColor, bloomColor, bloomMix * 0.45);
    const berryHighlight = mixVectors(primaryColor, bloomColor, bloomMix);

    appendSeamlessLatheSolid(fruitMesh, {
      center: [bx, by, bz],
      axis: berryAxis,
      height: berrySize * 2.28,
      rings: berryRings,
      sides: berrySides,
      radiusFn: t => berrySize * Math.pow(Math.sin(t * Math.PI), 0.76) * (0.94 + 0.08 * Math.sin(t * Math.PI * 1.3)),
      colorFn: t => mixVectors(scaleVector(berryBase, 0.84), berryHighlight, Math.pow(t, 0.75)),
      wind: lerp(wind * 0.6, wind, yFrac),
    });
  }
}
