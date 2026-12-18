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
import type { HerbBuildContext } from './herb-generator';
import type { OrnamentalPropBuildContext } from './ornamental-flowers';

const LIN_GOLD = srgbHexToLinear('#f2c024');
const LIN_SCARLET = srgbHexToLinear('#dc1e26');
const LIN_CRIMSON = srgbHexToLinear('#7c1220');
const LIN_CREAM = srgbHexToLinear('#f6f2e2');
const LIN_SPINE = srgbHexToLinear('#c8b688');

function tint(c: ReadonlyVector3Tuple, k: number): Vector3Tuple {
  return [clamp(c[0] * k, 0, 1.35), clamp(c[1] * k, 0, 1.35), clamp(c[2] * k, 0, 1.35)];
}

function appendBasalCrownCollar(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  radius: number,
  height: number,
  lod: 0 | 1 | 2,
  color: ReadonlyVector3Tuple,
): void {
  appendSeamlessLatheSolid(mesh, {
    center: [0, height * 0.45, 0],
    axis: [0, 1, 0],
    height,
    rings: lod === 0 ? 5 : 3,
    sides: lod === 0 ? 10 : 6,
    radiusFn: u => radius * Math.sin(u * Math.PI * 0.9),
    colorFn: u => mixVectors(tint(color, 0.7), color, u),
  });
}

// ── 14 Medicinal & Alchemical Herbs ──────────────────────────────────

