/**
 * Pure Botanical Species Morphology Builder.
 *
 * Orchestrates Space Colonization, L-Systems, Phyllotaxis, and Parametric Organ Generators
 * (leaves, petals, flowers, inflorescences) into transferable raw geometry buffers and a
 * canonical `PlantGraph`.
 *
 * Pure core module: zero DOM and zero Three.js dependencies.
 * Executes identically inside browser Web Workers, main thread, and Node.js.
 */

import type { AssetLod } from '../../model/assets/contract';
import type { ProductionProfileId, SpeciesDefinition } from '../../model/assets/species-definition';
import { createPlantMeshBuffers } from '../geometry/mesh';
import type { PlantMeshBuffers } from '../geometry/mesh';
import {
  appendParallelTransportTube,
  computeVertexTangents,
  recomputeSmoothNormals,
} from '../geometry/organic-surfaces';
import { clamp, lerp, mixVectors, normalizeVector, srgbHexToLinear } from '../geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../geometry/vector';
import { createSeededRandom } from '../random';
import { createBotanicalLSystemPreset, runLSystem } from './lsystem';
import { generateParametricLeaf } from './organs/leaf-generator';
import { generateInflorescence } from './organs/inflorescence-generator';
import { generatePhyllotaxis } from './phyllotaxis';
import type { BotanicalAxis, OrganAnchor, PlantGraph } from './plant-graph';
import { runSpaceColonization } from './space-colonization';

export interface SpeciesBuildOptions {
  readonly seed: string;
  readonly profile?: ProductionProfileId;
  readonly lod?: AssetLod;
  readonly ageYears?: number;
  readonly onProgress?: (progress: number, stage: string) => void;
}

export interface PackedMeshSlot {
  readonly slot:
    | 'wood'
    | 'leaf-blade'
    | 'leaf-petiole'
    | 'flower-stem'
    | 'flower-sepals'
    | 'flower-petals'
    | 'flower-center';
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly colors: Float32Array;
  readonly windWeights: Float32Array;
  readonly indices: Uint32Array;
  readonly tangents?: Float32Array;
}

export interface OrganInstanceTransform {
  /** Packed 3D position [x, y, z]. */
  readonly position: readonly [number, number, number];
  /** Packed unit quaternion [x, y, z, w]. */
  readonly quaternion: readonly [number, number, number, number];
  /** Uniform scale multiplier. */
  readonly scale: number;
}

export interface PackedInstanceStream {
  /** Packed [px, py, pz] per instance (length = count * 3). */
  readonly positions: Float32Array;
  /** Packed [qx, qy, qz, qw] per instance (length = count * 4). */
  readonly quaternions: Float32Array;
  /** Packed [scale] per instance (length = count). */
  readonly scales: Float32Array;
  readonly count: number;
}

export interface SpeciesMorphologyBuffers {
  readonly speciesId: string;
  readonly seed: string;
  readonly profile: ProductionProfileId;
  readonly lod: AssetLod;
  readonly graph: PlantGraph;
  readonly meshes: readonly PackedMeshSlot[];
  /** Prototype leaf blade mesh + instance stream used when profile === 'game' (GPU instancing). */
  readonly instancedLeafBlade?: {
    readonly prototype: PackedMeshSlot;
    readonly instances: PackedInstanceStream;
  };
  readonly instancedLeafPetiole?: {
    readonly prototype: PackedMeshSlot;
    readonly instances: PackedInstanceStream;
  };
  readonly metrics: {
    readonly vertexCount: number;
    readonly triangleCount: number;
    readonly instanceCount: number;
    readonly axisCount: number;
    readonly organCount: number;
    readonly generationMs: number;
  };
}

function packMeshSlot<Slot extends PackedMeshSlot['slot']>(
  slot: Slot,
  mesh: PlantMeshBuffers<string>,
  withTangents: boolean,
): PackedMeshSlot | null {
  if (mesh.positions.length === 0 || mesh.indices.length === 0) {
    return null;
  }
  const positions = new Float32Array(mesh.positions);
  const normals = new Float32Array(mesh.normals);
  const uvs = new Float32Array(mesh.uvs);
  const colors = new Float32Array(mesh.colors);
  const windWeights = new Float32Array(mesh.weights);
  const indices = new Uint32Array(mesh.indices);
  const tangents = withTangents ? computeVertexTangents(mesh) : undefined;

  return {
    slot,
    positions,
    normals,
    uvs,
    colors,
    windWeights,
    indices,
    ...(tangents ? { tangents } : {}),
  };
}

