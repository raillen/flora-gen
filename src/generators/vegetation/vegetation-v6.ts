import { createOrthonormalBasis } from '../../core/geometry/curve';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  dotProduct,
  mixVectors,
  normalizeVector,
  rotateVectorAroundY,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { flowerDefaultsV5, isConiferSpecies, isOrchardSpecies, isPalmSpecies } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { generateGiantBambooTree } from './bamboo-tree';
import { generateBonsaiTree } from './bonsai-tree';
import { generateConiferTree } from './conifer-tree';
import { generateDragonTree } from './dragon-tree';
import { appendOrchardFruits } from './orchard-fruits';
import type { OrchardFruitAnchor } from './orchard-fruits';
import { generatePalmTree } from './palm-tree';
import { generateProcThreeTree } from './procthreetree-canopy';
import { generateVegetationV4 } from './vegetation-v4';
import { batch, corolla, individualCards, pedicel, planCluster } from './vegetation-v5';
import type { FlowerAnchor, FlowerMesh, SprayAnchor, Vector } from './vegetation-v5';

export interface BakeView {
  right: Vector;
  up: Vector;
  forward: Vector;
}

export interface BakeSource {
  meshes: FlowerMesh[];
  center: Vector;
  width: number;
  height: number;
  depth: number;
  view: BakeView;
  tile: number;
}

interface ClusterTemplate {
  flowers: FlowerAnchor[];
  meshes: FlowerMesh[];
  center: Vector;
  span: number;
}

export const clusterViews: readonly BakeView[] = [
  { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] },
  { right: [0, 0, -1], up: [0, 1, 0], forward: [1, 0, 0] },
  { right: [1, 0, 0], up: [0, 0, -1], forward: [0, 1, 0] },
];

const sideView: BakeView = { right: [1, 0, 0], up: [0, 0, 1], forward: [0, -1, 0] };
const TILE_INSET = 0.025;

export function bakedUV(tile: number, u: number, v: number): [number, number] {
  return [
    ((tile % 4) + TILE_INSET + u * (1 - 2 * TILE_INSET)) / 4,
    1 - (Math.floor(tile / 4) + 1 - TILE_INSET - v * (1 - 2 * TILE_INSET)) / 4,
  ];
}

function measureMeshBounds(meshes: readonly FlowerMesh[]) {
  const lo: Vector = [Infinity, Infinity, Infinity];
  const hi: Vector = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        lo[axis] = Math.min(lo[axis]!, mesh.positions[i + axis]!);
        hi[axis] = Math.max(hi[axis]!, mesh.positions[i + axis]!);
      }
    }
  }
  const center = scaleVector(addVectors(lo, hi), 0.5);
  const size = subtractVectors(hi, lo);
  return { center, size, span: Math.max(...size) * 1.16 };
}

function createReferenceRecipe(recipe: TreeRecipe): TreeRecipe {
  const stage = recipe.parameters.bloomStage;
  return {
    ...recipe,
    lod: 0,
    parameters: {
      ...recipe.parameters,
      health: 'healthy',
      flowerDensity: 1,
      bloomStage: stage === 'buds' || stage === 'fading' ? stage : 'bloom',
      flowerModel: 'corolla',
    },
  };
}

