import { appendFlatDiskCap, recomputeSmoothGridNormals } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import {
  alignMeshesToGround,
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
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { GrassVariant, NaturePropRecipe } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

interface BladeSpec {
  readonly base: Vector3Tuple;
  readonly yaw: number;
  readonly height: number;
  readonly bladeWidth: number;
  readonly reach: number;
  readonly droop: number;
  readonly twist: number;
  readonly kink: number;
  readonly keelDepth: number;
  readonly baseColor: Vector3Tuple;
  readonly midColor: Vector3Tuple;
  readonly tipColor: Vector3Tuple;
  readonly windMax: number;
}

function appendTaperedStalk(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  baseRadius: number,
  tipRadius: number,
  rings: number,
  sides: number,
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  windMax: number,
): void {
  const start = mesh.positions.length / 3;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const radius = lerp(baseRadius, tipRadius, t);
    const color = mixVectors(baseColor, tipColor, t);
    const wind = Math.pow(t, 1.75) * windMax;

    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * (side % sides)) / sides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      appendMeshVertex(mesh, addVectors(center, scaleVector(radial, radius)), radial, side / sides, t * 2, color, wind);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
  const startTan = normalizeVector(subtractVectors(sampleCubicBezier(curve, 0.05), sampleCubicBezier(curve, 0)));
  const endTan = normalizeVector(subtractVectors(sampleCubicBezier(curve, 1), sampleCubicBezier(curve, 0.95)));
  appendFlatDiskCap(mesh, curve[0], scaleVector(startTan, -1), baseRadius, sides, scaleVector(baseColor, 0.86), 0);
  appendFlatDiskCap(mesh, curve[3], endTan, tipRadius, sides, tipColor, windMax);
}

/**
 * Sculpted V-folded botanical grass blade following a cubic Bezier centerline.
 * Uses 3 columns across the blade at LOD 0 for a crisp central midrib fold.
 */
