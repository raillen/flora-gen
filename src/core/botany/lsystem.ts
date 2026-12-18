/**
 * Parametric, Guarded, Stochastic (Seeded) L-System Engine + 3D Parallel-Transport Turtle.
 *
 * Pure domain module (zero DOM, zero Three.js).
 * Designed for ferns, cacti, climbing vines, branching shrubs, and modular botanical structures.
 */

import { clamp, crossProduct, normalizeVector } from '../geometry/vector';
import type { Vector3Tuple } from '../geometry/vector';
import { createSeededRandom } from '../random';
import { basisToQuaternion } from './phyllotaxis';
import type { BotanicalAxis, OrganAnchor, PlantGraph, PlantOrganKind } from './plant-graph';

export interface LSystemSymbol {
  readonly id: string;
  readonly params: readonly number[];
}

export interface LSystemRule {
  readonly predecessor: string;
  /** Optional parametric guard predicate. */
  readonly condition?: (params: readonly number[], iteration: number) => boolean;
  /** Relative stochastic weight (normalized among matching rules). Defaults to 1. */
  readonly weight?: number;
  /** Produces successor symbols from predecessor params, iteration index, and seeded RNG. */
  readonly produce: (
    params: readonly number[],
    iteration: number,
    rng: () => number,
  ) => readonly LSystemSymbol[];
}

export interface LSystemConfig {
  readonly speciesId: string;
  readonly seed: string;
  readonly axiom: readonly LSystemSymbol[];
  readonly rules: readonly LSystemRule[];
  readonly iterations: number;
  readonly maxSymbols?: number;
  /** Default step length in meters when F() omits length. */
  readonly defaultLength?: number;
  /** Default radius in meters when F() omits radius. */
  readonly defaultRadius?: number;
  /** Default turn/pitch/roll angle in degrees. */
  readonly defaultAngleDeg?: number;
  /** Radius taper per segment step. */
  readonly radiusDecay?: number;
  /** Vertical tropism pull per step (+up, -down). */
  readonly tropismY?: number;
  /** Default organ kind emitted by 'L' / 'B' symbols. */
  readonly organKind?: PlantOrganKind;
}

export interface LSystemSegment {
  readonly id: number;
  readonly parentSegmentId: number | null;
  readonly order: number;
  readonly start: Vector3Tuple;
  readonly end: Vector3Tuple;
  readonly radiusStart: number;
  readonly radiusEnd: number;
  readonly forward: Vector3Tuple;
  readonly up: Vector3Tuple;
  readonly right: Vector3Tuple;
}

export interface LSystemOrganSite {
  readonly kind: PlantOrganKind;
  readonly segmentId: number;
  readonly position: Vector3Tuple;
  readonly forward: Vector3Tuple;
  readonly up: Vector3Tuple;
  readonly right: Vector3Tuple;
  readonly scale: number;
}

export interface LSystemResult {
  readonly symbols: readonly LSystemSymbol[];
  readonly segments: readonly LSystemSegment[];
  readonly organs: readonly LSystemOrganSite[];
  readonly graph: PlantGraph;
}

export function sym(id: string, ...params: number[]): LSystemSymbol {
  return { id, params };
}

/** Rewrites an L-System string deterministically for `iterations` steps with parametric guards and stochastic weights. */
export function rewriteLSystem(
  axiom: readonly LSystemSymbol[],
  rules: readonly LSystemRule[],
  iterations: number,
  seed: string,
  maxSymbols = 12_000,
): readonly LSystemSymbol[] {
  const rng = createSeededRandom(`lsystem-rewrite:${seed}`);
  let current: LSystemSymbol[] = [...axiom];
  const steps = Math.max(0, Math.min(12, Math.round(iterations)));

  for (let iter = 0; iter < steps; iter += 1) {
    const next: LSystemSymbol[] = [];
    for (let i = 0; i < current.length; i += 1) {
      const symbol = current[i]!;
      const candidates = rules.filter(
        rule => rule.predecessor === symbol.id && (!rule.condition || rule.condition(symbol.params, iter)),
      );

      if (candidates.length === 0) {
        next.push(symbol);
      } else {
        let totalWeight = 0;
        for (const c of candidates) totalWeight += Math.max(0, c.weight ?? 1);
        let pick = rng() * Math.max(1e-9, totalWeight);
        let chosen = candidates[candidates.length - 1]!;
        for (const c of candidates) {
          pick -= Math.max(0, c.weight ?? 1);
          if (pick <= 0) {
            chosen = c;
            break;
          }
        }
        const produced = chosen.produce(symbol.params, iter, rng);
        for (let p = 0; p < produced.length && next.length < maxSymbols; p += 1) {
          next.push(produced[p]!);
        }
      }
      if (next.length >= maxSymbols) break;
    }
    current = next;
  }

  return current;
}

