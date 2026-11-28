import {
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  addVectors,
  crossProduct,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';

export type PlantMesh = PlantMeshBuffers<'bark' | 'foliage' | 'flowers'>;
export type Vec = Vector3Tuple;

export const GOLDEN = GOLDEN_ANGLE;
export const add = addVectors;
export const scale = scaleVector;
export const plantMesh = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>;
export const linearColor = srgbHexToLinear;

export function crownPoint(
  center: Vec,
  radii: Vec,
  theta: number,
  angle: number,
  phase: number,
  irregularity: number,
): Vec {
  const ripple =
    1
    + irregularity
      * Math.sin(theta) ** 2
      * (0.10 * Math.cos(5 * angle + phase + theta) + 0.065 * Math.sin(9 * angle - phase + theta * 3));
  return addVectors(center, [
    radii[0] * Math.sin(theta) * Math.cos(angle) * ripple,
    radii[1] * Math.cos(theta),
    radii[2] * Math.sin(theta) * Math.sin(angle) * ripple,
  ]);
}

/** Closed rounded lobed volume, no flat cards. Color follows height for readable cartoon masses. */
export function crownVolume(
  mesh: PlantMesh,
  center: Vec,
  radii: Vec,
  color: Vec,
  phase: number,
  irregularity: number,
  detail: number,
): void {
  const rings = detail;
  const segments = detail * 2;
  const start = mesh.positions.length / 3;
  const surface = (theta: number, angle: number): Vec => crownPoint(center, radii, theta, angle, phase, irregularity);

  const top = appendMeshVertex(mesh, surface(0, 0), [0, 1, 0], 0.5, 1, scaleVector(color, 1.15), 0.28);
  for (let ring = 1; ring < rings; ring++) {
    for (let segment = 0; segment <= segments; segment++) {
      const theta = (Math.PI * ring) / rings;
      const angle = ((segment % segments) * 2 * Math.PI) / segments;
      const point = surface(theta, angle);
      const delta = 0.001;
      const normal = normalizeVector(
        crossProduct(
          subtractVectors(surface(theta, angle + delta), surface(theta, angle - delta)),
          subtractVectors(surface(theta + delta, angle), surface(theta - delta, angle)),
        ),
        1e-9,
      );
      appendMeshVertex(
        mesh,
        point,
        normal,
        segment / segments,
        1 - ring / rings,
        scaleVector(color, 0.72 + 0.42 * ((1 + Math.cos(theta)) / 2)),
        0.28,
      );
    }
  }

  for (let segment = 0; segment < segments; segment++) {
    mesh.indices.push(top, start + 1 + segment + 1, start + 1 + segment);
  }
  for (let ring = 0; ring < rings - 2; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = start + 1 + ring * (segments + 1) + segment;
      const b = a + segments + 1;
      mesh.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const bottom = appendMeshVertex(mesh, surface(Math.PI, 0), [0, -1, 0], 0.5, 0, scaleVector(color, 0.72), 0.28);
  const lastRow = start + 1 + (rings - 2) * (segments + 1);
  for (let segment = 0; segment < segments; segment++) {
    mesh.indices.push(lastRow + segment, lastRow + segment + 1, bottom);
  }
}

/** Curved leaf/petal: center ridge and tapered pointed perimeter, separate from the crown surface. */
export function leaf(
  mesh: PlantMesh,
  base: Vec,
  direction: Vec,
  normal: Vec,
  length: number,
  width: number,
  color: Vec,
  bend = 0.16,
): void {
  const forward = normalizeVector(direction, 1e-9);
  const side = normalizeVector(crossProduct(forward, normal), 1e-9);
  const up = normalizeVector(crossProduct(side, forward), 1e-9);
  const start = mesh.positions.length / 3;

  appendMeshVertex(mesh, base, up, 0.5, 0, scaleVector(color, 0.87), 0);
  for (const [t, breadth] of [
    [0.28, 0.78],
    [0.62, 1],
    [0.84, 0.64],
  ] as const) {
    for (const u of [-1, 0, 1]) {
      const ridge = length * bend * Math.sin(Math.PI * t) * (1 - 0.72 * Math.abs(u));
      const position = addVectors(
        base,
        addVectors(
          scaleVector(forward, length * t),
          addVectors(scaleVector(side, width * 0.5 * breadth * u), scaleVector(up, ridge)),
        ),
      );
      const leafNormal = normalizeVector(addVectors(up, scaleVector(side, -u * bend * 0.8)), 1e-9);
      appendMeshVertex(mesh, position, leafNormal, (u + 1) / 2, t, scaleVector(color, u === 0 ? 1.11 : 0.94), t * 0.65);
    }
  }

  const tip = appendMeshVertex(
    mesh,
    addVectors(base, addVectors(scaleVector(forward, length), scaleVector(up, -length * bend * 0.20))),
    up,
    0.5,
    1,
    color,
    0.70,
  );
  mesh.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
  appendQuadGridIndices(mesh, start + 1, 2, 2);
  mesh.indices.push(start + 7, start + 8, tip, start + 8, start + 9, tip);
}

export function blossom(mesh: PlantMesh, center: Vec, normal: Vec, size: number, color: Vec, lobes = 5): void {
  const forward = normalizeVector(normal, 1e-9);
  const right = normalizeVector(crossProduct(Math.abs(forward[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], forward), 1e-9);
  const up = crossProduct(forward, right);
  for (let lobe = 0; lobe < lobes; lobe++) {
    const angle = (lobe * Math.PI * 2) / lobes;
    const petalDirection = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(up, Math.sin(angle)));
    leaf(mesh, center, petalDirection, forward, size * 0.55, size * 0.43, color, 0.20);
  }
  crownVolume(
    mesh,
    addVectors(center, scaleVector(forward, size * 0.04)),
    [size * 0.12, size * 0.10, size * 0.12],
    srgbHexToLinear('#e9b64d'),
    0,
    0,
    4,
  );
}

export function surfaceLeaves(
  mesh: PlantMesh,
  center: Vec,
  radii: Vec,
  count: number,
  length: number,
  color: Vec,
  phase: number,
  irregularity: number,
): void {
  for (let index = 0; index < count; index++) {
    const y = 1 - (2 * (index + 0.5)) / count;
    const angle = index * GOLDEN_ANGLE + phase;
    const radial = Math.sqrt(Math.max(0, 1 - y * y));
    const unitNormal: Vec = [radial * Math.cos(angle), y, radial * Math.sin(angle)];
    const normal = normalizeVector([unitNormal[0] / radii[0], unitNormal[1] / radii[1], unitNormal[2] / radii[2]], 1e-9);
    const point = addVectors(crownPoint(center, radii, Math.acos(y), angle, phase, irregularity), scaleVector(normal, length * 0.035));
    const tangent = normalizeVector(crossProduct(Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], normal), 1e-9);
    const down = crossProduct(tangent, normal);
    const orientation = addVectors(scaleVector(down, 0.85), scaleVector(tangent, 0.58 * Math.sin(index * 2.1)));
    leaf(
      mesh,
      point,
      orientation,
      normal,
      length * (0.82 + 0.18 * Math.sin(index * 3.3 + phase)),
      length * 0.64,
      scaleVector(color, 0.77 + 0.35 * (0.5 + 0.5 * Math.cos(index * 2.7))),
      0.24,
    );
  }
}
