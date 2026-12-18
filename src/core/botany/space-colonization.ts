/**
 * 3D Space Colonization Algorithm (Runions et al., 2007) for organic tree crowns,
 * shrubs, climbing vines, and root networks.
 *
 * Features:
 * - Spatial hash acceleration grid for O(1) neighbor lookups
 * - Configurable 3D growth envelopes (dome, ellipsoid, conical, columnar, weeping, irregular-lobed, shrub-mound, wall-arch, root-spread)
 * - Gravitropism, phototropism, apical bias, kill/influence radii
 * - Pipe-model (Da Vinci) bottom-up radius propagation
 * - Deterministic by seed, pure TypeScript (zero DOM, zero Three.js), outputs canonical `PlantGraph`
 */

import type { CrownEnvelopeShape } from '../../model/assets/species-definition';
import { clamp, normalizeVector } from '../geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../geometry/vector';
import { createSeededSimplex3D } from '../noise';
import { createSeededRandom } from '../random';
import { basisToQuaternion } from './phyllotaxis';
import type { BotanicalAxis, OrganAnchor, PlantGraph, PlantOrganKind } from './plant-graph';

export interface SpaceColonizationConfig {
  readonly speciesId: string;
  readonly seed: string;
  readonly envelope: CrownEnvelopeShape;
  /** Number of 3D attraction points seeded inside the growth volume. */
  readonly attractionCount?: number;
  /** Trunk clear height below the crown base in meters. */
  readonly trunkHeight?: number;
  /** Crown radius (X/Z) in meters. */
  readonly crownRadius?: number;
  /** Crown vertical height in meters. */
  readonly crownHeight?: number;
  /** Distance within which an attractor pulls a branch node. */
  readonly influenceDistance?: number;
  /** Distance within which an attractor is consumed/pruned. */
  readonly killDistance?: number;
  /** Growth segment length per iteration in meters. */
  readonly stepLength?: number;
  /** Max solver iterations. */
  readonly maxIterations?: number;
  /** Hard node cap protecting browser budgets. */
  readonly maxNodes?: number;
  /** Upward (+) or downward (-) gravity bias. */
  readonly gravitropism?: number;
  /** Upward light-seeking bias. */
  readonly phototropism?: number;
  /** Tip radius in meters. */
  readonly tipRadius?: number;
  /** Target trunk base radius in meters. */
  readonly baseRadius?: number;
  /** Da Vinci pipe-model exponent (typically 2.0–2.6). */
  readonly pipeExponent?: number;
  /** Primary organ kind attached to outer terminal branches. */
  readonly organKind?: PlantOrganKind;
  /** Organ scale in meters. */
  readonly organScale?: number;
}

export interface ColonizationNode {
  readonly id: number;
  readonly parentId: number | null;
  readonly position: Vector3Tuple;
  readonly direction: Vector3Tuple;
  readonly depth: number;
  radius: number;
  childCount: number;
  isTerminal: boolean;
}

export interface SpaceColonizationResult {
  readonly nodes: readonly ColonizationNode[];
  readonly graph: PlantGraph;
  readonly iterationsExecuted: number;
  readonly remainingAttractors: number;
  readonly terminalNodeCount: number;
}

interface AttractorPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  active: boolean;
}