export function createClusterTemplates(recipe: TreeRecipe): ClusterTemplate[] {
  const source = createReferenceRecipe(recipe);
  return Array.from({ length: 3 }, (_, variant) => {
    const flowers = planCluster(source, { base: [0, 0, 0], angle: 0, id: `bake-v6-${variant}`, inner: false }, true);
    const petals = batch('corollas');
    // Pack baked bouquet corollas into a dense, rounded botanical pom-pom globe (without mutating
    // template.flowers so deterministic flowerAnchors stay identical) and omit sub-pixel pedicel lines.
    for (const flower of flowers) {
      const packedFlower: FlowerAnchor = {
        ...flower,
        base: scaleVector(flower.base, 0.64),
        diameter: flower.diameter * 1.24,
      };
      corolla(petals, packedFlower, source, true);
    }
    const innerRng = createAssetRandom(deriveAssetSeed(recipe.seed, `bake-core-${variant}`));
    const baseDiam = flowers[0]?.diameter ?? 0.14;
    const spread = (recipe.parameters.clusterSpread ?? flowerDefaultsV5.clusterSpread) * 0.44;
    const coreCount = 18;
    for (let k = 0; k < coreCount; k++) {
      const azimuth = k * GOLDEN_ANGLE + variant * 1.15 + innerRng() * 0.32;
      const elev = -0.65 + (k / (coreCount - 1)) * 1.85;
      const cosE = Math.cos(elev);
      const dir = normalizeVector([Math.cos(azimuth) * cosE, Math.sin(elev) + 0.10, Math.sin(azimuth) * cosE]);
      const layer = k < 8 ? 0.14 + 0.28 * innerRng() : 0.36 + 0.46 * innerRng();
      const dist = spread * layer;
      const coreFlower: FlowerAnchor = {
        id: `bake-core-${variant}-${k}`,
        base: scaleVector(dir, dist),
        direction: dir,
        diameter: baseDiam * (k < 8 ? 1.02 + 0.24 * innerRng() : 0.96 + 0.26 * innerRng()),
        opening: (recipe.parameters.bloomOpening ?? flowerDefaultsV5.bloomOpening) * (0.90 + 0.16 * innerRng()),
        tubeRatio: recipe.parameters.tubeRatio ?? flowerDefaultsV5.tubeRatio,
        rotation: innerRng() * Math.PI * 2,
        tint: k < 8 ? 0.66 + 0.16 * innerRng() : 0.84 + 0.20 * innerRng(),
        bud: k % 7 === 6,
        corolla: true,
      };
      corolla(petals, coreFlower, source, true);
    }
    const meshes = [petals];
    const bounds = measureMeshBounds(meshes);
    return { flowers, meshes, center: bounds.center, span: bounds.span };
  });
}

/** All projections are generated from the same corolla mesh used in the editor. */
export function createBakeSources(
  recipe: TreeRecipe,
  templates = createClusterTemplates(recipe),
): BakeSource[] {
  const result: BakeSource[] = [];
  templates.forEach((template, variant) => {
    clusterViews.forEach((view, index) => {
      result.push({
        meshes: template.meshes,
        center: template.center,
        width: template.span,
        height: template.span,
        depth: template.span,
        view,
        tile: variant * 4 + index,
      });
    });
  });

  const parameters = recipe.parameters;
  const source = createReferenceRecipe(recipe);
  for (let i = 0; i < 4; i++) {
    const isBud = i === 3;
    const mesh = batch('corollas');
    const flower: FlowerAnchor = {
      id: `single-${i}`,
      base: [0, 0, 0],
      direction: [0, 0, 1],
      diameter: 1,
      opening: parameters.bloomOpening ?? flowerDefaultsV5.bloomOpening,
      tubeRatio: parameters.tubeRatio ?? 1,
      rotation: i === 1 ? Math.PI / 5 : 0,
      tint: 1,
      bud: isBud,
      corolla: true,
    };
    corolla(mesh, flower, source, true);
    const bounds = measureMeshBounds([mesh]);
    const view = i < 2 ? clusterViews[0]! : sideView;
    const width = i < 2 ? Math.max(bounds.size[0], bounds.size[1]) * 1.12 : bounds.size[0] * 1.12;
    const height = i < 2 ? width : bounds.size[2] * 1.12;
    result.push({
      meshes: [mesh],
      center: [...bounds.center],
      width,
      height,
      depth: bounds.span,
      view,
      tile: 12 + i,
    });
  }
  return result;
}

interface ClusterCardPlacement {
  scale: number;
  offset: Vector;
  yawOffset: number;
  shade: number;
}

const DEFAULT_CLUSTER_PLACEMENT: ClusterCardPlacement = {
  scale: 1,
  offset: [0, 0, 0],
  yawOffset: 0,
  shade: 1,
};

