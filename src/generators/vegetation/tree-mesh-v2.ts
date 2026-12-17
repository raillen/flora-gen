import { sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { alignMeshesToGround } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  crossProduct,
  dotProduct,
  mixVectors,
  normalizeVector,
  polarPoint,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { TreeSpecies } from '../../model/assets/tree';

// Pure geometry: no DOM, Three.js or GPU dependency. All dimensions are in metres.
export type Vec = Vector3Tuple;

export interface MeshData {
  name: string;
  color: string;
  positions: number[];
  indices: number[];
  uvs: number[];
}

export interface TreeMeshInput {
  seed: string;
  lod: 0 | 1 | 2;
  parameters: {
    species: TreeSpecies;
    season: 'spring' | 'summer' | 'autumn' | 'winter';
    age: 'young' | 'adult' | 'old';
    health: 'healthy' | 'dry' | 'dead';
    height: number;
    trunkRadius: number;
    curvature: number;
    crownWidth: number;
    density: number;
    rootExposure: number;
  };
}

function createStream(seed: string, component: string): () => number {
  return createAssetRandom(deriveAssetSeed(seed, component));
}

function createMeshData(name: string, color: string): MeshData {
  return { name, color, positions: [], indices: [], uvs: [] };
}

function pushVertex(mesh: MeshData, position: Vec, u: number, v: number): number {
  const index = mesh.positions.length / 3;
  mesh.positions.push(...position);
  mesh.uvs.push(u, v);
  return index;
}

function appendTube(
  mesh: MeshData,
  curve: CubicBezierCurve,
  startRadius: number,
  endRadius: number,
  segments: number,
  sides: number,
  flare: number,
  ridges: number,
  phase: number,
): void {
  const start = mesh.positions.length / 3;
  let normal: Vec = [1, 0, 0];

  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments;
    const center = sampleCubicBezier(curve, t);
    const tangent = normalizeVector(
      subtractVectors(sampleCubicBezier(curve, Math.min(1, t + 0.001)), sampleCubicBezier(curve, Math.max(0, t - 0.001))),
    );
    normal = subtractVectors(normal, scaleVector(tangent, dotProduct(normal, tangent)));
    if (Math.hypot(...normal) < 0.01) {
      normal = crossProduct(tangent, Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
    }
    normal = normalizeVector(normal);
    const binormal = normalizeVector(crossProduct(tangent, normal));
    const radius =
      endRadius + (startRadius - endRadius) * Math.pow(1 - t, 1.12) + startRadius * flare * Math.pow(1 - t, 7);

    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * side) / sides;
      const radialRadius = radius * (1 + ridges * Math.cos(angle * 5 + phase) * (0.35 + 0.65 * (1 - t)));
      const radialDirection = addVectors(scaleVector(normal, Math.cos(angle)), scaleVector(binormal, Math.sin(angle)));
      pushVertex(mesh, addVectors(center, scaleVector(radialDirection, radialRadius)), side / sides, t);
    }
  }

  for (let ring = 0; ring < segments; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = start + ring * (sides + 1) + side;
      const b = a + sides + 1;
      mesh.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  for (const end of [0, segments]) {
    const center = pushVertex(mesh, sampleCubicBezier(curve, end / segments), 0.5, 0.5);
    for (let side = 0; side < sides; side++) {
      const source = (start + end * (sides + 1) + side) * 3;
      pushVertex(
        mesh,
        [mesh.positions[source]!, mesh.positions[source + 1]!, mesh.positions[source + 2]!],
        0.5 + 0.5 * Math.cos((TAU * side) / sides),
        0.5 + 0.5 * Math.sin((TAU * side) / sides),
      );
    }
    for (let side = 0; side < sides; side++) {
      const a = center + 1 + side;
      const b = center + 1 + ((side + 1) % sides);
      if (end === 0) mesh.indices.push(center, b, a);
      else mesh.indices.push(center, a, b);
    }
  }
}

