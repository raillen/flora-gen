/**
 * Renderer-agnostic botanical plant graph representation (FG-016).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

export const PLANT_ORGAN_KINDS = [
  'leaf',
  'needle',
  'flower',
  'bud',
  'fruit',
  'frond',
] as const;

export type PlantOrganKind = typeof PLANT_ORGAN_KINDS[number];

export type QuaternionTuple = readonly [number, number, number, number];
export type GraphVectorTuple = readonly [number, number, number];

export interface BotanicalAxis {
  readonly id: string;
  readonly parentId: string | null;
  readonly order: number;
  /** Packed XYZ coordinates in meters (length === pointCount * 3). */
  readonly points: Float32Array;
  /** Radius in meters for each centerline point (length === pointCount). */
  readonly radii: Float32Array;
  /** Normalized biological maturity in [0, 1]. */
  readonly age: number;
  /** Normalized structural stiffness in [0, 1] for wind and physics weighting. */
  readonly stiffness: number;
}

export interface OrganAnchor {
  readonly id: string;
  readonly axisId: string;
  readonly kind: PlantOrganKind;
  /** Normalized arc parameter along the host axis in [0, 1]. */
  readonly t: number;
  /** Unit quaternion [x, y, z, w] defining local organ orientation. */
  readonly orientation: QuaternionTuple;
  /** Uniform organ scale factor in meters/relative units (> 0). */
  readonly scale: number;
}

export interface PlantGraph {
  readonly speciesId: string;
  readonly seed: string;
  readonly rootIds: readonly string[];
  readonly axes: readonly BotanicalAxis[];
  readonly organs: readonly OrganAnchor[];
}

export interface PlantGraphBounds {
  readonly min: GraphVectorTuple;
  readonly max: GraphVectorTuple;
  readonly dimensions: GraphVectorTuple;
}

export interface PlantGraphSummary {
  readonly axisCount: number;
  readonly rootCount: number;
  readonly maxOrder: number;
  readonly totalAxisLength: number;
  readonly organCount: number;
  readonly organCountsByKind: Readonly<Record<PlantOrganKind, number>>;
  readonly bounds: PlantGraphBounds;
}

export interface PlantGraphValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function computeAxisLength(axis: BotanicalAxis): number {
  const pointCount = axis.radii.length;
  let total = 0;
  for (let index = 1; index < pointCount; index++) {
    const prevOffset = (index - 1) * 3;
    const currOffset = index * 3;
    const dx = (axis.points[currOffset] ?? 0) - (axis.points[prevOffset] ?? 0);
    const dy = (axis.points[currOffset + 1] ?? 0) - (axis.points[prevOffset + 1] ?? 0);
    const dz = (axis.points[currOffset + 2] ?? 0) - (axis.points[prevOffset + 2] ?? 0);
    total += Math.hypot(dx, dy, dz);
  }
  return total;
}

function hasParentCycle(
  startAxisId: string,
  axisMap: ReadonlyMap<string, BotanicalAxis>,
): boolean {
  const visited = new Set<string>();
  let current: string | null = startAxisId;
  while (current !== null) {
    if (visited.has(current)) return true;
    visited.add(current);
    const axis = axisMap.get(current);
    if (!axis) return false;
    current = axis.parentId;
  }
  return false;
}