function rotateVectorByQuaternion(
  v: ReadonlyVector3Tuple,
  q: readonly [number, number, number, number],
): Vector3Tuple {
  const [qx, qy, qz, qw] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

function appendTransformedMesh(
  target: PlantMeshBuffers<string>,
  source: PlantMeshBuffers<string>,
  position: ReadonlyVector3Tuple,
  quaternion: readonly [number, number, number, number],
  scale: number,
): void {
  const vertexOffset = target.positions.length / 3;
  const vertexCount = source.positions.length / 3;

  for (let i = 0; i < vertexCount; i += 1) {
    const pIdx = i * 3;
    const uvIdx = i * 2;
    const sp: Vector3Tuple = [
      (source.positions[pIdx] ?? 0) * scale,
      (source.positions[pIdx + 1] ?? 0) * scale,
      (source.positions[pIdx + 2] ?? 0) * scale,
    ];
    const rp = rotateVectorByQuaternion(sp, quaternion);
    target.positions.push(rp[0] + position[0], rp[1] + position[1], rp[2] + position[2]);

    const sn: Vector3Tuple = [
      source.normals[pIdx] ?? 0,
      source.normals[pIdx + 1] ?? 1,
      source.normals[pIdx + 2] ?? 0,
    ];
    const rn = normalizeVector(rotateVectorByQuaternion(sn, quaternion));
    target.normals.push(rn[0], rn[1], rn[2]);

    target.uvs.push(source.uvs[uvIdx] ?? 0, source.uvs[uvIdx + 1] ?? 0);
    target.colors.push(
      source.colors[pIdx] ?? 1,
      source.colors[pIdx + 1] ?? 1,
      source.colors[pIdx + 2] ?? 1,
    );
    target.weights.push(source.weights[i] ?? 0.5);
  }

  for (let i = 0; i < source.indices.length; i += 1) {
    target.indices.push((source.indices[i] ?? 0) + vertexOffset);
  }
}

function sampleAxisFrame(axis: BotanicalAxis, t: number): { position: Vector3Tuple } {
  const pointCount = axis.radii.length;
  if (pointCount === 0) return { position: [0, 0, 0] };
  const clamped = clamp(t, 0, 1);
  const floatIndex = clamped * (pointCount - 1);
  const lower = Math.min(pointCount - 1, Math.max(0, Math.floor(floatIndex)));
  const upper = Math.min(pointCount - 1, lower + 1);
  const blend = floatIndex - lower;
  const lo = lower * 3;
  const hi = upper * 3;
  return {
    position: [
      lerp(axis.points[lo] ?? 0, axis.points[hi] ?? 0, blend),
      lerp(axis.points[lo + 1] ?? 0, axis.points[hi + 1] ?? 0, blend),
      lerp(axis.points[lo + 2] ?? 0, axis.points[hi + 2] ?? 0, blend),
    ],
  };
}

function resolveMaturityScales(species: SpeciesDefinition, ageYears?: number): {
  heightScale: number;
  girthScale: number;
  densityScale: number;
} {
  const targetAge = ageYears ?? species.maturity.adultAgeYears;
  const span = Math.max(0.001, species.maturity.maxAgeYears - species.maturity.minAgeYears);
  const t = clamp((targetAge - species.maturity.minAgeYears) / span, 0, 1);
  return {
    heightScale: lerp(species.maturity.heightScaleRange[0], species.maturity.heightScaleRange[1], t),
    girthScale: lerp(species.maturity.girthScaleRange[0], species.maturity.girthScaleRange[1], t),
    densityScale: lerp(species.maturity.densityScaleRange[0], species.maturity.densityScaleRange[1], t),
  };
}

function synthesizeRosetteGraph(
  species: SpeciesDefinition,
  seed: string,
  heightScale: number,
  girthScale: number,
  lod: AssetLod,
): PlantGraph {
  const stemHeight = Math.max(0.18, species.branching.trunkHeightMeters * heightScale);
  const baseRadius = Math.max(0.003, species.branching.trunkBaseRadiusMeters * girthScale);
  const steps = 6;
  const points = new Float32Array((steps + 1) * 3);
  const radii = new Float32Array(steps + 1);
  const rng = createSeededRandom(`rosette:${species.id}:${seed}`);
  const leanX = (rng() * 2 - 1) * stemHeight * 0.08;
  const leanZ = (rng() * 2 - 1) * stemHeight * 0.08;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points[i * 3] = leanX * t * t;
    points[i * 3 + 1] = stemHeight * t;
    points[i * 3 + 2] = leanZ * t * t;
    radii[i] = lerp(baseRadius, baseRadius * 0.45, t);
  }

  const stemAxis: BotanicalAxis = {
    id: 'stem-0',
    parentId: null,
    order: 0,
    points,
    radii,
    age: 1,
    stiffness: 0.72,
  };

  const organs: OrganAnchor[] = [];

  if (species.leaf.enabled) {
    const baseLeafCount = lod === 0 ? 12 : lod === 1 ? 8 : 5;
    const placements = generatePhyllotaxis({
      pattern: species.leaf.phyllotaxis,
      count: baseLeafCount,
      seed: `${seed}:leaves`,
      layout: 'stem',
      span: stemHeight * 0.72,
      baseRadius: baseRadius * 1.05,
      pitchRangeDeg: [36, 74],
      scaleRange: [1.15, 0.72],
      angleJitterDeg: species.randomization.angleJitterDeg * 0.5,
      scaleJitter: species.randomization.scaleJitter * 0.45,
    });

    for (let i = 0; i < placements.length; i += 1) {
      const p = placements[i]!;
      organs.push({
        id: `rosette-leaf-${i}`,
        axisId: stemAxis.id,
        kind: 'leaf',
        t: clamp(0.08 + p.t * 0.68, 0.05, 0.82),
        orientation: p.orientation,
        scale: p.scale,
      });
    }
  }

  if (species.flower.enabled) {
    organs.push({
      id: 'rosette-flower-apex',
      axisId: stemAxis.id,
      kind: 'flower',
      t: 0.99,
      orientation: [0, 0, 0, 1],
      scale: 1.0,
    });
  }

  return {
    speciesId: species.id,
    seed,
    rootIds: [stemAxis.id],
    axes: [stemAxis],
    organs,
  };
}

