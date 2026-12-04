import { sampleCubicBezier } from '../../core/geometry/curve';
import {
  TAU,
  addVectors,
  clamp,
  dotProduct,
  normalizeVector,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { woodRadius } from './wood-v7';
import type { WoodBuffers, WoodCurve } from './wood-v7';

export interface ImplicitBranch {
  curve: WoodCurve;
  baseRadius: number;
  tipRadius: number;
  flare: number;
  bulge?: number;
}

interface CurveSegment {
  a: Vector3Tuple;
  b: Vector3Tuple;
  r0: number;
  r1: number;
}

const CUBE_CORNERS: readonly Vector3Tuple[] = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1],
];

const CUBE_EDGES: readonly [number, number][] = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

function sampleBranchSegments(branch: ImplicitBranch): CurveSegment[] {
  const segmentCount = 12;
  const result: CurveSegment[] = [];
  const radiusAt = (t: number) => {
    const bulgeT = clamp((t - 0.06) / 0.62);
    const bottleBulge = branch.bulge ? branch.baseRadius * branch.bulge * Math.pow(Math.sin(Math.PI * bulgeT), 1.6) : 0;
    return woodRadius(branch.baseRadius, branch.tipRadius, t) + branch.baseRadius * branch.flare * Math.pow(1 - t, 8) + bottleBulge;
  };
  for (let index = 0; index < segmentCount; index++) {
    const t0 = index / segmentCount;
    const t1 = (index + 1) / segmentCount;
    result.push({
      a: sampleCubicBezier(branch.curve, t0),
      b: sampleCubicBezier(branch.curve, t1),
      r0: radiusAt(t0),
      r1: radiusAt(t1),
    });
  }
  return result;
}

function smoothMin(first: number, second: number, smoothness: number): number {
  const h = Math.max(smoothness - Math.abs(first - second), 0) / Math.max(smoothness, 1e-8);
  return Math.min(first, second) - h * h * smoothness * 0.25;
}