function appendClusterCard(
  mesh: FlowerMesh,
  template: ClusterTemplate,
  spray: SprayAnchor,
  variant: number,
  viewIndex: number,
  placement: ClusterCardPlacement = DEFAULT_CLUSTER_PLACEMENT,
): void {
  const view = clusterViews[viewIndex]!;
  const angle = spray.angle + placement.yawOffset;
  const right = rotateVectorAroundY(view.right, angle);
  const up = rotateVectorAroundY(view.up, angle);
  const planeNormal = rotateVectorAroundY(view.forward, angle);
  const cardSpan = template.span * placement.scale;
  const center = addVectors(
    addVectors(spray.base, placement.offset),
    rotateVectorAroundY(scaleVector(template.center, placement.scale), angle),
  );
  const start = mesh.positions.length / 3;
  const steps = 2;

  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const u = j / steps;
      const v = i / steps;
      const nx = u * 2 - 1;
      const ny = v * 2 - 1;
      // Outward dome curvature softens intersecting planes into rounded botanical pom-pom clouds.
      const dome = (1 - Math.min(1, (nx * nx + ny * ny) * 0.5)) * cardSpan * 0.11;
      const offset = addVectors(
        addVectors(scaleVector(right, (u - 0.5) * cardSpan), scaleVector(up, (v - 0.5) * cardSpan)),
        scaleVector(planeNormal, dome),
      );
      const point = addVectors(center, offset);
      // Blend outward spherical normal with plane normal so lighting wraps smoothly around the whole umbel.
      const radialLen = Math.hypot(offset[0], offset[1], offset[2]);
      const sphereNormal = radialLen > 1e-5 ? scaleVector(offset, 1 / radialLen) : planeNormal;
      const blendedNormal = normalizeVector(addVectors(scaleVector(sphereNormal, 0.80), scaleVector(planeNormal, 0.20)));
      // Subtle vertical micro-gradient inside each puff enhances macro 3D cloud volume.
      const localShade = Math.min(1.06, Math.max(0.62, placement.shade * (0.90 + 0.14 * v)));
      mesh.positions.push(...point);
      mesh.normals.push(...blendedNormal);
      mesh.uvs.push(...bakedUV(variant * 4 + viewIndex, u, v));
      mesh.colors.push(localShade, localShade, localShade);
      mesh.weights.push(0.10 + 0.24 * Math.max(0, Math.min(1, (point[1] - spray.base[1]) / Math.max(cardSpan, 0.1))));
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const row = start + i * (steps + 1) + j;
      const next = row + steps + 1;
      mesh.indices.push(row, row + 1, next, row + 1, next + 1, next);
    }
  }
}

