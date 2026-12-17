import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { alignMeshesToGround, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot, WildFloraVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import {
  generateCactusBuffers,
  generateLeafLitterBuffers,
  generateVineBuffers,
  generateWaterLilyBuffers,
} from './wild-flora-botanicals';
import {
  generateMushroomBuffers,
  generatePuffballDevilstrandBuffers,
  generateShiitakePolyporeBuffers,
} from './wild-flora-mushrooms';
import {
  generateFallenBranchBuffers,
  generateFallenLogBuffers,
  generateStumpBuffers,
} from './wild-flora-wood';

/** High-resolution pinnate fern frond: capped arching rachis + curved serrated botanical pinnae. */
export function appendFernFrond(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  yaw: number,
  length: number,
  archHeight: number,
  droop: number,
  baseCol: Vector3Tuple,
  midCol: Vector3Tuple,
  tipCol: Vector3Tuple,
  lod: 0 | 1 | 2,
  origin: Vector3Tuple = [0, 0.012, 0],
  seedPhase = 0,
): void {
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const sideX = -dz;
  const sideZ = dx;

  const rachis: BezierPoints = {
    p0: origin,
    p1: [origin[0] + dx * length * 0.22, origin[1] + archHeight * 0.74, origin[2] + dz * length * 0.22],
    p2: [origin[0] + dx * length * 0.68, origin[1] + archHeight * (1.04 - droop * 0.22), origin[2] + dz * length * 0.68],
    p3: [origin[0] + dx * length, Math.max(0.04, origin[1] + archHeight * (0.90 - droop * 0.76)), origin[2] + dz * length],
  };

  appendCappedBezierTube(mesh, {
    curve: rachis,
    segments: lod === 0 ? 10 : 6,
    sides: 5,
    radiusStart: Math.max(0.0045, length * 0.011),
    radiusEnd: Math.max(0.0014, length * 0.0026),
    colorStart: scaleVector(baseCol, 0.86),
    colorEnd: midCol,
    windStart: 0.04,
    windEnd: 0.85,
  });

  const pairs = lod === 0 ? 14 : lod === 1 ? 9 : 5;
  const pinnaRows = lod === 0 ? 5 : 3;
  const pinnaCols = lod === 0 ? 4 : 2;
  for (let i = 1; i <= pairs; i++) {
    const t = 0.12 + (i / (pairs + 1)) * 0.84;
    const sample = sampleBezierPoint(rachis, t);
    const fwd = normalizeVector(sample.tangent);
    const env = Math.sin(Math.PI * Math.pow(clamp((t - 0.08) / 0.92, 0.02, 0.98), 0.76));
    const pinnaLen = length * 0.23 * env;
    const pinnaW = pinnaLen * 0.36;
    const colA = mixVectors(baseCol, midCol, t);
    const colB = mixVectors(midCol, tipCol, t);

    for (const s of [-1, 1] as const) {
      const pDir = normalizeVector([
        sideX * s * 0.84 + fwd[0] * 0.44,
        fwd[1] * 0.22 + 0.10,
        sideZ * s * 0.84 + fwd[2] * 0.44,
      ]);
      appendHighResBotanicalLeaf(mesh, {
        origin: sample.position,
        direction: pDir,
        length: pinnaLen,
        width: pinnaW,
        shape: 'serrated',
        rows: pinnaRows,
        cols: pinnaCols,
        arch: 0.08,
        droop: 0.16 + t * 0.10,
        cup: 0.06,
        vFold: 0.07,
        colorBase: colA,
        colorTip: colB,
        windBase: t * t * 0.55,
        windTip: t * t * 0.92,
        splitSeed: seedPhase + i * 1.3 + s,
      });
    }
  }
}

/** Coiled young fern fiddlehead (crosier) unfurling from the center crown. */
function appendFiddlehead(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  yaw: number,
  height: number,
  baseCol: Vector3Tuple,
  tipCol: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const steps = lod === 0 ? 16 : 10;
  const sides = lod === 0 ? 6 : 4;
  const pts: Vector3Tuple[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (t < 0.55) {
      const k = t / 0.55;
      pts.push([dx * height * 0.12 * k, height * (0.04 + 0.72 * k), dz * height * 0.12 * k]);
    } else {
      const k = (t - 0.55) / 0.45;
      const spiralAngle = k * TAU * 1.45;
      const spiralR = height * 0.14 * (1 - k * 0.72);
      const centerX = dx * height * 0.24;
      const centerY = height * 0.76;
      const centerZ = dz * height * 0.24;
      pts.push([
        centerX - dx * Math.cos(spiralAngle) * spiralR,
        centerY + Math.sin(spiralAngle) * spiralR,
        centerZ - dz * Math.cos(spiralAngle) * spiralR,
      ]);
    }
  }
  const baseR = Math.max(0.005, height * 0.036);
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = i / (pts.length - 1);
    const t1 = (i + 1) / (pts.length - 1);
    appendClosedPole(mesh, {
      start: pts[i]!,
      end: pts[i + 1]!,
      radiusStart: lerp(baseR, baseR * 0.35, t0),
      radiusEnd: lerp(baseR, baseR * 0.35, t1),
      sides,
      segments: 1,
      colorStart: mixVectors(baseCol, tipCol, t0),
      colorEnd: mixVectors(baseCol, tipCol, t1),
      capStart: i === 0,
      capEnd: i === pts.length - 2,
      chamferRatio: 0.08,
      windStart: t0 * 0.4,
      windEnd: t1 * 0.45,
    });
  }
}