// Lobed canopy surface with nondegenerate poles; low frequency displacement controls silhouette.
function appendCrownLobe(
  mesh: MeshData,
  center: Vec,
  size: Vec,
  rings: number,
  sides: number,
  phase: number,
  lobes: number,
  droop = false,
): void {
  const top = pushVertex(mesh, addVectors(center, [0, size[1], 0]), 0.5, 1);
  const first = mesh.positions.length / 3;
  for (let ring = 1; ring < rings; ring++) {
    const phi = (Math.PI * ring) / rings;
    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * side) / sides;
      const sinPhi = Math.sin(phi);
      const factor =
        (1 + lobes * sinPhi * (0.65 * Math.cos(3 * angle + phase + phi) + 0.35 * Math.sin(5 * angle - phase - 2 * phi)))
        * (droop ? 0.76 + 0.24 * Math.cos(phi) : 1);
      pushVertex(
        mesh,
        addVectors(center, [
          size[0] * sinPhi * Math.cos(angle) * factor,
          size[1] * Math.cos(phi) * (1 + 0.06 * sinPhi * Math.sin(3 * angle + phase)),
          size[2] * sinPhi * Math.sin(angle) * factor,
        ]),
        side / sides,
        1 - ring / rings,
      );
    }
  }
  const bottom = pushVertex(mesh, addVectors(center, [0, -size[1], 0]), 0.5, 0);
  for (let side = 0; side < sides; side++) {
    mesh.indices.push(top, first + side + 1, first + side);
    const last = first + (rings - 2) * (sides + 1) + side;
    mesh.indices.push(bottom, last, last + 1);
  }
  for (let ring = 0; ring < rings - 2; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = first + ring * (sides + 1) + side;
      const b = a + sides + 1;
      mesh.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
}

// A folded four-point leaf, double sided in the renderer, with a raised midrib.
function appendFoldedLeaf(mesh: MeshData, base: Vec, direction: Vec, length: number, width: number, phase: number): void {
  const forward = normalizeVector(direction);
  const right = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.93 ? [1, 0, 0] : [0, 1, 0]));
  const up = normalizeVector(crossProduct(right, forward));
  const axis = addVectors(scaleVector(right, Math.cos(phase)), scaleVector(up, Math.sin(phase)));
  const middle = addVectors(base, scaleVector(forward, length * 0.46));
  const ridge = addVectors(middle, scaleVector(normalizeVector(crossProduct(forward, axis)), width * 0.24));

  const index = pushVertex(mesh, base, 0.5, 0);
  pushVertex(mesh, addVectors(middle, scaleVector(axis, width)), 0, 0.5);
  pushVertex(mesh, addVectors(base, scaleVector(forward, length)), 0.5, 1);
  pushVertex(mesh, addVectors(middle, scaleVector(axis, -width)), 1, 0.5);
  pushVertex(mesh, ridge, 0.5, 0.5);
  mesh.indices.push(index, index + 1, index + 4, index + 1, index + 2, index + 4, index + 2, index + 3, index + 4, index + 3, index, index + 4);
}

const speciesProfiles: Record<
  TreeSpecies,
  {
    spread: number;
    rise: number;
    start: number;
    end: number;
    crownY: number;
    lobes: number;
    leaf: number;
    droop: number;
    bark: string;
  }