function appendGrassBlade(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  spec: BladeSpec,
  lengthSegments: number,
  widthSegments: number,
): void {
  const dirX = Math.cos(spec.yaw);
  const dirZ = Math.sin(spec.yaw);
  const sideBase: Vector3Tuple = [-dirZ, 0, dirX];

  const tipY = Math.max(0.03, spec.height * (1 - spec.droop * 0.72));
  const curve: CubicBezierCurve = [
    spec.base,
    [
      spec.base[0] + dirX * spec.reach * 0.24,
      spec.base[1] + spec.height * lerp(0.42, 0.56, 1 - spec.droop * 0.4),
      spec.base[2] + dirZ * spec.reach * 0.24,
    ],
    [
      spec.base[0] + dirX * spec.reach * 0.72,
      spec.base[1] + spec.height * (1.02 - spec.droop * 0.24),
      spec.base[2] + dirZ * spec.reach * 0.72,
    ],
    [
      spec.base[0] + dirX * spec.reach,
      spec.base[1] + tipY,
      spec.base[2] + dirZ * spec.reach,
    ],
  ];

  const start = mesh.positions.length / 3;

  for (let row = 0; row <= lengthSegments; row++) {
    const v = row / lengthSegments;
    let center = sampleCubicBezier(curve, v);
    const ahead = sampleCubicBezier(curve, Math.min(1, v + 0.04));
    const behind = sampleCubicBezier(curve, Math.max(0, v - 0.04));
    const tangent = normalizeVector(subtractVectors(ahead, behind));

    // Optional dry-straw crease/kink on upper half of blade
    if (spec.kink > 0.01 && v > 0.52) {
      const bendProgress = (v - 0.52) / 0.48;
      center = [
        center[0] + dirX * spec.kink * bendProgress * spec.height * 0.28,
        Math.max(0.02, center[1] - spec.kink * bendProgress * bendProgress * spec.height * 0.36),
        center[2] + dirZ * spec.kink * bendProgress * spec.height * 0.28,
      ];
    }

    const twistAngle = spec.twist * v;
    const rawSide = normalizeVector(crossProduct(tangent, [0, 1, 0]), 1e-6);
    const flatSide = Math.hypot(rawSide[0], rawSide[1], rawSide[2]) < 0.01 ? sideBase : rawSide;
    const baseNormal = normalizeVector(crossProduct(flatSide, tangent));
    const cosTwist = Math.cos(twistAngle);
    const sinTwist = Math.sin(twistAngle);
    const sideAxis = addVectors(scaleVector(flatSide, cosTwist), scaleVector(baseNormal, sinTwist));
    const normalAxis = addVectors(scaleVector(baseNormal, cosTwist), scaleVector(flatSide, -sinTwist));

    // Botanical width profile: subtle sheath narrowing at base, full mid-blade, sharp tip
    const sheathFactor = lerp(0.76, 1.0, clamp(v / 0.18, 0, 1));
    const taperFactor = Math.pow(clamp(1 - v, 0, 1), 0.72);
    const halfWidth = spec.bladeWidth * 0.5 * sheathFactor * taperFactor;

    const baseColor = v < 0.48
      ? mixVectors(spec.baseColor, spec.midColor, v / 0.48)
      : mixVectors(spec.midColor, spec.tipColor, (v - 0.48) / 0.52);
    const wind = Math.pow(v, 1.68) * spec.windMax;

    for (let col = 0; col <= widthSegments; col++) {
      const u = col / widthSegments;
      const offsetNorm = (u - 0.5) * 2; // -1..+1
      const keelOffset = (Math.abs(offsetNorm) - 0.35) * spec.keelDepth * halfWidth;
      const position = addVectors(
        center,
        addVectors(scaleVector(sideAxis, offsetNorm * halfWidth), scaleVector(normalAxis, keelOffset)),
      );

      // Subtle midrib darkening along the center fold for botanical definition
      const midribShade = 1 - 0.1 * (1 - Math.abs(offsetNorm));
      const tiltedNormal = normalizeVector(
        addVectors(normalAxis, scaleVector(sideAxis, -offsetNorm * spec.keelDepth * 0.55)),
      );
      appendMeshVertex(mesh, position, tiltedNormal, u, v * 2.2, scaleVector(baseColor, midribShade), wind);
    }
  }

  appendQuadGridIndices(mesh, start, lengthSegments, widthSegments);
}

/**
 * Feathery conical pampas plume built from spiraling overlapping plumose bracts along the upper culm.
 */
