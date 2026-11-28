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
import { flowerDefaultsV5 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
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

const corollaPalettes = {
  'ipe-yellow': [[0.72, 0.26, 0.018], [0.97, 0.64, 0.07], [1, 0.86, 0.24]],
  'ipe-pink': [[0.36, 0.035, 0.105], [0.79, 0.26, 0.44], [1, 0.64, 0.80]],
  'ipe-purple': [[0.20, 0.028, 0.24], [0.49, 0.12, 0.59], [0.87, 0.45, 0.90]],
  'ipe-white': [[0.49, 0.38, 0.23], [0.86, 0.80, 0.64], [1, 0.97, 0.87]],
} as const;

export function corolla(mesh: FlowerMesh, flower: FlowerAnchor, recipe: TreeRecipe, bakeDetail = false): void {
  const { diameter, opening, tubeRatio, rotation, tint, bud } = flower;
  const frame = createOrthonormalBasis(flower.direction, rotation);
  const isV6OrNewer = recipe.generatorVersion >= 6;
  const segments = isV6OrNewer && bakeDetail ? 40 : recipe.lod === 0 ? 20 : 10;
  const rings = isV6OrNewer && bakeDetail ? 8 : recipe.lod === 0 ? (isV6OrNewer ? 5 : 4) : 3;
  const baseRadius = diameter * 0.5;
  const length = diameter * 0.90 * tubeRatio * (bud ? 0.72 : 1);
  const palette = corollaPalettes[recipe.parameters.ornamental ?? 'ipe-pink'];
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
  const frame = createOrthonormalBasis(subtractVectors(to, from));
  const start = mesh.positions.length / 3;
  const radius = diameter * 0.032;
  const color: Vector = [0.22, 0.24, 0.065];
  for (let row = 0; row <= 1; row++) {
    for (let side = 0; side <= 4; side++) {
      const angle = (side * TAU) / 4;
      const normal = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      appendMeshVertex(
        mesh,
        addVectors(row ? to : from, scaleVector(normal, radius * (row ? 0.66 : 1))),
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
  const occupancy = (parameters.flowerDensity ?? 0.85) * stageDensity * (parameters.health === 'dry' ? 0.6 : 1) * (anchor.inner ? 0.55 : 0.92);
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
  const anchors: SprayAnchor[] = [];
  let ground = 0;
  const woodAndLeaves = generateVegetationV4(recipe, {
    spray(base, angle, _radius, id, inner) {
      anchors.push({ base: [...base], angle, id, inner });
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