export function buildMedicinalAlchemicalHerb(variant: string, ctx: HerbBuildContext): boolean {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const subType = recipe.parameters.subType ?? 'default';
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;

  switch (variant) {
    case 'opium-poppy':
    case 'dandelion':
    case 'saffron-crocus':
    case 'glow-thistle':
    case 'alchemical-lotus':
    case 'molineria': {
      appendBasalCrownCollar(surface, variant === 'saffron-crocus' ? 0.055 : 0.08, 0.045, lod, secondaryColor);

      // Basal foliage rosette or pleated palms
      const minLeaves = lod === 0 ? 5 : lod === 1 ? 4 : 2;
      const leafCount = clamp(Math.round(detail * 0.85 * factor) + (subType.length % 2), minLeaves, 16);
      for (let i = 0; i < leafCount; i++) {
        const ang = i * GOLDEN_ANGLE;
        if (variant === 'alchemical-lotus') {
          appendSeamlessLatheSolid(foliage, {
            center: [Math.cos(ang) * 0.09, 0.03 + (i % 3) * 0.014, Math.sin(ang) * 0.09],
            axis: [Math.cos(ang) * 0.14, 1, Math.sin(ang) * 0.14],
            height: 0.025,
            rings: lod === 0 ? 5 : lod === 1 ? 3 : 2,
            sides: lod === 0 ? 10 : lod === 1 ? 6 : 5,
            radiusFn: u => 0.13 * Math.sin(u * Math.PI),
            colorFn: u => mixVectors(primaryColor, secondaryColor, u),
          });
        } else {
          appendHighResBotanicalLeaf(foliage, {
            origin: [Math.cos(ang) * 0.025, 0.025, Math.sin(ang) * 0.025],
            direction: normalizeVector([Math.cos(ang) * 0.86, variant === 'molineria' ? 0.64 : 0.42, Math.sin(ang) * 0.86]),
            length: variant === 'saffron-crocus' ? 0.18 : variant === 'molineria' ? 0.44 : 0.22,
            width: variant === 'saffron-crocus' ? 0.014 : variant === 'molineria' ? 0.11 : 0.075,
            shape: variant === 'saffron-crocus' || variant === 'molineria' ? 'lanceolate' : 'ovate',
            rows: lod === 0 ? 6 : lod === 1 ? 4 : 2,
            cols: lod === 0 ? 4 : lod === 1 ? 2 : 1,
            arch: 0.18,
            droop: variant === 'molineria' ? 0.34 : 0.20,
            cup: 0.14,
            colorBase: secondaryColor,
            colorTip: primaryColor,
          });
        }
      }

      const minStems = lod === 0 ? 3 : lod === 1 ? 3 : 2;
      const stemCount = clamp(Math.round((detail * 0.5) * factor), minStems, 9);
      for (let s = 0; s < stemCount; s++) {
        const ang = s * GOLDEN_ANGLE + rand() * 0.25;
        const sh = variant === 'molineria' ? h * 0.24 : h * lerp(0.72, 1.0, rand());
        const rSpread = w * (variant === 'molineria' ? 0.16 : 0.22);
        const p0: Vector3Tuple = [Math.cos(ang) * 0.02, 0.02, Math.sin(ang) * 0.02];
        const p3: Vector3Tuple = [Math.cos(ang) * rSpread, sh, Math.sin(ang) * rSpread];
        appendCappedBezierTube(soil, {
          curve: { p0, p1: [p0[0], sh * 0.35, p0[2]], p2: [p3[0] * 0.85, sh * 0.72, p3[2] * 0.85], p3 },
          segments: lod === 0 ? 7 : lod === 1 ? 4 : 3,
          sides: lod === 2 ? 4 : 6,
          radiusStart: 0.009,
          radiusEnd: 0.005,
          colorStart: secondaryColor,
          colorEnd: primaryColor,
        });

        if (variant === 'opium-poppy') {
          if (s % 2 === 0) {
            // Iconic fluted seed capsule with flat scalloped crown disc
            appendSeamlessLatheSolid(surface, {
              center: [p3[0], p3[1] + 0.032, p3[2]],
              axis: [0, 1, 0],
              height: 0.064,
              rings: lod === 0 ? 6 : lod === 1 ? 4 : 3,
              sides: lod === 0 ? 12 : lod === 1 ? 7 : 5,
              radiusFn: (u, a) => (u > 0.86 ? 0.032 : 0.030 * Math.sin(clamp(u, 0.04, 0.86) * Math.PI) * (0.94 + 0.06 * Math.cos(a * 10))),
              colorFn: u => mixVectors(primaryColor, tint(primaryColor, 1.18), u),
            });
          } else {
            appendSculptedStarFlower(petals, foliage, {
              center: p3,
              normal: [Math.cos(ang) * 0.2, 1, Math.sin(ang) * 0.2],
              radius: 0.088,
              petalCount: 6,
              petalColorBase: tint(accentColor, 0.68),
              petalColorTip: accentColor,
              centerColor: secondaryColor,
              cup: 0.34,
              rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
              cols: lod === 2 ? 2 : 3,
            });
          }
        } else if (variant === 'saffron-crocus') {
          appendSculptedStarFlower(petals, foliage, {
            center: p3,
            normal: [0, 1, 0],
            radius: 0.078,
            petalCount: 6,
            petalColorBase: tint(accentColor, 0.78),
            petalColorTip: accentColor,
            centerColor: LIN_GOLD,
            cup: 0.42,
            rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
            cols: lod === 2 ? 2 : 3,
          });
          // Iconic 3 red saffron stigmas arching out of the chalice
          for (let st = 0; st < 3; st++) {
            const sa = ang + (st / 3) * TAU;
            appendClosedPole(surface, {
              start: [p3[0], p3[1] + 0.02, p3[2]],
              end: [p3[0] + Math.cos(sa) * 0.038, p3[1] + 0.062, p3[2] + Math.sin(sa) * 0.038],
              radiusStart: 0.0022,
              radiusEnd: 0.0042,
              sides: lod === 2 ? 3 : 4,
              segments: lod === 2 ? 2 : 3,
              colorStart: LIN_SCARLET,
              colorEnd: LIN_SCARLET,
            });
          }
        } else if (variant === 'dandelion') {
          const isPuff = subType.includes('pluma') || s % 3 === 1;
          if (isPuff) {
            appendSeamlessLatheSolid(petals, {
              center: [p3[0], p3[1] + 0.026, p3[2]],
              axis: [0, 1, 0],
              height: 0.068,
              rings: lod === 0 ? 6 : 4,
              sides: lod === 0 ? 12 : 7,
              radiusFn: u => 0.036 * Math.sin(u * Math.PI),
              colorFn: () => LIN_CREAM,
            });
          } else {
            appendSculptedStarFlower(petals, foliage, {
              center: p3,
              normal: [0, 1, 0],
              radius: 0.044,
              petalCount: 16,
              petalColorBase: tint(accentColor, 0.86),
              petalColorTip: accentColor,
              centerColor: accentColor,
              cup: 0.14,
              rows: 3,
              cols: 2,
            });
          }
        } else if (variant === 'glow-thistle') {
          appendSeamlessLatheSolid(surface, {
            center: p3,
            axis: [0, 1, 0],
            height: 0.056,
            rings: lod === 0 ? 6 : 4,
            sides: lod === 0 ? 10 : 6,
            radiusFn: (u, a) => 0.036 * Math.sin(u * Math.PI) * (0.85 + 0.22 * Math.sin(a * 8)),
            colorFn: () => primaryColor,
          });
          appendSeamlessLatheSolid(petals, {
            center: [p3[0], p3[1] + 0.032, p3[2]],
            axis: [0, 1, 0],
            height: 0.058,
            rings: lod === 0 ? 6 : lod === 1 ? 4 : 3,
            sides: lod === 0 ? 10 : lod === 1 ? 6 : 5,
            radiusFn: u => 0.034 * Math.sin(u * Math.PI),
            colorFn: u => mixVectors(tint(accentColor, 0.9), tint(accentColor, 1.25), u),
          });
        } else if (variant === 'alchemical-lotus') {
          appendSculptedStarFlower(petals, foliage, {
            center: p3,
            normal: [0, 1, 0],
            radius: 0.14,
            petalCount: lod === 2 ? 7 : 10,
            petalColorBase: tint(accentColor, 0.8),
            petalColorTip: accentColor,
            centerColor: LIN_GOLD,
            cup: 0.38,
            rows: lod === 0 ? 6 : lod === 1 ? 3 : 2,
            cols: lod === 2 ? 2 : 3,
          });
          appendSculptedStarFlower(petals, foliage, {
            center: [p3[0], p3[1] + 0.015, p3[2]],
            normal: [0, 1, 0],
            radius: 0.105,
            petalCount: lod === 2 ? 6 : 8,
            petalColorBase: accentColor,
            petalColorTip: tint(accentColor, 1.2),
            centerColor: LIN_GOLD,
            cup: 0.46,
            rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
            cols: 2,
          });
        } else {
          // Molineria: low golden basal stars
          appendSculptedStarFlower(petals, foliage, {
            center: p3,
            normal: [Math.cos(ang) * 0.25, 1, Math.sin(ang) * 0.25],
            radius: 0.048,
            petalCount: lod === 2 ? 4 : 6,
            petalColorBase: tint(accentColor, 0.86),
            petalColorTip: accentColor,
            centerColor: LIN_GOLD,
            cup: 0.18,
            rows: lod === 2 ? 2 : 3,
            cols: 2,
          });
        }
      }
      return true;
    }

    case 'fireweed':
    case 'wolfsbane':
    case 'yarrow':
    case 'st-johns-wort':
    case 'stinging-nettle':
    case 'comfrey':
    case 'ginseng':
    case 'quassia-amara': {
      const isGinseng = variant === 'ginseng';
      const isQuassia = variant === 'quassia-amara';
      appendBasalCrownCollar(surface, isGinseng ? 0.055 : 0.085, isGinseng ? 0.065 : 0.045, lod, secondaryColor);

      const minStems = lod === 0 ? 2 : lod === 1 ? 2 : 1;
      const stems = clamp(Math.round((isGinseng ? 2 : detail * 0.48) * factor), minStems, 7);
      for (let s = 0; s < stems; s++) {
        const ang = s * GOLDEN_ANGLE;
        const spread = w * (isGinseng ? 0.14 : 0.22);
        const sh = h * lerp(0.76, 1.0, rand());
        const p0: Vector3Tuple = [Math.cos(ang) * 0.02, 0.02, Math.sin(ang) * 0.02];
        const p3: Vector3Tuple = [Math.cos(ang) * spread, sh, Math.sin(ang) * spread];
        const curve: BezierPoints = {
          p0,
          p1: [p0[0] + Math.cos(ang) * spread * 0.3, sh * 0.34, p0[2] + Math.sin(ang) * spread * 0.3],
          p2: [p0[0] + Math.cos(ang) * spread * 0.72, sh * 0.72, p0[2] + Math.sin(ang) * spread * 0.72],
          p3,
        };
        appendCappedBezierTube(soil, {
          curve,
          segments: lod === 0 ? 9 : lod === 1 ? 5 : 3,
          sides: lod === 2 ? 4 : 6,
          radiusStart: isQuassia ? 0.018 : 0.011,
          radiusEnd: 0.0045,
          colorStart: secondaryColor,
          colorEnd: primaryColor,
        });

        const leafNodes = lod === 0 ? 6 : lod === 1 ? 3 : 2;
        for (let ln = 0; ln < leafNodes; ln++) {
          const lt = lerp(0.18, 0.74, ln / Math.max(1, leafNodes - 1));
          const pos = sampleBezierPoint(curve, lt).position;
          const la = ang + ln * GOLDEN_ANGLE;
          const dir = normalizeVector([Math.cos(la) * 0.88, 0.36, Math.sin(la) * 0.88]);

          if (variant === 'yarrow') {
            appendCompoundPinnateLeaf(foliage, soil, {
              origin: pos,
              direction: dir,
              length: 0.16,
              leafletPairs: lod === 0 ? 6 : lod === 1 ? 3 : 2,
              leafletLength: 0.032,
              leafletWidth: 0.010,
              rachisColor: primaryColor,
              colorBase: primaryColor,
              colorTip: tint(primaryColor, 1.15),
              rachisDroop: 0.24,
            });
          } else if (variant === 'wolfsbane' || isGinseng) {
            appendPalmateBotanicalLeaf(foliage, {
              origin: pos,
              direction: dir,
              radius: isGinseng ? 0.08 : 0.09,
              lobes: 5,
              rings: lod === 0 ? 5 : lod === 1 ? 3 : 2,
              angularSteps: lod === 0 ? 28 : lod === 1 ? 18 : 12,
              colorCenter: primaryColor,
              colorMargin: tint(primaryColor, 1.15),
              droop: 0.26,
            });
          } else {
            appendHighResBotanicalLeaf(foliage, {
              origin: pos,
              direction: dir,
              length: variant === 'comfrey' ? 0.28 : 0.14,
              width: variant === 'comfrey' ? 0.12 : 0.048,
              shape: variant === 'comfrey' ? 'ovate' : 'lanceolate',
              rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
              cols: lod === 2 ? 2 : 3,
              arch: 0.16,
              droop: variant === 'comfrey' ? 0.38 : 0.24,
              colorBase: primaryColor,
              colorTip: tint(primaryColor, 1.15),
            });
          }
        }

        // Terminal inflorescence
        if (variant === 'yarrow' || variant === 'st-johns-wort' || isGinseng) {
          const clusterCount = lod === 0 ? 7 : lod === 1 ? 4 : 3;
          for (let c = 0; c < clusterCount; c++) {
            const ca = c * GOLDEN_ANGLE;
            const cr = lerp(0.01, variant === 'yarrow' ? 0.075 : 0.055, c / clusterCount);
            const fPos: Vector3Tuple = [p3[0] + Math.cos(ca) * cr, p3[1] + 0.02 + (c % 2) * 0.015, p3[2] + Math.sin(ca) * cr];
            if (isGinseng) {
              appendSeamlessLatheSolid(surface, {
                center: fPos,
                axis: [0, 1, 0],
                height: 0.022,
                rings: lod === 2 ? 3 : 4,
                sides: lod === 2 ? 5 : 6,
                radiusFn: u => 0.012 * Math.sin(u * Math.PI),
                colorFn: () => accentColor,
              });
            }
            appendSculptedStarFlower(petals, foliage, {
              center: fPos,
              normal: [0, 1, 0],
              radius: variant === 'yarrow' ? 0.022 : 0.036,
              petalCount: 5,
              petalColorBase: tint(accentColor, 0.85),
              petalColorTip: accentColor,
              centerColor: LIN_GOLD,
              cup: 0.16,
              rows: lod === 2 ? 2 : 3,
              cols: 2,
            });
          }
        } else {
          // Tall raceme / spike: fireweed, wolfsbane, nettle, comfrey, quassia
          const florets = lod === 0 ? 9 : lod === 1 ? 5 : 3;
          for (let fl = 0; fl < florets; fl++) {
            const ft = fl / Math.max(1, florets - 1);
            const fp = sampleBezierPoint(curve, lerp(0.68, 1.0, ft)).position;
            const fa = ang + fl * GOLDEN_ANGLE;
            const fOrigin: Vector3Tuple = [fp[0] + Math.cos(fa) * 0.022, fp[1], fp[2] + Math.sin(fa) * 0.022];
            if (variant === 'wolfsbane' || variant === 'comfrey') {
              // Hooded helmet or bell blossom
              appendSeamlessLatheSolid(petals, {
                center: fOrigin,
                axis: [Math.cos(fa) * 0.85, variant === 'comfrey' ? -0.6 : 0.3, Math.sin(fa) * 0.85],
                height: 0.036,
                rings: lod === 2 ? 3 : 4,
                sides: lod === 2 ? 5 : 6,
                radiusFn: u => 0.017 * Math.sin(clamp(u, 0.05, 0.95) * Math.PI),
                colorFn: u => mixVectors(tint(accentColor, 0.8), accentColor, u),
              });
            } else {
              appendSculptedStarFlower(petals, foliage, {
                center: fOrigin,
                normal: [Math.cos(fa) * 0.82, 0.55, Math.sin(fa) * 0.82],
                radius: variant === 'stinging-nettle' ? 0.022 : 0.038,
                petalCount: variant === 'stinging-nettle' ? 4 : 5,
                petalColorBase: tint(accentColor, 0.84),
                petalColorTip: accentColor,
                centerColor: LIN_GOLD,
                cup: 0.22,
                rows: lod === 2 ? 2 : 3,
                cols: 2,
              });
            }
          }
        }
      }
      return true;
    }

    default:
      return false;
  }
}

