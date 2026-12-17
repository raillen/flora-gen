import {
  appendCappedBezierTube,
  appendClosedPole,
  appendCompoundPinnateLeaf,
  appendHighResBotanicalLeaf,
  appendPalmateBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { PropMeshSlot } from '../../model/assets/nature-prop';
import type { VegBuildContext } from './vegetable-generator';

const LINEAR_LEAF_FRESH = srgbHexToLinear('#5ca636');
const LINEAR_STEM_DEEP = srgbHexToLinear('#2d6022');
const LINEAR_SOIL_RICH = srgbHexToLinear('#3e2c1c');
const LINEAR_CREAM_FLOWER = srgbHexToLinear('#f4f0e0');

function tint(c: ReadonlyVector3Tuple, k: number): Vector3Tuple {
  return [clamp(c[0] * k, 0, 1.3), clamp(c[1] * k, 0, 1.3), clamp(c[2] * k, 0, 1.3)];
}

function subHash(subType: string): number {
  let h = 2166136261;
  for (let i = 0; i < subType.length; i++) {
    h ^= subType.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 3;
}

function appendSoilMound(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  radius: number,
  height: number,
  lod: 0 | 1 | 2,
  soilTint: ReadonlyVector3Tuple = LINEAR_SOIL_RICH,
): void {
  const rings = lod === 0 ? 5 : lod === 1 ? 4 : 3;
  const sides = lod === 0 ? 12 : lod === 1 ? 9 : 6;
  appendSeamlessLatheSolid(mesh, {
    center: [0, height * 0.45, 0],
    axis: [0, 1, 0],
    height,
    rings,
    sides,
    radiusFn: (u, a) => radius * Math.sin(u * Math.PI * 0.92) * (0.92 + 0.08 * Math.sin(a * 5 + u * 6)),
    colorFn: u => mixVectors(tint(soilTint, 0.72), soilTint, u),
  });
}

function appendLegumePod(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: Vector3Tuple,
  dir: Vector3Tuple,
  length: number,
  radius: number,
  curveDrop: number,
  seedBulges: number,
  lod: 0 | 1 | 2,
  colorA: ReadonlyVector3Tuple,
  colorB: ReadonlyVector3Tuple,
): void {
  const f = normalizeVector(dir);
  const p0 = origin;
  const p1: Vector3Tuple = [f[0] * length * 0.34 + p0[0], p0[1] + f[1] * length * 0.34 - curveDrop * 0.2, p0[2] + f[2] * length * 0.34];
  const p2: Vector3Tuple = [f[0] * length * 0.70 + p0[0], p0[1] + f[1] * length * 0.70 - curveDrop * 0.8, p0[2] + f[2] * length * 0.70];
  const p3: Vector3Tuple = [f[0] * length + p0[0], p0[1] + f[1] * length - curveDrop, p0[2] + f[2] * length];

  appendCappedBezierTube(mesh, {
    curve: { p0, p1, p2, p3 },
    segments: lod === 0 ? 8 : lod === 1 ? 5 : 3,
    sides: lod === 0 ? 8 : lod === 1 ? 6 : 4,
    radiusStart: radius * 0.52,
    radiusEnd: radius * 0.42,
    colorStart: colorA,
    colorEnd: colorB,
    radiusProfile: (t) => 0.72 + 0.36 * Math.sin(clamp(t, 0.04, 0.96) * Math.PI) * (0.88 + 0.18 * Math.sin(t * Math.PI * seedBulges)),
    windStart: 0.25,
    windEnd: 0.6,
  });
}

function appendPapilionaceousBlossom(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: Vector3Tuple,
  dir: Vector3Tuple,
  size: number,
  lod: 0 | 1 | 2,
  color: ReadonlyVector3Tuple,
): void {
  appendSculptedStarFlower(mesh, foliageMesh, {
    center: origin,
    normal: dir,
    radius: size,
    petalCount: 4,
    petalColorBase: tint(color, 0.82),
    petalColorTip: color,
    centerColor: LINEAR_CREAM_FLOWER,
    cup: 0.26,
    rows: lod === 0 ? 4 : 2,
    cols: lod === 0 ? 3 : 2,
    wind: 0.45,
  });
}

function buildLegumeBush(variant: string, ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;

  const isFlowering = subType.includes('flor') || subType.includes('em-flor');
  const isTrailing = variant === 'cowpea' || variant === 'peanut';
  const isTall = variant === 'fava-bean' || variant === 'soybean';

  appendSoilMound(soil, w * 0.24, 0.055, lod);

  const stemCount = clamp(
    Math.round((isTall ? 4 : isTrailing ? 6 : 5) * factor) + subHash(subType),
    2,
    10,
  );
  const segsStem = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const sidesStem = lod === 0 ? 7 : lod === 1 ? 5 : 4;

  for (let s = 0; s < stemCount; s++) {
    const ang = s * GOLDEN_ANGLE + rand() * 0.4;
    const spread = w * lerp(0.22, isTrailing ? 0.44 : 0.30, s / Math.max(1, stemCount));
    const stemH = h * lerp(0.76, 1.02, rand());
    const p0: Vector3Tuple = [Math.cos(ang) * 0.025, 0.03, Math.sin(ang) * 0.025];
    const p1: Vector3Tuple = [Math.cos(ang) * spread * 0.35, stemH * 0.38, Math.sin(ang) * spread * 0.35];
    const p2: Vector3Tuple = [Math.cos(ang) * spread * 0.78, stemH * 0.74, Math.sin(ang) * spread * 0.78];
    const p3: Vector3Tuple = [
      Math.cos(ang) * spread,
      isTrailing && variant === 'peanut' ? stemH * 0.56 : stemH,
      Math.sin(ang) * spread,
    ];
    const curve: BezierPoints = { p0, p1, p2, p3 };

    appendCappedBezierTube(soil, {
      curve,
      segments: segsStem,
      sides: sidesStem,
      radiusStart: variant === 'fava-bean' ? 0.017 : 0.011,
      radiusEnd: 0.0045,
      colorStart: LINEAR_STEM_DEEP,
      colorEnd: secondaryColor,
      windStart: 0.05,
      windEnd: 0.5,
    });

    const nodeCount = clamp(Math.round((detail * 0.32) * factor) + (variant === 'chickpea' ? 1 : 0), 2, 7);
    for (let n = 0; n < nodeCount; n++) {
      const t = lerp(0.24, 0.94, n / Math.max(1, nodeCount - 1));
      const { position, tangent } = sampleBezierPoint(curve, t);
      const leafAng = ang + (n % 2 === 0 ? 1 : -1) * 1.15 + rand() * 0.3;
      const leafDir = normalizeVector([Math.cos(leafAng) * 0.85, 0.42 + rand() * 0.25, Math.sin(leafAng) * 0.85]);

      if (variant === 'chickpea' || variant === 'lentil') {
        appendCompoundPinnateLeaf(foliage, soil, {
          origin: position,
          direction: leafDir,
          length: lerp(0.11, 0.16, rand()),
          leafletPairs: lod === 0 ? 5 : 3,
          leafletLength: 0.028,
          leafletWidth: 0.014,
          rachisColor: secondaryColor,
          colorBase: secondaryColor,
          colorTip: mixVectors(secondaryColor, LINEAR_LEAF_FRESH, 0.45),
          rachisDroop: 0.24,
          windBase: 0.2,
          windTip: 0.65,
        });
      } else {
        // Trifoliolate / tetrafoliolate leaflets
        const leafletCount = variant === 'peanut' ? 4 : 3;
        const { right, up } = createOrthonormalBasis(leafDir);
        const petioleEnd = addVectors(position, scaleVector(leafDir, 0.04));
        appendClosedPole(soil, {
          start: position,
          end: petioleEnd,
          radiusStart: 0.0032,
          radiusEnd: 0.0022,
          sides: 4,
          segments: 2,
          colorStart: secondaryColor,
          colorEnd: secondaryColor,
        });
        for (let lf = 0; lf < leafletCount; lf++) {
          const lfAng = (lf / leafletCount - 0.5) * 1.65;
          const lfDir = normalizeVector(addVectors(scaleVector(leafDir, 0.84), addVectors(scaleVector(right, Math.sin(lfAng) * 0.58), scaleVector(up, 0.14))));
          appendHighResBotanicalLeaf(foliage, {
            origin: petioleEnd,
            direction: lfDir,
            length: lerp(0.08, 0.13, rand()),
            width: lerp(0.05, 0.08, rand()),
            shape: 'ovate',
            rows: lod === 0 ? 5 : 3,
            cols: lod === 0 ? 3 : 2,
            cup: 0.16,
            arch: 0.14,
            droop: 0.22,
            colorBase: tint(secondaryColor, 0.85),
            colorTip: mixVectors(secondaryColor, LINEAR_LEAF_FRESH, 0.45),
            windBase: 0.25,
            windTip: 0.65,
          });
        }
      }

      // Pods on stems or subterranean pegs for peanut
      if (variant === 'peanut' && n < 2) {
        const pegEnd: Vector3Tuple = [position[0] * 1.15 + Math.cos(leafAng) * 0.06, 0.042, position[2] * 1.15 + Math.sin(leafAng) * 0.06];
        appendClosedPole(soil, {
          start: position,
          end: pegEnd,
          radiusStart: 0.003,
          radiusEnd: 0.0025,
          sides: 4,
          segments: 2,
          colorStart: secondaryColor,
          colorEnd: primaryColor,
        });
        appendLegumePod(
          surface,
          pegEnd,
          [Math.cos(leafAng), -0.15, Math.sin(leafAng)],
          0.075,
          0.022,
          0.01,
          3,
          lod,
          tint(primaryColor, 0.82),
          primaryColor,
        );
      } else if (n >= 1 || variant === 'soybean') {
        const podClusters = variant === 'soybean' ? 2 : 1;
        for (let p = 0; p < podClusters; p++) {
          const podDir = normalizeVector([Math.cos(leafAng + p * 0.5) * 0.5, -0.78, Math.sin(leafAng + p * 0.5) * 0.5]);
          const podLen = variant === 'cowpea' ? 0.24 : variant === 'fava-bean' ? 0.18 : variant === 'chickpea' || variant === 'lentil' ? 0.055 : 0.125;
          const podRad = variant === 'fava-bean' ? 0.024 : variant === 'chickpea' ? 0.016 : variant === 'lentil' ? 0.011 : 0.013;
          appendLegumePod(
            surface,
            position,
            podDir,
            podLen,
            podRad,
            podLen * 0.18,
            variant === 'lentil' ? 2 : 4,
            lod,
            tint(primaryColor, 0.86),
            primaryColor,
          );
        }
      }

      if (isFlowering || (n === nodeCount - 1 && rand() > 0.35) || variant === 'peanut') {
        appendPapilionaceousBlossom(
          petals,
          foliage,
          addVectors(position, scaleVector(tangent, 0.02)),
          leafDir,
          variant === 'peanut' ? 0.028 : 0.032,
          lod,
          accentColor,
        );
      }
    }
  }

  // Ensure peanut always shows prominent pods clustered on the soil surface
  if (variant === 'peanut') {
    const surfacePods = lod === 0 ? 7 : lod === 1 ? 4 : 2;
    for (let k = 0; k < surfacePods; k++) {
      const ang = k * GOLDEN_ANGLE;
      const dist = lerp(0.06, w * 0.20, rand());
      appendLegumePod(
        surface,
        [Math.cos(ang) * dist, 0.032, Math.sin(ang) * dist],
        [Math.cos(ang + 0.6), 0.12, Math.sin(ang + 0.6)],
        0.082,
        0.024,
        0.008,
        3,
        lod,
        tint(primaryColor, 0.84),
        primaryColor,
      );
    }
  }
}

function buildGrainCrop(variant: string, ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.64 : 0.40;
  const subBias = subHash(subType);

  appendSoilMound(soil, w * 0.26, 0.05, lod);

  const culmCount = clamp(Math.round((detail + subBias * 1.5) * factor), 5, 24);
  const segsCulm = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const sidesCulm = lod === 0 ? 6 : lod === 1 ? 5 : 4;

  for (let i = 0; i < culmCount; i++) {
    const ang = i * GOLDEN_ANGLE + rand() * 0.35;
    const rad = lerp(0.02, w * 0.28, Math.sqrt((i + 0.5) / culmCount));
    const lean = lerp(0.05, variant === 'rice' || variant === 'oat' || variant === 'barley' ? 0.22 : 0.11, i / Math.max(1, culmCount));
    const stalkH = h * lerp(0.80, 1.04, rand());
    const p0: Vector3Tuple = [Math.cos(ang) * rad, 0.02, Math.sin(ang) * rad];
    const p1: Vector3Tuple = [p0[0] + Math.cos(ang) * lean * 0.25, stalkH * 0.36, p0[2] + Math.sin(ang) * lean * 0.25];
    const p2: Vector3Tuple = [p0[0] + Math.cos(ang) * lean * 0.72, stalkH * 0.72, p0[2] + Math.sin(ang) * lean * 0.72];
    const p3: Vector3Tuple = [p0[0] + Math.cos(ang) * lean, stalkH * 0.88, p0[2] + Math.sin(ang) * lean];

    appendCappedBezierTube(soil, {
      curve: { p0, p1, p2, p3 },
      segments: segsCulm,
      sides: sidesCulm,
      radiusStart: 0.0085,
      radiusEnd: 0.0042,
      colorStart: secondaryColor,
      colorEnd: mixVectors(secondaryColor, primaryColor, 0.4),
      windStart: 0.04,
      windEnd: 0.75,
    });

    // Narrow cereal ribbon leaves sheathing lower/mid culm
    const leafRings = lod === 0 ? 2 : 1;
    for (let lr = 0; lr < leafRings; lr++) {
      const lt = lerp(0.24, 0.58, lr / Math.max(1, leafRings));
      const basePos = sampleBezierPoint({ p0, p1, p2, p3 }, lt).position;
      const leafAng = ang + lr * 2.1 + rand() * 0.4;
      appendHighResBotanicalLeaf(foliage, {
        origin: basePos,
        direction: normalizeVector([Math.cos(leafAng) * 0.88, 0.42, Math.sin(leafAng) * 0.88]),
        length: lerp(0.18, 0.28, rand()),
        width: 0.024,
        shape: 'sword',
        rows: lod === 0 ? 5 : 3,
        cols: 2,
        arch: 0.22,
        droop: 0.48,
        cup: 0.10,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, primaryColor, 0.42),
        windBase: 0.25,
        windTip: 0.85,
      });
    }

    // Grain head at culm tip
    const headBase = p3;
    if (variant === 'oat' || variant === 'rice') {
      // Panicle branches with dangling spikelets
      const branchCount = lod === 0 ? 6 : 3;
      const panicleDir = normalizeVector([Math.cos(ang) * 0.45, variant === 'rice' ? -0.45 : 0.35, Math.sin(ang) * 0.45]);
      for (let b = 0; b < branchCount; b++) {
        const bt = (b + 0.4) / branchCount;
        const bOrigin: Vector3Tuple = [
          headBase[0] + panicleDir[0] * bt * 0.16,
          headBase[1] + bt * 0.12 - (variant === 'rice' ? bt * bt * 0.14 : 0),
          headBase[2] + panicleDir[2] * bt * 0.16,
        ];
        const bAng = ang + b * GOLDEN_ANGLE;
        const spikePos: Vector3Tuple = [
          bOrigin[0] + Math.cos(bAng) * 0.055,
          bOrigin[1] - 0.032,
          bOrigin[2] + Math.sin(bAng) * 0.055,
        ];
        appendClosedPole(soil, {
          start: bOrigin,
          end: spikePos,
          radiusStart: 0.0022,
          radiusEnd: 0.0014,
          sides: 4,
          segments: 2,
          colorStart: secondaryColor,
          colorEnd: primaryColor,
        });
        appendSeamlessLatheSolid(surface, {
          center: [spikePos[0], spikePos[1] - 0.012, spikePos[2]],
          axis: [Math.cos(bAng) * 0.25, -1, Math.sin(bAng) * 0.25],
          height: 0.032,
          rings: lod === 0 ? 4 : 3,
          sides: lod === 0 ? 6 : 4,
          radiusFn: u => 0.009 * Math.sin(u * Math.PI),
          colorFn: u => mixVectors(primaryColor, accentColor, u * 0.6),
          wind: 0.85,
        });
      }
    } else if (variant === 'amaranth') {
      // Sculpted drooping/upright feathery crimson or gold plume
      const plumeBend = subType.includes('cauda') ? -0.14 : 0.12;
      appendCappedBezierTube(surface, {
        curve: {
          p0: headBase,
          p1: [headBase[0] + Math.cos(ang) * 0.04, headBase[1] + 0.10, headBase[2] + Math.sin(ang) * 0.04],
          p2: [headBase[0] + Math.cos(ang) * 0.09, headBase[1] + 0.12 + plumeBend * 0.4, headBase[2] + Math.sin(ang) * 0.09],
          p3: [headBase[0] + Math.cos(ang) * 0.14, headBase[1] + 0.08 + plumeBend, headBase[2] + Math.sin(ang) * 0.14],
        },
        segments: lod === 0 ? 9 : 5,
        sides: lod === 0 ? 8 : 5,
        radiusStart: 0.022,
        radiusEnd: 0.008,
        colorStart: primaryColor,
        colorEnd: accentColor,
        radiusProfile: (t, a) => 1 + 0.28 * Math.sin(t * 22 + a * 5),
        windStart: 0.7,
        windEnd: 0.95,
      });
      // Broad amaranth leaves below
      appendHighResBotanicalLeaf(foliage, {
        origin: sampleBezierPoint({ p0, p1, p2, p3 }, 0.62).position,
        direction: normalizeVector([Math.cos(ang + 1.2), 0.35, Math.sin(ang + 1.2)]),
        length: 0.18,
        width: 0.10,
        shape: 'ovate',
        rows: lod === 0 ? 5 : 3,
        cols: 3,
        arch: 0.18,
        droop: 0.24,
        colorBase: secondaryColor,
        colorTip: mixVectors(secondaryColor, primaryColor, 0.3),
      });
    } else {
      // Wheat, barley, rye: ribbed imbricate grain spike + fine awns
      const spikeAxis = normalizeVector([
        Math.cos(ang) * (variant === 'barley' ? 0.58 : 0.24),
        variant === 'barley' ? 0.64 : 0.92,
        Math.sin(ang) * (variant === 'barley' ? 0.58 : 0.24),
      ]);
      const spikeLen = variant === 'rye' ? 0.19 : 0.15;
      appendSeamlessLatheSolid(surface, {
        center: addVectors(headBase, scaleVector(spikeAxis, spikeLen * 0.48)),
        axis: spikeAxis,
        height: spikeLen,
        rings: lod === 0 ? 7 : 4,
        sides: lod === 0 ? 7 : 5,
        radiusFn: (u, a) => {
          const hull = Math.sin(clamp(u, 0.04, 0.96) * Math.PI);
          return 0.017 * hull * (0.82 + 0.22 * Math.sin(u * 26 + a * 3));
        },
        colorFn: u => mixVectors(tint(primaryColor, 0.88), accentColor, u * 0.65),
        wind: 0.82,
      });

      if (variant === 'barley' || variant === 'wheat' || variant === 'rye') {
        const awnCount = lod === 0 ? 4 : 2;
        const { right, up } = createOrthonormalBasis(spikeAxis);
        for (let aw = 0; aw < awnCount; aw++) {
          const awAng = (aw / awnCount) * TAU + i;
          const start = addVectors(headBase, scaleVector(spikeAxis, lerp(0.05, spikeLen * 0.88, aw / awnCount)));
          const awDir = normalizeVector(addVectors(scaleVector(spikeAxis, 0.92), addVectors(scaleVector(right, Math.cos(awAng) * 0.3), scaleVector(up, Math.sin(awAng) * 0.3))));
          appendClosedPole(petals, {
            start,
            end: addVectors(start, scaleVector(awDir, variant === 'barley' ? 0.11 : 0.06)),
            radiusStart: 0.0014,
            radiusEnd: 0.0005,
            sides: 3,
            segments: 2,
            colorStart: accentColor,
            colorEnd: accentColor,
            windStart: 0.85,
            windEnd: 1.0,
          });
        }
      }
    }
  }
}

function buildIndustrialCrop(variant: string, ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;

  appendSoilMound(soil, w * 0.25, 0.06, lod);
  const subBias = subHash(subType);

  if (variant === 'hemp') {
    const stems = lod === 0 ? 3 : 2;
    for (let s = 0; s < stems; s++) {
      const ang = s * GOLDEN_ANGLE;
      const rOff = s === 0 ? 0 : w * 0.12;
      const stalkH = h * lerp(0.76, 1.0, s === 0 ? 1 : rand());
      const p0: Vector3Tuple = [Math.cos(ang) * rOff, 0.02, Math.sin(ang) * rOff];
      const p3: Vector3Tuple = [p0[0] * 1.35, stalkH, p0[2] * 1.35];
      appendCappedBezierTube(soil, {
        curve: { p0, p1: [p0[0], stalkH * 0.35, p0[2]], p2: [p3[0], stalkH * 0.72, p3[2]], p3 },
        segments: lod === 0 ? 9 : 5,
        sides: lod === 0 ? 7 : 5,
        radiusStart: 0.02,
        radiusEnd: 0.007,
        colorStart: secondaryColor,
        colorEnd: primaryColor,
      });

      const tiers = clamp(Math.round((detail * 0.62 + subBias * 1.5) * factor), 3, 12);
      for (let t = 0; t < tiers; t++) {
        const lt = lerp(0.24, 0.92, t / Math.max(1, tiers - 1));
        const pos = lerp(0.02, stalkH, lt);
        const cx = lerp(p0[0], p3[0], lt);
        const cz = lerp(p0[2], p3[2], lt);
        const lAng = ang + t * GOLDEN_ANGLE;
        appendPalmateBotanicalLeaf(foliage, {
          origin: [cx, pos, cz],
          direction: normalizeVector([Math.cos(lAng) * 0.88, 0.38, Math.sin(lAng) * 0.88]),
          radius: lerp(0.10, 0.055, lt),
          lobes: 7,
          rings: lod === 0 ? 5 : 3,
          angularSteps: lod === 0 ? 28 : 18,
          colorCenter: secondaryColor,
          colorMargin: primaryColor,
          droop: 0.25,
          windBase: 0.2,
          windTip: 0.7,
        });
      }

      // Apical floral/resin cola
      appendSeamlessLatheSolid(surface, {
        center: [p3[0], p3[1] + 0.06, p3[2]],
        axis: [0, 1, 0],
        height: 0.14,
        rings: lod === 0 ? 6 : 4,
        sides: lod === 0 ? 7 : 5,
        radiusFn: (u, a) => 0.042 * Math.sin(u * Math.PI) * (0.8 + 0.25 * Math.sin(a * 6 + u * 12)),
        colorFn: u => mixVectors(primaryColor, accentColor, u * 0.72),
      });
    }
    return;
  }

  if (variant === 'flax') {
    const stems = clamp(Math.round((detail + subBias * 2) * factor), 6, 22);
    for (let i = 0; i < stems; i++) {
      const ang = i * GOLDEN_ANGLE;
      const rad = lerp(0.015, w * 0.22, Math.sqrt((i + 0.5) / stems));
      const sh = h * lerp(0.8, 1.0, rand());
      const p0: Vector3Tuple = [Math.cos(ang) * rad, 0.02, Math.sin(ang) * rad];
      const p3: Vector3Tuple = [Math.cos(ang) * (rad + 0.08), sh, Math.sin(ang) * (rad + 0.08)];
      appendCappedBezierTube(soil, {
        curve: { p0, p1: [p0[0], sh * 0.4, p0[2]], p2: [p3[0], sh * 0.76, p3[2]], p3 },
        segments: lod === 0 ? 7 : 4,
        sides: 5,
        radiusStart: 0.0055,
        radiusEnd: 0.0025,
        colorStart: secondaryColor,
        colorEnd: primaryColor,
      });

      const leaves = lod === 0 ? 4 : 2;
      for (let l = 0; l < leaves; l++) {
        const lt = lerp(0.2, 0.78, l / Math.max(1, leaves - 1));
        const lp = sampleBezierPoint({ p0, p1: [p0[0], sh * 0.4, p0[2]], p2: [p3[0], sh * 0.76, p3[2]], p3 }, lt).position;
        const la = ang + l * 2.3;
        appendHighResBotanicalLeaf(foliage, {
          origin: lp,
          direction: normalizeVector([Math.cos(la) * 0.85, 0.5, Math.sin(la) * 0.85]),
          length: 0.065,
          width: 0.015,
          shape: 'lanceolate',
          rows: 3,
          cols: 2,
          colorBase: secondaryColor,
          colorTip: primaryColor,
        });
      }

      if (subType.includes('capsulas') || i % 3 === 0) {
        appendSeamlessLatheSolid(surface, {
          center: [p3[0], p3[1] + 0.014, p3[2]],
          axis: [0, 1, 0],
          height: 0.028,
          rings: 4,
          sides: 6,
          radiusFn: u => 0.014 * Math.sin(u * Math.PI),
          colorFn: () => mixVectors(primaryColor, accentColor, 0.5),
        });
      }
      if (!subType.includes('capsulas') || i % 2 === 0) {
        appendSculptedStarFlower(petals, foliage, {
          center: p3,
          normal: [Math.cos(ang) * 0.25, 1, Math.sin(ang) * 0.25],
          radius: 0.036,
          petalCount: 5,
          petalColorBase: tint(accentColor, 0.85),
          petalColorTip: accentColor,
          centerColor: srgbHexToLinear('#e8c438'),
          cup: 0.18,
          rows: lod === 0 ? 4 : 2,
          cols: 2,
        });
      }
    }
    return;
  }

  if (variant === 'cotton') {
    const branches = clamp(Math.round((detail * 0.5 + subBias * 1.4) * factor), 3, 10);
    appendCappedBezierTube(soil, {
      curve: { p0: [0, 0.02, 0], p1: [0.02, h * 0.35, 0], p2: [-0.02, h * 0.72, 0.01], p3: [0, h * 0.88, 0] },
      segments: lod === 0 ? 8 : 5,
      sides: 7,
      radiusStart: 0.024,
      radiusEnd: 0.009,
      colorStart: tint(secondaryColor, 0.55),
      colorEnd: secondaryColor,
    });

    for (let b = 0; b < branches; b++) {
      const ang = b * GOLDEN_ANGLE;
      const by = lerp(0.28 * h, 0.84 * h, b / Math.max(1, branches - 1));
      const p0: Vector3Tuple = [0, by, 0];
      const tip: Vector3Tuple = [Math.cos(ang) * w * 0.36, by + 0.16, Math.sin(ang) * w * 0.36];
      appendCappedBezierTube(soil, {
        curve: { p0, p1: [tip[0] * 0.4, by + 0.08, tip[2] * 0.4], p2: [tip[0] * 0.8, by + 0.14, tip[2] * 0.8], p3: tip },
        segments: lod === 0 ? 6 : 4,
        sides: 5,
        radiusStart: 0.012,
        radiusEnd: 0.005,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });

      // 3-lobed palmate cotton leaves
      for (let lf = 0; lf < 2; lf++) {
        const lp = mixVectors(p0, tip, lf === 0 ? 0.45 : 0.82);
        appendPalmateBotanicalLeaf(foliage, {
          origin: lp,
          direction: normalizeVector([Math.cos(ang + lf * 1.1) * 0.85, 0.32, Math.sin(ang + lf * 1.1) * 0.85]),
          radius: 0.095,
          lobes: 3,
          rings: lod === 0 ? 5 : 3,
          angularSteps: lod === 0 ? 24 : 16,
          colorCenter: secondaryColor,
          colorMargin: LINEAR_LEAF_FRESH,
          droop: 0.25,
        });
      }

      // Open cotton boll with 4 fluffy lobes + brown calyx bracts
      const bollPos = mixVectors(p0, tip, 0.72);
      for (let c = 0; c < 4; c++) {
        const ca = (c / 4) * TAU + b;
        const lobeOff: Vector3Tuple = [bollPos[0] + Math.cos(ca) * 0.022, bollPos[1] + 0.018, bollPos[2] + Math.sin(ca) * 0.022];
        appendSeamlessLatheSolid(surface, {
          center: lobeOff,
          axis: [Math.cos(ca) * 0.3, 1, Math.sin(ca) * 0.3],
          height: 0.048,
          rings: lod === 0 ? 5 : 3,
          sides: lod === 0 ? 8 : 5,
          radiusFn: u => 0.028 * Math.sin(u * Math.PI),
          colorFn: u => mixVectors(accentColor, primaryColor, 0.65 + u * 0.35),
        });
      }
      if (subType.includes('rosa') || b % 3 === 0) {
        appendSculptedStarFlower(petals, foliage, {
          center: tip,
          normal: [Math.cos(ang) * 0.3, 1, Math.sin(ang) * 0.3],
          radius: 0.055,
          petalCount: 5,
          petalColorBase: tint(accentColor, 0.82),
          petalColorTip: accentColor,
          centerColor: accentColor,
          cup: 0.22,
          rows: 4,
          cols: 3,
        });
      }
    }
    return;
  }

  if (variant === 'jute') {
    const stalks = clamp(Math.round((detail * 0.7 + subBias * 1.5) * factor), 4, 12);
    for (let s = 0; s < stalks; s++) {
      const ang = s * GOLDEN_ANGLE;
      const rad = lerp(0.02, w * 0.22, s / Math.max(1, stalks));
      const sh = h * lerp(0.78, 1.0, rand());
      const p0: Vector3Tuple = [Math.cos(ang) * rad, 0.02, Math.sin(ang) * rad];
      const p3: Vector3Tuple = [Math.cos(ang) * (rad + 0.08), sh, Math.sin(ang) * (rad + 0.08)];
      appendCappedBezierTube(soil, {
        curve: { p0, p1: [p0[0], sh * 0.35, p0[2]], p2: [p3[0], sh * 0.75, p3[2]], p3 },
        segments: lod === 0 ? 8 : 5,
        sides: 6,
        radiusStart: 0.014,
        radiusEnd: 0.005,
        colorStart: secondaryColor,
        colorEnd: primaryColor,
      });
      const leaves = lod === 0 ? 6 : 3;
      for (let l = 0; l < leaves; l++) {
        const lt = lerp(0.28, 0.94, l / Math.max(1, leaves - 1));
        const lp = sampleBezierPoint({ p0, p1: [p0[0], sh * 0.35, p0[2]], p2: [p3[0], sh * 0.75, p3[2]], p3 }, lt).position;
        const la = ang + l * 2.1;
        appendHighResBotanicalLeaf(foliage, {
          origin: lp,
          direction: normalizeVector([Math.cos(la) * 0.85, 0.34, Math.sin(la) * 0.85]),
          length: 0.14,
          width: 0.055,
          shape: 'serrated',
          rows: lod === 0 ? 5 : 3,
          cols: 3,
          colorBase: primaryColor,
          colorTip: LINEAR_LEAF_FRESH,
        });
        if (l >= leaves - 2) {
          appendSeamlessLatheSolid(surface, {
            center: [lp[0], lp[1] + 0.01, lp[2]],
            axis: [0, 1, 0],
            height: 0.028,
            rings: 4,
            sides: 6,
            radiusFn: u => 0.012 * Math.sin(u * Math.PI),
            colorFn: () => accentColor,
          });
        }
      }
    }
    return;
  }

  if (variant === 'sugarcane') {
    const canes = clamp(Math.round((detail * 0.55 + subBias * 1.4) * factor), 3, 9);
    for (let c = 0; c < canes; c++) {
      const ang = c * GOLDEN_ANGLE;
      const rad = lerp(0.03, w * 0.18, c / Math.max(1, canes));
      const caneH = h * lerp(0.75, 1.0, rand());
      const lean = lerp(0.06, 0.22, c / Math.max(1, canes));
      const p0: Vector3Tuple = [Math.cos(ang) * rad, 0.02, Math.sin(ang) * rad];
      const p3: Vector3Tuple = [p0[0] + Math.cos(ang) * lean, caneH * 0.86, p0[2] + Math.sin(ang) * lean];
      const curve: BezierPoints = {
        p0,
        p1: [p0[0] + Math.cos(ang) * lean * 0.3, caneH * 0.3, p0[2] + Math.sin(ang) * lean * 0.3],
        p2: [p0[0] + Math.cos(ang) * lean * 0.7, caneH * 0.65, p0[2] + Math.sin(ang) * lean * 0.7],
        p3,
      };
      // Segmented bamboo-like culm nodes
      appendCappedBezierTube(surface, {
        curve,
        segments: lod === 0 ? 12 : 7,
        sides: lod === 0 ? 8 : 5,
        radiusStart: 0.026,
        radiusEnd: 0.016,
        colorStart: tint(primaryColor, 0.84),
        colorEnd: primaryColor,
        radiusProfile: t => 1 + 0.12 * Math.pow(Math.abs(Math.sin(t * Math.PI * 8)), 8),
      });

      const strapCount = lod === 0 ? 7 : 4;
      for (let st = 0; st < strapCount; st++) {
        const lt = lerp(0.55, 0.98, st / Math.max(1, strapCount - 1));
        const pos = sampleBezierPoint(curve, lt).position;
        const sa = ang + st * GOLDEN_ANGLE;
        appendHighResBotanicalLeaf(foliage, {
          origin: pos,
          direction: normalizeVector([Math.cos(sa) * 0.82, 0.56, Math.sin(sa) * 0.82]),
          length: lerp(0.45, 0.65, rand()),
          width: 0.048,
          shape: 'sword',
          rows: lod === 0 ? 6 : 4,
          cols: 2,
          arch: 0.32,
          droop: 0.55,
          colorBase: secondaryColor,
          colorTip: mixVectors(secondaryColor, primaryColor, 0.35),
          windBase: 0.25,
          windTip: 0.9,
        });
      }

      if (subType.includes('flecha') || c === 0) {
        appendSeamlessLatheSolid(petals, {
          center: [p3[0], p3[1] + 0.16, p3[2]],
          axis: [Math.cos(ang) * 0.18, 1, Math.sin(ang) * 0.18],
          height: 0.32,
          rings: lod === 0 ? 6 : 4,
          sides: lod === 0 ? 8 : 5,
          radiusFn: u => 0.052 * Math.sin(u * Math.PI) * (1 - u * 0.45),
          colorFn: u => mixVectors(tint(accentColor, 0.8), accentColor, u),
        });
      }
    }
    return;
  }

  // tobacco: stout central stem, huge spiraled sessile leaves + pink/cream trumpet panicle
  const stalkH = h * 0.88;
  const curve: BezierPoints = {
    p0: [0, 0.02, 0],
    p1: [0.02, stalkH * 0.34, 0.01],
    p2: [-0.01, stalkH * 0.72, -0.01],
    p3: [0, stalkH, 0],
  };
  appendCappedBezierTube(soil, {
    curve,
    segments: lod === 0 ? 10 : 6,
    sides: lod === 0 ? 8 : 6,
    radiusStart: 0.032,
    radiusEnd: 0.012,
    colorStart: tint(secondaryColor, 0.7),
    colorEnd: secondaryColor,
  });

  const leaves = clamp(Math.round((detail + subBias * 1.5) * factor), 6, 16);
  for (let i = 0; i < leaves; i++) {
    const lt = lerp(0.14, 0.84, i / Math.max(1, leaves - 1));
    const pos = sampleBezierPoint(curve, lt).position;
    const ang = i * GOLDEN_ANGLE;
    const leafLen = lerp(0.46, 0.22, lt);
    appendHighResBotanicalLeaf(foliage, {
      origin: pos,
      direction: normalizeVector([Math.cos(ang) * 0.92, lerp(0.12, 0.45, lt), Math.sin(ang) * 0.92]),
      length: leafLen,
      width: leafLen * 0.56,
      shape: 'ovate',
      rows: lod === 0 ? 7 : 4,
      cols: lod === 0 ? 4 : 3,
      arch: 0.16,
      droop: 0.32,
      cup: 0.16,
      colorBase: mixVectors(secondaryColor, primaryColor, 0.4),
      colorTip: primaryColor,
      windBase: 0.15,
      windTip: 0.65,
    });
  }

  // Seed pods & terminal trumpet blossom cluster
  const flowerCount = lod === 0 ? 7 : 4;
  for (let f = 0; f < flowerCount; f++) {
    const fa = f * GOLDEN_ANGLE;
    const fBase: Vector3Tuple = [Math.cos(fa) * 0.04, stalkH + 0.04 + (f % 3) * 0.035, Math.sin(fa) * 0.04];
    appendSeamlessLatheSolid(surface, {
      center: fBase,
      axis: [Math.cos(fa) * 0.3, 1, Math.sin(fa) * 0.3],
      height: 0.034,
      rings: 4,
      sides: 6,
      radiusFn: u => 0.014 * Math.sin(u * Math.PI),
      colorFn: () => secondaryColor,
    });
    appendSculptedStarFlower(petals, foliage, {
      center: [fBase[0] * 1.3, fBase[1] + 0.03, fBase[2] * 1.3],
      normal: [Math.cos(fa) * 0.45, 0.9, Math.sin(fa) * 0.45],
      radius: 0.046,
      petalCount: 5,
      petalColorBase: tint(accentColor, 0.8),
      petalColorTip: accentColor,
      centerColor: LINEAR_CREAM_FLOWER,
      cup: 0.20,
      rows: 4,
      cols: 2,
    });
  }
}

export function buildLegumeOrGrainProp(variant: string, ctx: VegBuildContext): boolean {
  switch (variant) {
    case 'black-bean':
    case 'cowpea':
    case 'soybean':
    case 'chickpea':
    case 'lentil':
    case 'fava-bean':
    case 'peanut':
      buildLegumeBush(variant, ctx);
      return true;
    case 'wheat':
    case 'barley':
    case 'rice':
    case 'oat':
    case 'rye':
    case 'amaranth':
      buildGrainCrop(variant, ctx);
      return true;
    case 'hemp':
    case 'flax':
    case 'cotton':
    case 'jute':
    case 'sugarcane':
    case 'tobacco':
      buildIndustrialCrop(variant, ctx);
      return true;
    default:
      return false;
  }
}