function sampleEnvelopePoint(
  envelope: CrownEnvelopeShape,
  rng: () => number,
  noise3d: (x: number, y: number, z: number) => number,
  trunkHeight: number,
  crownRadius: number,
  crownHeight: number,
): Vector3Tuple {
  const crownBaseY = envelope === 'root-spread' ? -crownHeight : trunkHeight * 0.65;
  const centerY = crownBaseY + crownHeight * 0.5;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const ux = rng() * 2 - 1;
    const uy = rng() * 2 - 1;
    const uz = rng() * 2 - 1;

    switch (envelope) {
      case 'ellipsoid': {
        if (ux * ux + uy * uy + uz * uz <= 1) {
          return [ux * crownRadius, centerY + uy * (crownHeight * 0.5), uz * crownRadius];
        }
        break;
      }
      case 'dome': {
        const y01 = rng();
        const rMax = Math.sin(Math.pow(y01, 0.72) * Math.PI) * 1.05;
        const r = Math.sqrt(rng()) * rMax;
        const theta = rng() * Math.PI * 2;
        return [Math.cos(theta) * r * crownRadius, crownBaseY + y01 * crownHeight, Math.sin(theta) * r * crownRadius];
      }
      case 'conical': {
        const y01 = rng();
        const taper = Math.max(0.08, 1 - y01 * 0.92);
        const r = Math.sqrt(rng()) * taper;
        const theta = rng() * Math.PI * 2;
        return [Math.cos(theta) * r * crownRadius, crownBaseY + y01 * crownHeight, Math.sin(theta) * r * crownRadius];
      }
      case 'columnar': {
        const y01 = rng();
        const bulge = 0.72 + 0.28 * Math.sin(y01 * Math.PI);
        const r = Math.sqrt(rng()) * bulge;
        const theta = rng() * Math.PI * 2;
        return [
          Math.cos(theta) * r * crownRadius * 0.75,
          crownBaseY + y01 * crownHeight,
          Math.sin(theta) * r * crownRadius * 0.75,
        ];
      }
      case 'weeping': {
        // Broad umbrella upper dome with drooping outer curtain attractors
        const y01 = rng();
        const curtain = y01 < 0.45 ? 0.55 + 0.45 * rng() : Math.sqrt(rng());
        const env = 0.4 + 0.6 * Math.sin(Math.pow(clamp(y01, 0.05, 1), 0.65) * Math.PI);
        const theta = rng() * Math.PI * 2;
        return [
          Math.cos(theta) * curtain * env * crownRadius,
          crownBaseY * 0.6 + y01 * crownHeight,
          Math.sin(theta) * curtain * env * crownRadius,
        ];
      }
      case 'irregular-lobed': {
        if (ux * ux + uy * uy + uz * uz <= 1) {
          const lobe = 0.74 + 0.36 * noise3d(ux * 1.9, uy * 1.9, uz * 1.9);
          return [
            ux * crownRadius * lobe,
            centerY + uy * (crownHeight * 0.5) * lobe,
            uz * crownRadius * lobe,
          ];
        }
        break;
      }
      case 'shrub-mound': {
        const y01 = Math.pow(rng(), 0.78);
        const rMax = Math.sqrt(Math.max(0.02, 1 - y01 * y01 * 0.82));
        const r = Math.sqrt(rng()) * rMax;
        const theta = rng() * Math.PI * 2;
        return [Math.cos(theta) * r * crownRadius, 0.12 + y01 * crownHeight, Math.sin(theta) * r * crownRadius];
      }
      case 'wall-arch': {
        // Climbing vine plane/arch along Z ~ 0 with organic undulating spread
        const y01 = rng();
        const xSpread = (rng() * 2 - 1) * crownRadius * (0.45 + 0.55 * Math.sin(y01 * Math.PI));
        const zDepth = (rng() * 2 - 1) * Math.max(0.12, crownRadius * 0.18);
        return [xSpread, 0.15 + y01 * crownHeight, zDepth];
      }
      case 'root-spread': {
        const r = (0.18 + Math.sqrt(rng()) * 0.82) * crownRadius;
        const theta = rng() * Math.PI * 2;
        const depth = -0.05 - rng() * crownHeight * 0.65;
        return [Math.cos(theta) * r, depth, Math.sin(theta) * r];
      }
    }
  }

  return [0, centerY, 0];
}

function hashCellKey(cx: number, cy: number, cz: number): string {
  return `${cx}|${cy}|${cz}`;
}

/**
 * Executes 3D Space Colonization and returns both raw skeleton nodes and a validated `PlantGraph`.
 */