function pruneDisconnectedTreeIslands(
  field: Float32Array,
  nx: number,
  ny: number,
  nz: number,
  step: number,
): void {
  const plane = nx * ny;
  const total = plane * nz;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let largestIsland: number[] = [];

  for (let start = 0; start < total; start++) {
    if (visited[start] || field[start]! >= 0) continue;
    let head = 0;
    let tail = 1;
    queue[0] = start;
    visited[start] = 1;
    while (head < tail) {
      const current = queue[head++]!;
      const x = current % nx;
      const y = Math.floor(current / nx) % ny;
      const z = Math.floor(current / plane);
      const neighbors = [
        x > 0 ? current - 1 : -1,
        x < nx - 1 ? current + 1 : -1,
        y > 0 ? current - nx : -1,
        y < ny - 1 ? current + nx : -1,
        z > 0 ? current - plane : -1,
        z < nz - 1 ? current + plane : -1,
      ];
      for (const next of neighbors) {
        if (next >= 0 && !visited[next] && field[next]! < 0) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
    }
    if (tail > largestIsland.length) {
      largestIsland = Array.from(queue.subarray(0, tail));
    }
  }

  if (largestIsland.length) {
    visited.fill(0);
    for (const cell of largestIsland) visited[cell] = 1;
    for (let index = 0; index < total; index++) {
      if (field[index]! < 0 && !visited[index]) {
        field[index] = Math.max(step * 0.25, -field[index]!);
      }
    }
  }
}

/** Narrow-band smooth union of tapered sampled curves, extracted using surface nets.
 * Bounded resolution: intended for the trunk, roots and primary branches, not fine twigs.
 */
export function appendFusedWood(
  mesh: WoodBuffers,
  branches: readonly ImplicitBranch[],
  resolution: number,
  blend: number,
  barkScale: number,
): void {
  if (!branches.length) return;

  const groups = branches.map(sampleBranchSegments);
  const lo: Vector3Tuple = [Infinity, Infinity, Infinity];
  const hi: Vector3Tuple = [-Infinity, -Infinity, -Infinity];
  for (const group of groups) {
    for (const segment of group) {
      const radius = Math.max(segment.r0, segment.r1) + blend;
      for (let axis = 0; axis < 3; axis++) {
        lo[axis] = Math.min(lo[axis]!, segment.a[axis]! - radius, segment.b[axis]! - radius);
        hi[axis] = Math.max(hi[axis]!, segment.a[axis]! + radius, segment.b[axis]! + radius);
      }
    }
  }

  const step = Math.max(0.012, Math.max(...subtractVectors(hi, lo)) / Math.max(24, Math.min(112, resolution)));
  const margin = step * 3;
  for (let axis = 0; axis < 3; axis++) {
    lo[axis] = lo[axis]! - margin;
    hi[axis] = hi[axis]! + margin;
  }

  const size = subtractVectors(hi, lo).map(value => Math.ceil(value / step) + 1);
  const nx = size[0]!;
  const ny = size[1]!;
  const nz = size[2]!;
  const plane = nx * ny;
  const total = plane * nz;
  const index = (x: number, y: number, z: number) => x + y * nx + z * plane;

  const field = new Float32Array(total).fill(1e4);
  const local = new Float32Array(total).fill(1e4);

  for (const group of groups) {
    const touched: number[] = [];
    for (const segment of group) {
      const direction = subtractVectors(segment.b, segment.a);
      const lengthSquared = Math.max(1e-12, dotProduct(direction, direction));
      const radius = Math.max(segment.r0, segment.r1, step * 1.05) + blend + step * 2;
      const lower = segment.a.map((value, axis) =>
        Math.max(0, Math.floor((Math.min(value, segment.b[axis]!) - radius - lo[axis]!) / step)),
      );
      const upper = segment.a.map((value, axis) =>
        Math.min(size[axis]! - 1, Math.ceil((Math.max(value, segment.b[axis]!) + radius - lo[axis]!) / step)),
      );
      for (let z = lower[2]!; z <= upper[2]!; z++) {
        for (let y = lower[1]!; y <= upper[1]!; y++) {
          for (let x = lower[0]!; x <= upper[0]!; x++) {
            const point: Vector3Tuple = [lo[0] + x * step, lo[1] + y * step, lo[2] + z * step];
            const delta = subtractVectors(point, segment.a);
            const t = clamp(dotProduct(delta, direction) / lengthSquared);
            const distance =
              Math.hypot(...subtractVectors(delta, scaleVector(direction, t)))
              - Math.max(step * 1.05, segment.r0 + (segment.r1 - segment.r0) * t);
            const cell = index(x, y, z);
            if (distance < local[cell]!) {
              if (local[cell] === 1e4) touched.push(cell);
              local[cell] = distance;
            }
          }
        }
      }
    }
    for (const cell of touched) {
      field[cell] = smoothMin(field[cell]!, local[cell]!, blend);
      local[cell] = 1e4;
    }
  }

  // Roots meet the ground plane instead of leaving a spherical trunk cap below them.
  for (let y = 0; y < ny; y++) {
    const floor = -(lo[1] + y * step);
    if (floor <= -step) continue;
    for (let z = 0; z < nz; z++) {
      for (let x = 0; x < nx; x++) {
        const cell = index(x, y, z);
        field[cell] = Math.max(field[cell]!, floor);
      }
    }
  }

  // Thin root tips must be resolved by the grid. Remove disconnected negative islands
  // only when the first curve is an upright trunk; multi-stem shrubs retain all components.
  const firstBranch = branches[0]!;
  const isUprightTree =
    Math.abs(firstBranch.curve[0][1]) < 1e-8 && firstBranch.curve[3][1] > 2 * firstBranch.baseRadius;
  if (isUprightTree) {
    pruneDisconnectedTreeIslands(field, nx, ny, nz, step);
  }

  const vertexIds = new Int32Array(total).fill(-1);
  const vertices: Vector3Tuple[] = [];
  const normals: Vector3Tuple[] = [];

  function sampleGradient(x: number, y: number, z: number): Vector3Tuple {
    return [
      field[index(Math.min(nx - 1, x + 1), y, z)]! - field[index(Math.max(0, x - 1), y, z)]!,
      field[index(x, Math.min(ny - 1, y + 1), z)]! - field[index(x, Math.max(0, y - 1), z)]!,
      field[index(x, y, Math.min(nz - 1, z + 1))]! - field[index(x, y, Math.max(0, z - 1))]!,
    ];
  }

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const cornerValues = CUBE_CORNERS.map(corner => field[index(x + corner[0], y + corner[1], z + corner[2])]!);
        if (cornerValues.every(value => value >= 0) || cornerValues.every(value => value < 0)) continue;
        let position: Vector3Tuple = [0, 0, 0];
        let normal: Vector3Tuple = [0, 0, 0];
        let crossingCount = 0;
        for (const [ia, ib] of CUBE_EDGES) {
          const a = cornerValues[ia]!;
          const b = cornerValues[ib]!;
          if ((a < 0) === (b < 0)) continue;
          const ca = CUBE_CORNERS[ia]!;
          const cb = CUBE_CORNERS[ib]!;
          const t = clamp(a / (a - b));
          position = addVectors(position, addVectors(ca, scaleVector(subtractVectors(cb, ca), t)));
          const ga = sampleGradient(x + ca[0], y + ca[1], z + ca[2]);
          const gb = sampleGradient(x + cb[0], y + cb[1], z + cb[2]);
          normal = addVectors(normal, addVectors(scaleVector(ga, 1 - t), scaleVector(gb, t)));
          crossingCount++;
        }
        if (!crossingCount) continue;
        const vertexPosition = addVectors(lo, scaleVector(addVectors([x, y, z], scaleVector(position, 1 / crossingCount)), step));
        vertexIds[index(x, y, z)] = vertices.length;
        vertices.push(vertexPosition);
        normals.push(normalizeVector(normal));
      }
    }
  }

  const trunkHeight = firstBranch.curve[3][1] - firstBranch.curve[0][1];

  function emitQuad(indices: number[], isPositive: boolean): void {
    if (indices.some(id => id < 0)) return;
    if (!isPositive) indices.reverse();
    const faceNormal = normalizeVector(
      indices.reduce<Vector3Tuple>((sum, id) => addVectors(sum, normals[id]!), [0, 0, 0]),
    );
    const axis =
      Math.abs(faceNormal[0]) > Math.abs(faceNormal[1]) && Math.abs(faceNormal[0]) > Math.abs(faceNormal[2])
        ? 0
        : Math.abs(faceNormal[1]) > Math.abs(faceNormal[2])
          ? 1
          : 2;
    const startVertex = mesh.positions.length / 3;
    const center = scaleVector(
      indices.reduce<Vector3Tuple>((sum, id) => addVectors(sum, vertices[id]!), [0, 0, 0]),
      0.25,
    );
    const t = clamp(center[1] / Math.max(trunkHeight, 1e-6));
    const axisCenter = sampleCubicBezier(firstBranch.curve, t);
    const isCylindricalTrunk =
      isUprightTree
      && center[1] > firstBranch.baseRadius * 0.35
      && t < 0.55
      && Math.hypot(center[0] - axisCenter[0], center[2] - axisCenter[2]) < firstBranch.baseRadius * 1.5;

    const angles = indices.map(id => {
      const point = vertices[id]!;
      const curveCenter = sampleCubicBezier(firstBranch.curve, clamp(point[1] / Math.max(trunkHeight, 1e-6)));
      return Math.atan2(point[2] - curveCenter[2], point[0] - curveCenter[0]) / TAU;
    });
    const baseAngle = angles[0]!;
    const repeats = Math.max(1, Math.round(TAU * firstBranch.baseRadius * barkScale));

    // Cylindrical trunk chart with local seam unwrapping; other surfaces use dominant projection.
    for (let corner = 0; corner < indices.length; corner++) {
      const id = indices[corner]!;
      const point = vertices[id]!;
      const normal = normals[id]!;
      mesh.positions.push(...point);
      mesh.normals.push(...normal);
      const unwrappedAngle = angles[corner]! - Math.round(angles[corner]! - baseAngle);
      mesh.uvs.push(
        isCylindricalTrunk ? unwrappedAngle * repeats : (axis === 0 ? point[2] : point[0]) * barkScale,
        isCylindricalTrunk ? point[1] * barkScale : (axis === 1 ? point[2] : point[1]) * barkScale,
      );
      const tint = 0.88 + 0.12 * clamp((point[1] - lo[1]) * 0.8);
      mesh.colors.push(tint, tint, tint);
      mesh.weights.push(0);
    }
    mesh.indices.push(startVertex, startVertex + 1, startVertex + 2, startVertex, startVertex + 2, startVertex + 3);
  }

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const cell = index(x, y, z);
        const isNegative = field[cell]! < 0;
        if (isNegative !== (field[cell + 1]! < 0)) {
          emitQuad([vertexIds[index(x, y - 1, z - 1)]!, vertexIds[index(x, y, z - 1)]!, vertexIds[index(x, y, z)]!, vertexIds[index(x, y - 1, z)]!], isNegative);
        }
        if (isNegative !== (field[cell + nx]! < 0)) {
          emitQuad([vertexIds[index(x - 1, y, z - 1)]!, vertexIds[index(x - 1, y, z)]!, vertexIds[index(x, y, z)]!, vertexIds[index(x, y, z - 1)]!], isNegative);
        }
        if (isNegative !== (field[cell + plane]! < 0)) {
          emitQuad([vertexIds[index(x - 1, y - 1, z)]!, vertexIds[index(x, y - 1, z)]!, vertexIds[index(x, y, z)]!, vertexIds[index(x - 1, y, z)]!], isNegative);
        }
      }
    }
  }
}