> = {
  oak: { spread: 0.29, rise: 0.18, start: 0.41, end: 0.78, crownY: 0.77, lobes: 0.29, leaf: 0.56, droop: 0.02, bark: '#79523b' },
  willow: { spread: 0.32, rise: 0.15, start: 0.41, end: 0.74, crownY: 1.55, lobes: 0.23, leaf: 0.19, droop: 0.23, bark: '#786148' },
  maple: { spread: 0.25, rise: 0.23, start: 0.39, end: 0.83, crownY: 0.82, lobes: 0.27, leaf: 0.70, droop: 0.01, bark: '#80604b' },
  birch: { spread: 0.17, rise: 0.24, start: 0.43, end: 0.88, crownY: 1.23, lobes: 0.18, leaf: 0.42, droop: 0.045, bark: '#c6bca6' },
  ginkgo: { spread: 0.23, rise: 0.24, start: 0.36, end: 0.86, crownY: 1.04, lobes: 0.24, leaf: 0.56, droop: 0.01, bark: '#7c7164' },
  aspen: { spread: 0.15, rise: 0.26, start: 0.48, end: 0.92, crownY: 1.32, lobes: 0.17, leaf: 0.40, droop: 0.03, bark: '#dad8cf' },
  pine: { spread: 0.22, rise: 0.14, start: 0.44, end: 0.88, crownY: 0.64, lobes: 0.22, leaf: 0.48, droop: 0.04, bark: '#87553b' },
  spruce: { spread: 0.20, rise: 0.12, start: 0.22, end: 0.90, crownY: 0.95, lobes: 0.16, leaf: 0.42, droop: 0.08, bark: '#6a4d3a' },
  cypress: { spread: 0.11, rise: 0.26, start: 0.24, end: 0.92, crownY: 1.35, lobes: 0.12, leaf: 0.36, droop: 0.01, bark: '#685645' },
  araucaria: { spread: 0.28, rise: 0.16, start: 0.66, end: 0.94, crownY: 0.48, lobes: 0.18, leaf: 0.44, droop: 0.01, bark: '#6d5948' },
  palm: { spread: 0.26, rise: 0.14, start: 0.80, end: 0.96, crownY: 0.52, lobes: 0.16, leaf: 0.32, droop: 0.16, bark: '#826b56' },
  coconut: { spread: 0.28, rise: 0.12, start: 0.82, end: 0.97, crownY: 0.56, lobes: 0.16, leaf: 0.30, droop: 0.22, bark: '#8a725a' },
  sequoia: { spread: 0.19, rise: 0.12, start: 0.36, end: 0.92, crownY: 0.96, lobes: 0.16, leaf: 0.42, droop: 0.05, bark: '#8c442a' },
  cedar: { spread: 0.35, rise: 0.08, start: 0.34, end: 0.94, crownY: 0.50, lobes: 0.24, leaf: 0.46, droop: 0.01, bark: '#674e40' },
  baobab: { spread: 0.28, rise: 0.14, start: 0.64, end: 0.90, crownY: 0.58, lobes: 0.20, leaf: 0.44, droop: 0.01, bark: '#8f8478' },
  banyan: { spread: 0.36, rise: 0.14, start: 0.34, end: 0.78, crownY: 0.66, lobes: 0.26, leaf: 0.58, droop: 0.03, bark: '#7c7062' },
  eucalyptus: { spread: 0.20, rise: 0.24, start: 0.44, end: 0.90, crownY: 1.18, lobes: 0.20, leaf: 0.36, droop: 0.12, bark: '#b8b2a2' },
  jatoba: { spread: 0.31, rise: 0.18, start: 0.40, end: 0.82, crownY: 0.76, lobes: 0.27, leaf: 0.56, droop: 0.01, bark: '#655143' },
  bonsai: { spread: 0.34, rise: 0.10, start: 0.38, end: 0.82, crownY: 0.52, lobes: 0.22, leaf: 0.42, droop: 0.02, bark: '#6d5b4c' },
  olive: { spread: 0.32, rise: 0.15, start: 0.32, end: 0.78, crownY: 0.72, lobes: 0.25, leaf: 0.42, droop: 0.02, bark: '#868278' },
  mangrove: { spread: 0.34, rise: 0.15, start: 0.42, end: 0.84, crownY: 0.72, lobes: 0.26, leaf: 0.54, droop: 0.03, bark: '#776c62' },
  'dragon-tree': { spread: 0.32, rise: 0.18, start: 0.44, end: 0.84, crownY: 0.52, lobes: 0.24, leaf: 0.46, droop: 0.0, bark: '#b6b1a5' },
  apple: { spread: 0.28, rise: 0.18, start: 0.36, end: 0.82, crownY: 0.82, lobes: 0.26, leaf: 0.52, droop: 0.02, bark: '#6f5542' },
  orange: { spread: 0.24, rise: 0.18, start: 0.32, end: 0.84, crownY: 0.90, lobes: 0.24, leaf: 0.54, droop: 0.01, bark: '#6c5a47' },
  lemon: { spread: 0.25, rise: 0.17, start: 0.32, end: 0.84, crownY: 0.86, lobes: 0.23, leaf: 0.50, droop: 0.02, bark: '#6d5e4a' },
  mango: { spread: 0.31, rise: 0.17, start: 0.38, end: 0.82, crownY: 0.78, lobes: 0.28, leaf: 0.56, droop: 0.03, bark: '#685240' },
  jabuticaba: { spread: 0.26, rise: 0.19, start: 0.34, end: 0.84, crownY: 0.86, lobes: 0.24, leaf: 0.46, droop: 0.02, bark: '#9c7c66' },
  peach: { spread: 0.29, rise: 0.19, start: 0.35, end: 0.82, crownY: 0.80, lobes: 0.25, leaf: 0.48, droop: 0.03, bark: '#6b4c3d' },
  'japanese-maple': { spread: 0.34, rise: 0.16, start: 0.24, end: 0.80, crownY: 0.66, lobes: 0.26, leaf: 0.62, droop: 0.06, bark: '#7e7068' },
  teak: { spread: 0.28, rise: 0.20, start: 0.38, end: 0.86, crownY: 0.88, lobes: 0.26, leaf: 0.60, droop: 0.01, bark: '#867862' },
  'tea-tree': { spread: 0.29, rise: 0.17, start: 0.28, end: 0.82, crownY: 0.82, lobes: 0.22, leaf: 0.40, droop: 0.04, bark: '#9e8d76' },
  beech: { spread: 0.31, rise: 0.18, start: 0.26, end: 0.84, crownY: 0.84, lobes: 0.26, leaf: 0.54, droop: 0.01, bark: '#8f8c86' },
  poplar: { spread: 0.13, rise: 0.27, start: 0.20, end: 0.94, crownY: 1.48, lobes: 0.14, leaf: 0.42, droop: 0.01, bark: '#858074' },
  larch: { spread: 0.22, rise: 0.12, start: 0.22, end: 0.92, crownY: 0.92, lobes: 0.18, leaf: 0.42, droop: 0.07, bark: '#7a523c' },
  'scots-pine': { spread: 0.26, rise: 0.15, start: 0.50, end: 0.92, crownY: 0.64, lobes: 0.22, leaf: 0.48, droop: 0.03, bark: '#945238' },
  'date-palm': { spread: 0.27, rise: 0.12, start: 0.78, end: 0.96, crownY: 0.54, lobes: 0.16, leaf: 0.32, droop: 0.18, bark: '#7e634b' },
  buriti: { spread: 0.27, rise: 0.12, start: 0.80, end: 0.96, crownY: 0.56, lobes: 0.16, leaf: 0.36, droop: 0.12, bark: '#8b7760' },
  carnauba: { spread: 0.24, rise: 0.12, start: 0.80, end: 0.96, crownY: 0.56, lobes: 0.16, leaf: 0.34, droop: 0.10, bark: '#7a6852' },
  'giant-bamboo': { spread: 0.20, rise: 0.22, start: 0.42, end: 0.96, crownY: 0.92, lobes: 0.16, leaf: 0.40, droop: 0.06, bark: '#5d843a' },
  'umbrella-acacia': { spread: 0.40, rise: 0.12, start: 0.46, end: 0.86, crownY: 0.44, lobes: 0.24, leaf: 0.46, droop: 0.01, bark: '#68594b' },
  'joshua-tree': { spread: 0.28, rise: 0.18, start: 0.40, end: 0.86, crownY: 0.56, lobes: 0.22, leaf: 0.44, droop: 0.0, bark: '#8a7a64' },
  banksia: { spread: 0.29, rise: 0.16, start: 0.28, end: 0.82, crownY: 0.76, lobes: 0.24, leaf: 0.44, droop: 0.02, bark: '#62564e' },
  marula: { spread: 0.32, rise: 0.17, start: 0.34, end: 0.82, crownY: 0.74, lobes: 0.26, leaf: 0.52, droop: 0.02, bark: '#8d8072' },
  kapok: { spread: 0.38, rise: 0.16, start: 0.56, end: 0.88, crownY: 0.64, lobes: 0.28, leaf: 0.56, droop: 0.01, bark: '#857c6a' },
  'brazil-nut-tree': { spread: 0.31, rise: 0.18, start: 0.54, end: 0.88, crownY: 0.74, lobes: 0.26, leaf: 0.58, droop: 0.01, bark: '#705844' },
  'rubber-tree': { spread: 0.28, rise: 0.18, start: 0.44, end: 0.86, crownY: 0.82, lobes: 0.24, leaf: 0.52, droop: 0.03, bark: '#928876' },
  brazilwood: { spread: 0.30, rise: 0.18, start: 0.34, end: 0.84, crownY: 0.78, lobes: 0.26, leaf: 0.50, droop: 0.02, bark: '#74523f' },
  'pau-ferro': { spread: 0.30, rise: 0.18, start: 0.34, end: 0.84, crownY: 0.76, lobes: 0.25, leaf: 0.48, droop: 0.02, bark: '#9e8f77' },
  cecropia: { spread: 0.28, rise: 0.16, start: 0.58, end: 0.90, crownY: 0.68, lobes: 0.22, leaf: 0.60, droop: 0.02, bark: '#919484' },
  'dead-snag': { spread: 0.22, rise: 0.18, start: 0.32, end: 0.84, crownY: 0.70, lobes: 0.14, leaf: 0.30, droop: 0.01, bark: '#8f867a' },
  'charred-ashwood': { spread: 0.20, rise: 0.19, start: 0.30, end: 0.82, crownY: 0.70, lobes: 0.14, leaf: 0.30, droop: 0.01, bark: '#282321' },
  'swamp-hollow': { spread: 0.34, rise: 0.15, start: 0.46, end: 0.84, crownY: 0.72, lobes: 0.24, leaf: 0.52, droop: 0.04, bark: '#605a4c' },
  'durian-tree': { spread: 0.28, rise: 0.18, start: 0.38, end: 0.84, crownY: 0.80, lobes: 0.24, leaf: 0.52, droop: 0.02, bark: '#78634e' },
  'lychee-tree': { spread: 0.31, rise: 0.17, start: 0.28, end: 0.84, crownY: 0.76, lobes: 0.26, leaf: 0.52, droop: 0.03, bark: '#705e4e' },
  'breadfruit-tree': { spread: 0.30, rise: 0.18, start: 0.34, end: 0.84, crownY: 0.78, lobes: 0.26, leaf: 0.64, droop: 0.02, bark: '#7f715d' },
  'fig-tree': { spread: 0.32, rise: 0.15, start: 0.26, end: 0.80, crownY: 0.72, lobes: 0.25, leaf: 0.58, droop: 0.03, bark: '#8e8478' },
  'pear-tree': { spread: 0.22, rise: 0.21, start: 0.28, end: 0.86, crownY: 0.94, lobes: 0.24, leaf: 0.50, droop: 0.01, bark: '#705b4a' },
  'plum-tree': { spread: 0.26, rise: 0.18, start: 0.28, end: 0.84, crownY: 0.82, lobes: 0.24, leaf: 0.48, droop: 0.02, bark: '#674e42' },
  'walnut-tree': { spread: 0.32, rise: 0.17, start: 0.32, end: 0.84, crownY: 0.76, lobes: 0.27, leaf: 0.54, droop: 0.02, bark: '#6e645b' },
  'cocoa-tree': { spread: 0.28, rise: 0.17, start: 0.30, end: 0.82, crownY: 0.80, lobes: 0.24, leaf: 0.56, droop: 0.03, bark: '#735846' },
  'cupuacu-tree': { spread: 0.29, rise: 0.16, start: 0.32, end: 0.84, crownY: 0.78, lobes: 0.25, leaf: 0.58, droop: 0.03, bark: '#6c5442' },
  'acai-tree': { spread: 0.24, rise: 0.12, start: 0.78, end: 0.96, crownY: 0.54, lobes: 0.16, leaf: 0.34, droop: 0.16, bark: '#7c705d' },
  'pequi-tree': { spread: 0.32, rise: 0.16, start: 0.30, end: 0.80, crownY: 0.72, lobes: 0.25, leaf: 0.52, droop: 0.02, bark: '#6b6052' },
  'jackfruit-tree': { spread: 0.30, rise: 0.17, start: 0.32, end: 0.84, crownY: 0.78, lobes: 0.26, leaf: 0.52, droop: 0.02, bark: '#725d49' },
  'soursop-tree': { spread: 0.25, rise: 0.18, start: 0.28, end: 0.84, crownY: 0.84, lobes: 0.24, leaf: 0.50, droop: 0.02, bark: '#6e5c4a' },
  'starfruit-tree': { spread: 0.27, rise: 0.18, start: 0.26, end: 0.84, crownY: 0.82, lobes: 0.24, leaf: 0.46, droop: 0.03, bark: '#74604d' },
  'coffee-tree': { spread: 0.22, rise: 0.16, start: 0.22, end: 0.86, crownY: 0.86, lobes: 0.22, leaf: 0.48, droop: 0.04, bark: '#73614e' },
};