function appendPampasPlume(
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  plumeLength: number,
  plumeRadius: number,
  plumeColor: ReadonlyVector3Tuple,
  warmCoreColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const tiers = lod === 0 ? 15 : lod === 1 ? 9 : 5;
  const frondsPerTier = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const frondSegsL = lod === 0 ? 4 : 2;
  const tipHighlight = scaleVector(plumeColor, 1.08);

  // Soft tapered inner plume core so the silhouette reads dense from all viewing angles
  const coreRings = lod === 0 ? 6 : 4;
  const coreSides = lod === 0 ? 7 : 5;
  const coreStart = plumeMesh.positions.length / 3;
  for (let row = 0; row <= coreRings; row++) {
    const f = row / coreRings;
    const t = lerp(0.62, 1.0, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const profile = Math.sin(Math.pow(f, 0.72) * Math.PI);
    const radius = plumeRadius * 0.42 * profile;
    const color = mixVectors(warmCoreColor, plumeColor, 0.35 + f * 0.55);
    const wind = Math.pow(t, 1.6) * windMax;

    for (let side = 0; side <= coreSides; side++) {
      const angle = (TAU * (side % coreSides)) / coreSides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      appendMeshVertex(plumeMesh, addVectors(center, scaleVector(radial, radius)), radial, side / coreSides, f, color, wind);
    }
  }
  appendQuadGridIndices(plumeMesh, coreStart, coreRings, coreSides);

  // Overlapping feathery silky spikelet tufts spiraling up the plume
  for (let tier = 0; tier < tiers; tier++) {
    const progress = tier / Math.max(1, tiers - 1);
    const t = lerp(0.60, 0.99, progress);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const envelope = Math.sin(Math.pow(progress, 0.74) * Math.PI * 0.96 + 0.14);
    const tuftLength = plumeLength * lerp(0.18, 0.32, envelope);
    const tuftWidth = plumeRadius * lerp(0.24, 0.44, envelope);
    const tierWind = Math.pow(t, 1.65) * windMax;

    for (let index = 0; index < frondsPerTier; index++) {
      const azimuth = tier * GOLDEN_ANGLE + (index * TAU) / frondsPerTier + (random() - 0.5) * 0.35;
      const radial = addVectors(scaleVector(frame.right, Math.cos(azimuth)), scaleVector(frame.up, Math.sin(azimuth)));
      const splay = lerp(0.72, 0.24, progress);
      const forward = normalizeVector(addVectors(scaleVector(frame.forward, 1), scaleVector(radial, splay)));
      const side = normalizeVector(crossProduct(forward, radial));
      const up = normalizeVector(crossProduct(side, forward));

      const start = plumeMesh.positions.length / 3;
      for (let row = 0; row <= frondSegsL; row++) {
        const v = row / frondSegsL;
        const arch = tuftLength * 0.22 * Math.sin(v * Math.PI);
        const halfW = tuftWidth * 0.5 * Math.sin(Math.pow(v, 0.65) * Math.PI * 0.92 + 0.12) * (1 - v * 0.65);
        const color = mixVectors(warmCoreColor, tipHighlight, clamp(0.28 + v * 0.72, 0, 1));
        const alongPos = addVectors(
          origin,
          addVectors(scaleVector(forward, tuftLength * v), scaleVector(up, arch)),
        );
        for (let col = 0; col <= 1; col++) {
          const u = col;
          const pos = addVectors(alongPos, scaleVector(side, (u - 0.5) * 2 * halfW));
          appendMeshVertex(plumeMesh, pos, up, u, v, color, tierWind + v * 0.08 * windMax);
        }
      }
      appendQuadGridIndices(plumeMesh, start, frondSegsL, 1);
    }
  }
}

/**
 * Velvety cylindrical wetland cattail spike (female brown cigar + slender upper male pollen tip).
 */
function appendCattailSpike(
  spikeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  spikeRadius: number,
  cigarColor: ReadonlyVector3Tuple,
  pollenTipColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
): void {
  const rings = lod === 0 ? 14 : lod === 1 ? 8 : 5;
  const sides = lod === 0 ? 16 : lod === 1 ? 10 : 6;
  const darkVelvet = scaleVector(cigarColor, 0.74);
  const brightVelvet = scaleVector(cigarColor, 1.12);

  // Female velvety brown cylinder along t = 0.72..0.91 with smooth welded seam normals
  const cigarStart = spikeMesh.positions.length / 3;
  const cigarIndexStart = spikeMesh.indices.length;
  for (let row = 0; row <= rings; row++) {
    const f = row / rings;
    const t = lerp(0.72, 0.91, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));

    const endCap = Math.min(1, Math.sin(clamp(f, 0.005, 0.995) * Math.PI) * 3.2);
    const radius = row === 0 || row === rings ? spikeRadius * 0.25 : spikeRadius * Math.pow(endCap, 0.42);
    const wind = Math.pow(t, 1.7) * windMax;

    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * (side % sides)) / sides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      const velvetShade = 0.88 + 0.12 * Math.sin(f * Math.PI) + 0.05 * Math.cos(angle * 3 + f * 9);
      const color = scaleVector(mixVectors(darkVelvet, brightVelvet, Math.sin(f * Math.PI)), velvetShade);
      appendMeshVertex(
        spikeMesh,
        addVectors(center, scaleVector(radial, radius)),
        radial,
        side / sides,
        f * 2,
        color,
        wind,
      );
    }
  }
  appendQuadGridIndices(spikeMesh, cigarStart, rings, sides);
  recomputeSmoothGridNormals(spikeMesh, cigarStart, cigarIndexStart, rings, sides, { weldPeriodicColumn: true });

  // Slender upper male pollen spike along t = 0.91..1.0
  const tipRings = lod === 0 ? 6 : 3;
  const tipSides = Math.max(6, Math.floor(sides * 0.65));
  const tipStart = spikeMesh.positions.length / 3;
  const tipIndexStart = spikeMesh.indices.length;
  for (let row = 0; row <= tipRings; row++) {
    const f = row / tipRings;
    const t = lerp(0.91, 1.0, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const radius = row === tipRings ? 0.001 : spikeRadius * 0.24 * (1 - f * 0.82);
    const wind = Math.pow(t, 1.75) * windMax;
    const color = mixVectors(cigarColor, pollenTipColor, 0.55 + f * 0.45);

    for (let side = 0; side <= tipSides; side++) {
      const angle = (TAU * (side % tipSides)) / tipSides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      appendMeshVertex(
        spikeMesh,
        addVectors(center, scaleVector(radial, radius)),
        radial,
        side / tipSides,
        f,
        color,
        wind,
      );
    }
  }
  appendQuadGridIndices(spikeMesh, tipStart, tipRings, tipSides);
  recomputeSmoothGridNormals(spikeMesh, tipStart, tipIndexStart, tipRings, tipSides, { weldPeriodicColumn: true });
}

