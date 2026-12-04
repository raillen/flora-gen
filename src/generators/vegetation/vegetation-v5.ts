import { createOrthonormalBasis } from '../../core/geometry/curve';
import {
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  mixVectors,
  normalizeVector,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { flowerDefaultsV5, isConiferSpecies, isOrchardSpecies, isPalmSpecies } from '../../model/assets/tree';
import type { OrnamentalPreset, TreeRecipe } from '../../model/assets/tree';
import { generateBonsaiTree } from './bonsai-tree';
import { generateConiferTree } from './conifer-tree';
import { appendOrchardFruits } from './orchard-fruits';
import type { OrchardFruitAnchor } from './orchard-fruits';
import { generatePalmTree } from './palm-tree';
import { generateVegetationV4 } from './vegetation-v4';

export type Vector = Vector3Tuple;
export type ReadVector = ReadonlyVector3Tuple;
export type FlowerMesh = PlantMeshBuffers<'flowers' | 'corollas' | 'pedicels'>;

export interface SprayAnchor {
  base: Vector;
  angle: number;
  id: string;
  inner: boolean;
}

export interface FlowerAnchor {
  id: string;
  base: Vector;
  direction: Vector;
  diameter: number;
  opening: number;
  tubeRatio: number;
  rotation: number;
  tint: number;
  bud: boolean;
  corolla: boolean;
}

export const batch = createPlantMeshBuffers<'flowers' | 'corollas' | 'pedicels'>;

function toWorldSpace(
  base: Vector,
  frame: ReturnType<typeof createOrthonormalBasis>,
  x: number,
  y: number,
  z: number,
): Vector {
  return addVectors(base, addVectors(scaleVector(frame.right, x), addVectors(scaleVector(frame.up, y), scaleVector(frame.forward, z))));
}

const corollaPalettes: Record<OrnamentalPreset, readonly [ReadVector, ReadVector, ReadVector]> = {
  'ipe-yellow': [[0.70, 0.18, 0.003], [1.0, 0.58, 0.005], [1.0, 0.84, 0.025]],
  'ipe-pink': [[0.38, 0.008, 0.12], [0.86, 0.06, 0.36], [0.98, 0.22, 0.56]],
  'ipe-purple': [[0.20, 0.010, 0.32], [0.54, 0.06, 0.76], [0.86, 0.28, 0.96]],
  'ipe-white': [[0.62, 0.44, 0.06], [0.94, 0.92, 0.88], [1.0, 0.99, 0.98]],
  jacaranda: [[0.14, 0.07, 0.46], [0.34, 0.24, 0.86], [0.60, 0.48, 0.99]],
  flamboyant: [[0.88, 0.16, 0.008], [0.84, 0.024, 0.006], [0.98, 0.078, 0.012]],
  cherry: [[0.62, 0.06, 0.22], [0.98, 0.42, 0.60], [1.0, 0.68, 0.80]],
  quaresmeira: [[0.14, 0.006, 0.28], [0.40, 0.03, 0.68], [0.68, 0.14, 0.92]],
  manaca: [[0.20, 0.02, 0.40], [0.56, 0.16, 0.82], [0.88, 0.56, 0.96]],
  magnolia: [[0.46, 0.09, 0.22], [0.92, 0.74, 0.79], [1.0, 0.97, 0.93]],
  paineira: [[0.92, 0.84, 0.46], [0.92, 0.14, 0.44], [1.0, 0.38, 0.64]],
  acacia: [[0.64, 0.28, 0.005], [0.96, 0.60, 0.01], [1.0, 0.84, 0.06]],
};

// Manacá-da-serra signature tri-color flowering: white, rose-lilac, and deep royal violet simultaneously.
const manacaTriPalettes: readonly (readonly [ReadVector, ReadVector, ReadVector])[] = [
  [[0.66, 0.52, 0.16], [0.95, 0.94, 0.94], [1.0, 0.99, 1.0]],
  [[0.46, 0.05, 0.26], [0.92, 0.32, 0.68], [0.99, 0.58, 0.84]],
  [[0.12, 0.008, 0.30], [0.34, 0.04, 0.70], [0.58, 0.14, 0.90]],
];

function hashStringIndex(value: string, modulo: number): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % modulo;
}

