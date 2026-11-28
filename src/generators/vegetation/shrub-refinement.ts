import { appendMeshVertex } from '../../core/geometry/mesh';
import {
  addVectors,
  clamp,
  crossProduct,
  normalizeVector,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ShrubRecipe, ShrubType } from '../../model/assets/shrub';
import type { PlantMesh, Vec } from './cartoon-geometry';

/** Keep the primary shoots and replace redundant distal splits with longer leafy shoots. */
export function refinedBranchCount(type: ShrubType, level: number): number {
  if (level === 1) return type === 'hydrangea' ? 3 : type === 'upright' ? 4 : 5;
  return level === 2 ? 2 : 1;
}

export function refinedAttachment(level: number, index: number, count: number, baseFill: number): number {
  const fraction = (index + 0.5) / count;
  return level === 1 ? 0.035 + 0.91 * Math.pow(fraction, 1 + baseFill * 0.8) : 0.16 + 0.78 * fraction;
}

export function refinedLeafDetail(recipe: ShrubRecipe, leafLength: number, cartoonDetail: number): number {
  const isHighDetail = recipe.refinement?.detail === 'high';
  if (recipe.lod > 0) return 1;
  if (recipe.parameters.type === 'hydrangea') return isHighDetail ? 8 : 4;
  if (recipe.style === 'cartoon') return Math.max(2, Math.round(cartoonDetail / (isHighDetail ? 4 : 7)));
  if (recipe.style === 'toon') return isHighDetail ? 3 : 2;
  return isHighDetail ? 4 : leafLength < 0.095 ? 2 : 3;
}

export function refinedLeafPigment(tint: number, position: Vec, height: number): number {
  const exposure = clamp(position[1] / Math.max(height, 0.001));
  // Muted interior leaves, younger and warmer outer tips; no per-face noise.
  return tint * (0.80 + 0.20 * exposure);
}

/** Four broad, individually curved sepals. Each has a central ridge and a cupped tip.
 * The same organ is used by the geometry renderer and the distant CPU atlas.
 */