function stratifySprayAnchors(
  anchors: readonly SprayAnchor[],
  minY: number,
  crownSpanY: number,
  seed: string,
): SprayAnchor[] {
  const bandCount = 6;
  const bands: Array<Array<{ anchor: SprayAnchor; key: number }>> = Array.from({ length: bandCount }, () => []);

  for (const anchor of anchors) {
    const frac = Math.max(0, Math.min(0.9999, (anchor.base[1] - minY) / crownSpanY));
    const bandIndex = Math.floor(frac * bandCount);
    const rng = createAssetRandom(deriveAssetSeed(seed, `v6-stratify/${anchor.id}`));
    // Prioritize outer sunlit crown shoots first, then fill interior shoots seamlessly.
    const key = (anchor.inner ? 1 : 0) + rng() * 0.99;
    bands[bandIndex]!.push({ anchor, key });
  }

  for (const band of bands) {
    band.sort((a, b) => a.key - b.key);
  }

  // Round-robin interleave across summit, upper, mid, and lower tiers so every density covers 100% of the crown.
  const order = [5, 2, 0, 4, 1, 3];
  const cursors = new Array<number>(bandCount).fill(0);
  const stratified: SprayAnchor[] = [];
  let remaining = anchors.length;

  while (remaining > 0) {
    let progressed = false;
    for (const bandIdx of order) {
      const band = bands[bandIdx]!;
      const cursor = cursors[bandIdx]!;
      if (cursor < band.length) {
        stratified.push(band[cursor]!.anchor);
        cursors[bandIdx] = cursor + 1;
        remaining--;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return stratified;
}

function appendBanksiaFlowerSpikes(
  mesh: FlowerMesh,
  anchors: readonly SprayAnchor[],
  recipe: TreeRecipe,
): void {
  const outer = anchors.filter(a => !a.inner);
  const candidates = outer.length > 0 ? outer : anchors;
  if (candidates.length === 0) return;

  const lod = recipe.lod;
  const maxSpikes = lod === 0 ? 22 : lod === 1 ? 14 : 8;
  const rings = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const sides = lod === 0 ? 9 : lod === 1 ? 7 : 5;
  const stride = Math.max(1, Math.floor(candidates.length / maxSpikes));
  const spikeHeight = recipe.parameters.height * 0.036 * (recipe.parameters.flowerScale ?? 1);
  const spikeRadius = spikeHeight * 0.36;

  const goldBase = srgbHexToLinear('#c89614');
  const goldMid = srgbHexToLinear('#e0b31e');
  const goldTip = srgbHexToLinear('#ebd02e');
  const customFlower = recipe.parameters.flowerColor ? srgbHexToLinear(recipe.parameters.flowerColor) : null;

  let count = 0;
  for (let idx = 0; idx < candidates.length && count < maxSpikes; idx += stride) {
    const anchor = candidates[idx]!;
    const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `banksia-spike/${anchor.id}`));
    const tiltAngle = anchor.angle + (rng() - 0.5) * 0.4;
    const axis = normalizeVector([Math.cos(tiltAngle) * 0.28, 0.96, Math.sin(tiltAngle) * 0.28]);
    const basis = createOrthonormalBasis(axis, rng() * TAU);
    const h = spikeHeight * (0.85 + rng() * 0.32);
    const rMax = spikeRadius * (0.88 + rng() * 0.24);
    const base: Vector3Tuple = [
      anchor.base[0] + axis[0] * rMax * 0.4,
      anchor.base[1] + axis[1] * rMax * 0.4,
      anchor.base[2] + axis[2] * rMax * 0.4,
    ];
    const start = mesh.positions.length / 3;

    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      // Cylindrical bottlebrush profile rounded cleanly at base and tip
      const profile = Math.sin(Math.PI * clamp(t * 0.92 + 0.04, 0.02, 0.98));
      const rad = rMax * (0.28 + 0.72 * Math.pow(profile, 0.55));
      const center = addVectors(base, scaleVector(axis, h * t));
      const colBase = customFlower ?? (t < 0.5 ? mixVectors(goldBase, goldMid, t * 2) : mixVectors(goldMid, goldTip, (t - 0.5) * 2));

      for (let s = 0; s <= sides; s++) {
        const a = (TAU * (s % sides)) / sides;
        const bractJitter = 1 + 0.14 * Math.sin(a * 5 + t * 14);
        const radial = addVectors(scaleVector(basis.right, Math.cos(a)), scaleVector(basis.up, Math.sin(a)));
        const pos = addVectors(center, scaleVector(radial, rad * bractJitter));
        const normal = normalizeVector(addVectors(radial, scaleVector(axis, (t - 0.5) * 0.45)));
        const shade = 0.80 + 0.28 * t;
        appendMeshVertex(mesh, pos, normal, s / sides, t, scaleVector(colBase, shade), 0.18 + 0.25 * t);
      }
    }
    appendQuadGridIndices(mesh, start, rings, sides);
    count++;
  }
}