function hexToLinearRgb(hex: string): [number, number, number] | undefined {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return undefined;
  const toLinear = (byte: number) => Math.pow(byte / 255, 2.2);
  return [
    toLinear(parseInt(clean.slice(0, 2), 16)),
    toLinear(parseInt(clean.slice(2, 4), 16)),
    toLinear(parseInt(clean.slice(4, 6), 16)),
  ];
}

function resolveCorollaPalette(
  parameters: TreeRecipe['parameters'],
  flowerId?: string,
): readonly [ReadVector, ReadVector, ReadVector] {
  if (parameters.flowerColor) {
    const mid = hexToLinearRgb(parameters.flowerColor);
    if (mid) {
      const throat: Vector = [mid[0] * 0.48 + 0.08, mid[1] * 0.36 + 0.03, mid[2] * 0.24 + 0.01];
      const tip: Vector = [
        Math.min(1, mid[0] * 1.18 + 0.08),
        Math.min(1, mid[1] * 1.16 + 0.08),
        Math.min(1, mid[2] * 1.14 + 0.06),
      ];
      return [throat, mid, tip];
    }
  }
  if (parameters.ornamental === 'manaca' && flowerId) {
    return manacaTriPalettes[hashStringIndex(flowerId, manacaTriPalettes.length)]!;
  }
  return corollaPalettes[parameters.ornamental ?? 'ipe-pink'];
}

export function corolla(mesh: FlowerMesh, flower: FlowerAnchor, recipe: TreeRecipe, bakeDetail = false): void {
  const { diameter, opening, tubeRatio, rotation, tint, bud } = flower;
  const frame = createOrthonormalBasis(flower.direction, rotation);
  const isV6OrNewer = recipe.generatorVersion >= 6;
  const segments = isV6OrNewer && bakeDetail ? 40 : recipe.lod === 0 ? 20 : 10;
  const rings = isV6OrNewer && bakeDetail ? 8 : recipe.lod === 0 ? (isV6OrNewer ? 5 : 4) : 3;
  const baseRadius = diameter * 0.5;
  const length = diameter * 0.90 * tubeRatio * (bud ? 0.72 : 1);
  const palette = resolveCorollaPalette(recipe.parameters, flower.id);
  const ruffle = recipe.parameters.petalRuffle ?? flowerDefaultsV5.petalRuffle;

  function samplePoint(t: number, angle: number): Vector {
    const rim = Math.pow(t, 3.5);
    const profile = bud
      ? 0.20 + 0.20 * Math.sin(Math.PI * t) - 0.18 * Math.pow(t, 7)
      : 0.14 + 0.15 * t + opening * 0.75 * Math.pow(t, 2.9);
    const lobe = bud ? 1 : 1 + rim * (0.14 * Math.cos(5 * angle) + ruffle * 0.25 * Math.sin(11 * angle));
    const radius = baseRadius * profile * lobe;
    const z = length * t + baseRadius * rim * (bud ? 0 : 0.13 * Math.cos(5 * angle) + ruffle * 0.4 * Math.sin(9 * angle));
    return toWorldSpace(flower.base, frame, radius * Math.cos(angle), radius * Math.sin(angle), z);
  }

  const start = mesh.positions.length / 3;
  for (let ring = 0; ring <= rings; ring++) {
    for (let segment = 0; segment <= segments; segment++) {
      const t = ring / rings;
      const angle = (TAU * segment) / segments;
      const normal = normalizeVector(
        crossProduct(
          subtractVectors(samplePoint(t, angle + 0.001), samplePoint(t, angle - 0.001)),
          subtractVectors(samplePoint(Math.min(1, t + 0.001), angle), samplePoint(Math.max(0, t - 0.001), angle)),
        ),
      );
      const pigment = isV6OrNewer
        ? 1 - 0.055 * Math.pow(Math.abs(Math.sin(10 * angle + 0.35 * t)), 5) * (1 - t * 0.45) + 0.025 * Math.sin(angle * 7 + t * 11)
        : 1;
      const color = scaleVector(
        t < 0.5 ? mixVectors(palette[0], palette[1], t * 2) : mixVectors(palette[1], palette[2], (t - 0.5) * 2),
        tint * (0.94 + 0.06 * Math.cos(5 * angle)) * pigment,
      );
      appendMeshVertex(mesh, samplePoint(t, angle), normal, segment / segments, t, color, t * t * 0.42);
    }
  }
  appendQuadGridIndices(mesh, start, rings, segments);

  if (isV6OrNewer) {
    // The throat ends at the receptacle; it must not be a see-through hole.
    const throatColor = scaleVector(palette[0], tint * 0.62);
    const center = appendMeshVertex(mesh, flower.base, frame.forward, 0.5, 0.5, throatColor, 0);
    for (let segment = 0; segment < segments; segment++) {
      const angle = (TAU * segment) / segments;
      appendMeshVertex(
        mesh,
        samplePoint(0, angle),
        frame.forward,
        0.5 + 0.48 * Math.cos(angle),
        0.5 + 0.48 * Math.sin(angle),
        throatColor,
        0,
      );
    }
    for (let segment = 0; segment < segments; segment++) {
      mesh.indices.push(center, center + 1 + segment, center + 1 + ((segment + 1) % segments));
    }
  }

  // The trumpet mouth is intentionally open and double sided. A bud has a tiny closed tip.
  if (bud) {
    const tip = appendMeshVertex(
      mesh,
      toWorldSpace(flower.base, frame, 0, 0, length * 1.015),
      frame.forward,
      0.5,
      1,
      scaleVector(palette[1], tint),
      0.42,
    );
    for (let segment = 0; segment < segments; segment++) {
      const i = start + rings * (segments + 1) + segment;
      mesh.indices.push(i, i + 1, tip);
    }
  }
}