function buildSkeletonGraph(
  species: SpeciesDefinition,
  seed: string,
  profile: ProductionProfileId,
  lod: AssetLod,
  scales: { heightScale: number; girthScale: number; densityScale: number },
): PlantGraph {
  const arch = species.branching.architecture;
  const trunkHeight = species.branching.trunkHeightMeters * scales.heightScale;
  const crownRadius = species.branching.crownRadiusMeters * scales.heightScale;
  const baseRadius = species.branching.trunkBaseRadiusMeters * scales.girthScale;

  if (arch === 'space-colonization' || arch === 'hierarchical-tiers') {
    const baseAttractors = profile === 'archviz' ? 380 : 210;
    const lodFactor = lod === 0 ? 1 : lod === 1 ? 0.65 : 0.4;
    const attractionCount = Math.max(
      40,
      Math.round(baseAttractors * lodFactor * scales.densityScale),
    );
    const maxNodes = profile === 'archviz' ? (lod === 0 ? 780 : 420) : (lod === 0 ? 440 : 240);
    const res = runSpaceColonization({
      speciesId: species.id,
      seed,
      envelope: species.branching.crownEnvelope,
      attractionCount,
      trunkHeight: Math.max(0.25, trunkHeight * 0.48),
      crownRadius: Math.max(0.35, crownRadius),
      crownHeight: Math.max(0.55, trunkHeight * 0.72),
      gravitropism: species.branching.gravitropism,
      phototropism: species.branching.phototropism,
      baseRadius: Math.max(0.012, baseRadius),
      tipRadius: Math.max(0.004, baseRadius * 0.06),
      pipeExponent: species.branching.pipeModelExponent,
      maxNodes,
      maxIterations: profile === 'archviz' ? 95 : 68,
      organKind: species.category === 'fern' ? 'frond' : 'leaf',
      organScale: 1.0,
    });
    return res.graph;
  }

  if (arch === 'lsystem' || arch === 'climbing-vine') {
    const presetId = species.branching.lsystemPreset
      ?? (arch === 'climbing-vine' ? 'vine' : species.category === 'fern' ? 'fern' : species.category === 'succulent' ? 'cactus' : 'shrub');
    const preset = createBotanicalLSystemPreset(presetId, seed);
    const iterAdjust = lod === 2 ? -1 : 0;
    const res = runLSystem({
      ...preset,
      speciesId: species.id,
      iterations: Math.max(2, preset.iterations + iterAdjust),
      defaultRadius: Math.max(0.004, (preset.defaultRadius ?? 0.02) * scales.girthScale),
      defaultLength: Math.max(0.04, (preset.defaultLength ?? 0.16) * scales.heightScale),
      maxSymbols: profile === 'archviz' ? 14_000 : 8_000,
    });
    return res.graph;
  }

  // 'rosette' (ornamental flowers, herbaceous rosettes)
  return synthesizeRosetteGraph(species, seed, scales.heightScale, scales.girthScale, lod);
}

