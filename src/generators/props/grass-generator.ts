import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, appendQuadGridIndices, createPlantMeshBuffers } from '../../core/geometry/mesh';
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
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import type { GrassVariant, NaturePropRecipe } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

/** Sculpted grass blade with finite-difference surface normals and tip-weighted wind. */
function appendGrassBlade(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: Vector3Tuple,
  forward: Vector3Tuple,
  upHint: Vector3Tuple,
  length: number,
  maxWidth: number,
  archUp: number,
  tipReflex: number,
  cupping: number,
  widthProfile: (v: number) => number,
  baseColor: Vector3Tuple,
  midColor: Vector3Tuple,
  tipColor: Vector3Tuple,
  segsL: number,
  segsW: number,
  windBase: number,
  windTip: number,
): void {
  const fwd = normalizeVector(forward);
  const side = normalizeVector(crossProduct(fwd, upHint));
  const up = normalizeVector(crossProduct(side, fwd));
  const start = mesh.positions.length / 3;

  const evalLocal = (u: number, v: number): Vector3Tuple => {
    const w = (u - 0.5) * 2 * maxWidth * 0.5 * widthProfile(v);
    const along = length * v;
    const arch = length * (archUp * Math.sin(Math.PI * Math.pow(v, 0.85)) - tipReflex * v * v * v);
    const cup = cupping * maxWidth * (Math.pow(Math.abs(u - 0.5) * 2, 1.6) - 0.32) * Math.sin(Math.PI * clamp(v, 0.04, 0.96));
    return addVectors(
      origin,
      addVectors(
        scaleVector(fwd, along),
        addVectors(scaleVector(side, w), scaleVector(up, arch + cup)),
      ),
    );
  };

  for (let i = 0; i <= segsL; i++) {
    const v = i / segsL;
    const col = v < 0.5
      ? mixVectors(baseColor, midColor, v * 2)
      : mixVectors(midColor, tipColor, (v - 0.5) * 2);
    const wind = windBase + (windTip - windBase) * v;
    for (let j = 0; j <= segsW; j++) {
      const u = j / segsW;
      const p = evalLocal(u, v);
      const du = 0.04;
      const dv = 0.04;
      const pU0 = evalLocal(clamp(u - du, 0, 1), v);
      const pU1 = evalLocal(clamp(u + du, 0, 1), v);
      const pV0 = evalLocal(u, clamp(v - dv, 0, 1));
      const pV1 = evalLocal(u, clamp(v + dv, 0, 1));
      const n = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));
      appendMeshVertex(mesh, p, n, u, v, col, wind);
    }
  }
  appendQuadGridIndices(mesh, start, segsL, segsW);
}

/** Tapered tube along a cubic Bezier curve (stems, cattail spikes). */
function appendCurvedTube(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  r0: number,
  r1: number,
  radiusProfile: (t: number) => number,
  rings: number,
  sides: number,
  baseColor: Vector3Tuple,
  tipColor: Vector3Tuple,
  windStart: number,
  windEnd: number,
): void {
  const start = mesh.positions.length / 3;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const center = sampleCubicBezier(curve, t);
    const next = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const prev = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(next, prev));
    const r = (r0 + (r1 - r0) * t) * radiusProfile(t);
    const col = mixVectors(baseColor, tipColor, t);
    const wind = windStart + (windEnd - windStart) * t * t;
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const n = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      appendMeshVertex(mesh, addVectors(center, scaleVector(n, r)), n, s / sides, t, col, wind);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

interface GrassBuildContext {
  params: NaturePropRecipe['parameters'];
  variant: GrassVariant;
  lod: 0 | 1 | 2;
  rng: () => number;
  bladeBase: Vector3Tuple;
  bladeMid: Vector3Tuple;
  bladeTip: Vector3Tuple;
  accentColor: Vector3Tuple;
  /** Fraction of the preset blade count kept at this LOD. */
  lodFactor: number;
}

function lodSegments(lod: 0 | 1 | 2): { segsL: number; segsW: number } {
  return lod === 0 ? { segsL: 5, segsW: 2 } : lod === 1 ? { segsL: 4, segsW: 2 } : { segsL: 3, segsW: 1 };
}