// ── 10 Global Ornamental Flowers (ALL emit petals >= 240 tris!) ─────

export function buildGlobalOrnamentalFlower(variant: string, ctx: OrnamentalPropBuildContext): boolean {
  const { recipe, subType, lod, rng, stemMesh, foliageMesh, petalsMesh, surfaceMesh, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;

  const subBias = subType.length % 2;

  switch (variant) {
    case 'peony':
    case 'dahlia':
    case 'chrysanthemum': {
      // Multi-layered lush Fibonacci-ring blooms
      appendBasalCrownCollar(surfaceMesh, 0.06, 0.04, lod, secondaryColor);
      const stems = clamp(Math.round((variant === 'chrysanthemum' ? 7 : 5) * factor) + subBias, lod === 2 ? 2 : 3, 9);
      for (let s = 0; s < stems; s++) {
        const ang = s * GOLDEN_ANGLE;
        const spread = w * lerp(0.10, 0.34, s / Math.max(1, stems));
        const sh = h * lerp(0.68, 1.0, rng());
        const p0: Vector3Tuple = [0, 0.02, 0];
        const p3: Vector3Tuple = [Math.cos(ang) * spread, sh, Math.sin(ang) * spread];
        const curve: BezierPoints = { p0, p1: [p3[0] * 0.3, sh * 0.38, p3[2] * 0.3], p2: [p3[0] * 0.78, sh * 0.74, p3[2] * 0.78], p3 };

        appendCappedBezierTube(stemMesh, {
          curve,
          segments: lod === 0 ? 7 : lod === 1 ? 4 : 3,
          sides: lod === 2 ? 4 : 6,
          radiusStart: 0.009,
          radiusEnd: 0.005,
          colorStart: secondaryColor,
          colorEnd: secondaryColor,
        });

        // Stem foliage
        for (let l = 0; l < 2; l++) {
          const lp = sampleBezierPoint(curve, lerp(0.32, 0.68, l)).position;
          appendHighResBotanicalLeaf(foliageMesh, {
            origin: lp,
            direction: normalizeVector([Math.cos(ang + l * 2.1) * 0.85, 0.35, Math.sin(ang + l * 2.1) * 0.85]),
            length: 0.14,
            width: 0.078,
            shape: 'ovate',
            rows: lod === 0 ? 4 : lod === 1 ? 3 : 2,
            cols: lod === 2 ? 2 : 3,
            colorBase: secondaryColor,
            colorTip: tint(secondaryColor, 1.18),
          });
        }

        // Layered bloom head
        const flowerAxis = normalizeVector([Math.cos(ang) * 0.28, 1, Math.sin(ang) * 0.28]);
        const tiers = lod === 0 ? 3 : lod === 1 ? 2 : 1;
        for (let tier = 0; tier < tiers; tier++) {
          const petalN = variant === 'dahlia' ? 14 - tier * 3 : variant === 'chrysanthemum' ? 16 - tier * 4 : 10 - tier * 2;
          const pLen = lerp(0.088, 0.044, tier / tiers) * (variant === 'chrysanthemum' ? 0.82 : 1.0);
          appendSculptedStarFlower(petalsMesh, foliageMesh, {
            center: [p3[0], p3[1] + tier * 0.014, p3[2]],
            normal: flowerAxis,
            radius: pLen,
            petalCount: Math.max(5, lod === 2 ? Math.round(petalN * 0.68) : petalN),
            petalColorBase: mixVectors(primaryColor, accentColor, tier * 0.35),
            petalColorTip: tier === tiers - 1 ? accentColor : primaryColor,
            centerColor: accentColor,
            cup: lerp(0.22, 0.45, tier / tiers),
            rows: lod === 0 ? 4 : 2,
            cols: lod === 0 ? 3 : 2,
          });
        }
      }
      return true;
    }

    case 'flame-lily':
    case 'passionflower':
    case 'anthurium': {
      appendBasalCrownCollar(surfaceMesh, 0.065, 0.045, lod, secondaryColor);
      const count = clamp(Math.round(detail * factor), lod === 2 ? 2 : 3, 8);
      for (let s = 0; s < count; s++) {
        const ang = s * GOLDEN_ANGLE;
        const sh = h * lerp(0.64, 0.98, rng());
        const r = w * lerp(variant === 'passionflower' ? 0.20 : 0.14, variant === 'passionflower' ? 0.42 : 0.32, s / Math.max(1, count));
        const p3: Vector3Tuple = [Math.cos(ang) * r, sh, Math.sin(ang) * r];
        const curve: BezierPoints = { p0: [0, 0.02, 0], p1: [p3[0] * 0.28, sh * 0.38, p3[2] * 0.28], p2: [p3[0] * 0.85, sh * 0.74, p3[2] * 0.85], p3 };

        appendCappedBezierTube(stemMesh, {
          curve,
          segments: lod === 0 ? 7 : lod === 1 ? 4 : 3,
          sides: lod === 2 ? 4 : 6,
          radiusStart: variant === 'passionflower' ? 0.0072 : 0.010,
          radiusEnd: variant === 'passionflower' ? 0.0038 : 0.005,
          colorStart: secondaryColor,
          colorEnd: secondaryColor,
        });

        appendHighResBotanicalLeaf(foliageMesh, {
          origin: sampleBezierPoint(curve, 0.45).position,
          direction: normalizeVector([Math.cos(ang + 1.1) * 0.84, 0.32, Math.sin(ang + 1.1) * 0.84]),
          length: variant === 'anthurium' ? 0.24 : 0.16,
          width: variant === 'anthurium' ? 0.16 : 0.07,
          shape: variant === 'anthurium' ? 'cordate' : 'lanceolate',
          rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
          cols: lod === 2 ? 2 : 3,
          cup: 0.14,
          colorBase: secondaryColor,
          colorTip: tint(secondaryColor, 1.18),
        });

        const axis = normalizeVector([Math.cos(ang) * 0.32, 0.95, Math.sin(ang) * 0.32]);
        if (variant === 'anthurium') {
          // Heart-shaped waxy spathe petal + textured spadix cone
          appendSculptedStarFlower(petalsMesh, foliageMesh, {
            center: p3,
            normal: axis,
            radius: 0.15,
            petalCount: 3,
            petalColorBase: tint(primaryColor, 0.86),
            petalColorTip: primaryColor,
            centerColor: accentColor,
            cup: 0.18,
            rows: lod === 0 ? 6 : lod === 1 ? 3 : 2,
            cols: lod === 0 ? 4 : lod === 1 ? 3 : 2,
          });
          appendSeamlessLatheSolid(surfaceMesh, {
            center: addVectors(p3, scaleVector(axis, 0.05)),
            axis,
            height: 0.10,
            rings: lod === 0 ? 6 : lod === 1 ? 4 : 3,
            sides: lod === 0 ? 8 : lod === 1 ? 5 : 4,
            radiusFn: u => 0.014 * Math.sin(u * Math.PI * 0.94),
            colorFn: () => accentColor,
          });
        } else if (variant === 'passionflower') {
          // White outer petals + elevated blue/purple radial corona filament ring (clear vertical offset prevents z-fighting)
          appendSculptedStarFlower(petalsMesh, foliageMesh, {
            center: p3,
            normal: axis,
            radius: 0.092,
            petalCount: lod === 2 ? 7 : 10,
            petalColorBase: primaryColor,
            petalColorTip: primaryColor,
            centerColor: accentColor,
            cup: 0.06,
            rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
            cols: 2,
          });
          appendSculptedStarFlower(petalsMesh, foliageMesh, {
            center: addVectors(p3, scaleVector(axis, 0.026)),
            normal: axis,
            radius: 0.056,
            petalCount: lod === 0 ? 18 : lod === 1 ? 10 : 7,
            petalColorBase: accentColor,
            petalColorTip: primaryColor,
            centerColor: LIN_GOLD,
            cup: 0.24,
            rows: lod === 2 ? 2 : 3,
            cols: 2,
          });
        } else {
          // Flame lily: dramatic reflexed petals arching backward like flames
          appendSculptedStarFlower(petalsMesh, foliageMesh, {
            center: p3,
            normal: [Math.cos(ang) * 0.3, -1, Math.sin(ang) * 0.3],
            radius: 0.115,
            petalCount: 6,
            petalColorBase: accentColor,
            petalColorTip: primaryColor,
            centerColor: accentColor,
            reflex: 0.35,
            cup: 0.38,
            rows: lod === 0 ? 6 : lod === 1 ? 3 : 2,
            cols: lod === 2 ? 2 : 3,
          });
        }
      }
      return true;
    }

    case 'golden-wattle':
    case 'oleander':
    case 'sturt-desert-pea': {
      // Woody shrub or prostrate desert mat
      const isProstrate = variant === 'sturt-desert-pea';
      appendBasalCrownCollar(surfaceMesh, 0.075, 0.05, lod, secondaryColor);
      const branches = clamp(Math.round((isProstrate ? 6 : 6) * factor) + subBias, lod === 2 ? 2 : 3, 9);

      for (let b = 0; b < branches; b++) {
        const ang = b * GOLDEN_ANGLE;
        const r = w * lerp(0.22, 0.44, b / Math.max(1, branches));
        const bh = isProstrate ? h * lerp(0.35, 0.72, rng()) : h * lerp(0.68, 0.98, rng());
        const p3: Vector3Tuple = [Math.cos(ang) * r, bh, Math.sin(ang) * r];
        const curve: BezierPoints = {
          p0: [0, 0.03, 0],
          p1: [p3[0] * 0.35, bh * 0.45, p3[2] * 0.35],
          p2: [p3[0] * 0.78, bh * 0.85, p3[2] * 0.78],
          p3,
        };
        appendCappedBezierTube(stemMesh, {
          curve,
          segments: lod === 0 ? 7 : lod === 1 ? 4 : 3,
          sides: lod === 2 ? 4 : 6,
          radiusStart: 0.015,
          radiusEnd: 0.005,
          colorStart: secondaryColor,
          colorEnd: secondaryColor,
        });

        const leaves = lod === 0 ? 5 : lod === 1 ? 3 : 2;
        for (let l = 0; l < leaves; l++) {
          const pt = sampleBezierPoint(curve, lerp(0.24, 0.9, l / Math.max(1, leaves - 1))).position;
          const la = ang + l * 1.4;
          if (isProstrate) {
            appendCompoundPinnateLeaf(foliageMesh, stemMesh, {
              origin: pt,
              direction: normalizeVector([Math.cos(la) * 0.9, 0.35, Math.sin(la) * 0.9]),
              length: 0.14,
              leafletPairs: lod === 2 ? 2 : 4,
              leafletLength: 0.032,
              leafletWidth: 0.018,
              rachisColor: secondaryColor,
              colorBase: secondaryColor,
              colorTip: tint(secondaryColor, 1.15),
            });
          } else {
            appendHighResBotanicalLeaf(foliageMesh, {
              origin: pt,
              direction: normalizeVector([Math.cos(la) * 0.88, 0.36, Math.sin(la) * 0.88]),
              length: 0.16,
              width: 0.028,
              shape: 'lanceolate',
              rows: lod === 2 ? 2 : 4,
              cols: 2,
              colorBase: secondaryColor,
              colorTip: tint(secondaryColor, 1.2),
            });
          }
        }

        // Blooms at tips and upper nodes
        const blooms = lod === 0 ? 5 : lod === 1 ? 3 : 2;
        for (let bl = 0; bl < blooms; bl++) {
          const bPos = sampleBezierPoint(curve, lerp(0.62, 1.0, bl / Math.max(1, blooms - 1))).position;
          const ba = ang + bl * GOLDEN_ANGLE;
          if (variant === 'golden-wattle') {
            // Fluffy golden spherical pompom clusters
            appendSeamlessLatheSolid(petalsMesh, {
              center: [bPos[0] + Math.cos(ba) * 0.035, bPos[1] + 0.02, bPos[2] + Math.sin(ba) * 0.035],
              axis: [0, 1, 0],
              height: 0.044,
              rings: lod === 0 ? 5 : lod === 1 ? 3 : 2,
              sides: lod === 0 ? 9 : lod === 1 ? 6 : 5,
              radiusFn: u => 0.024 * Math.sin(u * Math.PI),
              colorFn: u => mixVectors(primaryColor, accentColor, u),
            });
          } else if (isProstrate) {
            appendSculptedStarFlower(petalsMesh, foliageMesh, {
              center: [bPos[0] + Math.cos(ba) * 0.03, bPos[1] + 0.03, bPos[2] + Math.sin(ba) * 0.03],
              normal: [Math.cos(ba) * 0.4, 0.9, Math.sin(ba) * 0.4],
              radius: 0.068,
              petalCount: 5,
              petalColorBase: accentColor,
              petalColorTip: primaryColor,
              centerColor: accentColor,
              cup: 0.28,
              rows: lod === 0 ? 4 : 2,
              cols: 2,
            });
          } else {
            appendSculptedStarFlower(petalsMesh, foliageMesh, {
              center: [bPos[0] + Math.cos(ba) * 0.03, bPos[1] + 0.02, bPos[2] + Math.sin(ba) * 0.03],
              normal: [Math.cos(ba) * 0.3, 1, Math.sin(ba) * 0.3],
              radius: 0.056,
              petalCount: 5,
              petalColorBase: accentColor,
              petalColorTip: primaryColor,
              centerColor: accentColor,
              cup: 0.20,
              rows: lod === 0 ? 4 : 2,
              cols: 2,
            });
          }
        }
      }
      return true;
    }

    case 'mandacaru-bloom': {
      // Ribbed cactus columns crowned with monumental nocturnal white/gold blossoms
      const columns = lod === 0 ? 3 : lod === 1 ? 2 : 1;
      for (let c = 0; c < columns; c++) {
        const ang = c * GOLDEN_ANGLE;
        const ch = c === 0 ? h * 0.84 : h * lerp(0.55, 0.72, rng());
        const cx = c === 0 ? 0 : Math.cos(ang) * 0.14;
        const cz = c === 0 ? 0 : Math.sin(ang) * 0.14;

        appendSeamlessLatheSolid(stemMesh, {
          center: [cx, ch * 0.5, cz],
          axis: [cx * 0.25, 1, cz * 0.25],
          height: ch,
          rings: lod === 0 ? 10 : lod === 1 ? 6 : 4,
          sides: lod === 0 ? 14 : lod === 1 ? 9 : 7,
          radiusFn: (u, a) => 0.072 * (0.72 + 0.28 * Math.sin(u * Math.PI * 0.92)) * (0.86 + 0.16 * Math.cos(a * 7)),
          colorFn: (u, a) => mixVectors(tint(secondaryColor, 0.75), secondaryColor, 0.4 + 0.6 * Math.cos(a * 7) * 0.5 + u * 0.2),
        });

        // Spines along ribs
        const spineCount = lod === 0 ? 10 : lod === 1 ? 5 : 3;
        for (let sp = 0; sp < spineCount; sp++) {
          const sa = sp * GOLDEN_ANGLE;
          const sy = lerp(0.14, ch * 0.86, sp / Math.max(1, spineCount - 1));
          const origin: Vector3Tuple = [cx + Math.cos(sa) * 0.068, sy, cz + Math.sin(sa) * 0.068];
          appendClosedPole(surfaceMesh, {
            start: origin,
            end: [origin[0] + Math.cos(sa) * 0.028, sy + 0.01, origin[2] + Math.sin(sa) * 0.028],
            radiusStart: 0.0025,
            radiusEnd: 0.0005,
            sides: lod === 2 ? 3 : 4,
            segments: lod === 2 ? 1 : 2,
            colorStart: LIN_SPINE,
            colorEnd: LIN_SPINE,
          });
        }

        // Giant nocturnal Mandacaru bloom
        const bloomPos: Vector3Tuple = [cx + Math.cos(ang) * 0.05, ch * 0.94, cz + Math.sin(ang) * 0.05];
        const bloomAxis = normalizeVector([Math.cos(ang) * 0.5, 0.85, Math.sin(ang) * 0.5]);
        appendHighResBotanicalLeaf(foliageMesh, {
          origin: bloomPos,
          direction: bloomAxis,
          length: 0.08,
          width: 0.04,
          shape: 'lanceolate',
          rows: lod === 2 ? 2 : 3,
          cols: 2,
          colorBase: secondaryColor,
          colorTip: secondaryColor,
        });
        appendSculptedStarFlower(petalsMesh, foliageMesh, {
          center: addVectors(bloomPos, scaleVector(bloomAxis, 0.04)),
          normal: bloomAxis,
          radius: 0.125,
          petalCount: lod === 2 ? 9 : 14,
          petalColorBase: accentColor,
          petalColorTip: primaryColor,
          centerColor: accentColor,
          cup: 0.28,
          rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
          cols: 2,
        });
        appendSculptedStarFlower(petalsMesh, foliageMesh, {
          center: addVectors(bloomPos, scaleVector(bloomAxis, 0.052)),
          normal: bloomAxis,
          radius: 0.092,
          petalCount: lod === 2 ? 7 : 10,
          petalColorBase: accentColor,
          petalColorTip: primaryColor,
          centerColor: LIN_GOLD,
          cup: 0.38,
          rows: lod === 0 ? 4 : 2,
          cols: 2,
        });
      }
      return true;
    }

    default:
      return false;
  }
}

void LIN_CRIMSON;
void createOrthonormalBasis;