/** Validates structural, topological, and numerical invariants of a PlantGraph. */
export function validatePlantGraph(graph: PlantGraph): PlantGraphValidationResult {
  const errors: string[] = [];

  if (!graph.speciesId.trim()) {
    errors.push('PlantGraph exige speciesId não vazio.');
  }
  if (!graph.seed.trim()) {
    errors.push('PlantGraph exige seed não vazia.');
  }
  if (graph.axes.length === 0) {
    errors.push('PlantGraph deve conter ao menos um eixo botânico.');
  }
  if (graph.rootIds.length === 0) {
    errors.push('PlantGraph deve declarar ao menos um rootId.');
  }

  const axisMap = new Map<string, BotanicalAxis>();
  for (const axis of graph.axes) {
    if (!axis.id.trim()) {
      errors.push('Eixo com id vazio.');
      continue;
    }
    if (axisMap.has(axis.id)) {
      errors.push(`ID de eixo duplicado: ${axis.id}`);
      continue;
    }
    axisMap.set(axis.id, axis);

    const pointCount = axis.radii.length;
    if (pointCount < 2) {
      errors.push(`Eixo ${axis.id} precisa de pelo menos 2 pontos.`);
    }
    if (axis.points.length !== pointCount * 3) {
      errors.push(`Eixo ${axis.id} possui divergência entre points (${axis.points.length}) e radii (${pointCount}).`);
    }
    if (!Number.isInteger(axis.order) || axis.order < 0) {
      errors.push(`Eixo ${axis.id} possui ordem inválida: ${axis.order}`);
    }
    if (!isFiniteNumber(axis.age) || axis.age < 0 || axis.age > 1) {
      errors.push(`Eixo ${axis.id} possui age fora de [0, 1]: ${axis.age}`);
    }
    if (!isFiniteNumber(axis.stiffness) || axis.stiffness < 0 || axis.stiffness > 1) {
      errors.push(`Eixo ${axis.id} possui stiffness fora de [0, 1]: ${axis.stiffness}`);
    }

    for (let i = 0; i < axis.points.length; i++) {
      if (!isFiniteNumber(axis.points[i] ?? Number.NaN)) {
        errors.push(`Eixo ${axis.id} contém coordenada não finita no índice ${i}.`);
        break;
      }
    }
    for (let i = 0; i < axis.radii.length; i++) {
      const radius = axis.radii[i] ?? Number.NaN;
      if (!isFiniteNumber(radius) || radius <= 0) {
        errors.push(`Eixo ${axis.id} contém raio inválido (${radius}) no índice ${i}.`);
        break;
      }
    }
  }

  for (const rootId of graph.rootIds) {
    const rootAxis = axisMap.get(rootId);
    if (!rootAxis) {
      errors.push(`rootId inexistente: ${rootId}`);
    } else if (rootAxis.parentId !== null) {
      errors.push(`Eixo raiz ${rootId} não pode ter parentId (${rootAxis.parentId}).`);
    }
  }

  for (const axis of graph.axes) {
    if (axis.parentId !== null && !axisMap.has(axis.parentId)) {
      errors.push(`Eixo ${axis.id} referencia parentId inexistente: ${axis.parentId}`);
    }
    if (hasParentCycle(axis.id, axisMap)) {
      errors.push(`Ciclo detectado na hierarquia do eixo ${axis.id}.`);
    }
  }

  const organIds = new Set<string>();
  for (const organ of graph.organs) {
    if (!organ.id.trim()) {
      errors.push('Órgão com id vazio.');
    } else if (organIds.has(organ.id)) {
      errors.push(`ID de órgão duplicado: ${organ.id}`);
    } else {
      organIds.add(organ.id);
    }

    if (!axisMap.has(organ.axisId)) {
      errors.push(`Órgão ${organ.id} referencia axisId inexistente: ${organ.axisId}`);
    }
    if (!isFiniteNumber(organ.t) || organ.t < 0 || organ.t > 1) {
      errors.push(`Órgão ${organ.id} possui t fora de [0, 1]: ${organ.t}`);
    }
    if (!isFiniteNumber(organ.scale) || organ.scale <= 0) {
      errors.push(`Órgão ${organ.id} possui scale inválido: ${organ.scale}`);
    }

    const [qx, qy, qz, qw] = organ.orientation;
    const norm = Math.hypot(qx, qy, qz, qw);
    if (!isFiniteNumber(norm) || Math.abs(norm - 1) > 1e-2) {
      errors.push(`Órgão ${organ.id} possui orientação não unitária (norma ${norm}).`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Computes world-space axis-aligned bounding box including branch radii and organ scale envelopes. */
export function computePlantGraphBounds(graph: PlantGraph): PlantGraphBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  const axisMap = new Map<string, BotanicalAxis>();

  for (const axis of graph.axes) {
    axisMap.set(axis.id, axis);
    const pointCount = axis.radii.length;
    for (let index = 0; index < pointCount; index++) {
      const offset = index * 3;
      const x = axis.points[offset] ?? 0;
      const y = axis.points[offset + 1] ?? 0;
      const z = axis.points[offset + 2] ?? 0;
      const r = axis.radii[index] ?? 0;
      if (x - r < minX) minX = x - r;
      if (y - r < minY) minY = y - r;
      if (z - r < minZ) minZ = z - r;
      if (x + r > maxX) maxX = x + r;
      if (y + r > maxY) maxY = y + r;
      if (z + r > maxZ) maxZ = z + r;
    }
  }

  for (const organ of graph.organs) {
    const axis = axisMap.get(organ.axisId);
    if (!axis || axis.radii.length === 0) continue;
    const pointCount = axis.radii.length;
    const floatIndex = organ.t * (pointCount - 1);
    const lower = Math.min(pointCount - 1, Math.max(0, Math.floor(floatIndex)));
    const upper = Math.min(pointCount - 1, lower + 1);
    const blend = floatIndex - lower;
    const lo = lower * 3;
    const hi = upper * 3;
    const x = (axis.points[lo] ?? 0) * (1 - blend) + (axis.points[hi] ?? 0) * blend;
    const y = (axis.points[lo + 1] ?? 0) * (1 - blend) + (axis.points[hi + 1] ?? 0) * blend;
    const z = (axis.points[lo + 2] ?? 0) * (1 - blend) + (axis.points[hi + 2] ?? 0) * blend;
    const r = organ.scale * 0.5;
    if (x - r < minX) minX = x - r;
    if (y - r < minY) minY = y - r;
    if (z - r < minZ) minZ = z - r;
    if (x + r > maxX) maxX = x + r;
    if (y + r > maxY) maxY = y + r;
    if (z + r > maxZ) maxZ = z + r;
  }

  if (!Number.isFinite(minX)) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      dimensions: [0, 0, 0],
    };
  }

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    dimensions: [maxX - minX, maxY - minY, maxZ - minZ],
  };
}

/** Summarizes structural topology, organ inventory, and physical envelope of a PlantGraph. */
export function summarizePlantGraph(graph: PlantGraph): PlantGraphSummary {
  let maxOrder = 0;
  let totalAxisLength = 0;
  for (const axis of graph.axes) {
    if (axis.order > maxOrder) maxOrder = axis.order;
    totalAxisLength += computeAxisLength(axis);
  }

  const organCountsByKind: Record<PlantOrganKind, number> = {
    leaf: 0,
    needle: 0,
    flower: 0,
    bud: 0,
    fruit: 0,
    frond: 0,
  };
  for (const organ of graph.organs) {
    organCountsByKind[organ.kind] += 1;
  }

  return {
    axisCount: graph.axes.length,
    rootCount: graph.rootIds.length,
    maxOrder,
    totalAxisLength,
    organCount: graph.organs.length,
    organCountsByKind,
    bounds: computePlantGraphBounds(graph),
  };
}