export function runSpaceColonization(config: SpaceColonizationConfig): SpaceColonizationResult {
  const rng = createSeededRandom(`space-col:${config.speciesId}:${config.seed}`);
  const noise3d = createSeededSimplex3D(`space-col-noise:${config.speciesId}:${config.seed}`);

  const trunkHeight = Math.max(0.15, config.trunkHeight ?? 2.2);
  const crownRadius = Math.max(0.25, config.crownRadius ?? 2.4);
  const crownHeight = Math.max(0.35, config.crownHeight ?? crownRadius * 1.45);
  const stepLength = Math.max(0.04, config.stepLength ?? Math.min(crownRadius, crownHeight) * 0.12);
  const killDistance = Math.max(stepLength * 1.25, config.killDistance ?? stepLength * 2.1);
  const influenceDistance = Math.max(killDistance * 1.6, config.influenceDistance ?? stepLength * 6.5);
  const attractionCount = Math.max(24, Math.min(2400, Math.round(config.attractionCount ?? 320)));
  const maxIterations = Math.max(8, Math.min(260, Math.round(config.maxIterations ?? 90)));
  const maxNodes = Math.max(32, Math.min(3000, Math.round(config.maxNodes ?? 700)));
  const gravitropism = clamp(config.gravitropism ?? 0.08, -0.85, 0.85);
  const phototropism = clamp(config.phototropism ?? 0.22, 0, 0.85);
  const tipRadius = Math.max(0.003, config.tipRadius ?? 0.012);
  const baseRadius = Math.max(tipRadius * 2, config.baseRadius ?? 0.22);
  const pipeExponent = clamp(config.pipeExponent ?? 2.25, 1.5, 3.0);

  // 1. Seed attraction points inside growth envelope
  const attractors: AttractorPoint[] = [];
  for (let i = 0; i < attractionCount; i += 1) {
    const [x, y, z] = sampleEnvelopePoint(config.envelope, rng, noise3d, trunkHeight, crownRadius, crownHeight);
    attractors.push({ x, y, z, active: true });
  }

  // 2. Seed initial trunk axis up to the crown base so attractors fall inside influence radius
  const nodes: ColonizationNode[] = [];
  const trunkSteps = config.envelope === 'root-spread' || config.envelope === 'shrub-mound' ? 2 : Math.max(3, Math.round((trunkHeight * 0.72) / stepLength));
  const trunkStepLen = (trunkHeight * 0.72) / trunkSteps;
  const initialDir: Vector3Tuple = config.envelope === 'root-spread' ? [0, -1, 0] : [0, 1, 0];

  nodes.push({
    id: 0,
    parentId: null,
    position: [0, 0, 0],
    direction: initialDir,
    depth: 0,
    radius: baseRadius,
    childCount: 0,
    isTerminal: true,
  });

  for (let s = 1; s <= trunkSteps; s += 1) {
    const prev = nodes[s - 1]!;
    prev.isTerminal = false;
    prev.childCount += 1;
    const swayX = (rng() * 2 - 1) * stepLength * 0.1;
    const swayZ = (rng() * 2 - 1) * stepLength * 0.1;
    const dy = config.envelope === 'root-spread' ? -trunkStepLen : trunkStepLen;
    const pos: Vector3Tuple = [prev.position[0] + swayX, prev.position[1] + dy, prev.position[2] + swayZ];
    const dir = normalizeVector([pos[0] - prev.position[0], pos[1] - prev.position[1], pos[2] - prev.position[2]]);
    nodes.push({
      id: s,
      parentId: prev.id,
      position: pos,
      direction: dir,
      depth: s,
      radius: tipRadius,
      childCount: 0,
      isTerminal: true,
    });
  }

  // Spatial hash for nodes (cell size = influenceDistance)
  const cellSize = influenceDistance;
  const nodeGrid = new Map<string, number[]>();
  const insertNodeToGrid = (node: ColonizationNode): void => {
    const cx = Math.floor(node.position[0] / cellSize);
    const cy = Math.floor(node.position[1] / cellSize);
    const cz = Math.floor(node.position[2] / cellSize);
    const key = hashCellKey(cx, cy, cz);
    const bucket = nodeGrid.get(key);
    if (bucket) {
      bucket.push(node.id);
    } else {
      nodeGrid.set(key, [node.id]);
    }
  };
  for (const node of nodes) insertNodeToGrid(node);

  const influenceSq = influenceDistance * influenceDistance;
  const killSq = killDistance * killDistance;

  let iterationsExecuted = 0;

  // 3. Iterative colonization loop
  for (let iter = 0; iter < maxIterations && nodes.length < maxNodes; iter += 1) {
    iterationsExecuted = iter + 1;

    const pullX = new Float64Array(nodes.length);
    const pullY = new Float64Array(nodes.length);
    const pullZ = new Float64Array(nodes.length);
    const pullCount = new Uint32Array(nodes.length);
    let activeAttractorCount = 0;

    for (let aIdx = 0; aIdx < attractors.length; aIdx += 1) {
      const attractor = attractors[aIdx]!;
      if (!attractor.active) continue;
      activeAttractorCount += 1;

      const cx = Math.floor(attractor.x / cellSize);
      const cy = Math.floor(attractor.y / cellSize);
      const cz = Math.floor(attractor.z / cellSize);

      let nearestNodeId = -1;
      let nearestDistSq = influenceSq;

      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            const bucket = nodeGrid.get(hashCellKey(cx + dx, cy + dy, cz + dz));
            if (!bucket) continue;
            for (let b = 0; b < bucket.length; b += 1) {
              const nid = bucket[b]!;
              const node = nodes[nid]!;
              const vx = attractor.x - node.position[0];
              const vy = attractor.y - node.position[1];
              const vz = attractor.z - node.position[2];
              const dSq = vx * vx + vy * vy + vz * vz;
              if (dSq < killSq) {
                attractor.active = false;
                nearestNodeId = -1;
                break;
              }
              if (dSq < nearestDistSq) {
                nearestDistSq = dSq;
                nearestNodeId = nid;
              }
            }
            if (!attractor.active) break;
          }
          if (!attractor.active) break;
        }
        if (!attractor.active) break;
      }

      if (attractor.active && nearestNodeId >= 0) {
        const node = nodes[nearestNodeId]!;
        const vx = attractor.x - node.position[0];
        const vy = attractor.y - node.position[1];
        const vz = attractor.z - node.position[2];
        const invLen = 1 / Math.max(1e-9, Math.sqrt(nearestDistSq));
        pullX[nearestNodeId] = pullX[nearestNodeId]! + vx * invLen;
        pullY[nearestNodeId] = pullY[nearestNodeId]! + vy * invLen;
        pullZ[nearestNodeId] = pullZ[nearestNodeId]! + vz * invLen;
        pullCount[nearestNodeId] = pullCount[nearestNodeId]! + 1;
      }
    }

    if (activeAttractorCount === 0) break;

    let spawnedThisIter = 0;
    const currentCount = nodes.length;
    for (let nid = 0; nid < currentCount && nodes.length < maxNodes; nid += 1) {
      const count = pullCount[nid]!;
      if (count === 0) continue;

      const parent = nodes[nid]!;
      const avgX = pullX[nid]! / count;
      const avgY = pullY[nid]! / count;
      const avgZ = pullZ[nid]! / count;

      // Combine attraction pull with parent inertia, gravitropism, phototropism, and organic noise
      const tropismY = gravitropism * 0.25 + phototropism * 0.18;
      const jitterX = (rng() * 2 - 1) * 0.08;
      const jitterY = (rng() * 2 - 1) * 0.05;
      const jitterZ = (rng() * 2 - 1) * 0.08;

      const nextDir = normalizeVector([
        avgX * 0.72 + parent.direction[0] * 0.28 + jitterX,
        avgY * 0.72 + parent.direction[1] * 0.28 + tropismY + jitterY,
        avgZ * 0.72 + parent.direction[2] * 0.28 + jitterZ,
      ]);

      const nextPos: Vector3Tuple = [
        parent.position[0] + nextDir[0] * stepLength,
        parent.position[1] + nextDir[1] * stepLength,
        parent.position[2] + nextDir[2] * stepLength,
      ];

      // Prevent degenerate overlapping node spawns when attractors pull symmetrically backward
      let overlaps = false;
      const minSpacingSq = stepLength * stepLength * 0.16;
      const checkBucket = nodeGrid.get(
        hashCellKey(
          Math.floor(nextPos[0] / cellSize),
          Math.floor(nextPos[1] / cellSize),
          Math.floor(nextPos[2] / cellSize),
        ),
      );
      if (checkBucket) {
        for (let b = 0; b < checkBucket.length; b += 1) {
          const other = nodes[checkBucket[b]!]!;
          const dx = other.position[0] - nextPos[0];
          const dy = other.position[1] - nextPos[1];
          const dz = other.position[2] - nextPos[2];
          if (dx * dx + dy * dy + dz * dz < minSpacingSq) {
            overlaps = true;
            break;
          }
        }
      }
      if (overlaps) continue;

      parent.isTerminal = false;
      parent.childCount += 1;

      const child: ColonizationNode = {
        id: nodes.length,
        parentId: parent.id,
        position: nextPos,
        direction: nextDir,
        depth: parent.depth + 1,
        radius: tipRadius,
        childCount: 0,
        isTerminal: true,
      };
      nodes.push(child);
      insertNodeToGrid(child);
      spawnedThisIter += 1;
    }

    if (spawnedThisIter === 0) break;
  }

  // 4. Pipe-model bottom-up radius accumulation (Da Vinci rule: r^p = sum(child_r^p))
  const pipeSum = new Float64Array(nodes.length);
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i]!;
    const rawR =
      pipeSum[i]! > 0
        ? Math.pow(pipeSum[i]!, 1 / pipeExponent)
        : tipRadius;
    node.radius = Math.max(tipRadius, rawR);
    if (node.parentId !== null) {
      pipeSum[node.parentId] = pipeSum[node.parentId]! + Math.pow(node.radius, pipeExponent);
    }
  }

  // Normalize radii smoothly so root matches desired baseRadius while keeping tipRadius floor
  const computedRootRadius = Math.max(tipRadius, nodes[0]?.radius ?? baseRadius);
  const radiusScale = baseRadius / computedRootRadius;
  for (const node of nodes) {
    node.radius = Math.max(tipRadius, node.radius * radiusScale);
  }

  // 5. Decompose tree nodes into clean hierarchical BotanicalAxis chains for canonical PlantGraph
  const graph = convertColonizationToPlantGraph(
    nodes,
    config.speciesId,
    config.seed,
    config.organKind ?? 'leaf',
    config.organScale ?? Math.max(0.08, stepLength * 0.9),
  );

  const remainingAttractors = attractors.reduce((acc, a) => acc + (a.active ? 1 : 0), 0);
  const terminalNodeCount = nodes.reduce((acc, n) => acc + (n.isTerminal ? 1 : 0), 0);

  return {
    nodes,
    graph,
    iterationsExecuted,
    remainingAttractors,
    terminalNodeCount,
  };
}