export function generateVegetationV6(recipe: TreeRecipe) {
  if (recipe.parameters.form !== 'shrub') {
    if (isConiferSpecies(recipe.parameters.species)) {
      return generateConiferTree(recipe);
    }
    if (isPalmSpecies(recipe.parameters.species) || recipe.parameters.species === 'acai-tree') {
      return generatePalmTree(recipe);
    }
    if (recipe.parameters.species === 'bonsai') {
      return generateBonsaiTree(recipe);
    }
    if (recipe.parameters.species === 'dragon-tree' || recipe.parameters.species === 'joshua-tree') {
      return generateDragonTree(recipe);
    }
    if (recipe.parameters.species === 'giant-bamboo') {
      return generateGiantBambooTree(recipe);
    }
  }
  let anchors: SprayAnchor[] = [];
  let fruitAnchors: OrchardFruitAnchor[] = [];
  let ground = 0;
  let woodAndLeaves;

  if (recipe.parameters.form !== 'shrub') {
    const ptt = generateProcThreeTree(recipe);
    woodAndLeaves = ptt.meshes;
    anchors = ptt.sprayAnchors;
    fruitAnchors = ptt.fruitAnchors;
    ground = ptt.groundOffset;
  } else {
    woodAndLeaves = generateVegetationV4(recipe, {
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
  }

  const parameters = recipe.parameters;
  const stage = parameters.bloomStage ?? (parameters.ornamental ? 'bloom' : 'foliage');
  const mode = parameters.flowerModel ?? 'corolla';
  const density = parameters.flowerDensity ?? 0.85;
  const hasFlowers = parameters.health !== 'dead' && stage !== 'bare' && stage !== 'foliage' && density > 0;
  const templates = hasFlowers ? createClusterTemplates(recipe) : [];

  const cards = batch('flowers');
  const corollas = batch('corollas');
  const stems = batch('pedicels');
  const flowerAnchors: FlowerAnchor[] = [];
  let clusterCount = 0;
  let corollaCount = 0;
  let bakedClusters = 0;
  const useBake = mode === 'baked' || (mode === 'hybrid' && recipe.lod > 0);
  const acceptedBases: Vector[] = [];

  if (hasFlowers && anchors.length > 0) {
    // Measure crown vertical span for macro canopy shading and full-crown vertical stratification.
    let minY = Infinity;
    let maxY = -Infinity;
    let maxR = 0.5;
    for (const anchor of anchors) {
      if (anchor.base[1] < minY) minY = anchor.base[1];
      if (anchor.base[1] > maxY) maxY = anchor.base[1];
      const r = Math.hypot(anchor.base[0], anchor.base[2]);
      if (r > maxR) maxR = r;
    }
    const crownSpanY = Math.max(0.5, maxY - minY);
    const clampedDensity = Math.max(0, Math.min(1, density));
    const stageScale = stage === 'buds' ? 0.72 : stage === 'fading' ? 0.55 : 1;
    const crownVolumeScale = 1.24 + 0.26 * clampedDensity * stageScale;
    const orderedAnchors = stratifySprayAnchors(anchors, minY, crownSpanY, recipe.seed);

    // Scale cluster budget identically across all floral representations so flowerAnchors stay invariant.
    const isFullCorolla = !useBake && mode === 'corolla';
    const maxClusters =
      recipe.lod === 0
        ? Math.round(68 + 162 * clampedDensity)
        : recipe.lod === 1
          ? Math.round(44 + 88 * clampedDensity)
          : Math.round(24 + 54 * clampedDensity);

    // At peak density in pure 3D corolla mode on LOD 0, emit the outermost sculpted corollas per bouquet
    // slightly larger so 230 full-crown clusters form a dense golden dome within GPU triangle budgets.
    const denseCorollaT = Math.max(0, (clampedDensity - 0.52) / 0.48);
    const corollaScaleBoost = isFullCorolla && recipe.lod === 0 ? 1 + 0.14 * denseCorollaT : 1;

    for (const spray of orderedAnchors) {
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `v6-placement/${spray.id}`));
      const innerWeight = spray.inner
        ? 0.55 + 0.40 * clampedDensity
        : Math.min(1, 0.94 + 0.06 * clampedDensity);
      const chance =
        clampedDensity
        * (stage === 'buds' ? 0.78 : stage === 'fading' ? 0.45 : 1)
        * (parameters.health === 'dry' ? 0.6 : 1)
        * innerWeight;
      if (rng() >= chance) continue;

      if (recipe.generatorVersion >= 9) {
        if (acceptedBases.length >= maxClusters) break;
        const denseRelax = Math.max(0.16, 1 - 0.84 * Math.max(0, clampedDensity - 0.25) / 0.75);
        const minimumDistance = Math.max(
          0.06,
          (parameters.clusterSpread ?? 0.28) * Math.max(0.14, parameters.crownGap ?? 0.30) * 1.95 * denseRelax,
        );
        if (acceptedBases.some(base => Math.hypot(...subtractVectors(base, spray.base)) < minimumDistance)) continue;
        acceptedBases.push(spray.base);
      }

      const variant = Math.floor(rng() * templates.length);
      const template = templates[variant]!;
      clusterCount++;

      const renderCorollaLimit =
        isFullCorolla && recipe.lod === 0 && denseCorollaT > 0
          ? Math.max(6, Math.round(template.flowers.length * (1 - 0.34 * denseCorollaT)))
          : template.flowers.length;

      for (let fi = 0; fi < template.flowers.length; fi++) {
        const local = template.flowers[fi]!;
        const flower: FlowerAnchor = {
          ...local,
          id: `${spray.id}/${local.id}`,
          diameter: local.diameter * corollaScaleBoost,
          base: addVectors(spray.base, rotateVectorAroundY(local.base, spray.angle)),
          direction: rotateVectorAroundY(local.direction, spray.angle),
        };
        flower.corolla = !useBake && (mode === 'corolla' || (mode === 'hybrid' && rng() < (parameters.corollaFraction ?? 0.15)));
        flowerAnchors.push({ ...flower, base: subtractVectors(flower.base, [0, ground, 0]) });
        if (useBake) continue;
        if (isFullCorolla && fi >= renderCorollaLimit) continue;
        pedicel(stems, spray.base, flower.base, flower.diameter);
        if (flower.corolla) {
          corolla(corollas, flower, recipe);
          corollaCount++;
        } else {
          individualCards(cards, flower, recipe, (tile, u, v) => bakedUV(12 + tile, u, v));
        }
      }

      const heightFrac = Math.max(0, Math.min(1, (spray.base[1] - minY) / crownSpanY));
      const radialFrac = Math.min(1, Math.hypot(spray.base[0], spray.base[2]) / maxR);
      const baseShade = 0.72 + 0.24 * heightFrac + 0.10 * radialFrac;

      if (useBake) {
        bakedClusters++;
        const viewCount = recipe.lod === 2 ? 2 : 3;
        const primaryScale = crownVolumeScale * (recipe.lod === 2 ? 1.30 : 1.0) * (0.90 + 0.22 * rng());
        for (let view = 0; view < viewCount; view++) {
          appendClusterCard(cards, template, spray, variant, view, {
            scale: primaryScale,
            offset: [0, 0, 0],
            yawOffset: 0,
            shade: baseShade,
          });
        }
        // Spawn lush overlapping companion pom-pom clouds around each blooming branch tip at medium/high
        // density so peak-bloom Ipês form a continuous, billowing floral canopy dome without excessive overdraw.
        if (recipe.lod < 2 && density > 0.45 && stage === 'bloom') {
          const puffCount = Math.max(
            0,
            Math.round((density - 0.38) * (recipe.lod === 0 ? 2.4 : 1.5) * (spray.inner ? 0.72 : 1.08)),
          );
          const puffRng = createAssetRandom(deriveAssetSeed(recipe.seed, `v6-puffs/${spray.id}`));
          const puffRadius = template.span * crownVolumeScale;
          for (let p = 0; p < puffCount; p++) {
            const azimuth = p * GOLDEN_ANGLE + puffRng() * 0.9;
            const horiz = puffRadius * (0.36 + 0.44 * puffRng());
            const vert = puffRadius * (-0.06 + 0.56 * puffRng());
            const puffOffset: Vector = [Math.cos(azimuth) * horiz, vert, Math.sin(azimuth) * horiz];
            const puffVariant = Math.floor(puffRng() * templates.length);
            const puffTemplate = templates[puffVariant]!;
            const puffScale = crownVolumeScale * (0.86 + 0.38 * puffRng());
            const puffYaw = (puffRng() - 0.5) * Math.PI * 2;
            const puffShade = Math.min(1.06, Math.max(0.64, baseShade + (vert > 0.08 ? 0.07 : -0.07) + (puffRng() - 0.5) * 0.08));
            const puffViews = recipe.lod === 0 ? 3 : 2;
            for (let view = 0; view < puffViews; view++) {
              appendClusterCard(cards, puffTemplate, spray, puffVariant, view, {
                scale: puffScale,
                offset: puffOffset,
                yawOffset: puffYaw,
                shade: puffShade,
              });
            }
          }
        }
      } else if (mode === 'hybrid' && recipe.lod === 0 && density > 0.52 && stage === 'bloom') {
        // In hybrid close-up mode, tuck lush baked floral backdrop puffs behind the 3D hero corollas
        // so the canopy looks dense and full both from afar and up close.
        const backdropCount = Math.max(1, Math.round((density - 0.48) * 2.4));
        const puffRng = createAssetRandom(deriveAssetSeed(recipe.seed, `v6-hybrid-puffs/${spray.id}`));
        const puffRadius = template.span * crownVolumeScale;
        for (let p = 0; p < backdropCount; p++) {
          const azimuth = p * GOLDEN_ANGLE + puffRng() * 0.9;
          const horiz = puffRadius * (0.26 + 0.42 * puffRng());
          const vert = puffRadius * (-0.08 + 0.44 * puffRng());
          const puffOffset: Vector = [Math.cos(azimuth) * horiz, vert, Math.sin(azimuth) * horiz];
          const puffVariant = Math.floor(puffRng() * templates.length);
          const puffTemplate = templates[puffVariant]!;
          const puffScale = crownVolumeScale * (0.90 + 0.32 * puffRng());
          const puffYaw = (puffRng() - 0.5) * Math.PI * 2;
          const puffShade = Math.min(1.04, Math.max(0.64, baseShade - 0.04 + (vert > 0.06 ? 0.05 : -0.05)));
          for (let view = 0; view < 2; view++) {
            appendClusterCard(cards, puffTemplate, spray, puffVariant, view, {
              scale: puffScale,
              offset: puffOffset,
              yawOffset: puffYaw,
              shade: puffShade,
            });
          }
        }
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
  if (
    recipe.parameters.species === 'banksia'
    && recipe.parameters.health !== 'dead'
    && stage !== 'bare'
    && !recipe.parameters.ornamental
    && recipe.parameters.form !== 'shrub'
    && (recipe.parameters.flowerDensity ?? 0.85) > 0
  ) {
    appendBanksiaFlowerSpikes(stems, anchors, recipe);
  }

  const floralMeshes = [stems, cards, corollas].filter(mesh => mesh.indices.length > 0);
  for (const mesh of floralMeshes) {
    for (let i = 1; i < mesh.positions.length; i += 3) {
      mesh.positions[i] = mesh.positions[i]! - ground;
    }
  }
  const focus = flowerAnchors.reduce<FlowerAnchor | undefined>(
    (best, flower) => (!best || dotProduct(flower.base, flower.base) > dotProduct(best.base, best.base) ? flower : best),
    undefined,
  );
  return {
    meshes: [...woodAndLeaves, ...floralMeshes],
    flowerStats: { flowerCount: flowerAnchors.length, clusterCount, corollaCount, bakedClusters },
    flowerAnchors,
    flowerFocus: focus?.base,
  };
}