export function appendHydrangeaFloret(
  mesh: PlantMesh,
  center: Vec,
  axis: Vec,
  diameter: number,
  color: Vec,
  rotation: number,
  highDetail: boolean,
): void {
  const normal = normalizeVector(axis, 1e-9);
  const right = normalizeVector(crossProduct(normal, Math.abs(normal[1]) > 0.93 ? [1, 0, 0] : [0, 1, 0]), 1e-9);
  const up = normalizeVector(crossProduct(normal, right), 1e-9);

  for (let petal = 0; petal < 4; petal++) {
    const angle = rotation + (petal * Math.PI) / 2;
    const direction = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(up, Math.sin(angle)));
    const side = normalizeVector(crossProduct(normal, direction), 1e-9);
    const point = (length: number, width: number, height: number): Vec =>
      addVectors(
        center,
        addVectors(
          scaleVector(direction, diameter * length),
          addVectors(scaleVector(side, diameter * width), scaleVector(normal, diameter * height)),
        ),
      );

    const start = appendMeshVertex(mesh, point(0.035, 0, 0), normal, 0.5, 0, scaleVector(color, 0.73), 0);
    const left = appendMeshVertex(
      mesh,
      point(0.29, -0.22, 0.03),
      normalizeVector(addVectors(normal, scaleVector(side, -0.28)), 1e-9),
      0,
      0.55,
      color,
      0.25,
    );
    const ridge = appendMeshVertex(mesh, point(0.31, 0, 0.11), normal, 0.5, 0.60, scaleVector(color, 1.05), 0.30);
    const rightVertex = appendMeshVertex(
      mesh,
      point(0.29, 0.22, 0.03),
      normalizeVector(addVectors(normal, scaleVector(side, 0.28)), 1e-9),
      1,
      0.55,
      color,
      0.25,
    );
    const tip = appendMeshVertex(
      mesh,
      point(0.51, 0, 0.07),
      normalizeVector(addVectors(normal, scaleVector(direction, 0.22)), 1e-9),
      0.5,
      1,
      scaleVector(color, 0.95),
      0.40,
    );

    mesh.indices.push(start, left, ridge, start, ridge, rightVertex, left, tip, ridge, ridge, tip, rightVertex);
    if (highDetail) {
      const shoulderLeft = appendMeshVertex(mesh, point(0.43, -0.15, 0.06), normal, 0.12, 0.82, color, 0.36);
      const shoulderRight = appendMeshVertex(mesh, point(0.43, 0.15, 0.06), normal, 0.88, 0.82, color, 0.36);
      mesh.indices.splice(
        mesh.indices.length - 6,
        6,
        left,
        shoulderLeft,
        ridge,
        shoulderLeft,
        tip,
        ridge,
        ridge,
        tip,
        shoulderRight,
        ridge,
        shoulderRight,
        rightVertex,
      );
    }
  }

  const top = appendMeshVertex(mesh, addVectors(center, scaleVector(normal, diameter * 0.08)), normal, 0.5, 0.5, scaleVector(color, 0.58), 0.08);
  const ring: number[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    ring.push(
      appendMeshVertex(
        mesh,
        addVectors(
          center,
          addVectors(scaleVector(right, diameter * 0.065 * Math.cos(angle)), scaleVector(up, diameter * 0.065 * Math.sin(angle))),
        ),
        normal,
        0.5,
        0.1,
        scaleVector(color, 0.70),
        0,
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    mesh.indices.push(top, ring[i]!, ring[(i + 1) % 4]!);
  }
}

/** A tapered petiole bridges the attachment and leaf blade, rather than floating the blade. */
export function appendShrubPetiole(
  mesh: PlantMesh,
  position: Vec,
  direction: Vec,
  normal: Vec,
  length: number,
  width: number,
  color: Vec,
): Vec {
  const end = addVectors(position, scaleVector(direction, length));
  const side = normalizeVector(crossProduct(direction, normal), 1e-9);
  const halfWidth = Math.min(width * 0.045, length * 0.16);
  const base = mesh.positions.length / 3;
  const points: Vec[] = [
    addVectors(position, scaleVector(side, -halfWidth)),
    addVectors(position, scaleVector(side, halfWidth)),
    addVectors(end, scaleVector(side, halfWidth * 0.5)),
    addVectors(end, scaleVector(side, -halfWidth * 0.5)),
  ];
  const faceNormal = normalizeVector(crossProduct(subtractVectors(points[1]!, points[0]!), subtractVectors(points[2]!, points[0]!)), 1e-9);
  for (const [index, point] of points.entries()) {
    appendMeshVertex(mesh, point, faceNormal, 0.5, index < 2 ? 0 : 0.15, scaleVector(color, 0.68), index < 2 ? 0 : 0.08);
  }
  mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  return end;
}

/** Three bands of deterministic occupancy targets. No mass is emitted; these are search targets only. */
export function shrubFillTargets(recipe: ShrubRecipe, phase: number): Vec[] {
  const { parameters, refinement } = recipe;
  if (!refinement || refinement.crownFill === 0) return [];

  const count = Math.max(
    1,
    Math.round(parameters.stemCount * refinement.crownFill * (parameters.type === 'hydrangea' ? 0.65 : 1.4)),
  );
  const targets: Vec[] = [];
  const levels =
    parameters.type === 'spreading'
      ? [0.14, 0.31, 0.54]
      : parameters.type === 'upright'
        ? [0.23, 0.51, 0.79]
        : [0.19, 0.48, 0.77];

  for (const [band, height] of levels.entries()) {
    for (let i = 0; i < count; i++) {
      const angle = phase + band * 0.78 + (i * Math.PI * 2) / count;
      if (parameters.type === 'hedge') {
        const x = ((i + 0.5) / count - 0.5) * parameters.width * 0.91;
        const z = (i % 2 === 0 ? -1 : 1) * parameters.depth * 0.40;
        targets.push([x, height * parameters.height, z]);
      } else {
        const radius =
          parameters.type === 'upright'
            ? 0.84
            : parameters.type === 'spreading'
              ? 0.90
              : band === 1
                ? 0.88
                : 0.72;
        targets.push([
          Math.cos(angle) * parameters.width * 0.5 * radius,
          height * parameters.height,
          Math.sin(angle) * parameters.depth * 0.5 * radius,
        ]);
      }
    }
  }
  return targets;
}