export function generateWildFloraPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as WildFloraVariant;

  switch (variant) {
    case 'mushroom':
      return generateMushroomBuffers(recipe);
    case 'shiitake-polypore':
      return generateShiitakePolyporeBuffers(recipe);
    case 'puffball-devilstrand':
      return generatePuffballDevilstrandBuffers(recipe);
    case 'cactus':
      return generateCactusBuffers(recipe);
    case 'fallen-log':
      return generateFallenLogBuffers(recipe);
    case 'stump':
      return generateStumpBuffers(recipe, appendFernFrond);
    case 'water-lily':
    case 'victoria-regia':
    case 'lotus':
      return generateWaterLilyBuffers(recipe);
    case 'vine':
      return generateVineBuffers(recipe);
    case 'fallen-branch':
      return generateFallenBranchBuffers(recipe);
    case 'leaf-litter':
      return generateLeafLitterBuffers(recipe);
    case 'fern':
    default: {
      const params = recipe.parameters;
      const primary = srgbHexToLinear(params.primaryColor);
      const secondary = srgbHexToLinear(params.secondaryColor);
      const accent = srgbHexToLinear(params.accentColor);
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, 'wild-fern'));
      const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
      const frondCount = Math.max(6, Math.round(params.detailCount * (recipe.lod === 2 ? 0.6 : 1)));
      for (let i = 0; i < frondCount; i++) {
        const progress = i / Math.max(1, frondCount - 1);
        const yaw = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.25;
        const fLen = params.width * 0.55 * (0.62 + progress * 0.48) * (0.88 + rng() * 0.24 * params.irregularity);
        const fH = params.height * (0.55 + (1 - progress * 0.4) * 0.55);
        const droop = clamp(params.formFactor * (0.55 + progress * 0.55), 0.1, 1.0);
        appendFernFrond(foliageMesh, yaw, fLen, fH, droop, secondary, primary, accent, recipe.lod, [0, 0.015, 0], i * 3.1);
      }
      if (recipe.lod < 2) {
        const crosierCount = recipe.lod === 0 ? 5 : 3;
        const fiddleCol = mixVectors(primary, accent, 0.45);
        for (let c = 0; c < crosierCount; c++) {
          appendFiddlehead(foliageMesh, c * GOLDEN_ANGLE + 0.4, params.height * (0.34 + rng() * 0.18), secondary, fiddleCol, recipe.lod);
        }
      }
      alignMeshesToGround([foliageMesh]);
      return [foliageMesh];
    }
  }
}