const seasonalPalettes = {
  spring: ['#5b8846', '#7ca750', '#a5bf68'],
  summer: ['#4b7850', '#5b8956', '#6d975d'],
  autumn: ['#a85a35', '#cb863b', '#dcae50'],
  winter: ['#82756a', '#978676', '#aa9a82'],
} as const;

export function generateTreeMeshV2(input: TreeMeshInput): MeshData[] {
  const parameters = input.parameters;
  const profile = speciesProfiles[parameters.species];
  const lod = input.lod;
  const ageScale = parameters.age === 'young' ? 0.64 : parameters.age === 'old' ? 1.13 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * (parameters.age === 'young' ? 0.55 : parameters.age === 'old' ? 1.28 : 1);
  const phase = createStream(input.seed, 'trunk-v2')() * TAU;
  const lean = height * parameters.curvature * 0.16;

  const trunk: CubicBezierCurve = [
    [0, 0, 0],
    polarPoint(phase + 0.8, lean * 0.38, height * 0.32),
    polarPoint(phase - 0.7, lean * 0.7, height * 0.67),
    polarPoint(phase, lean, height),
  ];

  const bark = createMeshData('bark', profile.bark);
  const colors = parameters.health === 'dry' ? ['#817044', '#a08d59', '#b9a473'] : seasonalPalettes[parameters.season];
  const foliage = colors.map((color, index) => createMeshData(`foliage-${index}`, color));
  const hasLeaves = parameters.season !== 'winter' && parameters.health !== 'dead';
  const branchCount = 5 + Math.round(parameters.density * 3);

  appendTube(
    bark,
    trunk,
    radius,
    radius * 0.055,
    lod === 0 ? 13 : lod === 1 ? 7 : 4,
    lod === 0 ? 12 : lod === 1 ? 8 : 5,
    0.35 + parameters.rootExposure * 0.32,
    lod === 0 ? 0.12 : 0,
    phase,
  );

  if (lod !== 2 && parameters.rootExposure > 0) {
    for (let index = 0; index < 5; index++) {
      const angle = phase + (index * TAU) / 5;
      const rootLength = radius * (1.5 + parameters.rootExposure * 2.5);
      const start: Vec = [0, radius * 0.55, 0];
      const end = polarPoint(angle, rootLength, radius * 0.035);
      appendTube(
        bark,
        [start, mixVectors(start, end, 0.32), polarPoint(angle, rootLength * 0.73, radius * 0.12), end],
        radius * 0.30,
        radius * 0.025,
        lod === 0 ? 4 : 2,
        lod === 0 ? 7 : 5,
        0,
        0,
        phase,
      );
    }
  }

  function addCrown(center: Vec, crownRadius: number, angle: number, id: string, tone: number, isSmall: boolean): void {
    if (!hasLeaves) return;
    const random = createStream(input.seed, id);
    if (parameters.health === 'dry' && random() < 0.22) return;
    const targetMesh = foliage[tone % 3]!;
    const factor = isSmall ? 0.83 : 1;
    const ry = crownRadius * profile.crownY * factor;
    const rx = crownRadius * factor;
    const size: Vec = [rx * (0.9 + random() * 0.19), ry, rx * (0.83 + random() * 0.23)];
    const shifted = addVectors(center, [0, parameters.species === 'willow' ? -ry * 0.40 : ry * 0.1, 0]);
    appendCrownLobe(
      targetMesh,
      shifted,
      size,
      lod === 0 ? 5 : lod === 1 ? 3 : 2,
      lod === 0 ? 9 : lod === 1 ? 6 : 5,
      angle,
      profile.lobes,
      parameters.species === 'willow',
    );
    if (lod !== 0) return;

    // Leaf sprays emerge near the canopy surface rather than float around the tree.
    for (let leafIndex = 0; leafIndex < (isSmall ? 4 : 8); leafIndex++) {
      const leafAngle = angle + leafIndex * GOLDEN_ANGLE;
      const vertical = 0.1 + random() * 0.65;
      const radial = Math.sqrt(1 - vertical * vertical);
      const dir: Vec = [Math.cos(leafAngle) * radial, vertical, Math.sin(leafAngle) * radial];
      const base = addVectors(shifted, [dir[0] * size[0] * 0.89, dir[1] * size[1] * 0.89, dir[2] * size[2] * 0.89]);
      const leafDirection = addVectors(
        scaleVector(dir, 0.5),
        [Math.sin(leafAngle) * 0.58, parameters.species === 'willow' ? -1.35 : 0.32, -Math.cos(leafAngle) * 0.58],
      );
      const length = crownRadius * (parameters.species === 'willow' ? 0.62 : 0.29) * (0.75 + random() * 0.55);
      appendFoldedLeaf(foliage[(tone + 1) % 3]!, base, leafDirection, length, length * profile.leaf * 0.57, random() * 1.8 - 0.9);
    }
  }

  for (let index = 0; index < branchCount; index++) {
    const random = createStream(input.seed, `limb-v2-${index}`);
    const t = profile.start + ((profile.end - profile.start) * index) / (branchCount - 1);
    const start = sampleCubicBezier(trunk, t);
    const angle = phase + index * GOLDEN_ANGLE + (random() - 0.5) * 0.52;
    const length = height * profile.spread * parameters.crownWidth * (1.17 - 0.46 * t) * (0.84 + random() * 0.28);
    const rise = height * profile.rise * (0.78 + random() * 0.42);
    const drop = height * profile.droop;
    const end = addVectors(start, polarPoint(angle, length, rise - drop * 0.34));
    const limbCurve: CubicBezierCurve = [
      start,
      addVectors(start, polarPoint(angle - 0.16, length * 0.24, rise * 0.52)),
      addVectors(start, polarPoint(angle + 0.12, length * 0.68, rise + drop * 0.20)),
      end,
    ];
    const branchRadius = radius * (0.43 - 0.24 * t);
    const crownRadius = height * (parameters.species === 'birch' ? 0.135 : 0.185) * parameters.crownWidth * (0.87 + random() * 0.22);
    appendTube(
      bark,
      limbCurve,
      branchRadius,
      branchRadius * 0.13,
      lod === 0 ? 6 : lod === 1 ? 3 : 1,
      lod === 0 ? 7 : lod === 1 ? 5 : 3,
      0.12,
      0,
      phase,
    );
    addCrown(end, crownRadius * (lod === 2 ? 1.20 : 1), angle, `primary-crown-${index}`, index, false);

    if (lod === 2) continue;
    for (let child = 0; child < 2; child++) {
      const childRandom = createStream(input.seed, `limb-v2-${index}-${child}`);
      const childStart = sampleCubicBezier(limbCurve, 0.58 + child * 0.23);
      const childAngle = angle + (child === 0 ? -1 : 1) * (0.62 + childRandom() * 0.5);
      const childLength = length * (0.38 + childRandom() * 0.20);
      const childRise = rise * (0.44 + childRandom() * 0.18);
      const childEnd = addVectors(childStart, polarPoint(childAngle, childLength, childRise - drop * 0.84));
      const twigCurve: CubicBezierCurve = [
        childStart,
        addVectors(childStart, polarPoint(childAngle, childLength * 0.25, childRise * 0.65)),
        addVectors(childStart, polarPoint(childAngle, childLength * 0.77, childRise * 0.9 - drop * 0.25)),
        childEnd,
      ];
      appendTube(bark, twigCurve, branchRadius * 0.48, branchRadius * 0.045, lod === 0 ? 4 : 2, lod === 0 ? 5 : 4, 0, 0, phase);
      addCrown(childEnd, crownRadius, childAngle, `secondary-crown-${index}-${child}`, index + child + 1, true);
    }
  }

  addCrown(sampleCubicBezier(trunk, 0.96), height * 0.17 * parameters.crownWidth, phase, 'apex-v2', 1, false);
  const meshes = [bark, ...foliage].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes);
  return meshes;
}