/**
 * Generates complete transferable geometry buffers + canonical `PlantGraph` for a `SpeciesDefinition`.
 */
export function buildSpeciesMorphologyBuffers(
  species: SpeciesDefinition,
  options: SpeciesBuildOptions,
): SpeciesMorphologyBuffers {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const profile: ProductionProfileId = options.profile ?? 'game';
  const lod: AssetLod = options.lod ?? 0;
  const scales = resolveMaturityScales(species, options.ageYears);

  options.onProgress?.(0.08, 'skeleton');
  const graph = buildSkeletonGraph(species, options.seed, profile, lod, scales);

  options.onProgress?.(0.32, 'wood-tubes');
  const woodMesh = createPlantMeshBuffers('wood');
  const barkBaseColor = srgbHexToLinear(species.materials.barkColorHex);
  const barkTipColor = mixVectors(
    barkBaseColor,
    srgbHexToLinear(species.leaf.primaryColorHex),
    species.materials.barkFamily === 'smooth-green' || species.materials.barkFamily === 'ribbed-cactus' ? 0.35 : 0.12,
  );
  const isCactus = species.materials.barkFamily === 'ribbed-cactus';
  const baseRadialSegments = isCactus
    ? (profile === 'archviz' ? 18 : 12)
    : profile === 'archviz'
      ? (lod === 0 ? 10 : 7)
      : (lod === 0 ? 7 : 5);

  for (let axisIdx = 0; axisIdx < graph.axes.length; axisIdx += 1) {
    const axis = graph.axes[axisIdx]!;
    const pointCount = axis.radii.length;
    if (pointCount < 2) continue;

    const pts: Vector3Tuple[] = [];
    const rads: number[] = [];
    for (let i = 0; i < pointCount; i += 1) {
      pts.push([axis.points[i * 3]!, axis.points[i * 3 + 1]!, axis.points[i * 3 + 2]!]);
      rads.push(axis.radii[i]!);
    }

    const segs = Math.max(
      4,
      Math.round(baseRadialSegments - Math.min(3, axis.order * 1.2)),
    );

    appendParallelTransportTube(woodMesh, {
      points: pts,
      radii: rads,
      radialSegments: segs,
      colorStart: barkBaseColor,
      colorEnd: barkTipColor,
      windStart: clamp(axis.order * 0.14, 0, 0.65),
      windEnd: clamp(0.18 + axis.order * 0.22, 0.15, 0.95),
      fluteCount: isCactus ? 10 : axis.order === 0 ? 5 : 0,
      fluteDepth: isCactus ? 0.16 : axis.order === 0 ? 0.05 : 0,
      capStart: axis.order === 0,
      capEnd: true,
    });
  }

  recomputeSmoothNormals(woodMesh);

  options.onProgress?.(0.58, 'foliage-organs');
  const axisMap = new Map<string, BotanicalAxis>();
  for (const axis of graph.axes) {
    axisMap.set(axis.id, axis);
  }

  const leafBladeMesh = createPlantMeshBuffers('leaf-blade');
  const leafPetioleMesh = createPlantMeshBuffers('leaf-petiole');
  let instancedLeafBlade: SpeciesMorphologyBuffers['instancedLeafBlade'];
  let instancedLeafPetiole: SpeciesMorphologyBuffers['instancedLeafPetiole'];
  let totalInstanceCount = 0;

  if (species.leaf.enabled) {
    const leafAnchors = graph.organs.filter(
      o => o.kind === 'leaf' || o.kind === 'frond' || o.kind === 'needle',
    );
    const rng = createSeededRandom(`leaf-inst:${species.id}:${options.seed}`);

    // Cap organ density sensibly by profile & LOD so browser stays responsive
    const maxLeafInstances = profile === 'archviz'
      ? (lod === 0 ? 220 : 120)
      : (lod === 0 ? 320 : lod === 1 ? 160 : 80);

    const stride = leafAnchors.length > maxLeafInstances
      ? Math.ceil(leafAnchors.length / maxLeafInstances)
      : 1;
    const selectedAnchors = leafAnchors.filter((_, idx) => idx % stride === 0).slice(0, maxLeafInstances);

    if (selectedAnchors.length > 0) {
      // For tall woody trees, scale leaf spray cluster size proportional to canopy scale so foliage reads richly
      const isTree = species.category === 'tree';
      const sprayScaleBoost = isTree ? Math.max(1.8, Math.min(3.8, species.branching.crownRadiusMeters * 0.9)) : 1.0;

      const leafPrototype = generateParametricLeaf({
        shape: species.leaf.shape,
        compound: isTree && species.leaf.compound === 'simple' ? 'pinnate' : species.leaf.compound,
        margin: species.leaf.margin,
        lengthMeters: species.leaf.lengthMeters * sprayScaleBoost,
        widthMeters: species.leaf.widthMeters * sprayScaleBoost,
        longitudinalCurve: species.leaf.longitudinalCurve,
        transverseCup: species.leaf.transverseCup,
        marginUndulation: species.leaf.marginUndulation,
        veinRelief: species.leaf.veinRelief,
        thicknessMeters: species.leaf.thicknessMeters,
        leafletCount: isTree ? Math.max(5, species.leaf.leafletCount ?? 7) : species.leaf.leafletCount,
        primaryColorHex: species.leaf.primaryColorHex,
        secondaryColorHex: species.leaf.secondaryColorHex,
        profile,
        lod,
        seed: `${options.seed}:leaf-proto`,
      });

      if (profile === 'game') {
        // GPU-instancing path: expand tree terminal sites into lush phyllotactic rosettes (3–5 sprays per twig tip)
        const spraysPerAnchor = isTree ? (lod === 0 ? 5 : lod === 1 ? 3 : 2) : 1;
        const rosetteOffsets = spraysPerAnchor > 1
          ? generatePhyllotaxis({
              pattern: 'fibonacci-spiral',
              count: spraysPerAnchor,
              seed: `${options.seed}:spray`,
              layout: 'dome',
              span: Math.max(0.18, species.leaf.lengthMeters * sprayScaleBoost * 0.55),
              pitchRangeDeg: [24, 78],
              scaleRange: [0.82, 1.18],
            })
          : null;

        const totalCount = selectedAnchors.length * spraysPerAnchor;
        const instPos = new Float32Array(totalCount * 3);
        const instQuat = new Float32Array(totalCount * 4);
        const instScale = new Float32Array(totalCount);
        let writeIdx = 0;

        for (let i = 0; i < selectedAnchors.length; i += 1) {
          const anchor = selectedAnchors[i]!;
          const axis = axisMap.get(anchor.axisId);
          if (!axis) continue;
          const frame = sampleAxisFrame(axis, anchor.t);

          if (!rosetteOffsets) {
            const jitterScale = 1 + (rng() * 2 - 1) * species.randomization.scaleJitter * 0.45;
            const finalScale = Math.max(0.25, anchor.scale * jitterScale);
            instPos[writeIdx * 3] = frame.position[0];
            instPos[writeIdx * 3 + 1] = frame.position[1];
            instPos[writeIdx * 3 + 2] = frame.position[2];
            instQuat[writeIdx * 4] = anchor.orientation[0];
            instQuat[writeIdx * 4 + 1] = anchor.orientation[1];
            instQuat[writeIdx * 4 + 2] = anchor.orientation[2];
            instQuat[writeIdx * 4 + 3] = anchor.orientation[3];
            instScale[writeIdx] = finalScale;
            writeIdx += 1;
          } else {
            for (const sub of rosetteOffsets) {
              const jitterScale = 1 + (rng() * 2 - 1) * species.randomization.scaleJitter * 0.4;
              const finalScale = Math.max(0.45, anchor.scale * sub.scale * jitterScale);
              instPos[writeIdx * 3] = frame.position[0] + sub.position[0];
              instPos[writeIdx * 3 + 1] = frame.position[1] + sub.position[1];
              instPos[writeIdx * 3 + 2] = frame.position[2] + sub.position[2];
              instQuat[writeIdx * 4] = sub.orientation[0];
              instQuat[writeIdx * 4 + 1] = sub.orientation[1];
              instQuat[writeIdx * 4 + 2] = sub.orientation[2];
              instQuat[writeIdx * 4 + 3] = sub.orientation[3];
              instScale[writeIdx] = finalScale;
              writeIdx += 1;
            }
          }
        }

        const packedBlade = packMeshSlot('leaf-blade', leafPrototype.blade, true);
        if (packedBlade && writeIdx > 0) {
          instancedLeafBlade = {
            prototype: packedBlade,
            instances: {
              positions: instPos.subarray(0, writeIdx * 3),
              quaternions: instQuat.subarray(0, writeIdx * 4),
              scales: instScale.subarray(0, writeIdx),
              count: writeIdx,
            },
          };
          totalInstanceCount += writeIdx;
        }
        const packedPetiole = packMeshSlot('leaf-petiole', leafPrototype.petiole, false);
        if (packedPetiole && writeIdx > 0) {
          instancedLeafPetiole = {
            prototype: packedPetiole,
            instances: {
              positions: new Float32Array(instPos.subarray(0, writeIdx * 3)),
              quaternions: new Float32Array(instQuat.subarray(0, writeIdx * 4)),
              scales: new Float32Array(instScale.subarray(0, writeIdx)),
              count: writeIdx,
            },
          };
        }
      } else {
        // Archviz path: individualized blades with per-organ organic variation baked into mesh
        const variantCount = Math.min(4, Math.max(2, Math.ceil(selectedAnchors.length / 25)));
        const variants = [leafPrototype];
        for (let v = 1; v < variantCount; v += 1) {
          variants.push(
            generateParametricLeaf({
              shape: species.leaf.shape,
              compound: species.leaf.compound,
              margin: species.leaf.margin,
              lengthMeters: species.leaf.lengthMeters * (0.9 + rng() * 0.2),
              widthMeters: species.leaf.widthMeters * (0.9 + rng() * 0.2),
              longitudinalCurve: species.leaf.longitudinalCurve * (0.85 + rng() * 0.3),
              transverseCup: species.leaf.transverseCup * (0.85 + rng() * 0.3),
              marginUndulation: species.leaf.marginUndulation,
              veinRelief: species.leaf.veinRelief,
              thicknessMeters: species.leaf.thicknessMeters,
              leafletCount: species.leaf.leafletCount,
              primaryColorHex: species.leaf.primaryColorHex,
              secondaryColorHex: species.leaf.secondaryColorHex,
              profile,
              lod,
              seed: `${options.seed}:leaf-var-${v}`,
            }),
          );
        }

        for (let i = 0; i < selectedAnchors.length; i += 1) {
          const anchor = selectedAnchors[i]!;
          const axis = axisMap.get(anchor.axisId);
          if (!axis) continue;
          const frame = sampleAxisFrame(axis, anchor.t);
          const variant = variants[i % variants.length]!;
          const jitterScale = 1 + (rng() * 2 - 1) * species.randomization.scaleJitter * 0.45;
          const finalScale = Math.max(0.25, anchor.scale * jitterScale);

          appendTransformedMesh(leafBladeMesh, variant.blade, frame.position, anchor.orientation, finalScale);
          appendTransformedMesh(leafPetioleMesh, variant.petiole, frame.position, anchor.orientation, finalScale);
        }
      }
    }
  }

  options.onProgress?.(0.8, 'floral-organs');
  const flowerStemMesh = createPlantMeshBuffers('flower-stem');
  const flowerSepalsMesh = createPlantMeshBuffers('flower-sepals');
  const flowerPetalsMesh = createPlantMeshBuffers('flower-petals');
  const flowerCenterMesh = createPlantMeshBuffers('flower-center');

  if (species.flower.enabled) {
    let flowerAnchors = graph.organs.filter(o => o.kind === 'flower' || o.kind === 'bud');
    if (flowerAnchors.length === 0 && graph.axes.length > 0) {
      // Attach blooms to top terminal axes when species flowers but skeleton didn't emit explicit 'K' anchors
      const candidateAxes = graph.axes.slice(-Math.min(6, graph.axes.length));
      flowerAnchors = candidateAxes.map((axis, idx) => ({
        id: `auto-flower-${idx}`,
        axisId: axis.id,
        kind: 'flower' as const,
        t: 0.96,
        orientation: [0, 0, 0, 1] as const,
        scale: 1.0,
      }));
    }

    const maxFlowerSites = profile === 'archviz'
      ? (lod === 0 ? 12 : 6)
      : (lod === 0 ? 8 : 4);
    const selectedFlowerAnchors = flowerAnchors.slice(0, maxFlowerSites);

    if (selectedFlowerAnchors.length > 0) {
      const inflo = generateInflorescence({
        type: species.flower.inflorescence,
        symmetry: species.flower.symmetry,
        flowerCount: species.flower.floralCount,
        rachisLengthMeters: Math.max(0.08, species.flower.petalLengthMeters * 4.5),
        spreadRadiusMeters: Math.max(0.04, species.flower.petalLengthMeters * 2.2),
        petalCount: species.flower.petalCount,
        petalLengthMeters: species.flower.petalLengthMeters,
        petalWidthMeters: species.flower.petalWidthMeters,
        petalColorHex: species.flower.petalColorHex,
        centerColorHex: species.flower.centerColorHex,
        profile,
        lod,
        seed: `${options.seed}:inflorescence`,
      });

      for (const anchor of selectedFlowerAnchors) {
        const axis = axisMap.get(anchor.axisId);
        if (!axis) continue;
        const frame = sampleAxisFrame(axis, anchor.t);
        const scale = Math.max(0.4, anchor.scale);
        appendTransformedMesh(flowerStemMesh, inflo.stem, frame.position, anchor.orientation, scale);
        appendTransformedMesh(flowerSepalsMesh, inflo.sepals, frame.position, anchor.orientation, scale);
        appendTransformedMesh(flowerPetalsMesh, inflo.petals, frame.position, anchor.orientation, scale);
        appendTransformedMesh(flowerCenterMesh, inflo.center, frame.position, anchor.orientation, scale);
      }
    }
  }

  options.onProgress?.(0.95, 'packing');
  const meshes: PackedMeshSlot[] = [];
  const pushSlot = <S extends PackedMeshSlot['slot']>(
    slot: S,
    buf: PlantMeshBuffers<string>,
    withTangents: boolean,
  ): void => {
    const packed = packMeshSlot(slot, buf, withTangents);
    if (packed) meshes.push(packed);
  };

  pushSlot('wood', woodMesh, true);
  pushSlot('leaf-blade', leafBladeMesh, true);
  pushSlot('leaf-petiole', leafPetioleMesh, false);
  pushSlot('flower-stem', flowerStemMesh, false);
  pushSlot('flower-sepals', flowerSepalsMesh, false);
  pushSlot('flower-petals', flowerPetalsMesh, true);
  pushSlot('flower-center', flowerCenterMesh, false);

  let vertexCount = 0;
  let triangleCount = 0;
  for (const m of meshes) {
    vertexCount += m.positions.length / 3;
    triangleCount += m.indices.length / 3;
  }
  if (instancedLeafBlade) {
    vertexCount += (instancedLeafBlade.prototype.positions.length / 3) * instancedLeafBlade.instances.count;
    triangleCount += (instancedLeafBlade.prototype.indices.length / 3) * instancedLeafBlade.instances.count;
  }
  if (instancedLeafPetiole) {
    vertexCount += (instancedLeafPetiole.prototype.positions.length / 3) * instancedLeafPetiole.instances.count;
    triangleCount += (instancedLeafPetiole.prototype.indices.length / 3) * instancedLeafPetiole.instances.count;
  }

  const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  options.onProgress?.(1.0, 'done');

  return {
    speciesId: species.id,
    seed: options.seed,
    profile,
    lod,
    graph,
    meshes,
    ...(instancedLeafBlade ? { instancedLeafBlade } : {}),
    ...(instancedLeafPetiole ? { instancedLeafPetiole } : {}),
    metrics: {
      vertexCount: Math.round(vertexCount),
      triangleCount: Math.round(triangleCount),
      instanceCount: totalInstanceCount,
      axisCount: graph.axes.length,
      organCount: graph.organs.length,
      generationMs: Math.max(0, endTime - startTime),
    },
  };
}