interface TurtleState {
  position: Vector3Tuple;
  heading: Vector3Tuple;
  left: Vector3Tuple;
  up: Vector3Tuple;
  radius: number;
  order: number;
  lastSegmentId: number | null;
}

function rotateAroundAxis(v: Vector3Tuple, axis: Vector3Tuple, angleRad: number): Vector3Tuple {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const k = normalizeVector(axis);
  const dot = v[0] * k[0] + v[1] * k[1] + v[2] * k[2];
  const cx = k[1] * v[2] - k[2] * v[1];
  const cy = k[2] * v[0] - k[0] * v[2];
  const cz = k[0] * v[1] - k[1] * v[0];
  return [
    v[0] * c + cx * s + k[0] * dot * (1 - c),
    v[1] * c + cy * s + k[1] * dot * (1 - c),
    v[2] * c + cz * s + k[2] * dot * (1 - c),
  ];
}

function applyHeadingRotation(state: TurtleState, axis: Vector3Tuple, angleRad: number): void {
  state.heading = normalizeVector(rotateAroundAxis(state.heading, axis, angleRad));
  state.left = normalizeVector(rotateAroundAxis(state.left, axis, angleRad));
  state.up = normalizeVector(crossProduct(state.heading, state.left));
  state.left = normalizeVector(crossProduct(state.up, state.heading));
}

/**
 * Interprets rewritten L-System symbols with a 3D turtle and converts to `PlantGraph`.
 *
 * Turtle alphabet:
 * - `F(len?, rad?)`: advance & emit woody/stem segment
 * - `+`/`-`(angleDeg?): yaw left / right around `up`
 * - `&`/`^`(angleDeg?): pitch down / up around `left`
 * - `\\`/`/`(angleDeg?): roll left / right around `heading`
 * - `[` / `]`: push / pop branch frame (increments branching order)
 * - `L(scale?)`: emit leaf/frond organ anchor
 * - `K(scale?)`: emit flower/bud organ anchor
 */