/**
 * Golden wheat/meadow seed ear composed of overlapping angled grain spikelets along the upper culm.
 */
function appendSeedEar(
  spikeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  earWidth: number,
  seedColor: ReadonlyVector3Tuple,
  stalkColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
): void {
  const spikeletPairs = lod === 0 ? 9 : lod === 1 ? 6 : 4;
  const brightSeed = scaleVector(seedColor, 1.12);
  const shadedSeed = mixVectors(stalkColor, seedColor, 0.68);

  for (let index = 0; index < spikeletPairs; index++) {
    const progress = index / Math.max(1, spikeletPairs - 1);
    const t = lerp(0.70, 0.99, progress);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const grainLen = earWidth * lerp(2.2, 1.15, progress);
    const grainHalfW = earWidth * 0.42 * lerp(1.0, 0.65, progress);
    const wind = Math.pow(t, 1.7) * windMax;

    for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
      const azimuth = index * GOLDEN_ANGLE + sideIndex * Math.PI;
      const radial = addVectors(scaleVector(frame.right, Math.cos(azimuth)), scaleVector(frame.up, Math.sin(azimuth)));
      const dir = normalizeVector(addVectors(scaleVector(frame.forward, 0.86), scaleVector(radial, 0.52)));
      const side = normalizeVector(crossProduct(dir, radial));
      const normal = normalizeVector(crossProduct(side, dir));

      const start = spikeMesh.positions.length / 3;
      const basePos = origin;
      const midPos = addVectors(origin, scaleVector(dir, grainLen * 0.52));
      const tipPos = addVectors(origin, scaleVector(dir, grainLen));

      appendMeshVertex(spikeMesh, addVectors(basePos, scaleVector(side, -grainHalfW * 0.35)), normal, 0, 0, shadedSeed, wind);
      appendMeshVertex(spikeMesh, addVectors(basePos, scaleVector(side, grainHalfW * 0.35)), normal, 1, 0, shadedSeed, wind);
      appendMeshVertex(spikeMesh, addVectors(midPos, scaleVector(side, -grainHalfW)), normal, 0, 0.55, seedColor, wind);
      appendMeshVertex(spikeMesh, addVectors(midPos, scaleVector(side, grainHalfW)), normal, 1, 0.55, seedColor, wind);
      appendMeshVertex(spikeMesh, addVectors(tipPos, scaleVector(side, -grainHalfW * 0.08)), normal, 0, 1, brightSeed, wind);
      appendMeshVertex(spikeMesh, addVectors(tipPos, scaleVector(side, grainHalfW * 0.08)), normal, 1, 1, brightSeed, wind);
      appendQuadGridIndices(spikeMesh, start, 2, 1);
    }
  }
}