/** Golden-angle blade placement over the tuft disc, with variant-specific curvature. */
function appendTuftBlades(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  ctx: GrassBuildContext,
  bladeCount: number,
): { tip: Vector3Tuple; dir: Vector3Tuple }[] {
  const { params, variant, rng } = ctx;
  const segs = lodSegments(ctx.lod);
  const tuftRadius = params.width;
  const bladeWidthM = Math.max(0.004, params.depth / 100);
  const archUp = 0.08 + params.formFactor * 0.30;
  // Dry tufts and pampas droop at the tip; cattails stay erect.
  const tipReflex = variant === 'cattail' ? params.formFactor * 0.10 : params.formFactor * 0.55;
  const tips: { tip: Vector3Tuple; dir: Vector3Tuple }[] = [];

  for (let i = 0; i < bladeCount; i++) {
    const angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.35;
    const radiusFraction = Math.sqrt((i + 0.5) / bladeCount);
    const r = radiusFraction * tuftRadius * (0.92 + rng() * 0.16);
    const origin: Vector3Tuple = [Math.cos(angle) * r, 0, Math.sin(angle) * r];
    const tilt = 0.12 + radiusFraction * 0.62 + rng() * 0.12 * params.irregularity;
    const dir = normalizeVector([Math.cos(angle) * Math.sin(tilt), Math.cos(tilt), Math.sin(angle) * Math.sin(tilt)]);
    const length = params.height * (0.62 + rng() * 0.48) * (1 - 0.18 * radiusFraction);
    const width = bladeWidthM * (0.8 + rng() * 0.45);
    const lean = 0.10 + rng() * 0.22 * params.irregularity;

    appendGrassBlade(
      mesh,
      origin,
      dir,
      [0, 1, 0],
      length,
      width,
      archUp * (0.85 + rng() * 0.3),
      tipReflex * (0.8 + rng() * 0.4),
      0.16 + lean,
      v => Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.72)) * (1 - 0.30 * v),
      ctx.bladeBase,
      ctx.bladeMid,
      ctx.bladeTip,
      segs.segsL,
      segs.segsW,
      0,
      1,
    );
    // Blade tip position (arch apex approximation) for anchoring seed heads.
    const tip: Vector3Tuple = addVectors(origin, scaleVector(dir, length * 0.9));
    tip[1] = Math.max(0.05, tip[1] + length * archUp * 0.4);
    tips.push({ tip, dir });
  }
  return tips;
}

/** Slender golden spikelets rising from a few blade tips (meadow, dry tuft). */
function appendSeedHeads(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  ctx: GrassBuildContext,
  anchors: { tip: Vector3Tuple; dir: Vector3Tuple }[],
): void {
  const segs = lodSegments(ctx.lod);
  const headCount = Math.max(
    2,
    Math.round((4 + ctx.params.accentFactor * 12) * ctx.lodFactor),
  );
  const spikeColor = mixVectors(ctx.accentColor, [1, 1, 1], 0.12);
  for (let i = 0; i < headCount; i++) {
    const anchor = anchors[Math.floor(ctx.rng() * anchors.length)]!;
    appendGrassBlade(
      mesh,
      anchor.tip,
      normalizeVector(addVectors(anchor.dir, [0, 0.55, 0])),
      [0, 1, 0],
      ctx.params.height * 0.22,
      0.006,
      0.04,
      0.06,
      0.10,
      v => Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.6)),
      scaleVector(ctx.accentColor, 0.8),
      ctx.accentColor,
      spikeColor,
      segs.segsL,
      1,
      0.35,
      0.9,
    );
  }
}

/** Cream plumes: a fan of fine filaments around an upright axis (pampas). */
function appendPampasPlumes(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  ctx: GrassBuildContext,
): void {
  const segs = lodSegments(ctx.lod);
  const plumeCount = Math.max(3, Math.round((4 + ctx.params.accentFactor * 8) * ctx.lodFactor));
  const plumeColor = ctx.accentColor;
  const plumeTip = mixVectors(plumeColor, [1, 1, 1], 0.22);
  for (let p = 0; p < plumeCount; p++) {
    const angle = p * GOLDEN_ANGLE + ctx.rng() * 0.6;
    const dist = Math.sqrt((p + 0.5) / plumeCount) * ctx.params.width * 0.42;
    const base: Vector3Tuple = [Math.cos(angle) * dist, ctx.params.height * 0.42, Math.sin(angle) * dist];
    const axis = normalizeVector([Math.cos(angle) * 0.22, 1, Math.sin(angle) * 0.22]);
    const filaments = ctx.lod === 2 ? 4 : 6;
    for (let f = 0; f < filaments; f++) {
      const fanAngle = (TAU * f) / filaments + ctx.rng() * 0.3;
      const spread = 0.16 + ctx.rng() * 0.22;
      const frame = createOrthonormalBasis(axis);
      const radial = addVectors(
        scaleVector(frame.right, Math.cos(fanAngle)),
        scaleVector(frame.up, Math.sin(fanAngle)),
      );
      const dir = normalizeVector(addVectors(scaleVector(axis, 1), scaleVector(radial, spread)));
      appendGrassBlade(
        mesh,
        base,
        dir,
        [0, 1, 0],
        ctx.params.height * (0.42 + ctx.rng() * 0.16),
        0.009,
        0.10,
        0.05,
        0.08,
        v => Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.6)), 0.8),
        scaleVector(plumeColor, 0.82),
        plumeColor,
        plumeTip,
        segs.segsL,
        1,
        0.25,
        0.9,
      );
    }
  }
}

