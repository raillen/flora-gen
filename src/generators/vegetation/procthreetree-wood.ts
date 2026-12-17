import * as Three from 'three';
import { createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import { GOLDEN_ANGLE, TAU, clamp } from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { ResolvedProcThreeTreeConfig } from './procthreetree-species';

const UP = new Three.Vector3(0, 1, 0);
const FORWARD = new Three.Vector3(0, 0, 1);

export interface WoodShoot {
  id: string;
  points: Three.Vector3[];
  radius: number;
  clusterCenter: Three.Vector3;
  lightFactor: number;
  angle: number;
  isOuter: boolean;
  tierFraction: number;
  windBase: number;
}

export interface WoodTrunkAnchor {
  id: string;
  position: Vector3Tuple;
  radius: number;
}

export interface LimbAttachmentRecord {
  level: 1 | 2 | 3;
  origin: Vector3Tuple;
  rootRingCenter: Vector3Tuple;
  parentRadius: number;
  hasCollar: boolean;
  collarQuadCount: number;
  maxGapToParent: number;
}

export interface ProcThreeTreeWoodResult {
  bark: PlantMeshBuffers<'bark'>;
  shoots: WoodShoot[];
  trunkAnchors: WoodTrunkAnchor[];
  trunkPath: Three.Vector3[];
  canopyCenter: Three.Vector3;
  limbAttachments: LimbAttachmentRecord[];
}

interface TrunkSurfaceHandle {
  path: Three.Vector3[];
  sides: number;
  loops: number;
  startVertex: number;
  bark: PlantMeshBuffers<'bark'>;
}

interface BranchJunction {
  parent: TrunkSurfaceHandle;
  k: number;
  direction: Three.Vector3;
  footprint: (offset: Three.Vector3) => [number, number];
  extra: number;
  trunkRadius: number;
}

function radial(angle: number): Three.Vector3 {
  return new Three.Vector3(Math.cos(angle), 0, Math.sin(angle));
}

function safeNormalize(vector: Three.Vector3, fallback: Three.Vector3 = UP): Three.Vector3 {
  const lenSq = vector.lengthSq();
  if (lenSq < 1e-12 || !Number.isFinite(lenSq)) {
    return vector.copy(fallback);
  }
  return vector.multiplyScalar(1 / Math.sqrt(lenSq));
}

function samplePath(path: readonly Three.Vector3[], t: number): Three.Vector3 {
  const clamped = clamp(t, 0, 1);
  const scaled = clamped * (path.length - 1);
  const index = Math.min(path.length - 2, Math.floor(scaled));
  return path[index]!.clone().lerp(path[index + 1]!, scaled - index);
}

function pushSafeTriangle(
  mesh: PlantMeshBuffers<'bark'>,
  a: number,
  b: number,
  c: number,
): boolean {
  const ax = mesh.positions[a * 3]!;
  const ay = mesh.positions[a * 3 + 1]!;
  const az = mesh.positions[a * 3 + 2]!;
  const abx = mesh.positions[b * 3]! - ax;
  const aby = mesh.positions[b * 3 + 1]! - ay;
  const abz = mesh.positions[b * 3 + 2]! - az;
  const acx = mesh.positions[c * 3]! - ax;
  const acy = mesh.positions[c * 3 + 1]! - ay;
  const acz = mesh.positions[c * 3 + 2]! - az;
  const cx = aby * acz - abz * acy;
  const cy = abz * acx - abx * acz;
  const cz = abx * acy - aby * acx;
  if (cx * cx + cy * cy + cz * cz <= 1e-16) return false;
  mesh.indices.push(a, b, c);
  return true;
}

function pushSafeQuad(
  mesh: PlantMeshBuffers<'bark'>,
  a: number,
  b: number,
  c: number,
  d: number,
): number {
  let count = 0;
  if (pushSafeTriangle(mesh, a, b, c)) count++;
  if (pushSafeTriangle(mesh, a, c, d)) count++;
  return count;
}

function appendBarkVertex(
  mesh: PlantMeshBuffers<'bark'>,
  position: Three.Vector3,
  normal: Three.Vector3,
  u: number,
  v: number,
  tint: Three.Vector3,
  weight: number,
): number {
  const index = mesh.positions.length / 3;
  const unit = safeNormalize(normal.clone(), UP);
  mesh.positions.push(position.x, position.y, position.z);
  mesh.normals.push(unit.x, unit.y, unit.z);
  mesh.uvs.push(u, v);
  mesh.colors.push(tint.x, tint.y, tint.z);
  mesh.weights.push(clamp(weight, 0, 1));
  return index;
}

/**
 * Sample the exact triangulated trunk surface (ported from ProcThreeTree/src/junction.js).
 */
function sampleTrunkSurface(
  handle: TrunkSurfaceHandle,
  rowInput: number,
  colInput: number,
): { pos: Three.Vector3; normal: Three.Vector3; tint: Three.Vector3 } {
  const { bark, sides, path, startVertex } = handle;
  const maxRow = path.length - 1.001;
  const row = clamp(rowInput, 0, maxRow);
  const turn = Math.floor(colInput / sides);
  let col = colInput - sides * turn;
  if (col < 0) col += sides;
  const r0 = Math.floor(row);
  const c0 = Math.floor(col) % sides;
  const u = col - Math.floor(col);
  const v = row - r0;
  const a = startVertex + r0 * (sides + 1) + c0;
  const b = a + (u > v ? 1 : sides + 1);
  const c = a + sides + 2;
  const w0 = 1 - Math.max(u, v);
  const w1 = Math.abs(u - v);
  const w2 = Math.min(u, v);

  const readVec = (arr: number[]): Three.Vector3 =>
    new Three.Vector3(
      arr[a * 3]! * w0 + arr[b * 3]! * w1 + arr[c * 3]! * w2,
      arr[a * 3 + 1]! * w0 + arr[b * 3 + 1]! * w1 + arr[c * 3 + 1]! * w2,
      arr[a * 3 + 2]! * w0 + arr[b * 3 + 2]! * w1 + arr[c * 3 + 2]! * w2,
    );

  return {
    pos: readVec(bark.positions),
    normal: safeNormalize(readVec(bark.normals), UP),
    tint: readVec(bark.colors),
  };
}

/**
 * Plan a smooth cubic-Bézier branch collar junction against the parent trunk
 * using the trunk's transported surface frame (ported verbatim from ProcThreeTree/src/junction.js).
 */
function createBranchJunction(
  parent: TrunkSurfaceHandle,
  attachmentT: number,
  points: readonly Three.Vector3[],
  radius: number,
  junctionBlend: number,
): BranchJunction | null {
  if (!(attachmentT > 0.05 && attachmentT < 0.97) || junctionBlend < 0.04) return null;
  const { path, sides, bark, startVertex } = parent;
  if (path.length < 4 || points.length < 4) return null;

  const row = attachmentT * (path.length - 1);
  const i = clamp(Math.round(row), 1, path.length - 2);
  const tangent = safeNormalize(path[i + 1]!.clone().sub(path[i - 1]!), UP);

  const readTrunkRadial = (slot: number): Three.Vector3 => {
    const sIdx = Math.floor(slot) % sides;
    const vIdx = (startVertex + i * (sides + 1) + sIdx) * 3;
    return new Three.Vector3(
      bark.positions[vIdx]! - path[i]!.x,
      bark.positions[vIdx + 1]! - path[i]!.y,
      bark.positions[vIdx + 2]! - path[i]!.z,
    );
  };

  const x = readTrunkRadial(0);
  const r =
    (x.length()
      + readTrunkRadial(sides / 2).length()
      + readTrunkRadial(sides / 4).length()
      + readTrunkRadial((3 * sides) / 4).length())
    / 4;

  if (r < 1e-4 || radius > 0.95 * r || radius < 0.06 * r) return null;
  safeNormalize(x, new Three.Vector3(1, 0, 0));
  const y = safeNormalize(tangent.clone().cross(x), FORWARD);

  const blendScale = 0.66 + 0.62 * clamp(junctionBlend, 0, 1);
  const verticalScale = 0.74 + 0.47 * clamp(junctionBlend, 0, 1);
  const maxK = Math.floor((points.length - 1) * 0.6);

  for (let k = 1; k <= maxK; k++) {
    const d = points[k]!.clone().sub(points[0]!);
    const out = d.clone().addScaledVector(tangent, -d.dot(tangent));
    if (out.length() < r + 1.3 * radius) continue;
    safeNormalize(out, x);
    safeNormalize(d, UP);
    const sine = d.dot(out);
    if (sine < 0.27) return null;
    const rise = d.dot(tangent) / sine;
    const pitch = Math.max(1e-4, path[i + 1]!.distanceTo(path[i - 1]!) / 2);
    const centre = row + (r * rise) / pitch;
    if (centre + (1.7 * radius) / (pitch * sine) >= path.length - 1) return null;

    const angle = Math.atan2(out.dot(y), out.dot(x));
    const across = safeNormalize(tangent.clone().cross(out), FORWARD);

    const footprint = (offset: Three.Vector3): [number, number] => {
      const vertical = offset.dot(tangent) - rise * offset.dot(out);
      const bend = Math.asin(clamp((1.47 * blendScale * offset.dot(across)) / r, -0.96, 0.96));
      const collarRow = clamp(
        centre + (vertical * (vertical < 0 ? 1.68 : 1.38) * verticalScale - rise * r * (1 - Math.cos(bend))) / pitch,
        0,
        path.length - 1.001,
      );
      const collarCol = ((angle + bend) * sides) / TAU;
      return [collarRow, collarCol];
    };

    return { parent, k, direction: d, footprint, extra: 5, trunkRadius: r };
  }

  return null;
}

/**
 * Bend the proximal rings of a primary bough smoothly out of the parent trunk
 * using ProcThreeTree's cubic Bézier collar blend (`fitJunction`).
 */
function fitBranchJunction(
  join: BranchJunction,
  startVertex: number,
  sides: number,
  points: readonly Three.Vector3[],
  tileHeight: number,
  junctionBlend: number,
): void {
  const { parent, k, direction, footprint, extra } = join;
  const { bark } = parent;
  const rows = k + extra;
  const point = new Three.Vector3();
  const normal = new Three.Vector3();
  const tint = new Three.Vector3();
  const rootEmbed = 0.09 + 0.05 * clamp(junctionBlend, 0, 1);

  for (let s = 0; s <= sides; s++) {
    const end = startVertex + rows * (sides + 1) + s;
    const tip = new Three.Vector3(
      bark.positions[end * 3]!,
      bark.positions[end * 3 + 1]!,
      bark.positions[end * 3 + 2]!,
    );
    const offset = tip.clone().sub(points[k]!);
    const [footRow, footCol] = footprint(offset);
    const base = sampleTrunkSurface(parent, footRow, footCol);
    const endNormal = new Three.Vector3(
      bark.normals[end * 3]!,
      bark.normals[end * 3 + 1]!,
      bark.normals[end * 3 + 2]!,
    );
    const endTint = new Three.Vector3(
      bark.colors[end * 3]!,
      bark.colors[end * 3 + 1]!,
      bark.colors[end * 3 + 2]!,
    );
    const r = offset.length();
    // Keep the collar root tucked slightly under the trunk bark so ZERO air gap can ever appear.
    const root = base.pos.clone().addScaledVector(base.normal, -rootEmbed * r);
    const a = base.pos.clone().lerp(tip, 0.57);
    a.addScaledVector(base.normal, -a.clone().sub(base.pos).dot(base.normal) + 0.09 * r);
    const len = tip.distanceTo(root);
    const b = tip.clone().addScaledVector(direction, -Math.min(0.38 * len, 1.22 * r));

    for (let j = 0; j < rows; j++) {
      const id = startVertex + j * (sides + 1) + s;
      const t = j / rows;
      const f = 1 - t;
      const w = Three.MathUtils.smoothstep(t, 0.12, 0.93);
      point
        .copy(root)
        .multiplyScalar(f * f * f)
        .addScaledVector(a, 3 * t * f * f)
        .addScaledVector(b, 3 * t * t * f)
        .addScaledVector(tip, t * t * t);
      bark.positions[id * 3] = point.x;
      bark.positions[id * 3 + 1] = point.y;
      bark.positions[id * 3 + 2] = point.z;

      normal.copy(base.normal).lerp(endNormal, w);
      safeNormalize(normal, UP);
      bark.normals[id * 3] = normal.x;
      bark.normals[id * 3 + 1] = normal.y;
      bark.normals[id * 3 + 2] = normal.z;

      tint.copy(base.tint).lerp(endTint, w);
      bark.colors[id * 3] = tint.x;
      bark.colors[id * 3 + 1] = tint.y;
      bark.colors[id * 3 + 2] = tint.z;

      bark.uvs[id * 2] = bark.uvs[end * 2]!;
      bark.uvs[id * 2 + 1] = bark.uvs[end * 2 + 1]! - (f * len) / Math.max(0.05, tileHeight);
      bark.weights[id] = bark.weights[end]! * t;
    }
  }
}

/**
 * Close the distal end of every woody limb with a clean outward-facing tapered tip cap
 * so skeleton mode never displays open hollow pipe ends.
 */
function appendLimbTipCap(
  bark: PlantMeshBuffers<'bark'>,
  lastRingStart: number,
  sides: number,
  tipCenter: Three.Vector3,
  endDir: Three.Vector3,
  endRadius: number,
  vCoord: number,
  tint: Three.Vector3,
  windWeight: number,
): void {
  const apexPos = tipCenter.clone().addScaledVector(endDir, Math.max(0.0025, endRadius * 1.15));
  const apexIdx = appendBarkVertex(bark, apexPos, endDir, 0.5, vCoord + 0.08, tint, windWeight);
  for (let s = 1; s <= sides; s++) {
    pushSafeTriangle(bark, lastRingStart + s - 1, lastRingStart + s, apexIdx);
  }
}

/**
 * Staggered annual branch tiers (ported from ProcThreeTree/src/shoot-layout.js).
 */
function buildBranchTiers(count: number, seed: string): Array<{ t: number; angle: number }> {
  const rng = createAssetRandom(deriveAssetSeed(seed, 'ptt-tiers'));
  const tiers: Array<{ t: number; angle: number }> = [];
  while (tiers.length < count) {
    const start = tiers.length;
    const tierCount = Math.min(count - start, 4 + Math.floor(3 * rng()));
    const phase = TAU * rng();
    for (let i = 0; i < tierCount; i++) {
      const f = (i + 0.5) / tierCount;
      tiers.push({
        t: (start + tierCount * (0.38 + 0.19 * f + 0.09 * rng())) / count,
        angle: phase + (i * TAU) / tierCount,
      });
    }
  }
  return tiers;
}

/**
 * Structural fracture rule (ported from ProcThreeTree/src/conditions.js `fracture()`).
 * Snaps selected scaffold boughs into broken stubs on lightning, storm, dead, or charred trees.
 */
function shouldFractureScaffold(
  condition: ResolvedProcThreeTreeConfig['condition'],
  u: number,
  angle: number,
  rank: number,
): boolean {
  switch (condition) {
    case 'dead':
      return rank < 0.44;
    case 'charred':
      return rank < 0.68;
    case 'lightning':
      return u > 0.74 || Math.sin(angle) > 0.51;
    case 'storm':
      return Math.cos(angle) > 0.28 || u > 0.91;
    default:
      return false;
  }
}

/**
 * Branching, ground-hugging surface roots emerging seamlessly from the trunk flare
 * (ported closely from ProcThreeTree/src/surface-roots.js with flattened underside and mid-root forks).
 */
function appendSurfaceRoots(
  config: ResolvedProcThreeTreeConfig,
  trunkHandle: TrunkSurfaceHandle,
  seed: string,
): void {
  const amount = config.rootExposure * config.rule.surfaceRootStrength;
  if (amount < 0.06 || config.rule.habit === 'mangrove') return;

  const rng = createAssetRandom(deriveAssetSeed(seed, 'ptt-surface-roots'));
  const reliefRng = createAssetRandom(deriveAssetSeed(seed, 'ptt-root-relief'));
  const forkRng = createAssetRandom(deriveAssetSeed(seed, 'ptt-root-forks'));
  const { bark, sides: trunkSides, path, startVertex: trunkStart } = trunkHandle;
  const r = config.radius;
  const count = Math.max(3, Math.min(config.lod === 2 ? 4 : config.rootCount, 10));
  const phase0 = rng() * TAU;
  const lengthScale = clamp(config.rootLength / 3.2, 0.35, 2.0);
  const resScale = clamp(config.woodResolution / 88, 0.65, 1.25);

  // Read actual trunk base ring vertices so roots sprout directly from the flared buttress lobes.
  const rim: Three.Vector3[] = [];
  for (let i = 0; i < trunkSides; i++) {
    const idx = (trunkStart + i) * 3;
    rim.push(new Three.Vector3(bark.positions[idx]!, 0, bark.positions[idx + 2]!));
  }

  // Read trunk base transported radial frame (x = s0, y = tangent × x) for exact normal/tint blending.
  const baseTangent = safeNormalize(path[1]!.clone().sub(path[0]!), UP);
  const baseX = safeNormalize(rim[0]!.clone().sub(new Three.Vector3(path[0]!.x, 0, path[0]!.z)), new Three.Vector3(1, 0, 0));
  const baseY = safeNormalize(baseTangent.clone().cross(baseX), FORWARD);

  function findCollarFoot(direction: Three.Vector3): number {
    let best = -Infinity;
    let foot: Three.Vector3 | null = null;
    for (const v of rim) {
      const len = v.length();
      if (len < 1e-4) continue;
      const alignment = direction.dot(v) / len;
      if (alignment < 0.94) continue;
      const score = len + r * 4.5 * (alignment - 1);
      if (score > best) {
        best = score;
        foot = v;
      }
    }
    if (!foot) return r;
    direction.copy(foot).normalize();
    return foot.length();
  }

  function blendWithTrunk(pos: Three.Vector3, normal: Three.Vector3, tint: Three.Vector3): void {
    if (path.length < 2) return;
    let seg = 0;
    while (seg < path.length - 2 && path[seg + 1]!.y < pos.y) seg++;
    const segSpan = Math.max(1e-4, path[seg + 1]!.y - path[seg]!.y);
    const localT = clamp((pos.y - path[seg]!.y) / segSpan, 0, 0.999);
    const row = seg + localT;
    const centre = path[seg]!.clone().lerp(path[seg + 1]!, localT);
    const out = pos.clone().sub(centre);
    const angle = Math.atan2(out.dot(baseY), out.dot(baseX));
    const col = (angle * trunkSides) / TAU;
    const base = sampleTrunkSurface(trunkHandle, row, col);
    const mix = 1 - Three.MathUtils.smoothstep(pos.distanceTo(base.pos) / Math.max(0.05, r), 0.08, 0.92);
    if (mix <= 1e-4) return;
    tint.lerp(base.tint, mix);
    normal.lerp(base.normal, mix);
    safeNormalize(normal, UP);
  }

  function traceRoot(
    base: Three.Vector3,
    direction: Three.Vector3,
    length: number,
    width: number,
    low: boolean,
    foot: number,
    isFork: boolean,
  ): Array<{ center: Three.Vector3; halfWidth: number; height: number }> {
    const rand = isFork ? forkRng : rng;
    const side = safeNormalize(direction.clone().cross(UP), FORWARD);
    const phase = rand() * TAU;
    const curve = (rand() - 0.5) * 0.24;
    const drift = (rand() - 0.5) * 0.40;
    const baseSegs = isFork ? 6 : config.lod === 0 ? 12 : config.lod === 1 ? 8 : 5;
    const segments = Math.max(4, Math.round(baseSegs * resScale));
    const sides = isFork ? 6 : config.lod === 0 ? 10 : 6;
    const tileH = Math.max(0.18, config.barkScale * 0.95);

    const sections: Array<{ center: Three.Vector3; halfWidth: number; height: number }> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const d = length * t;
      const bend = t * (curve * Math.sin(7 * t + phase) + drift * t + 0.018 * Math.sin(14 * t - phase));
      const center = base
        .clone()
        .addScaledVector(direction, d)
        .addScaledVector(side, length * bend);
      const taper = 0.012 + 0.988 * (1 - 0.49 * t) * Math.sqrt(Math.max(0.001, 1 - Math.pow(t, 5)));
      const swell = 1 + 0.12 * Math.sin(11 * t + phase) + 0.06 * Math.sin(19 * t - phase);
      const shoulder = isFork ? 0 : 1 - Three.MathUtils.smoothstep(d, 0, foot + r * 1.15);
      // Bury the open first ring deeply inside the parent trunk/root.
      const inlet = i === 0 ? (isFork ? 0.38 : 0.52) : 1;
      const halfWidth = Math.max(0.008, width * taper * swell * (1 + 0.56 * shoulder) * inlet);
      const crest = low ? 0.28 + 0.065 * Math.sin(13 * t + phase) : 0.90 + 0.16 * Math.sin(8 * t + phase);
      const rootHeight =
        halfWidth
        * (crest + (low ? 0.14 : 1.25 + 0.45 * config.rule.buttress) * shoulder)
        * (1 - 0.98 * Three.MathUtils.smoothstep(t, 0.54, 1));
      sections.push({ center, halfWidth, height: Math.max(0.003, rootHeight) });
    }

    let distance = 0;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const { center, halfWidth, height: sectionHeight } = sections[i]!;
      const prev = sections[Math.max(0, i - 1)]!;
      const next = sections[Math.min(segments, i + 1)]!;
      if (i > 0) distance += center.distanceTo(prev.center);
      const tangent = next.center.clone().sub(prev.center);
      const tanLen = Math.max(1e-4, tangent.length());
      const slope = (prev.height - next.height) / tanLen;
      tangent.multiplyScalar(1 / tanLen);
      const across = safeNormalize(tangent.clone().cross(UP), FORWARD);
      const earth = (isFork ? 0.24 : Three.MathUtils.smoothstep((distance - foot) / Math.max(0.05, r), -0.3, 1.9) * 0.24);

      for (let j = 0; j <= sides; j++) {
        const a = (TAU * j) / sides;
        // Flattened underside keeps outer edges firmly seated on y = 0 with zero hovering gap.
        const rise = Math.max(0, -Math.cos(a));
        const ridge = 1 + 0.045 * Math.sin(5 * a + t * 5 + phase) + 0.032 * Math.cos(3 * a - t * 8);
        const pos = center.clone().addScaledVector(across, -Math.sin(a) * halfWidth * ridge);
        pos.y = sectionHeight * rise * ridge;

        const normal = across.clone().multiplyScalar(-Math.sin(a) * sectionHeight);
        normal.y = Math.max(0.08 * halfWidth, -Math.cos(a) * halfWidth);
        normal.addScaledVector(tangent, slope * rise * normal.y);
        safeNormalize(normal, UP);

        const shade = (0.46 + 0.50 * rise) * (1 - 0.24 * t);
        const tint = new Three.Vector3(
          (1 - 0.42 * earth) * shade,
          (1 - 0.48 * earth) * shade,
          (1 - 0.56 * earth) * shade,
        );
        if (!isFork && distance < foot + r) {
          blendWithTrunk(pos, normal, tint);
        }

        const idx = appendBarkVertex(
          bark,
          pos,
          normal,
          j / sides + phase,
          distance / tileH + phase,
          tint,
          0,
        );
        if (i > 0 && j > 0) {
          const prevRow = idx - (sides + 1);
          pushSafeQuad(bark, prevRow - 1, prevRow, idx, idx - 1);
        }
      }
    }

    return sections;
  }

  let shallowSlot = 0;
  for (let rootIndex = 0; rootIndex < count; rootIndex++) {
    const angle = phase0 + (rootIndex * TAU) / count + (rng() - 0.5) * (TAU / count) * 0.40;
    const direction = radial(angle);
    const footRadius = findCollarFoot(direction);
    // Start deep inside the trunk base so roots never separate from the bole.
    const start = Math.min(r * 0.36, footRadius * 0.35);
    const base = direction.clone().multiplyScalar(start);
    const foot = Math.max(0.02, footRadius - start);

    if (rootIndex % 3 === 0) shallowSlot = rootIndex + Math.floor(reliefRng() * 3);
    const low = rootIndex === shallowSlot;
    const major = rootIndex % 2 === 0;
    const reach = major ? 0.92 + rng() * 0.95 : 0.26 + rng() * 0.68;
    const length =
      foot + r * (1.25 * lengthScale) * ((0.18 + rng() * 0.22) * Math.min(1, config.flare) + amount * reach);
    const width =
      r * (major ? 0.46 : 0.34) * (0.86 + rng() * 0.28) * (0.88 + 0.20 * config.flare);

    const sections = traceRoot(base, direction, length, width, low, foot, false);

    // Major exposed roots fork laterally mid-run (ProcThreeTree/src/surface-roots.js).
    if (major && amount > 0.16 && config.lod < 2 && sections.length >= 5) {
      const mid = sections.length >> 1;
      const midSec = sections[mid]!;
      const forkAngle = (forkRng() < 0.5 ? 1 : -1) * (0.44 + forkRng() * 0.56);
      const branchDir = safeNormalize(
        sections[mid + 1]!.center.clone().sub(sections[mid - 1]!.center),
        direction,
      ).applyAxisAngle(UP, forkAngle);
      const span = length * (0.26 + 0.24 * forkRng()) * (0.25 + 0.75 * Math.min(1, amount));
      traceRoot(midSec.center, branchDir, span, midSec.halfWidth * 0.72 * Math.sqrt(Math.min(1, amount)), low, 0, true);
    }
  }
}