export function generateGrassPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as GrassVariant;
  const seed = deriveAssetSeed(recipe.seed, `grass:${variant}`);
  const random = createAssetRandom(seed);

  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const plumeMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const tipColorBase = srgbHexToLinear(recipe.parameters.primaryColor);
  const baseColorBase = srgbHexToLinear(recipe.parameters.secondaryColor);
  const accentColorBase = srgbHexToLinear(recipe.parameters.accentColor);
  const midColorBase = mixVectors(baseColorBase, tipColorBase, 0.54);

  const tuftRadius = Math.max(0.12, recipe.parameters.width * 0.5);
  const targetHeight = Math.max(0.14, recipe.parameters.height);
  // Grass blade width parameter is stored in centimeters (0.6..5.5 cm)
  const bladeWidthMeters = clamp(recipe.parameters.depth, 0.5, 6.0) * 0.01;
  const irregularity = clamp(recipe.parameters.irregularity, 0.05, 1);
  const formFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const accentFactor = clamp(recipe.parameters.accentFactor, 0, 1);
  const requestedBlades = Math.round(clamp(recipe.parameters.detailCount, 12, 160));

  const lodScale = recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.6 : 0.36;
  const bladeCount = Math.max(12, Math.round(requestedBlades * lodScale));
  const lengthSegments = recipe.lod === 0 ? 8 : recipe.lod === 1 ? 5 : 3;
  const widthSegments = recipe.lod === 0 ? 3 : 2;

  // 1. Generate organic radiating tuft of sculpted 3D grass blades
  for (let index = 0; index < bladeCount; index++) {
    const unitRank = (index + 0.5) / bladeCount;
    const radialFrac = Math.sqrt(unitRank); // Uniform area distribution across the tuft disc
    const baseAngle = index * GOLDEN_ANGLE + (random() - 0.5) * 0.55;
    const clusterRadius = variant === 'pampas'
      ? tuftRadius * 0.52
      : variant === 'cattail'
        ? tuftRadius * 0.72
        : tuftRadius * 0.85;
    const radius = radialFrac * clusterRadius * lerp(0.84, 1.12, random());

    const basePos: Vector3Tuple = [Math.cos(baseAngle) * radius, 0, Math.sin(baseAngle) * radius];
    const yaw = baseAngle + (random() - 0.5) * (0.42 + irregularity * 1.1);

    // Outer blades are slightly shorter and splay wider for a natural botanical rosette
    const heightScale = lerp(1.06, 0.72, radialFrac * 0.78) * lerp(1 - irregularity * 0.32, 1 + irregularity * 0.22, random());
    const variantHeightMultiplier = variant === 'pampas'
      ? 0.72
      : variant === 'cattail'
        ? 0.92
        : 1.0;
    const bladeHeight = Math.max(0.08, targetHeight * variantHeightMultiplier * heightScale);

    const isCattail = variant === 'cattail';
    const isPampas = variant === 'pampas';
    const isDryTuft = variant === 'dry-tuft';
    const isLawn = variant === 'lawn';

    const droopBase = isCattail
      ? formFactor * 0.32
      : isPampas
        ? lerp(0.45, 0.96, formFactor)
        : isDryTuft
          ? lerp(0.38, 0.90, formFactor)
          : lerp(0.18, 0.82, formFactor);
    const droop = clamp(droopBase * lerp(0.62, 1.18, radialFrac) * lerp(0.85, 1.18, random()), 0.04, 0.98);

    const reachBase = isCattail
      ? bladeHeight * (0.14 + droop * 0.34)
      : isPampas
        ? bladeHeight * (0.48 + droop * 0.62)
        : isLawn
          ? bladeHeight * (0.28 + droop * 0.52)
          : bladeHeight * (0.32 + droop * 0.58);
    const reach = reachBase * lerp(0.76, 1.24, random());

    const twist = (random() - 0.5) * (isCattail ? 0.65 : 0.95) * (0.4 + irregularity);
    const kink = isDryTuft && random() < 0.45 + irregularity * 0.35
      ? lerp(0.25, 0.85, random()) * irregularity
      : 0;
    const keelDepth = isCattail ? 0.24 : isPampas ? 0.48 : 0.38;

    const tintVariation = lerp(0.84, 1.15, random());
    const dryTipBoost = isDryTuft ? random() * 0.32 : random() * 0.1;
    const bladeBaseCol = scaleVector(baseColorBase, lerp(0.86, 1.08, random()));
    const bladeMidCol = scaleVector(midColorBase, tintVariation);
    const bladeTipCol = mixVectors(scaleVector(tipColorBase, tintVariation), accentColorBase, dryTipBoost);

    appendGrassBlade(
      foliageMesh,
      {
        base: basePos,
        yaw,
        height: bladeHeight,
        bladeWidth: bladeWidthMeters * lerp(0.78, 1.22, random()),
        reach,
        droop,
        twist,
        kink,
        keelDepth,
        baseColor: bladeBaseCol,
        midColor: bladeMidCol,
        tipColor: bladeTipCol,
        windMax: isCattail ? 0.55 : isLawn ? 0.72 : 1.0,
      },
      lengthSegments,
      widthSegments,
    );
  }

  // 2. Generate variant-specific floral stalks, plumes, cattails, or golden seed heads
  if (accentFactor > 0.05) {
    const stalkRings = recipe.lod === 0 ? 9 : recipe.lod === 1 ? 6 : 4;
    const stalkSides = recipe.lod === 0 ? 6 : 4;

    if (variant === 'pampas') {
      const plumeCount = Math.max(
        2,
        Math.round(lerp(3, 9, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.75 : 0.55)),
      );
      const warmCore = mixVectors(baseColorBase, accentColorBase, 0.72);
      for (let index = 0; index < plumeCount; index++) {
        const angle = index * GOLDEN_ANGLE + (random() - 0.5) * 0.45;
        const rBase = tuftRadius * 0.22 * Math.sqrt((index + 0.5) / plumeCount);
        const culmHeight = targetHeight * lerp(0.88, 1.16, random());
        const lean = culmHeight * lerp(0.14, 0.34, formFactor) * lerp(0.75, 1.2, random());
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);

        const culmCurve: CubicBezierCurve = [
          [dirX * rBase, 0, dirZ * rBase],
          [dirX * (rBase + lean * 0.22), culmHeight * 0.38, dirZ * (rBase + lean * 0.22)],
          [dirX * (rBase + lean * 0.68), culmHeight * 0.76, dirZ * (rBase + lean * 0.68)],
          [dirX * (rBase + lean), culmHeight, dirZ * (rBase + lean)],
        ];

        const stemRadius = clamp(targetHeight * 0.0055, 0.004, 0.014);
        appendTaperedStalk(
          foliageMesh,
          culmCurve,
          stemRadius,
          stemRadius * 0.45,
          stalkRings,
          stalkSides,
          baseColorBase,
          mixVectors(tipColorBase, accentColorBase, 0.35),
          0.92,
        );

        const plumeLength = culmHeight * lerp(0.32, 0.44, accentFactor);
        const plumeRadius = plumeLength * lerp(0.18, 0.26, accentFactor);
        appendPampasPlume(
          plumeMesh,
          culmCurve,
          plumeLength,
          plumeRadius,
          accentColorBase,
          warmCore,
          1.0,
          recipe.lod,
          random,
        );
      }
    } else if (variant === 'cattail') {
      const stalkCount = Math.max(
        2,
        Math.round(lerp(3, 10, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.72 : 0.5)),
      );
      const pollenColor = mixVectors(accentColorBase, [0.76, 0.66, 0.42], 0.62);
      for (let index = 0; index < stalkCount; index++) {
        const angle = index * GOLDEN_ANGLE + (random() - 0.5) * 0.4;
        const rBase = tuftRadius * 0.42 * Math.sqrt((index + 0.5) / stalkCount);
        const culmHeight = targetHeight * lerp(0.84, 1.12, random());
        const lean = culmHeight * lerp(0.04, 0.14, formFactor) * lerp(0.7, 1.3, random());
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);

        const culmCurve: CubicBezierCurve = [
          [dirX * rBase, 0, dirZ * rBase],
          [dirX * (rBase + lean * 0.25), culmHeight * 0.36, dirZ * (rBase + lean * 0.25)],
          [dirX * (rBase + lean * 0.68), culmHeight * 0.74, dirZ * (rBase + lean * 0.68)],
          [dirX * (rBase + lean), culmHeight, dirZ * (rBase + lean)],
        ];

        const stemRadius = clamp(targetHeight * 0.0052, 0.005, 0.012);
        appendTaperedStalk(
          foliageMesh,
          culmCurve,
          stemRadius,
          stemRadius * 0.55,
          stalkRings,
          stalkSides,
          baseColorBase,
          tipColorBase,
          0.62,
        );

        const cigarRadius = clamp(targetHeight * 0.016, 0.016, 0.032);
        appendCattailSpike(
          plumeMesh,
          culmCurve,
          cigarRadius,
          accentColorBase,
          pollenColor,
          0.65,
          recipe.lod,
        );
      }
    } else {
      // Meadow, dry-tuft, and optional flowering lawn seed stalks
      const maxStalks = variant === 'meadow' ? 14 : variant === 'dry-tuft' ? 10 : 7;
      const stalkCount = Math.max(
        1,
        Math.round(lerp(2, maxStalks, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.68 : 0.45)),
      );
      for (let index = 0; index < stalkCount; index++) {
        const angle = index * GOLDEN_ANGLE + (random() - 0.5) * 0.5;
        const rBase = tuftRadius * 0.56 * Math.sqrt((index + 0.5) / stalkCount);
        const culmHeight = targetHeight * lerp(0.96, 1.24, random());
        const lean = culmHeight * lerp(0.18, 0.48, formFactor) * lerp(0.75, 1.25, random());
        const tipNod = culmHeight * lerp(0.05, 0.22, formFactor);
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);

        const culmCurve: CubicBezierCurve = [
          [dirX * rBase, 0, dirZ * rBase],
          [dirX * (rBase + lean * 0.22), culmHeight * 0.44, dirZ * (rBase + lean * 0.22)],
          [dirX * (rBase + lean * 0.72), culmHeight * 0.96, dirZ * (rBase + lean * 0.72)],
          [dirX * (rBase + lean), Math.max(0.08, culmHeight - tipNod), dirZ * (rBase + lean)],
        ];

        const stemRadius = clamp(bladeWidthMeters * 0.16, 0.0022, 0.006);
        const stalkTopColor = mixVectors(tipColorBase, accentColorBase, 0.55);
        appendTaperedStalk(
          foliageMesh,
          culmCurve,
          stemRadius,
          stemRadius * 0.42,
          stalkRings,
          stalkSides,
          baseColorBase,
          stalkTopColor,
          0.95,
        );

        const earWidth = clamp(bladeWidthMeters * 0.85, 0.008, 0.024);
        appendSeedEar(
          plumeMesh,
          culmCurve,
          earWidth,
          accentColorBase,
          stalkTopColor,
          1.0,
          recipe.lod,
        );
      }
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [foliageMesh];
  if (plumeMesh.positions.length > 0 && plumeMesh.indices.length > 0) {
    meshes.push(plumeMesh);
  }

  alignMeshesToGround(meshes, [foliageMesh]);
  return meshes;
}