export function runLSystem(config: LSystemConfig): LSystemResult {
  const symbols = rewriteLSystem(
    config.axiom,
    config.rules,
    config.iterations,
    `${config.speciesId}:${config.seed}`,
    config.maxSymbols ?? 12_000,
  );

  const defaultLength = Math.max(0.01, config.defaultLength ?? 0.22);
  const defaultRadius = Math.max(0.002, config.defaultRadius ?? 0.025);
  const defaultAngleRad = ((config.defaultAngleDeg ?? 28) * Math.PI) / 180;
  const radiusDecay = clamp(config.radiusDecay ?? 0.92, 0.5, 1.0);
  const tropismY = clamp(config.tropismY ?? 0, -0.6, 0.6);
  const defaultOrganKind = config.organKind ?? 'leaf';

  const state: TurtleState = {
    position: [0, 0, 0],
    heading: [0, 1, 0],
    left: [-1, 0, 0],
    up: [0, 0, 1],
    radius: defaultRadius,
    order: 0,
    lastSegmentId: null,
  };

  const stack: TurtleState[] = [];
  const segments: LSystemSegment[] = [];
  const organs: LSystemOrganSite[] = [];

  for (let i = 0; i < symbols.length; i += 1) {
    const s = symbols[i]!;
    const p0 = s.params[0];
    const p1 = s.params[1];
    const angleRad = p0 !== undefined ? (p0 * Math.PI) / 180 : defaultAngleRad;

    switch (s.id) {
      case 'F': {
        const len = Math.max(0.005, p0 ?? defaultLength);
        const radiusStart = Math.max(0.0015, p1 ?? state.radius);
        const radiusEnd = Math.max(0.0012, radiusStart * radiusDecay);

        if (Math.abs(tropismY) > 1e-4) {
          const bent = normalizeVector([
            state.heading[0],
            state.heading[1] + tropismY * 0.2,
            state.heading[2],
          ]);
          const right = normalizeVector(crossProduct(bent, state.up));
          if (Math.hypot(right[0], right[1], right[2]) > 1e-5) {
            state.heading = bent;
            state.left = [-right[0], -right[1], -right[2]];
            state.up = normalizeVector(crossProduct(state.heading, state.left));
          }
        }

        const start: Vector3Tuple = [...state.position];
        const end: Vector3Tuple = [
          start[0] + state.heading[0] * len,
          start[1] + state.heading[1] * len,
          start[2] + state.heading[2] * len,
        ];
        const right: Vector3Tuple = [-state.left[0], -state.left[1], -state.left[2]];

        const segId = segments.length;
        segments.push({
          id: segId,
          parentSegmentId: state.lastSegmentId,
          order: state.order,
          start,
          end,
          radiusStart,
          radiusEnd,
          forward: [...state.heading],
          up: [...state.up],
          right,
        });

        state.position = end;
        state.radius = radiusEnd;
        state.lastSegmentId = segId;
        break;
      }
      case '+':
        applyHeadingRotation(state, state.up, angleRad);
        break;
      case '-':
        applyHeadingRotation(state, state.up, -angleRad);
        break;
      case '&':
        applyHeadingRotation(state, state.left, angleRad);
        break;
      case '^':
        applyHeadingRotation(state, state.left, -angleRad);
        break;
      case '\\':
        applyHeadingRotation(state, state.heading, angleRad);
        break;
      case '/':
        applyHeadingRotation(state, state.heading, -angleRad);
        break;
      case '[':
        stack.push({
          position: [...state.position],
          heading: [...state.heading],
          left: [...state.left],
          up: [...state.up],
          radius: state.radius,
          order: state.order,
          lastSegmentId: state.lastSegmentId,
        });
        state.order += 1;
        state.radius = Math.max(0.0015, state.radius * 0.78);
        break;
      case ']': {
        const popped = stack.pop();
        if (popped) {
          state.position = popped.position;
          state.heading = popped.heading;
          state.left = popped.left;
          state.up = popped.up;
          state.radius = popped.radius;
          state.order = popped.order;
          state.lastSegmentId = popped.lastSegmentId;
        }
        break;
      }
      case 'L':
      case 'K': {
        const segId = state.lastSegmentId;
        if (segId !== null) {
          organs.push({
            kind: s.id === 'K' ? 'flower' : defaultOrganKind,
            segmentId: segId,
            position: [...state.position],
            forward: [...state.heading],
            up: [...state.up],
            right: [-state.left[0], -state.left[1], -state.left[2]],
            scale: Math.max(0.02, p0 ?? 0.1),
          });
        }
        break;
      }
      default:
        break;
    }
  }

  const graph = buildPlantGraphFromLSystem(segments, organs, config.speciesId, config.seed);
  return { symbols, segments, organs, graph };
}