function defaultCardUV(tile: number, u: number, v: number): [number, number] {
  return [((tile % 2) + 0.025 + u * 0.95) / 2, 1 - (Math.floor(tile / 2) + 0.975 - v * 0.95) / 2];
}

export function individualCards(mesh: FlowerMesh, flower: FlowerAnchor, recipe: TreeRecipe, uvFor = defaultCardUV): void {
  const frame = createOrthonormalBasis(flower.direction, flower.rotation);
  const diameter = flower.diameter;
  const width = diameter * (flower.bud ? 0.42 : flower.opening);
  const length = diameter * 0.90 * flower.tubeRatio * (flower.bud ? 0.72 : 1);
  const bend = recipe.parameters.cardBend ?? flowerDefaultsV5.cardBend;
  const color: Vector = [flower.tint, flower.tint, flower.tint];
  const subdivisions = recipe.lod === 0 ? 2 : 1;

  for (let plane = 0; plane < 2; plane++) {
    const start = mesh.positions.length / 3;
    const axis = plane === 0 ? frame.right : frame.up;
    const normal = normalizeVector(crossProduct(axis, frame.forward));
    for (let i = 0; i <= subdivisions; i++) {
      for (let j = 0; j <= subdivisions; j++) {
        const u = j / subdivisions;
        const v = i / subdivisions;
        const w = (u - 0.5) * width;
        const point = addVectors(
          addVectors(flower.base, scaleVector(frame.forward, length * v)),
          addVectors(scaleVector(axis, w), scaleVector(normal, diameter * bend * Math.sin(Math.PI * v) * (1 - Math.abs(2 * u - 1)))),
        );
        const uv = uvFor(flower.bud ? 3 : 2, u, v);
        const du = diameter * bend * Math.sin(Math.PI * v) * (u < 0.5 ? 2 : u > 0.5 ? -2 : 0);
        const dv = diameter * bend * Math.PI * Math.cos(Math.PI * v) * (1 - Math.abs(2 * u - 1));
        const curvedNormal = normalizeVector(
          crossProduct(addVectors(scaleVector(axis, width), scaleVector(normal, du)), addVectors(scaleVector(frame.forward, length), scaleVector(normal, dv))),
        );
        appendMeshVertex(mesh, point, curvedNormal, uv[0], uv[1], color, v * v * 0.42);
      }
    }
    appendQuadGridIndices(mesh, start, subdivisions, subdivisions);
  }

  // A separate shallow mouth card supplies the front view, not another full spray.
  if (!flower.bud && recipe.lod !== 2) {
    const start = mesh.positions.length / 3;
    for (let i = 0; i <= subdivisions; i++) {
      for (let j = 0; j <= subdivisions; j++) {
        const u = j / subdivisions;
        const v = i / subdivisions;
        const x = (u - 0.5) * width;
        const y = (v - 0.5) * width;
        const cup = (diameter * bend * (x * x + y * y)) / Math.max(width * width * 0.5, 1e-8);
        const slope = (diameter * bend * 2) / Math.max(width * width * 0.5, 1e-8);
        const curvedNormal = normalizeVector(
          addVectors(frame.forward, addVectors(scaleVector(frame.right, -x * slope), scaleVector(frame.up, -y * slope))),
        );
        const uv = uvFor(flower.rotation > Math.PI ? 1 : 0, u, v);
        appendMeshVertex(mesh, toWorldSpace(flower.base, frame, x, y, length + cup), curvedNormal, uv[0], uv[1], color, 0.42);
      }
    }
    appendQuadGridIndices(mesh, start, subdivisions, subdivisions);
  }
}