function buildAxisQuaternion(direction: ReadonlyVector3Tuple): [number, number, number, number] {
  const fwd = normalizeVector(direction);
  const ref: Vector3Tuple = Math.abs(fwd[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const rx = ref[1] * fwd[2] - ref[2] * fwd[1];
  const ry = ref[2] * fwd[0] - ref[0] * fwd[2];
  const rz = ref[0] * fwd[1] - ref[1] * fwd[0];
  const right = normalizeVector([rx, ry, rz]);
  const up = normalizeVector([
    fwd[1] * right[2] - fwd[2] * right[1],
    fwd[2] * right[0] - fwd[0] * right[2],
    fwd[0] * right[1] - fwd[1] * right[0],
  ]);
  return [...basisToQuaternion(right, up, fwd)];
}

function convertColonizationToPlantGraph(
  nodes: readonly ColonizationNode[],
  speciesId: string,
  seed: string,
  organKind: PlantOrganKind,
  organScale: number,
): PlantGraph {
  const childrenByNode = new Map<number, number[]>();
  for (const node of nodes) {
    if (node.parentId !== null) {
      const list = childrenByNode.get(node.parentId);
      if (list) list.push(node.id);
      else childrenByNode.set(node.parentId, [node.id]);
    }
  }

  const axes: BotanicalAxis[] = [];
  const organs: OrganAnchor[] = [];
  let axisCounter = 0;
  let organCounter = 0;

  const walkChain = (startNodeId: number, parentAxisId: string | null, order: number): void => {
    const chain: ColonizationNode[] = [];
    let currentId: number | null = startNodeId;

    // Include parent junction point so child branch starts seamlessly on parent axis
    const firstNode = nodes[startNodeId]!;
    if (firstNode.parentId !== null) {
      chain.push(nodes[firstNode.parentId]!);
    }

    while (currentId !== null) {
      const node = nodes[currentId]!;
      chain.push(node);
      const kids = childrenByNode.get(currentId);
      if (!kids || kids.length === 0) {
        currentId = null;
      } else {
        // Continue dominant thickest child along same axis; spawn higher-order axes for lateral forks
        let mainChild = kids[0]!;
        let maxR = nodes[mainChild]!.radius;
        for (let k = 1; k < kids.length; k += 1) {
          const cid = kids[k]!;
          if (nodes[cid]!.radius > maxR) {
            maxR = nodes[cid]!.radius;
            mainChild = cid;
          }
        }
        currentId = mainChild;
      }
    }

    if (chain.length < 2) return;

    const axisId = `sc-axis-${axisCounter++}`;
    const points = new Float32Array(chain.length * 3);
    const radii = new Float32Array(chain.length);

    for (let i = 0; i < chain.length; i += 1) {
      const n = chain[i]!;
      points[i * 3] = n.position[0];
      points[i * 3 + 1] = n.position[1];
      points[i * 3 + 2] = n.position[2];
      radii[i] = Math.max(0.002, n.radius);
    }

    const stiffness = clamp(1 - order * 0.22, 0.15, 0.98);
    const age = clamp(1 - order * 0.18, 0.25, 1);

    axes.push({
      id: axisId,
      parentId: parentAxisId,
      order,
      points,
      radii,
      age,
      stiffness,
    });

    // Attach botanical organs along outer upper portion of secondary/tertiary shoots
    if (order >= 1 || chain.length <= 4) {
      const tipNode = chain[chain.length - 1]!;
      const attachStart = Math.max(1, Math.floor(chain.length * 0.55));
      for (let i = attachStart; i < chain.length; i += 1) {
        const n = chain[i]!;
        const t = i / (chain.length - 1);
        organs.push({
          id: `sc-organ-${organCounter++}`,
          axisId,
          kind: organKind,
          t,
          orientation: buildAxisQuaternion(n.direction),
          scale: Math.max(0.03, organScale * (0.85 + 0.3 * t)),
        });
      }
      if (attachStart >= chain.length) {
        organs.push({
          id: `sc-organ-${organCounter++}`,
          axisId,
          kind: organKind,
          t: 1,
          orientation: buildAxisQuaternion(tipNode.direction),
          scale: Math.max(0.03, organScale),
        });
      }
    }

    // Recurse into lateral children along this chain
    const startIdx = firstNode.parentId !== null ? 1 : 0;
    for (let i = startIdx; i < chain.length; i += 1) {
      const n = chain[i]!;
      const kids = childrenByNode.get(n.id);
      if (!kids || kids.length <= 1) continue;
      const nextInChainId = i + 1 < chain.length ? chain[i + 1]!.id : -1;
      for (const kidId of kids) {
        if (kidId === nextInChainId) continue;
        walkChain(kidId, axisId, order + 1);
      }
    }
  };

  if (nodes.length >= 2) {
    walkChain(0, null, 0);
  }

  const rootIds = axes.length > 0 ? [axes[0]!.id] : [];
  return {
    speciesId,
    seed,
    rootIds,
    axes,
    organs,
  };
}