function buildPlantGraphFromLSystem(
  segments: readonly LSystemSegment[],
  organs: readonly LSystemOrganSite[],
  speciesId: string,
  seed: string,
): PlantGraph {
  if (segments.length === 0) {
    return {
      speciesId,
      seed,
      rootIds: ['ls-axis-0'],
      axes: [
        {
          id: 'ls-axis-0',
          parentId: null,
          order: 0,
          points: new Float32Array([0, 0, 0, 0, 0.1, 0]),
          radii: new Float32Array([0.01, 0.008]),
          age: 1,
          stiffness: 0.8,
        },
      ],
      organs: [],
    };
  }

  const childrenBySeg = new Map<number, number[]>();
  const rootSegIds: number[] = [];
  for (const seg of segments) {
    if (seg.parentSegmentId === null) {
      rootSegIds.push(seg.id);
    } else {
      const list = childrenBySeg.get(seg.parentSegmentId);
      if (list) list.push(seg.id);
      else childrenBySeg.set(seg.parentSegmentId, [seg.id]);
    }
  }

  const axes: BotanicalAxis[] = [];
  const segToAxis = new Map<number, { axisId: string; t: number }>();
  let axisCounter = 0;

  const traceAxis = (startSegId: number, parentAxisId: string | null): void => {
    const chain: LSystemSegment[] = [];
    let currentId: number | null = startSegId;
    const axisOrder = segments[startSegId]!.order;

    while (currentId !== null) {
      const seg = segments[currentId]!;
      chain.push(seg);
      const kids = childrenBySeg.get(currentId);
      if (!kids || kids.length === 0) {
        currentId = null;
      } else {
        const sameOrderChild = kids.find(k => segments[k]!.order === axisOrder);
        currentId = sameOrderChild ?? null;
      }
    }

    const axisId = `ls-axis-${axisCounter++}`;
    const pointCount = chain.length + 1;
    const points = new Float32Array(pointCount * 3);
    const radii = new Float32Array(pointCount);

    const first = chain[0]!;
    points[0] = first.start[0];
    points[1] = first.start[1];
    points[2] = first.start[2];
    radii[0] = Math.max(0.0015, first.radiusStart);

    for (let i = 0; i < chain.length; i += 1) {
      const seg = chain[i]!;
      const pIdx = i + 1;
      points[pIdx * 3] = seg.end[0];
      points[pIdx * 3 + 1] = seg.end[1];
      points[pIdx * 3 + 2] = seg.end[2];
      radii[pIdx] = Math.max(0.0012, seg.radiusEnd);
      segToAxis.set(seg.id, { axisId, t: pIdx / (pointCount - 1) });
    }

    axes.push({
      id: axisId,
      parentId: parentAxisId,
      order: axisOrder,
      points,
      radii,
      age: clamp(1 - axisOrder * 0.16, 0.2, 1),
      stiffness: clamp(0.95 - axisOrder * 0.2, 0.12, 0.95),
    });

    for (const seg of chain) {
      const kids = childrenBySeg.get(seg.id);
      if (!kids) continue;
      for (const kid of kids) {
        if (!segToAxis.has(kid) && segments[kid]!.order !== axisOrder) {
          traceAxis(kid, axisId);
        }
      }
    }
  };

  for (const rootId of rootSegIds) {
    traceAxis(rootId, null);
  }

  const organAnchors: OrganAnchor[] = [];
  for (let i = 0; i < organs.length; i += 1) {
    const organ = organs[i]!;
    const host = segToAxis.get(organ.segmentId);
    if (!host) continue;
    organAnchors.push({
      id: `ls-organ-${i}`,
      axisId: host.axisId,
      kind: organ.kind,
      t: clamp(host.t, 0, 1),
      orientation: basisToQuaternion(organ.right, organ.up, organ.forward),
      scale: organ.scale,
    });
  }

  const rootIds = axes.filter(a => a.parentId === null).map(a => a.id);
  return {
    speciesId,
    seed,
    rootIds,
    axes,
    organs: organAnchors,
  };
}

export type LSystemPresetId = 'fern' | 'cactus' | 'vine' | 'shrub' | 'modular-branch';