export function pedicel(mesh: FlowerMesh, from: Vector, to: Vector, diameter: number): void {
  const target = mixVectors(from, to, 1.03);
  const frame = createOrthonormalBasis(subtractVectors(target, from));
  const start = mesh.positions.length / 3;
  const radius = diameter * 0.020;
  const color: Vector = [0.09, 0.11, 0.045];
  for (let row = 0; row <= 1; row++) {
    for (let side = 0; side <= 4; side++) {
      const angle = (side * TAU) / 4;
      const normal = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      appendMeshVertex(
        mesh,
        addVectors(row ? target : from, scaleVector(normal, radius * (row ? 0.62 : 1))),
        normal,
        side / 4,
        row,
        color,
        0,
      );
    }
  }
  appendQuadGridIndices(mesh, start, 1, 4);
}

export function planCluster(recipe: TreeRecipe, anchor: SprayAnchor, force = false): FlowerAnchor[] {
  const parameters = recipe.parameters;
  const options = { ...flowerDefaultsV5, ...parameters };
  const stage = parameters.bloomStage ?? (parameters.ornamental ? 'bloom' : 'foliage');
  if (parameters.health === 'dead' || stage === 'bare' || stage === 'foliage') return [];

  const random = createAssetRandom(deriveAssetSeed(recipe.seed, `v5-cluster/${anchor.id}`));
  const stageDensity = stage === 'buds' ? 0.72 : stage === 'fading' ? 0.42 : 1;
  const density = parameters.flowerDensity ?? 0.85;
  const innerWeight = anchor.inner ? 0.55 + 0.45 * clamp(density, 0, 1) : Math.min(1, 0.92 + 0.08 * clamp(density, 0, 1));
  const occupancy = density * stageDensity * (parameters.health === 'dry' ? 0.6 : 1) * innerWeight;
  if (random() >= occupancy && !force) return [];

  const result: FlowerAnchor[] = [];
  const count = options.flowersPerCluster;
  const spread = options.clusterSpread * (parameters.form === 'shrub' ? 0.7 : 1);
  const outward = normalizeVector([Math.cos(anchor.angle), 0.52, Math.sin(anchor.angle)]);
  const frame = createOrthonormalBasis(outward, random() * TAU);
  const limit = recipe.lod === 0 ? count : recipe.lod === 1 ? Math.ceil(count * 0.65) : Math.ceil(count * 0.30);

  for (let i = 0; i < limit; i++) {
    const flowerRandom = createAssetRandom(deriveAssetSeed(recipe.seed, `v5-flower/${anchor.id}/${i}`));
    // Use the full-count denominator so changing representation does not move a flower.
    const fraction = (i + 0.5) / count;
    const azimuth = i * GOLDEN_ANGLE + flowerRandom() * 0.4;
    const radius = spread * Math.sqrt(fraction) * (0.8 + 0.2 * flowerRandom());
    const depth = spread * options.clusterDepth * (0.28 + 0.70 * flowerRandom());
    const offset = addVectors(
      addVectors(scaleVector(frame.right, Math.cos(azimuth) * radius), scaleVector(frame.up, Math.sin(azimuth) * radius)),
      scaleVector(outward, depth),
    );
    const base = addVectors(anchor.base, offset);
    const direction = normalizeVector(addVectors(normalizeVector(offset), [0, 0.35 + 0.4 * flowerRandom(), 0]));
    const bud = stage === 'buds' ? flowerRandom() < 0.85 : stage === 'fading' ? flowerRandom() < 0.05 : flowerRandom() < 0.12;
    const diameter =
      options.flowerDiameter * (parameters.flowerScale ?? 1) * (0.77 + flowerRandom() * 0.45) * (parameters.form === 'shrub' ? 0.78 : 1) * (bud ? 0.70 : 1);
    const opening = clamp(options.bloomOpening * (0.82 + 0.33 * flowerRandom()) * (stage === 'fading' ? 0.79 : 1), 0.15, 1.2);
    const rotation = flowerRandom() * TAU;
    const tint = 0.82 + flowerRandom() * 0.18;
    const choice = flowerRandom();
    const isCorolla = options.flowerModel === 'corolla' || (options.flowerModel === 'hybrid' && recipe.lod === 0 && choice < 0.32);

    result.push({
      id: `${anchor.id}/${i}`,
      base,
      direction,
      diameter,
      opening,
      tubeRatio: options.tubeRatio,
      rotation,
      tint,
      bud,
      corolla: isCorolla,
    });
  }
  return result;
}