/** Velvet cylindrical spikes on thin stems (cattail). */
function appendCattailSpikes(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  ctx: GrassBuildContext,
): void {
  const spikeCount = Math.max(2, Math.round((3 + ctx.params.accentFactor * 5) * ctx.lodFactor));
  const stemColor = scaleVector(ctx.bladeMid, 0.9);
  const spikeColor = ctx.accentColor;
  const spikeHighlight = mixVectors(spikeColor, [1, 1, 1], 0.10);
  for (let i = 0; i < spikeCount; i++) {
    const angle = i * GOLDEN_ANGLE + ctx.rng() * 0.5;
    const dist = Math.sqrt((i + 0.5) / spikeCount) * ctx.params.width * 0.45;
    const base: Vector3Tuple = [Math.cos(angle) * dist, 0, Math.sin(angle) * dist];
    const stemH = ctx.params.height * (0.72 + ctx.rng() * 0.18);
    const lean = (ctx.rng() - 0.5) * 0.14;
    const top: Vector3Tuple = [base[0] + lean * stemH * 0.3, stemH, base[2] + lean * stemH * 0.2];
    const mid: Vector3Tuple = [base[0] + lean * stemH * 0.12, stemH * 0.5, base[2] + lean * stemH * 0.08];
    const stemR = Math.max(0.004, ctx.params.depth / 100 * 0.32);
    appendCurvedTube(
      mesh,
      [base, mid, mixVectors(mid, top, 0.7), top],
      stemR * 1.15,
      stemR * 0.85,
      () => 1,
      ctx.lod === 0 ? 5 : 3,
      4,
      stemColor,
      scaleVector(stemColor, 0.85),
      0.1,
      0.6,
    );
    // Fat-in-the-middle velvet spike, tapering at both ends.
    const spikeLen = ctx.params.height * 0.20;
    const spikeR = Math.max(0.012, ctx.params.depth / 100 * 0.85);
    const axis: Vector3Tuple = normalizeVector([lean * 0.3, 1, lean * 0.2]);
    const spikeBase = top;
    const spikeTip = addVectors(top, scaleVector(axis, spikeLen));
    appendCurvedTube(
      mesh,
      [spikeBase, addVectors(spikeBase, scaleVector(axis, spikeLen * 0.33)), addVectors(spikeBase, scaleVector(axis, spikeLen * 0.66)), spikeTip],
      spikeR,
      spikeR * 0.55,
      t => Math.pow(Math.sin(Math.PI * clamp(t, 0.03, 0.97)), 0.55),
      ctx.lod === 0 ? 6 : 4,
      ctx.lod === 0 ? 7 : 5,
      scaleVector(spikeColor, 0.85),
      spikeHighlight,
      0.3,
      0.75,
    );
  }
}

export function generateGrassPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as GrassVariant;
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petalsMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const primary = srgbHexToLinear(params.primaryColor);
  const bladeBase = scaleVector(srgbHexToLinear(params.secondaryColor), 0.72);
  const bladeMid = primary;
  const bladeTip = mixVectors(primary, [1, 1, 1], 0.16);
  const accentColor = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `grass-${variant}`));
  const lodFactor = recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.7 : 0.45;

  const ctx: GrassBuildContext = {
    params,
    variant,
    lod: recipe.lod,
    rng,
    bladeBase,
    bladeMid,
    bladeTip,
    accentColor,
    lodFactor,
  };

  const bladeCount = Math.max(12, Math.round(params.detailCount * lodFactor));
  const tips = appendTuftBlades(foliageMesh, ctx, bladeCount);

  if (variant === 'meadow' || variant === 'dry-tuft') {
    appendSeedHeads(petalsMesh, ctx, tips);
  } else if (variant === 'pampas') {
    appendPampasPlumes(petalsMesh, ctx);
  } else if (variant === 'cattail') {
    appendCattailSpikes(petalsMesh, ctx);
  }

  alignMeshesToGround([foliageMesh, petalsMesh]);
  return petalsMesh.positions.length > 0 ? [foliageMesh, petalsMesh] : [foliageMesh];
}