/** Creates ready-to-run botanical L-System grammars for ferns, cacti, vines, shrubs, and modular plants. */
export function createBotanicalLSystemPreset(preset: LSystemPresetId, seed: string): LSystemConfig {
  switch (preset) {
    case 'fern':
      return {
        speciesId: 'fern-lsystem',
        seed,
        iterations: 5,
        defaultLength: 0.11,
        defaultRadius: 0.008,
        defaultAngleDeg: 42,
        radiusDecay: 0.88,
        tropismY: -0.22,
        organKind: 'frond',
        axiom: [sym('R', 0.14, 0.008, 0)],
        rules: [
          {
            predecessor: 'R',
            produce: ([len = 0.14, rad = 0.008, depth = 0], _iter, rng) => {
              const pitch = 8 + depth * 2.6 + (rng() - 0.5) * 3;
              const pinnaScale = Math.max(0.03, len * (1.2 - depth * 0.12));
              return [
                sym('F', len, rad),
                sym('&', pitch),
                sym('[', ),
                sym('+', 64 + (rng() - 0.5) * 6),
                sym('F', len * 0.45, rad * 0.55),
                sym('L', pinnaScale),
                sym(']'),
                sym('['),
                sym('-', 64 + (rng() - 0.5) * 6),
                sym('F', len * 0.45, rad * 0.55),
                sym('L', pinnaScale),
                sym(']'),
                sym('R', len * 0.84, rad * 0.84, depth + 1),
              ];
            },
          },
        ],
      };

    case 'cactus':
      return {
        speciesId: 'cactus-lsystem',
        seed,
        iterations: 4,
        defaultLength: 0.36,
        defaultRadius: 0.14,
        defaultAngleDeg: 68,
        radiusDecay: 0.96,
        tropismY: 0.42,
        organKind: 'flower',
        axiom: [sym('C', 0.42, 0.15, 0)],
        rules: [
          {
            predecessor: 'C',
            weight: 0.65,
            produce: ([len = 0.42, rad = 0.15, step = 0], _iter, rng) => {
              const yaw = rng() * 360;
              const arm = step >= 1 && step <= 2;
              return [
                sym('F', len, rad),
                ...(arm
                  ? [
                      sym('['),
                      sym('\\', yaw),
                      sym('&', 76),
                      sym('F', len * 0.55, rad * 0.72),
                      sym('^', 72),
                      sym('A', len * 0.72, rad * 0.72),
                      sym(']'),
                    ]
                  : []),
                sym('C', len * 0.92, rad * 0.95, step + 1),
              ];
            },
          },
          {
            predecessor: 'C',
            weight: 0.35,
            produce: ([len = 0.42, rad = 0.15, step = 0]) => [
              sym('F', len, rad),
              sym('C', len * 0.94, rad * 0.96, step + 1),
            ],
          },
          {
            predecessor: 'A',
            produce: ([len = 0.3, rad = 0.1]) => [
              sym('F', len, rad),
              sym('F', len * 0.85, rad * 0.92),
              sym('K', 0.08),
            ],
          },
        ],
      };

    case 'vine':
      return {
        speciesId: 'vine-lsystem',
        seed,
        iterations: 5,
        defaultLength: 0.18,
        defaultRadius: 0.012,
        defaultAngleDeg: 28,
        radiusDecay: 0.93,
        tropismY: 0.12,
        organKind: 'leaf',
        axiom: [sym('V', 0.22, 0.014, 0)],
        rules: [
          {
            predecessor: 'V',
            produce: ([len = 0.22, rad = 0.014, step = 0], _iter, rng) => {
              const twist = (rng() - 0.5) * 32;
              const sideSign = step % 2 === 0 ? '+' : '-';
              return [
                sym('F', len, rad),
                sym('+', twist),
                sym('L', 0.09 + rng() * 0.04),
                ...(rng() > 0.45
                  ? [
                      sym('['),
                      sym(sideSign, 44 + rng() * 18),
                      sym('F', len * 0.75, rad * 0.7),
                      sym('L', 0.08),
                      sym('F', len * 0.55, rad * 0.55),
                      sym('L', 0.07),
                      sym(']'),
                    ]
                  : []),
                sym('V', len * 0.9, rad * 0.9, step + 1),
              ];
            },
          },
        ],
      };

    case 'shrub':
      return {
        speciesId: 'shrub-lsystem',
        seed,
        iterations: 4,
        defaultLength: 0.22,
        defaultRadius: 0.032,
        defaultAngleDeg: 38,
        radiusDecay: 0.84,
        tropismY: 0.14,
        organKind: 'leaf',
        axiom: [sym('S', 0.28, 0.036, 0)],
        rules: [
          {
            predecessor: 'S',
            produce: ([len = 0.28, rad = 0.036, order = 0], _iter, rng) => {
              const roll = 115 + rng() * 45;
              const spread = 34 + rng() * 16;
              return [
                sym('F', len, rad),
                sym('['),
                sym('\\', roll),
                sym('&', spread),
                sym('S', len * 0.76, rad * 0.72, order + 1),
                sym('L', 0.085),
                sym(']'),
                sym('['),
                sym('/', roll * 0.9),
                sym('&', spread * 0.92),
                sym('S', len * 0.72, rad * 0.68, order + 1),
                sym('K', 0.05),
                sym(']'),
                sym('F', len * 0.65, rad * 0.75),
                sym('L', 0.08),
              ];
            },
          },
        ],
      };

    case 'modular-branch':
    default:
      return {
        speciesId: 'modular-plant',
        seed,
        iterations: 4,
        defaultLength: 0.24,
        defaultRadius: 0.03,
        defaultAngleDeg: 32,
        radiusDecay: 0.86,
        tropismY: 0.1,
        organKind: 'leaf',
        axiom: [sym('M', 0.26, 0.032)],
        rules: [
          {
            predecessor: 'M',
            produce: ([len = 0.26, rad = 0.032], _iter, rng) => [
              sym('F', len, rad),
              sym('['),
              sym('+', 28 + rng() * 12),
              sym('&', 22 + rng() * 10),
              sym('M', len * 0.76, rad * 0.74),
              sym('L', 0.09),
              sym(']'),
              sym('\\', 137.5),
              sym('['),
              sym('-', 26 + rng() * 12),
              sym('&', 20 + rng() * 10),
              sym('M', len * 0.74, rad * 0.72),
              sym('L', 0.085),
              sym(']'),
            ],
          },
        ],
      };
  }
}