/**
 * Generates a complete, physically connected 4-level woody skeleton (trunk + root flare +
 * branching surface roots + cubic-Bézier collared primary boughs + embedded secondary forks +
 * closed fine tertiary shoots) faithfully ported from SamG-Coder/ProcThreeTree.
 */
export function buildProcThreeTreeWood(
  config: ResolvedProcThreeTreeConfig,
  seed: string,
): ProcThreeTreeWoodResult {
  const rng = createAssetRandom(deriveAssetSeed(seed, 'ptt-wood'));
  const r = () => rng() * 2 - 1;
  const bark = createPlantMeshBuffers<'bark'>('bark');
  const shoots: WoodShoot[] = [];
  const trunkAnchors: WoodTrunkAnchor[] = [];
  const limbAttachments: LimbAttachmentRecord[] = [];

  const h = config.height;
  const rule = config.rule;
  const habit = rule.habit;
  const phase0 = rng() * TAU;
  const leanAngle = rng() * TAU;
  const resScale = clamp(config.woodResolution / 88, 0.58, 1.28);
  const variation = clamp(config.branchVariation, 0, 1);

  let primaryTrunkHandle: TrunkSurfaceHandle | null = null;

  /**
   * Core organic tapered spline tube builder (ported directly from ProcThreeTree/src/grow.js `limb()`).
   * Guarantees zero floating branches (post-fit collar quads OR recessed parent sockets) and closed tips.
   */
  function buildLimb(
    origin: Three.Vector3,
    delta: Three.Vector3,
    startRadius: number,
    segmentsInput: number,
    sidesInput: number,
    level: 0 | 1 | 2 | 3,
    arch = 0,
    endRatio = 0.08,
    attachmentT?: number,
    parentTrunk?: TrunkSurfaceHandle,
    parentRadius = startRadius * 1.8,
  ): Three.Vector3[] {
    let segments = Math.max(2, segmentsInput);
    let sides = Math.max(3, sidesInput);
    const rough = config.twist * (0.55 + 0.70 * variation) * (level === 0 ? 0.020 : level === 1 ? 0.068 : 0.056);
    const length = Math.max(0.02, delta.length());
    const phase = rng() * TAU;
    const lateral = safeNormalize(
      delta.clone().cross(Math.abs(delta.y) > length * 0.94 ? FORWARD : UP),
      new Three.Vector3(1, 0, 0),
    );

    const points: Three.Vector3[] = [origin.clone()];
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const pt = origin.clone().addScaledVector(delta, t);
      pt.y += length * arch * Math.sin(t * Math.PI);
      pt.addScaledVector(lateral, length * rough * (Math.sin(5 * t + phase) - Math.sin(phase)) * 0.62);
      if (level === 0) {
        pt.addScaledVector(radial(leanAngle + 4.5 * t), length * config.bend * 0.078 * t);
        pt.x += length * (Math.sin(7 * t + phase) - Math.sin(phase)) * 0.018 * config.bend;
      } else {
        const jitter = length * rough * (0.16 + 0.24 * variation) * Math.sin(Math.PI * t);
        pt.x += r() * jitter;
        pt.y += r() * jitter * 0.55;
        pt.z += r() * jitter;
      }
      if (level === 3 && habit === 'weeping') {
        pt.x += Math.sin(t * 9 + phase) * length * 0.024;
      }
      points.push(pt);
    }

    // Smooth control polygon without moving either endpoint.
    if (level < 3 && points.length > 2) {
      const previous = points.map(p => p.clone());
      for (let i = 1; i < segments; i++) {
        points[i]!
          .multiplyScalar(0.48)
          .addScaledVector(previous[i - 1]!, 0.26)
          .addScaledVector(previous[i + 1]!, 0.26);
      }
    }

    // Resample trunk densely with CatmullRomCurve3 for smooth organic fluting, scaled by woodResolution.
    if (level === 0) {
      const curve = new Three.CatmullRomCurve3(points);
      const baseSegs = config.lod === 0 ? 32 : config.lod === 1 ? 18 : 10;
      const baseSides = config.lod === 0 ? 24 : config.lod === 1 ? 14 : 9;
      segments = Math.max(8, Math.round(baseSegs * resScale));
      sides = Math.max(6, Math.round(baseSides * resScale));
      const resampled = curve.getPoints(segments);
      points.splice(0, points.length, ...resampled);
    }

    const circumference = TAU * Math.max(0.005, startRadius);
    const loops = Math.max(1, Math.round(circumference / Math.max(0.18, 0.85 * config.barkScale)));
    const tileHeight = Math.min(1.15 * config.barkScale, Math.max(0.14, circumference * 1.55));

    const join =
      level === 1 && parentTrunk && attachmentT !== undefined && config.lod < 2
        ? createBranchJunction(parentTrunk, attachmentT, points, startRadius, config.junctionBlend)
        : null;
    const extra = join?.extra ?? 0;
    const startVertex = bark.positions.length / 3;

    // Reserve collar rows WITHOUT emitting degenerate quads yet; quads are emitted AFTER fitBranchJunction!
    const placeholderTint = new Three.Vector3(0.9, 0.9, 0.9);
    for (let j = 0; j < extra; j++) {
      for (let s = 0; s <= sides; s++) {
        appendBarkVertex(bark, origin, UP, 0, 0, placeholderTint, 0);
      }
    }

    // For non-collared thick branches (L1/L2), prepend a recessed socket ring buried inside parent;
    // for thin L3 twigs (3-4mm), recess ring 0 directly along -firstDir inside the parent centerline (zero extra tris, zero gap).
    const addRecessedSocket = level > 0 && level < 3 && !join;
    const recessRingZero = level === 3 && !join;
    const axis = new Three.Vector3(1, 0, 0);
    let distance = 0;
    const rootLobes = Math.max(4, Math.min(config.rootCount, 8));
    const buttressAmp =
      level === 0
        ? config.flare * (0.28 + 0.36 * rule.buttress) * (0.55 + 0.65 * config.rootExposure)
        : 0;

    if (recessRingZero) {
      const firstDir = safeNormalize(points[1]!.clone().sub(points[0]!), UP);
      const embedDepth = Math.min(length * 0.12, Math.max(startRadius * 1.15, parentRadius * 0.42));
      points[0] = points[0]!.clone().addScaledVector(firstDir, -embedDepth);
    }

    if (addRecessedSocket) {
      const firstDir = safeNormalize(points[1]!.clone().sub(points[0]!), UP);
      if (Math.abs(axis.dot(firstDir)) > 0.96) {
        axis.copy(Math.abs(firstDir.y) > 0.9 ? FORWARD : UP);
      }
      axis.addScaledVector(firstDir, -axis.dot(firstDir));
      safeNormalize(axis, new Three.Vector3(1, 0, 0));
      const socketOther = safeNormalize(firstDir.clone().cross(axis), FORWARD);
      const embedDepth = Math.min(length * 0.16, Math.max(startRadius * 1.15, parentRadius * 0.42));
      const socketCenter = points[0]!.clone().addScaledVector(firstDir, -embedDepth);
      const socketRadius = Math.max(level === 3 ? 0.0020 : 0.0045, startRadius * 0.88);
      const yFrac0 = clamp(points[0]!.y / Math.max(0.5, h), 0, 1);
      const wind0 = clamp(Math.pow(yFrac0, 1.5) * (0.14 + level * 0.16), 0, 0.85);
      const socketTint = new Three.Vector3(0.76, 0.75, 0.73);

      for (let s = 0; s <= sides; s++) {
        const theta = (s / sides) * TAU;
        const radialDir = new Three.Vector3(
          axis.x * Math.cos(theta) + socketOther.x * Math.sin(theta),
          axis.y * Math.cos(theta) + socketOther.y * Math.sin(theta),
          axis.z * Math.cos(theta) + socketOther.z * Math.sin(theta),
        );
        safeNormalize(radialDir, UP);
        const pos = socketCenter.clone().addScaledVector(radialDir, socketRadius);
        appendBarkVertex(bark, pos, radialDir, (s / sides) * loops, -embedDepth / tileHeight, socketTint, wind0);
      }
    }

    let lastRingStart = startVertex;
    let lastRingRadius = startRadius;
    let lastDir = UP.clone();
    let lastTint = new Three.Vector3(0.86, 0.85, 0.84);
    let lastWind = 0;
    let lastVCoord = 0;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const dir = safeNormalize(
        points[Math.min(i + 1, segments)]!.clone().sub(points[Math.max(0, i - 1)]!),
        UP,
      );
      if (i > 0) distance += points[i]!.distanceTo(points[i - 1]!);
      if (Math.abs(axis.dot(dir)) > 0.96) {
        axis.copy(Math.abs(dir.y) > 0.9 ? FORWARD : UP);
      }
      axis.addScaledVector(dir, -axis.dot(dir));
      safeNormalize(axis, new Three.Vector3(1, 0, 0));
      const other = safeNormalize(dir.clone().cross(axis), FORWARD);

      // Radius profile: natural taper + trunk root flare + species bottle bulge + olive gnarl.
      const baseTaper = Math.pow(1 - t * (1 - endRatio), level === 0 ? 0.86 : 0.92);
      const flareTerm = level === 0 ? 1 + config.flare * 0.52 * Math.pow(1 - t, 4.2) : 1;
      const bottleTerm =
        level === 0 && rule.bottleBulge > 0
          ? 1 + rule.bottleBulge * Math.sin(Math.PI * Math.pow(clamp(t * 1.15), 0.78))
          : 1;
      const oliveGnarl = level <= 1 && habit === 'olive' ? 1 + 0.14 * Math.sin(t * 11 + phase) : 1;
      const ringRadius = Math.max(
        level === 3 ? 0.0022 : 0.005,
        startRadius * baseTaper * flareTerm * bottleTerm * oliveGnarl,
      );

      const yFrac = clamp(points[i]!.y / Math.max(0.5, h), 0, 1);
      const windWeight =
        level === 0
          ? Math.pow(yFrac, 2.2) * 0.16
          : clamp(Math.pow(yFrac, 1.5) * (0.14 + level * 0.16) + t * 0.12 * level, 0, 0.85);

      const ringStart = bark.positions.length / 3;
      const vCoord = distance / tileHeight;

      for (let s = 0; s <= sides; s++) {
        const theta = (s / sides) * TAU;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        let localRadius = ringRadius;
        if (level === 0) {
          const fluteFade = Math.pow(1 - t, 2.6);
          const flute =
            Math.pow(0.5 + 0.5 * Math.cos(theta * rootLobes + phase0 + t * config.twist * 2.2), 1.6)
            * buttressAmp
            * fluteFade;
          const micro = 0.025 * Math.sin(theta * (rootLobes * 2 + 1) - t * 9);
          localRadius *= 1 + flute + micro;
        } else if (level === 1 && habit === 'olive') {
          localRadius *= 1 + 0.09 * Math.sin(theta * 3 + t * 8 + phase);
        }

        const radialDir = new Three.Vector3(
          axis.x * cosT + other.x * sinT,
          axis.y * cosT + other.y * sinT,
          axis.z * cosT + other.z * sinT,
        );
        safeNormalize(radialDir, UP);

        const pos = points[i]!.clone().addScaledVector(radialDir, localRadius);
        const shade =
          (0.86 + 0.12 * clamp(radialDir.y * 0.5 + 0.5, 0, 1))
          * (1 - config.weathering * 0.14 * Math.pow(1 - yFrac, 2));
        const mossPull =
          config.moss * 0.18 * Math.pow(1 - yFrac, 1.8) * clamp(radialDir.y * 0.5 + 0.5, 0, 1);
        const tint = new Three.Vector3(
          clamp(shade * (1 - mossPull * 0.45), 0.38, 1.06),
          clamp(shade * (1 + mossPull * 0.16), 0.38, 1.08),
          clamp(shade * (1 - mossPull * 0.55), 0.35, 1.05),
        );

        const idx = appendBarkVertex(
          bark,
          pos,
          radialDir,
          (s / sides) * loops,
          vCoord,
          tint,
          windWeight,
        );

        // Emit body quads (plus recessed socket bridge when i === 0 && addRecessedSocket).
        // Collar quads (rows 0..extra) are emitted AFTER fitBranchJunction places real 3D coordinates!
        if (s > 0 && (i > 0 || addRecessedSocket)) {
          const prev = idx - (sides + 1);
          pushSafeQuad(bark, prev - 1, prev, idx, idx - 1);
        }

        if (i === segments && s === 0) {
          lastTint = tint;
        }
      }

      if (i === segments) {
        lastRingStart = ringStart;
        lastRingRadius = ringRadius;
        lastDir = dir;
        lastWind = windWeight;
        lastVCoord = vCoord;
      }
    }

    // Fit collar vertices first, THEN emit every collar quad on real non-degenerate coordinates!
    let collarQuadCount = 0;
    if (join) {
      fitBranchJunction(join, startVertex, sides, points, tileHeight, config.junctionBlend);
      for (let j = 1; j <= extra; j++) {
        const rowStart = startVertex + j * (sides + 1);
        for (let s = 1; s <= sides; s++) {
          const idx = rowStart + s;
          const prev = idx - (sides + 1);
          if (pushSafeQuad(bark, prev - 1, prev, idx, idx - 1) > 0) {
            collarQuadCount++;
          }
        }
      }
    }

    // Close distal limb tip cleanly so skeleton mode has zero hollow tubes.
    appendLimbTipCap(bark, lastRingStart, sides, points[segments]!, lastDir, lastRingRadius, lastVCoord, lastTint, lastWind);

    // Record attachment telemetry for L1/L2/L3 branches so tests prove zero floating gaps.
    if (level !== 0) {
      const rootCenter = new Three.Vector3();
      let maxGap = 0;
      const sampleCount = sides;
      for (let s = 0; s < sampleCount; s++) {
        const vIdx = (startVertex + s) * 3;
        const vx = bark.positions[vIdx]!;
        const vy = bark.positions[vIdx + 1]!;
        const vz = bark.positions[vIdx + 2]!;
        rootCenter.x += vx;
        rootCenter.y += vy;
        rootCenter.z += vz;
      }
      rootCenter.multiplyScalar(1 / sampleCount);

      if (join) {
        // Measure every collar root vertex against the nearest centerline point along the curved parent trunk.
        const trunkPath = join.parent.path;
        for (let s = 0; s < sampleCount; s++) {
          const vIdx = (startVertex + s) * 3;
          const vPos = new Three.Vector3(
            bark.positions[vIdx]!,
            bark.positions[vIdx + 1]!,
            bark.positions[vIdx + 2]!,
          );
          let bestDist = Infinity;
          for (let p = 0; p < trunkPath.length - 1; p++) {
            const a = trunkPath[p]!;
            const b = trunkPath[p + 1]!;
            const ab = b.clone().sub(a);
            const lenSq = ab.lengthSq();
            const frac = lenSq > 1e-10 ? clamp(vPos.clone().sub(a).dot(ab) / lenSq, 0, 1) : 0;
            const proj = a.clone().addScaledVector(ab, frac);
            const dist = vPos.distanceTo(proj);
            if (dist < bestDist) bestDist = dist;
          }
          const gap = Math.max(0, bestDist - join.trunkRadius * 1.25);
          if (gap > maxGap) maxGap = gap;
        }
      } else {
        const centerDist = rootCenter.distanceTo(origin);
        maxGap = Math.max(0, centerDist - Math.max(parentRadius, startRadius * 1.35));
      }

      limbAttachments.push({
        level,
        origin: [origin.x, origin.y, origin.z],
        rootRingCenter: [rootCenter.x, rootCenter.y, rootCenter.z],
        parentRadius: join?.trunkRadius ?? parentRadius,
        hasCollar: Boolean(join),
        collarQuadCount,
        maxGapToParent: maxGap,
      });
    }

    if (level === 0 && !primaryTrunkHandle) {
      primaryTrunkHandle = { path: points, sides, loops, startVertex, bark };
    }

    return points;
  }

  // -------------------------------------------------------------------------
  // 1. TRUNK(S) + SPECIALIZED ROOT SYSTEMS (Mangrove stilts, Multi-leader)
  // -------------------------------------------------------------------------
  const trunkTopFrac =
    habit === 'conifer-cone' || habit === 'conifer-araucaria' || habit === 'conifer-sequoia'
      ? 0.96
      : habit === 'conifer-flame'
        ? 0.94
        : habit === 'baobab'
          ? 0.78
          : habit === 'mangrove'
            ? 0.72
            : 0.86;
  const trunkStartY = habit === 'mangrove' ? h * 0.16 : 0;
  const trunkTopRadius =
    habit === 'baobab'
      ? 0.52
      : habit === 'conifer-araucaria' || habit === 'conifer-tabular'
        ? 0.20
        : habit === 'conifer-cone' || habit === 'conifer-flame'
          ? 0.08
          : 0.16;

  const mainTrunk = buildLimb(
    new Three.Vector3(0, trunkStartY, 0),
    new Three.Vector3(0, h * trunkTopFrac - trunkStartY, 0),
    config.radius,
    10,
    12,
    0,
    0,
    trunkTopRadius,
  );

  // Record trunk anchors for cauliflorous species (e.g. jabuticaba).
  for (let i = 0; i < 16; i++) {
    const t = 0.18 + (0.68 * i) / 15;
    const p = samplePath(mainTrunk, t);
    trunkAnchors.push({
      id: `trunk-${i}`,
      position: [p.x, p.y, p.z],
      radius: config.radius * (1 - 0.65 * t),
    });
  }

  const leaders: Array<{ path: Three.Vector3[]; handle: TrunkSurfaceHandle | null; radius: number }> = [
    { path: mainTrunk, handle: primaryTrunkHandle, radius: config.radius },
  ];

  // Multi-stem birch / aspen secondary companion leader
  if (rule.multiLeaderCount > 1 && config.lod < 2) {
    for (let s = 1; s < rule.multiLeaderCount; s++) {
      const a = phase0 + s * 2.45 + r() * 0.4;
      const offset = radial(a).multiplyScalar(config.radius * 0.85);
      const secHeight = h * (0.76 + rng() * 0.14);
      const secDelta = radial(a).multiplyScalar(h * 0.10).add(new Three.Vector3(0, secHeight, 0));
      const secPath = buildLimb(offset, secDelta, config.radius * 0.70, 9, 10, 0, 0, 0.14);
      leaders.push({ path: secPath, handle: null, radius: config.radius * 0.70 });
    }
  }

  // Branching, ground-hugging surface roots radiating smoothly from trunk flare
  if (primaryTrunkHandle) {
    appendSurfaceRoots(config, primaryTrunkHandle, seed);
  }

  // Mangrove arching stilt/prop roots lifting the trunk above water/mud
  if (habit === 'mangrove') {
    const stiltCount = config.lod === 0 ? 11 : config.lod === 1 ? 8 : 5;
    for (let i = 0; i < stiltCount; i++) {
      const a = phase0 + (i * TAU) / stiltCount + r() * 0.25;
      const stiltT = 0.04 + rng() * 0.24;
      const attach = samplePath(mainTrunk, stiltT);
      const reach = h * (0.14 + rng() * 0.14);
      const delta = radial(a).multiplyScalar(reach);
      delta.y = -attach.y;
      buildLimb(
        attach,
        delta,
        config.radius * (0.28 + rng() * 0.14),
        7,
        config.lod === 0 ? 7 : 5,
        1,
        0.34,
        0.38,
        undefined,
        undefined,
        config.radius * (1 - 0.5 * stiltT),
      );
    }
  }

  // -------------------------------------------------------------------------
  // 2. LEVEL 1 (PRIMARY BOUGHS) -> LEVEL 2 (FORKS) -> LEVEL 3 (FINE SHOOTS)
  // -------------------------------------------------------------------------
  const tiers = buildBranchTiers(config.branches, seed);
  let shootCounter = 0;

  for (let i = 0; i < config.branches; i++) {
    const u = config.branches > 1 ? i / (config.branches - 1) : 0.5;
    const tierInfo = tiers[i]!;
    const leader = leaders[i % leaders.length]!;
    const useTieredAngle =
      habit === 'conifer-cone'
      || habit === 'conifer-araucaria'
      || habit === 'conifer-tabular'
      || habit === 'conifer-sequoia'
      || habit === 'conifer-flame';

    const angleJitter = 0.12 + 0.32 * variation;
    const a = useTieredAngle
      ? tierInfo.angle + r() * angleJitter * 0.72
      : phase0 + i * GOLDEN_ANGLE + r() * angleJitter;
    const levelT = useTieredAngle ? u * 0.72 + tierInfo.t * 0.28 : u;
    // Crown gap clusters boughs slightly into stepped botanical tiers for airy sky gaps when high.
    const tierSnap = config.crownGap > 0.32 ? Math.sin(levelT * TAU * 3) * (config.crownGap - 0.30) * 0.045 : 0;
    const attachT = clamp(config.start + (0.96 - config.start) * levelT + tierSnap, 0.08, 0.965);
    const origin = samplePath(leader.path, attachT);
    const asym = 1 + config.asymmetry * 0.30 * Math.sin(a - leanAngle);
    // Crown lobes sculpt radial bough reach into natural 2..9 lobed silhouette masses.
    const lobeFactor = 1 + 0.15 * Math.sin(config.crownLobes * (a - phase0));

    // Species silhouette envelope along trunk height u ∈ [0..1]
    let profileEnv: number;
    if (habit === 'conifer-cone') {
      profileEnv = 0.14 + 0.88 * Math.pow(1 - u, 0.84);
    } else if (habit === 'conifer-flame') {
      profileEnv = Math.pow(Math.sin(Math.PI * Math.pow(clamp(u * 0.95 + 0.04), 0.76)), 0.72) * (1 - 0.16 * u);
    } else if (habit === 'conifer-araucaria') {
      profileEnv = 1.06 - 0.38 * u;
    } else if (habit === 'conifer-tabular') {
      profileEnv = 1.02 - 0.30 * Math.pow(u, 1.2);
    } else if (habit === 'conifer-sequoia') {
      profileEnv = (0.24 + 0.76 * Math.pow(1 - u, 0.64)) * (0.82 + 0.24 * Math.sin(Math.PI * u));
    } else if (habit === 'conifer-pine') {
      profileEnv = 0.54 + 0.52 * Math.sin(Math.PI * (0.18 + 0.74 * u));
    } else if (habit === 'baobab') {
      profileEnv = 1.05 - 0.45 * u;
    } else if (habit === 'banyan') {
      profileEnv = 1.12 - 0.48 * u;
    } else {
      profileEnv = (0.30 + 0.70 * Math.pow(1 - u, 0.42)) * (0.82 + 0.24 * Math.sin(u * Math.PI));
    }

    const effectiveFractureCondition =
      config.species === 'charred-ashwood' && config.condition === 'none'
        ? 'charred'
        : config.species === 'dead-snag' && config.condition === 'none'
          ? 'dead'
          : config.condition;
    const fractured = shouldFractureScaffold(effectiveFractureCondition, u, a, rng());
    const lengthVar = 1 - 0.24 * variation + 0.48 * variation * rng();
    const rawLength = h * config.spread * 0.68 * profileEnv * asym * lobeFactor * lengthVar;
    const length = fractured ? rawLength * (0.34 + 0.24 * rng()) : rawLength;
    const dir = radial(a).multiplyScalar(length);

    // Vertical rise & arch per botanical habit
    let boughArch = 0.08;
    if (habit === 'conifer-cone') {
      dir.y = length * (-0.24 * (1 - u * 0.65) + 0.18 * u);
      boughArch = -0.14 * (1 - u * 0.5);
    } else if (habit === 'conifer-araucaria') {
      dir.y = length * (0.42 - 0.14 * u);
      boughArch = -0.22; // Iconic upturned candelabra dip-then-lift
    } else if (habit === 'conifer-tabular') {
      dir.y = length * (0.04 - 0.02 * u + r() * 0.05);
      boughArch = -0.05;
    } else if (habit === 'conifer-flame') {
      dir.y = length * (1.25 + 0.35 * rng());
      boughArch = 0.04;
    } else if (habit === 'conifer-sequoia') {
      dir.y = length * (-0.16 * (1 - u * 0.65) + 0.14 * u);
      boughArch = -0.10;
    } else if (habit === 'conifer-pine') {
      dir.y = length * (0.20 + 0.22 * u + r() * 0.10);
      boughArch = 0.05;
    } else if (habit === 'weeping') {
      dir.y = length * (0.36 + 0.28 * u + r() * 0.12);
      boughArch = 0.16;
    } else {
      dir.y = length * (0.28 + config.lift * 0.56 + 0.38 * u + r() * (0.08 + 0.14 * variation));
      boughArch = 0.05 + (0.04 + 0.08 * variation) * rng();
    }

    const parentRadiusAtAttach = Math.max(0.014, leader.radius * Math.pow(1 - attachT * (1 - trunkTopRadius), 0.86));
    const boughRadius = Math.max(
      0.012,
      Math.min(
        parentRadiusAtAttach * 0.84,
        config.radius * (0.46 - 0.24 * u) * (habit === 'baobab' ? 1.15 : habit === 'conifer-cone' ? 0.58 : 1),
      ),
    );
    const boughSegs = Math.max(4, Math.round((config.lod === 0 ? 10 : config.lod === 1 ? 6 : 4) * resScale));
    const boughSides = Math.max(4, Math.round((config.lod === 0 ? 9 : config.lod === 1 ? 6 : 4) * resScale));

    const mainBough = buildLimb(
      origin,
      dir,
      boughRadius,
      boughSegs,
      boughSides,
      1,
      boughArch,
      fractured ? 0.42 : 0.16,
      attachT,
      leader.handle ?? undefined,
      parentRadiusAtAttach,
    );

    // Fractured lightning/storm/dead/charred scaffolds snap off as weathered stubs without dependent forks.
    if (fractured) continue;

    // Banyan aerial prop roots descending from major lower limbs
    if (habit === 'banyan' && u < 0.55 && i % 2 === 0 && config.lod < 2) {
      const dropT = 0.45 + rng() * 0.35;
      const dropStart = samplePath(mainBough, dropT);
      const dropDelta = new Three.Vector3(r() * 0.18, -dropStart.y, r() * 0.18);
      buildLimb(dropStart, dropDelta, boughRadius * 0.34, 6, 5, 1, 0.03, 0.55, undefined, undefined, boughRadius * (1 - 0.6 * dropT));
    }

    // Level 2: Secondary forks along the primary bough
    const forkCount = Math.max(
      2,
      Math.round(config.forks * (habit === 'conifer-cone' ? 0.72 + 0.45 * (1 - u) : 0.85 + 0.28 * (1 - u * 0.4))),
    );
    const forkBegin =
      habit === 'conifer-araucaria'
        ? 0.56
        : habit === 'conifer-pine' || habit === 'conifer-tabular'
          ? 0.36
          : 0.28;

    for (let f = 0; f < forkCount; f++) {
      const v = forkCount > 1 ? f / (forkCount - 1) : 1;
      const forkT = forkBegin + (0.98 - forkBegin) * v;
      const forkAnchor = samplePath(mainBough, forkT);
      const isLeaderFork = f === forkCount - 1;
      const sideSign = f % 2 === 0 ? -1 : 1;
      const phi = isLeaderFork
        ? a + r() * (0.08 + 0.16 * variation)
        : a + sideSign * (0.44 + (1 - v) * 0.78 + r() * (0.12 + 0.24 * variation));

      const extension = Math.max(
        h * 0.055,
        length * (0.28 + 0.22 * (1 - v)) * (0.86 + 0.28 * rng()),
      );
      const forkDir = radial(phi).multiplyScalar(
        extension * (habit === 'conifer-flame' ? 0.38 : 0.88),
      );
      if (habit === 'conifer-tabular') {
        forkDir.y = extension * (0.04 + r() * 0.08);
      } else if (habit === 'conifer-cone') {
        forkDir.y = extension * (0.04 + 0.18 * v + r() * 0.10);
      } else if (habit === 'conifer-araucaria') {
        forkDir.y = extension * (0.55 + 0.24 * rng());
      } else if (habit === 'conifer-flame') {
        forkDir.y = extension * (0.95 + 0.30 * rng());
      } else if (habit === 'weeping') {
        forkDir.y = extension * (0.20 + 0.26 * rng());
      } else {
        forkDir.y = extension * (0.34 + config.lift * 0.46 + 0.26 * u + r() * 0.24);
      }

      const boughRadiusAtFork = Math.max(0.008, boughRadius * Math.pow(1 - forkT * 0.84, 0.92));
      const forkRadius = Math.max(0.0055, Math.min(boughRadiusAtFork * 0.82, boughRadius * (0.48 - 0.22 * v)));
      const forkSegs = Math.max(3, Math.round((config.lod === 0 ? 5 : 3) * resScale));
      const forkSides = Math.max(4, Math.round((config.lod === 0 ? 6 : 4) * resScale));
      const secondary = buildLimb(
        forkAnchor,
        forkDir,
        forkRadius,
        forkSegs,
        forkSides,
        2,
        habit === 'weeping' ? 0.18 : -0.02 + r() * 0.08,
        0.18,
        undefined,
        undefined,
        boughRadiusAtFork,
      );

      const clusterCenter = samplePath(secondary, 0.58);
      const lightFactor = 0.70 + 0.32 * rng() + 0.24 * u;

      // Level 3: Dense fine woody shoots/twigs reaching into the foliage crown!
      const shootCount = Math.max(2, config.shoots);
      for (let m = 0; m < shootCount; m++) {
        const isTipShoot = m === shootCount - 1;
        const q = isTipShoot ? 0.96 : (m + 0.65 + r() * 0.18) / shootCount;
        // High crownGap thins a portion of sheltered interior shoots while preserving outer crown tips.
        if (!isTipShoot && v < 0.55 && config.crownGap > 0.35 && rng() < (config.crownGap - 0.30) * 0.55) {
          continue;
        }
        const shootT = clamp(q, 0.18, 0.99);
        const shootOrigin = samplePath(secondary, shootT);
        const shootAngle = isTipShoot
          ? phi + r() * 0.18
          : phi + (m % 2 ? -1 : 1) * (0.68 + 0.42 * (1 - q) + r() * (0.16 + 0.28 * variation));

        const shootLen =
          (0.032 * h + 0.34 * extension)
          * (0.82 + 0.36 * rng())
          * (habit === 'conifer-flame' ? 0.48 : habit === 'conifer-cone' ? 0.42 + 0.52 * (1 - u) : 1);

        const shootStep = radial(shootAngle).multiplyScalar(
          shootLen * (habit === 'conifer-flame' ? 0.48 : habit === 'weeping' ? 0.42 : 0.92),
        );

        if (habit === 'weeping') {
          const whipDrop = Math.min(shootOrigin.y * 0.88, h * config.droop * (0.18 + 0.38 * rng()) * (0.55 + 0.45 * q));
          shootStep.y = -Math.max(0.28, whipDrop);
        } else if (habit === 'conifer-tabular') {
          shootStep.y = shootLen * (0.04 + 0.08 * r());
        } else if (habit === 'conifer-flame') {
          shootStep.y = shootLen * (0.78 + 0.28 * rng());
        } else if (habit === 'conifer-araucaria') {
          shootStep.y = shootLen * (0.48 + 0.24 * rng());
        } else if (habit === 'conifer-cone' || habit === 'conifer-sequoia') {
          shootStep.y = shootLen * (-0.18 + 0.28 * q + 0.16 * u + r() * 0.14);
        } else {
          shootStep.y = shootLen * (0.34 + 0.46 * r() - config.droop * 1.15 + 0.24 * u);
        }

        const forkRadiusAtShoot = Math.max(0.004, forkRadius * Math.pow(1 - shootT * 0.82, 0.92));
        const shootRadius = Math.max(
          config.isConifer ? 0.0045 : 0.0028,
          Math.min(forkRadiusAtShoot * 0.78, forkRadius * 0.26),
        );
        const shootSegs = habit === 'weeping' ? (config.lod === 0 ? 7 : 4) : 3;
        const shootSides = config.lod === 0 ? 4 : 3;

        const shootPath = buildLimb(
          shootOrigin,
          shootStep,
          shootRadius,
          shootSegs,
          shootSides,
          3,
          habit === 'weeping' ? 0.03 : 0.08,
          config.isConifer ? 0.42 : 0.24,
          undefined,
          undefined,
          forkRadiusAtShoot,
        );

        const yNorm = clamp(shootOrigin.y / Math.max(0.5, h), 0, 1);
        shoots.push({
          id: `shoot-${shootCounter++}`,
          points: shootPath,
          radius: shootRadius,
          clusterCenter,
          lightFactor,
          angle: shootAngle,
          isOuter: isTipShoot || v >= 0.55 || u >= 0.55,
          tierFraction: u,
          windBase: clamp(0.18 + yNorm * 0.56 + (isTipShoot ? 0.12 : 0), 0.1, 0.92),
        });
      }
    }
  }

  // Add branching apical crown dome forks so the summit closes into a natural rounded dome.
  const apexBase = samplePath(mainTrunk, 0.94);
  const apexParentRadius = Math.max(0.012, config.radius * Math.pow(1 - 0.94 * (1 - trunkTopRadius), 0.86));
  const apexForks = config.lod === 0 ? 5 : config.lod === 1 ? 4 : 3;
  const subPerApex = config.lod === 0 ? 3 : 2;
  for (let i = 0; i < apexForks; i++) {
    const a = phase0 + (i * TAU) / apexForks + r() * 0.22;
    const isConiferTip = habit === 'conifer-cone' || habit === 'conifer-flame';
    const reach = h * config.spread * (isConiferTip ? 0.07 : 0.22) * (0.82 + 0.32 * rng());
    const rise = h * (habit === 'conifer-tabular' ? 0.06 : isConiferTip ? 0.12 : 0.18) * (0.85 + 0.30 * rng());
    const step = radial(a).multiplyScalar(reach).add(new Three.Vector3(0, rise, 0));
    const apexLimbRadius = Math.max(0.006, Math.min(apexParentRadius * 0.80, config.radius * 0.14));
    const apexLimb = buildLimb(
      apexBase,
      step,
      apexLimbRadius,
      4,
      config.lod === 0 ? 5 : 4,
      2,
      0.08,
      0.26,
      undefined,
      undefined,
      apexParentRadius,
    );
    const summitCluster = samplePath(apexLimb, 0.65);
    for (let s = 0; s < subPerApex; s++) {
      const tAttach = 0.45 + (0.52 * s) / Math.max(1, subPerApex - 1);
      const subOrigin = samplePath(apexLimb, tAttach);
      const subAngle = a + (s - (subPerApex - 1) * 0.5) * 0.72 + r() * 0.22;
      const subLen = h * (isConiferTip ? 0.045 : 0.105) * (0.85 + 0.30 * rng());
      const subStep = radial(subAngle).multiplyScalar(subLen * 0.78).add(new Three.Vector3(0, subLen * 0.72, 0));
      const subParentR = Math.max(0.005, apexLimbRadius * (1 - 0.65 * tAttach));
      const subPath = buildLimb(
        subOrigin,
        subStep,
        Math.max(0.003, Math.min(subParentR * 0.75, config.radius * 0.065)),
        3,
        config.lod === 0 ? 4 : 3,
        3,
        0.06,
        0.26,
        undefined,
        undefined,
        subParentR,
      );
      shoots.push({
        id: `apex-${i}-${s}`,
        points: subPath,
        radius: Math.max(0.003, config.radius * 0.06),
        clusterCenter: summitCluster,
        lightFactor: 1.08,
        angle: subAngle,
        isOuter: true,
        tierFraction: 1,
        windBase: 0.88,
      });
    }
  }

  const canopyCenter = new Three.Vector3(0, h * (config.start + (1 - config.start) * 0.56), 0);

  return {
    bark,
    shoots,
    trunkAnchors,
    trunkPath: mainTrunk,
    canopyCenter,
    limbAttachments,
  };
}