export function generateVegetationV5(recipe: TreeRecipe) {
  if (recipe.parameters.form !== 'shrub') {
    if (isConiferSpecies(recipe.parameters.species)) {
      return generateConiferTree(recipe);
    }
    if (isPalmSpecies(recipe.parameters.species)) {
      return generatePalmTree(recipe);
    }
    if (recipe.parameters.species === 'bonsai') {
      return generateBonsaiTree(recipe);
    }
  }
  const anchors: SprayAnchor[] = [];
  const fruitAnchors: OrchardFruitAnchor[] = [];
  let ground = 0;
  const woodAndLeaves = generateVegetationV4(recipe, {
    spray(base, angle, radius, id, inner) {
      anchors.push({ base: [...base], angle, id, inner });
      if (!inner) {
        fruitAnchors.push({
          id,
          position: [...base],
          direction: [Math.cos(angle), 0, Math.sin(angle)],
          radius,
          isTrunk: false,
        });
      }
    },
    woodAnchor(position, radius, id) {
      fruitAnchors.push({
        id,
        position: [...position],
        direction: [0, 1, 0],
        radius,
        isTrunk: true,
      });
    },
    ground(offset) {
      ground = offset;
    },
  });

  const cards = batch('flowers');
  const corollas = batch('corollas');
  const stems = batch('pedicels');
  let flowerCount = 0;
  let clusterCount = 0;
  let corollaCount = 0;
  const flowerAnchors: FlowerAnchor[] = [];

  for (const spray of anchors) {
    const flowers = planCluster(recipe, spray);
    if (!flowers.length) continue;
    clusterCount++;
    for (const flower of flowers) {
      flowerCount++;
      flowerAnchors.push({ ...flower, base: subtractVectors(flower.base, [0, ground, 0]) });
      pedicel(stems, spray.base, flower.base, flower.diameter);
      if (flower.corolla) {
        corolla(corollas, flower, recipe);
        corollaCount++;
      } else {
        individualCards(cards, flower, recipe);
      }
    }
  }

  if (
    isOrchardSpecies(recipe.parameters.species)
    && !recipe.parameters.ornamental
    && recipe.parameters.form !== 'shrub'
  ) {
    appendOrchardFruits(stems, recipe.parameters.species, fruitAnchors, recipe);
  }

  const floralMeshes = [stems, cards, corollas].filter(mesh => mesh.indices.length > 0);
  for (const mesh of floralMeshes) {
    for (let i = 1; i < mesh.positions.length; i += 3) {
      mesh.positions[i] = mesh.positions[i]! - ground;
    }
  }
  const focus = flowerAnchors.reduce<FlowerAnchor | undefined>(
    (best, flower) =>
      !best || Math.hypot(flower.base[0], flower.base[2]) > Math.hypot(best.base[0], best.base[2]) ? flower : best,
    undefined,
  );
  return {
    meshes: [...woodAndLeaves, ...floralMeshes],
    flowerStats: { flowerCount, clusterCount, corollaCount },
    flowerAnchors,
    flowerFocus: focus?.base,
  };
}
