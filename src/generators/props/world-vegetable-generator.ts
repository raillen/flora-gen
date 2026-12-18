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
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { PropMeshSlot } from '../../model/assets/nature-prop';
import type { VegBuildContext } from './vegetable-generator';

const LINEAR_LEAF_FRESH = srgbHexToLinear('#5aa234');
const LINEAR_SOIL_RICH = srgbHexToLinear('#3d2b1c');
const LINEAR_SPINE_TAN = srgbHexToLinear('#bfa674');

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

function appendSoilBed(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  radius: number,
  height: number,
  lod: 0 | 1 | 2,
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
    colorFn: u => mixVectors(tint(LINEAR_SOIL_RICH, 0.7), LINEAR_SOIL_RICH, u),
  });
}

function buildCucurbitVine(variant: 'pumpkin-vine' | 'winter-squash' | 'chayote' | 'maxixe', ctx: VegBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;
  const subBias = subHash(subType);

  appendSoilBed(soil, 0.18, 0.06, lod);

  if (variant === 'chayote') {
    // Arched pergola/stake climber
    const postH = h * 0.92;
    const armHalf = w * 0.36;
    appendClosedPole(soil, {
      start: [-armHalf, 0, 0],
      end: [-armHalf, postH, 0],
      radiusStart: 0.028,
      radiusEnd: 0.024,
      sides: 7,
      segments: 3,
      colorStart: tint(LINEAR_SOIL_RICH, 1.3),
      colorEnd: tint(LINEAR_SOIL_RICH, 1.45),
    });
    appendClosedPole(soil, {
      start: [armHalf, 0, 0],
      end: [armHalf, postH, 0],
      radiusStart: 0.028,
      radiusEnd: 0.024,
      sides: 7,
      segments: 3,
      colorStart: tint(LINEAR_SOIL_RICH, 1.3),
      colorEnd: tint(LINEAR_SOIL_RICH, 1.45),
    });
    appendClosedPole(soil, {
      start: [-armHalf - 0.06, postH, 0],
      end: [armHalf + 0.06, postH, 0],
      radiusStart: 0.022,
      radiusEnd: 0.022,
      sides: 6,
      segments: 3,
      colorStart: tint(LINEAR_SOIL_RICH, 1.4),
      colorEnd: tint(LINEAR_SOIL_RICH, 1.4),
    });

    const runners = (lod === 0 ? 4 : 2) + subBias;
    for (let r = 0; r < runners; r++) {
      const rx = lerp(-armHalf * 0.72, armHalf * 0.72, r / Math.max(1, runners - 1));
      const curve: BezierPoints = {
        p0: [rx * 0.25, 0.04, (r % 2 === 0 ? 1 : -1) * 0.05],
        p1: [rx * 0.6, postH * 0.45, 0.06],
        p2: [rx * 0.9, postH * 0.92, -0.05],
        p3: [rx, postH + 0.04, 0.04],
      };
      appendCappedBezierTube(soil, {
        curve,
        segments: lod === 0 ? 9 : 5,
        sides: 6,
        radiusStart: 0.011,
        radiusEnd: 0.005,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });

      const leafNodes = lod === 0 ? 5 : 3;
      for (let ln = 0; ln < leafNodes; ln++) {
        const pt = sampleBezierPoint(curve, lerp(0.32, 0.98, ln / Math.max(1, leafNodes - 1))).position;
        const la = r * 1.4 + ln * GOLDEN_ANGLE;
        appendPalmateBotanicalLeaf(foliage, {
          origin: pt,
          direction: normalizeVector([Math.cos(la) * 0.88, 0.24, Math.sin(la) * 0.88]),
          radius: 0.13,
          lobes: 5,
          rings: lod === 0 ? 5 : 3,
          angularSteps: lod === 0 ? 28 : 18,
          colorCenter: secondaryColor,
          colorMargin: LINEAR_LEAF_FRESH,
          droop: 0.28,
        });
        if (ln >= 2) {
          // Ribbed pear-shaped hanging chayote
          const fCenter: Vector3Tuple = [pt[0] + Math.cos(la) * 0.04, pt[1] - 0.11, pt[2] + Math.sin(la) * 0.04];
          appendClosedPole(soil, {
            start: pt,
            end: [fCenter[0], fCenter[1] + 0.055, fCenter[2]],
            radiusStart: 0.003,
            radiusEnd: 0.0025,
            sides: 4,
            segments: 2,
            colorStart: secondaryColor,
            colorEnd: primaryColor,
          });
          appendSeamlessLatheSolid(surface, {
            center: fCenter,
            axis: [0, 1, 0],
            height: 0.125,
            rings: lod === 0 ? 7 : 4,
            sides: lod === 0 ? 10 : 7,
            radiusFn: (u, a) => {
              const pear = Math.sin(Math.pow(clamp(u, 0.03, 0.97), 0.72) * Math.PI) * lerp(1.18, 0.62, u);
              const rib = 0.92 + 0.10 * Math.cos(a * 5);
              return 0.044 * pear * rib;
            },
            colorFn: u => mixVectors(tint(primaryColor, 0.88), accentColor, u * 0.25),
          });
        }
      }
    }
    return;
  }

  // Ground runners (pumpkin, winter squash, maxixe)
  const vineCount = clamp(Math.round((variant === 'maxixe' ? 5 : 4) * factor) + subBias, 2, 8);
  for (let v = 0; v < vineCount; v++) {
    const ang = (v / vineCount) * TAU + rand() * 0.35;
    const len = w * lerp(0.32, 0.46, rand());
    const p0: Vector3Tuple = [0, 0.04, 0];
    const p3: Vector3Tuple = [Math.cos(ang) * len, 0.038, Math.sin(ang) * len];
    const curve: BezierPoints = {
      p0,
      p1: [Math.cos(ang + 0.18) * len * 0.34, 0.07, Math.sin(ang + 0.18) * len * 0.34],
      p2: [Math.cos(ang - 0.14) * len * 0.72, 0.055, Math.sin(ang - 0.14) * len * 0.72],
      p3,
    };
    appendCappedBezierTube(soil, {
      curve,
      segments: lod === 0 ? 10 : 6,
      sides: 6,
      radiusStart: 0.014,
      radiusEnd: 0.006,
      colorStart: secondaryColor,
      colorEnd: secondaryColor,
    });

    const nodes = lod === 0 ? 4 : 3;
    for (let n = 0; n < nodes; n++) {
      const nt = lerp(0.22, 0.94, n / Math.max(1, nodes - 1));
      const pos = sampleBezierPoint(curve, nt).position;
      const la = ang + (n % 2 === 0 ? 1 : -1) * 0.85;
      appendPalmateBotanicalLeaf(foliage, {
        origin: [pos[0], pos[1] + (variant === 'maxixe' ? 0.055 : 0.03), pos[2]],
        direction: normalizeVector([Math.cos(la) * 0.78, variant === 'maxixe' ? 0.68 : 0.56, Math.sin(la) * 0.78]),
        radius: variant === 'maxixe' ? 0.105 : 0.145,
        lobes: 5,
        rings: lod === 0 ? 5 : 3,
        angularSteps: lod === 0 ? 28 : 18,
        colorCenter: secondaryColor,
        colorMargin: LINEAR_LEAF_FRESH,
        droop: variant === 'maxixe' ? 0.16 : 0.22,
      });

      if (n === 1 || (n === 2 && v % 2 === 0)) {
        const fruitPos: Vector3Tuple = [
          pos[0] + Math.cos(la) * 0.09,
          variant === 'maxixe' ? 0.048 : 0.13,
          pos[2] + Math.sin(la) * 0.09,
        ];
        if (variant === 'pumpkin-vine') {
          const lobeFreq = 10;
          const rMax = subType.includes('branca') ? 0.15 : 0.165;
          appendSeamlessLatheSolid(surface, {
            center: fruitPos,
            axis: [0, 1, 0],
            height: 0.22,
            rings: lod === 0 ? 10 : 6,
            sides: lod === 0 ? 16 : 10,
            radiusFn: (u, a) => rMax * Math.sin(Math.pow(clamp(u, 0.02, 0.98), 0.82) * Math.PI) * (0.91 + 0.09 * Math.cos(a * lobeFreq)),
            colorFn: (u, a) => {
              const ribShade = 0.88 + 0.12 * Math.cos(a * lobeFreq);
              return tint(mixVectors(tint(primaryColor, 0.88), primaryColor, u), ribShade);
            },
          });
          appendClosedPole(soil, {
            start: [fruitPos[0], fruitPos[1] + 0.095, fruitPos[2]],
            end: [fruitPos[0] + 0.02, fruitPos[1] + 0.15, fruitPos[2]],
            radiusStart: 0.015,
            radiusEnd: 0.009,
            sides: 6,
            segments: 2,
            colorStart: secondaryColor,
            colorEnd: secondaryColor,
          });
        } else if (variant === 'winter-squash') {
          const isButternut = subType.includes('butternut');
          appendSeamlessLatheSolid(surface, {
            center: [fruitPos[0], 0.09, fruitPos[2]],
            axis: isButternut ? [Math.cos(la) * 0.85, 0.45, Math.sin(la) * 0.85] : [0, 1, 0],
            height: isButternut ? 0.24 : 0.17,
            rings: lod === 0 ? 9 : 5,
            sides: lod === 0 ? 14 : 9,
            radiusFn: (u, a) => {
              const env = isButternut
                ? Math.sin(u * Math.PI) * (u < 0.45 ? 1.25 : 0.72)
                : Math.sin(u * Math.PI) * (0.85 + 0.15 * Math.cos(a * 10));
              return 0.085 * env;
            },
            colorFn: u => mixVectors(tint(primaryColor, 0.85), primaryColor, u),
          });
        } else {
          // Maxixe: spiky/bristled oval fruit
          appendSeamlessLatheSolid(surface, {
            center: fruitPos,
            axis: [Math.cos(la) * 0.8, 0.45, Math.sin(la) * 0.8],
            height: 0.078,
            rings: lod === 0 ? 6 : 4,
            sides: lod === 0 ? 9 : 6,
            radiusFn: (u, a) => 0.028 * Math.sin(u * Math.PI) * (0.86 + 0.16 * Math.sin(a * 7 + u * 18)),
            colorFn: u => mixVectors(tint(primaryColor, 0.85), accentColor, u * 0.28),
          });
        }
      }

      if (n === nodes - 1) {
        appendSculptedStarFlower(petals, foliage, {
          center: [pos[0], pos[1] + 0.055, pos[2]],
          normal: [Math.cos(la) * 0.2, 1, Math.sin(la) * 0.2],
          radius: 0.055,
          petalCount: 5,
          petalColorBase: tint(accentColor, 0.82),
          petalColorTip: accentColor,
          centerColor: tint(accentColor, 1.15),
          cup: 0.24,
          rows: 4,
          cols: 2,
        });
      }
    }
  }
}

function buildRootOrBulbVegetable(
  variant: 'turnip' | 'parsnip' | 'daikon' | 'taro-yam' | 'fennel',
  ctx: VegBuildContext,
): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;

  appendSoilBed(soil, w * 0.28, 0.07, lod);

  const rootCount = variant === 'fennel' || variant === 'taro-yam' ? 2 : (lod === 0 ? 3 : 2);
  for (let r = 0; r < rootCount; r++) {
    const ang = r * GOLDEN_ANGLE;
    const off = r === 0 ? 0.04 : w * 0.14;
    const cx = Math.cos(ang) * off;
    const cz = Math.sin(ang) * off;

    const bulbR = variant === 'turnip' ? 0.068 : variant === 'fennel' ? 0.058 : variant === 'taro-yam' ? 0.062 : 0.044;
    const bulbH = variant === 'daikon' ? 0.22 : variant === 'parsnip' ? 0.16 : 0.125;

    appendSeamlessLatheSolid(surface, {
      center: [cx, bulbH * 0.42, cz],
      axis: [0, 1, 0],
      height: bulbH,
      rings: lod === 0 ? 8 : 5,
      sides: lod === 0 ? 12 : 8,
      radiusFn: (u, a) => {
        if (variant === 'turnip') return bulbR * Math.sin(Math.pow(clamp(u, 0.04, 0.96), 0.78) * Math.PI);
        if (variant === 'fennel') return bulbR * Math.sin(u * Math.PI) * (0.9 + 0.1 * Math.cos(a * 4));
        if (variant === 'taro-yam') return bulbR * Math.sin(u * Math.PI) * (0.88 + 0.12 * Math.sin(u * 20));
        return bulbR * lerp(0.45, 1.0, Math.pow(u, 0.55)) * Math.sin(u * Math.PI);
      },
      colorFn: u => mixVectors(tint(primaryColor, 0.78), u > 0.58 && variant === 'turnip' ? primaryColor : accentColor, clamp(u * 1.15, 0, 1)),
    });

    // Leaves / fronds rising from crown
    const crownY = bulbH * 0.85;
    const fronds = clamp(Math.round((detail * 0.45 + subHash(subType) * 1.4) * factor), 3, 9);
    for (let f = 0; f < fronds; f++) {
      const fa = ang + f * GOLDEN_ANGLE;
      const stemTip: Vector3Tuple = [
        cx + Math.cos(fa) * w * 0.24,
        crownY + h * lerp(0.42, 0.72, rand()),
        cz + Math.sin(fa) * w * 0.24,
      ];
      if (variant === 'taro-yam') {
        appendCappedBezierTube(soil, {
          curve: {
            p0: [cx, crownY, cz],
            p1: [cx + Math.cos(fa) * 0.08, crownY + h * 0.32, cz + Math.sin(fa) * 0.08],
            p2: [stemTip[0] * 0.75, stemTip[1] * 0.82, stemTip[2] * 0.75],
            p3: stemTip,
          },
          segments: lod === 0 ? 7 : 4,
          sides: 6,
          radiusStart: 0.015,
          radiusEnd: 0.007,
          colorStart: secondaryColor,
          colorEnd: secondaryColor,
        });
        appendHighResBotanicalLeaf(foliage, {
          origin: stemTip,
          direction: normalizeVector([Math.cos(fa) * 0.78, -0.35, Math.sin(fa) * 0.78]),
          length: 0.30,
          width: 0.22,
          shape: 'cordate',
          rows: lod === 0 ? 6 : 4,
          cols: lod === 0 ? 4 : 3,
          cup: 0.14,
          arch: 0.12,
          droop: 0.26,
          colorBase: secondaryColor,
          colorTip: LINEAR_LEAF_FRESH,
        });
      } else if (variant === 'fennel') {
        appendCompoundPinnateLeaf(foliage, soil, {
          origin: [cx, crownY, cz],
          direction: normalizeVector([Math.cos(fa) * 0.65, 0.8, Math.sin(fa) * 0.65]),
          length: h * 0.56,
          leafletPairs: lod === 0 ? 7 : 4,
          leafletLength: 0.065,
          leafletWidth: 0.009,
          rachisColor: secondaryColor,
          colorBase: secondaryColor,
          colorTip: mixVectors(secondaryColor, accentColor, 0.25),
          rachisDroop: 0.28,
        });
      } else {
        appendHighResBotanicalLeaf(foliage, {
          origin: [cx, crownY, cz],
          direction: normalizeVector([Math.cos(fa) * 0.72, 0.72, Math.sin(fa) * 0.72]),
          length: h * lerp(0.55, 0.78, rand()),
          width: 0.095,
          shape: 'serrated',
          rows: lod === 0 ? 6 : 4,
          cols: 3,
          arch: 0.18,
          droop: 0.30,
          colorBase: secondaryColor,
          colorTip: LINEAR_LEAF_FRESH,
        });
      }
    }
  }

  if (variant === 'fennel' || subType.includes('flor')) {
    const umbels = lod === 0 ? 3 : 2;
    for (let u = 0; u < umbels; u++) {
      const ua = u * GOLDEN_ANGLE;
      const topPos: Vector3Tuple = [Math.cos(ua) * 0.12, h * lerp(0.84, 0.98, u / Math.max(1, umbels)), Math.sin(ua) * 0.12];
      appendClosedPole(soil, {
        start: [0, 0.1, 0],
        end: topPos,
        radiusStart: 0.009,
        radiusEnd: 0.004,
        sides: 5,
        segments: 3,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendSculptedStarFlower(petals, foliage, {
        center: topPos,
        normal: [0, 1, 0],
        radius: 0.055,
        petalCount: 7,
        petalColorBase: accentColor,
        petalColorTip: accentColor,
        centerColor: accentColor,
        cup: 0.10,
        rows: 3,
        cols: 2,
      });
    }
  }
}

function buildLeafyStalkOrPANC(
  variant: 'bok-choy' | 'rhubarb' | 'celery' | 'brussels-sprouts' | 'taioba' | 'ora-pro-nobis' | 'warrigal-greens' | 'chili-pepper',
  ctx: VegBuildContext,
): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const w = recipe.parameters.width;
  const h = recipe.parameters.height;
  const detail = recipe.parameters.detailCount;
  const factor = lod === 0 ? 1 : lod === 1 ? 0.66 : 0.42;

  appendSoilBed(soil, w * 0.26, 0.055, lod);

  if (variant === 'brussels-sprouts') {
    const stalkH = h * 0.88;
    appendCappedBezierTube(soil, {
      curve: { p0: [0, 0.02, 0], p1: [0.01, stalkH * 0.35, 0], p2: [-0.01, stalkH * 0.7, 0], p3: [0, stalkH, 0] },
      segments: lod === 0 ? 9 : 5,
      sides: 8,
      radiusStart: 0.036,
      radiusEnd: 0.024,
      colorStart: secondaryColor,
      colorEnd: secondaryColor,
    });
    const sproutCount = clamp(Math.round((detail + subHash(subType) * 2) * factor), 8, 25);
    for (let s = 0; s < sproutCount; s++) {
      const ang = s * GOLDEN_ANGLE;
      const sy = lerp(0.14, stalkH * 0.84, s / Math.max(1, sproutCount - 1));
      appendSeamlessLatheSolid(surface, {
        center: [Math.cos(ang) * 0.044, sy, Math.sin(ang) * 0.044],
        axis: [Math.cos(ang), 0.25, Math.sin(ang)],
        height: 0.048,
        rings: lod === 0 ? 5 : 3,
        sides: lod === 0 ? 8 : 5,
        radiusFn: u => 0.024 * Math.sin(u * Math.PI),
        colorFn: u => mixVectors(tint(primaryColor, 0.84), accentColor, u * 0.35),
      });
    }
    const crownLeaves = lod === 0 ? 7 : 4;
    for (let l = 0; l < crownLeaves; l++) {
      const la = l * GOLDEN_ANGLE;
      appendHighResBotanicalLeaf(foliage, {
        origin: [0, stalkH * 0.94, 0],
        direction: normalizeVector([Math.cos(la) * 0.85, 0.45, Math.sin(la) * 0.85]),
        length: 0.28,
        width: 0.18,
        shape: 'ruffled',
        rows: lod === 0 ? 5 : 3,
        cols: 3,
        cup: 0.22,
        arch: 0.14,
        droop: 0.28,
        colorBase: secondaryColor,
        colorTip: primaryColor,
      });
    }
    return;
  }

  if (variant === 'bok-choy' || variant === 'celery' || variant === 'rhubarb') {
    const stalks = clamp(Math.round((detail + subHash(subType) * 1.5) * factor), 5, 16);
    for (let s = 0; s < stalks; s++) {
      const ang = s * GOLDEN_ANGLE + rand() * 0.18;
      const radial = lerp(0.02, variant === 'celery' ? 0.065 : 0.11, s / Math.max(1, stalks));
      const p0: Vector3Tuple = [Math.cos(ang) * radial * 0.6, 0.04, Math.sin(ang) * radial * 0.6];
      const sh = h * lerp(0.68, 0.94, s / Math.max(1, stalks));
      const p3: Vector3Tuple = [Math.cos(ang) * (radial + w * 0.22), sh * 0.68, Math.sin(ang) * (radial + w * 0.22)];
      const stalkColor = variant === 'rhubarb' ? primaryColor : variant === 'bok-choy' ? secondaryColor : primaryColor;
      const leafColor = variant === 'rhubarb' ? secondaryColor : variant === 'bok-choy' ? primaryColor : secondaryColor;

      appendCappedBezierTube(surface, {
        curve: {
          p0,
          p1: [p0[0] + Math.cos(ang) * 0.03, sh * 0.24, p0[2] + Math.sin(ang) * 0.03],
          p2: [p3[0] * 0.72, sh * 0.56, p3[2] * 0.72],
          p3,
        },
        segments: lod === 0 ? 7 : 4,
        sides: lod === 0 ? 7 : 5,
        radiusStart: variant === 'bok-choy' ? 0.024 : 0.017,
        radiusEnd: 0.008,
        colorStart: tint(stalkColor, 0.92),
        colorEnd: stalkColor,
      });

      appendHighResBotanicalLeaf(foliage, {
        origin: p3,
        direction: normalizeVector([Math.cos(ang) * 0.8, variant === 'bok-choy' ? 0.55 : 0.12, Math.sin(ang) * 0.8]),
        length: variant === 'rhubarb' ? 0.34 : 0.22,
        width: variant === 'rhubarb' ? 0.28 : 0.16,
        shape: variant === 'rhubarb' ? 'cordate' : 'ovate',
        rows: lod === 0 ? 6 : 4,
        cols: 3,
        cup: 0.18,
        arch: 0.14,
        droop: 0.24,
        colorBase: leafColor,
        colorTip: LINEAR_LEAF_FRESH,
      });
    }
    return;
  }

  if (variant === 'taioba') {
    const stems = clamp(Math.round((detail + subHash(subType) * 1.5) * factor), 4, 12);
    for (let s = 0; s < stems; s++) {
      const ang = s * GOLDEN_ANGLE;
      const sh = h * lerp(0.58, 0.95, s / Math.max(1, stems));
      const tip: Vector3Tuple = [Math.cos(ang) * w * 0.32, sh * 0.78, Math.sin(ang) * w * 0.32];
      appendCappedBezierTube(surface, {
        curve: { p0: [0, 0.03, 0], p1: [tip[0] * 0.25, sh * 0.34, tip[2] * 0.25], p2: [tip[0] * 0.72, sh * 0.68, tip[2] * 0.72], p3: tip },
        segments: lod === 0 ? 8 : 4,
        sides: 7,
        radiusStart: 0.022,
        radiusEnd: 0.011,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendHighResBotanicalLeaf(foliage, {
        origin: tip,
        direction: normalizeVector([Math.cos(ang) * 0.82, -0.24, Math.sin(ang) * 0.82]),
        length: 0.42,
        width: 0.32,
        shape: 'cordate',
        rows: lod === 0 ? 7 : 4,
        cols: 4,
        cup: 0.16,
        arch: 0.16,
        droop: 0.32,
        colorBase: primaryColor,
        colorTip: mixVectors(primaryColor, accentColor, 0.28),
      });
    }
    if (subType.includes('espata')) {
      appendSeamlessLatheSolid(petals, {
        center: [0, h * 0.56, 0],
        axis: [0.08, 1, 0.05],
        height: 0.22,
        rings: 6,
        sides: 8,
        radiusFn: u => 0.045 * Math.sin(u * Math.PI),
        colorFn: () => accentColor,
      });
    }
    return;
  }

  if (variant === 'warrigal-greens') {
    const runners = lod === 0 ? 6 : 3;
    for (let r = 0; r < runners; r++) {
      const ang = r * GOLDEN_ANGLE;
      const p3: Vector3Tuple = [Math.cos(ang) * w * 0.42, 0.095, Math.sin(ang) * w * 0.42];
      appendCappedBezierTube(surface, {
        curve: { p0: [0, 0.03, 0], p1: [p3[0] * 0.35, 0.15, p3[2] * 0.35], p2: [p3[0] * 0.72, 0.13, p3[2] * 0.72], p3 },
        segments: lod === 0 ? 7 : 4,
        sides: 5,
        radiusStart: 0.011,
        radiusEnd: 0.005,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      const leafCount = (lod === 0 ? 5 : 3) + (r === 0 ? subHash(subType) : 0);
      for (let l = 0; l < leafCount; l++) {
        const pt = mixVectors([0, 0.08, 0], p3, lerp(0.22, 0.96, l / Math.max(1, leafCount - 1)));
        const la = ang + (l % 2 === 0 ? 0.9 : -0.9);
        appendHighResBotanicalLeaf(foliage, {
          origin: pt,
          direction: normalizeVector([Math.cos(la) * 0.76, 0.68, Math.sin(la) * 0.76]),
          length: 0.135,
          width: 0.095,
          shape: 'ovate',
          rows: 4,
          cols: 3,
          cup: 0.18,
          colorBase: primaryColor,
          colorTip: LINEAR_LEAF_FRESH,
        });
      }
      appendSculptedStarFlower(petals, foliage, {
        center: [p3[0] * 0.7, p3[1] + 0.055, p3[2] * 0.7],
        normal: [0, 1, 0],
        radius: 0.024,
        petalCount: 4,
        petalColorBase: accentColor,
        petalColorTip: accentColor,
        centerColor: accentColor,
        cup: 0.16,
        rows: 3,
        cols: 2,
      });
    }
    return;
  }

  // chili-pepper & ora-pro-nobis: branching woody bush with fruits/flowers/spines
  const branches = clamp(Math.round((detail * 0.45 + subHash(subType) * 1.4) * factor), 3, 9);
  appendCappedBezierTube(soil, {
    curve: { p0: [0, 0.02, 0], p1: [0.02, h * 0.3, 0], p2: [-0.01, h * 0.6, 0.01], p3: [0, h * 0.72, 0] },
    segments: lod === 0 ? 8 : 5,
    sides: 7,
    radiusStart: 0.022,
    radiusEnd: 0.010,
    colorStart: tint(secondaryColor, 0.65),
    colorEnd: secondaryColor,
  });

  for (let b = 0; b < branches; b++) {
    const ang = b * GOLDEN_ANGLE;
    const by = lerp(h * 0.25, h * 0.74, b / Math.max(1, branches - 1));
    const tip: Vector3Tuple = [Math.cos(ang) * w * 0.38, by + h * 0.24, Math.sin(ang) * w * 0.38];
    const bCurve: BezierPoints = {
      p0: [0, by, 0],
      p1: [tip[0] * 0.4, by + 0.08, tip[2] * 0.4],
      p2: [tip[0] * 0.78, by + 0.18, tip[2] * 0.78],
      p3: tip,
    };
    appendCappedBezierTube(soil, {
      curve: bCurve,
      segments: lod === 0 ? 6 : 4,
      sides: 5,
      radiusStart: 0.011,
      radiusEnd: 0.0045,
      colorStart: secondaryColor,
      colorEnd: secondaryColor,
    });

    const nodes = lod === 0 ? 4 : 2;
    for (let n = 0; n < nodes; n++) {
      const pos = sampleBezierPoint(bCurve, lerp(0.28, 0.96, n / Math.max(1, nodes - 1))).position;
      const la = ang + n * 1.4;
      appendHighResBotanicalLeaf(foliage, {
        origin: pos,
        direction: normalizeVector([Math.cos(la) * 0.85, 0.35, Math.sin(la) * 0.85]),
        length: 0.12,
        width: 0.058,
        shape: 'ovate',
        rows: 4,
        cols: 3,
        cup: 0.14,
        colorBase: variant === 'ora-pro-nobis' ? primaryColor : secondaryColor,
        colorTip: LINEAR_LEAF_FRESH,
      });

      if (variant === 'ora-pro-nobis') {
        appendClosedPole(soil, {
          start: pos,
          end: [pos[0] + Math.cos(la + 1.5) * 0.025, pos[1] + 0.005, pos[2] + Math.sin(la + 1.5) * 0.025],
          radiusStart: 0.0028,
          radiusEnd: 0.0006,
          sides: 4,
          segments: 2,
          colorStart: LINEAR_SPINE_TAN,
          colorEnd: LINEAR_SPINE_TAN,
        });
        if (n >= nodes - 2) {
          appendSculptedStarFlower(petals, foliage, {
            center: [pos[0], pos[1] + 0.025, pos[2]],
            normal: [Math.cos(la) * 0.3, 1, Math.sin(la) * 0.3],
            radius: 0.042,
            petalCount: 6,
            petalColorBase: accentColor,
            petalColorTip: accentColor,
            centerColor: srgbHexToLinear('#eab824'),
            cup: 0.18,
            rows: 4,
            cols: 2,
          });
          appendSeamlessLatheSolid(surface, {
            center: [pos[0], pos[1] - 0.024, pos[2]],
            axis: [0, 1, 0],
            height: 0.032,
            rings: 4,
            sides: 6,
            radiusFn: u => 0.016 * Math.sin(u * Math.PI),
            colorFn: () => accentColor,
          });
        }
      } else {
        // Distinct cultivar pod geometry: malagueta (slender conical), habanero (ribbed lantern), biquinho (plump teardrop with beak)
        const isHabanero = subType.includes('habanero');
        const isBiquinho = subType.includes('biquinho');
        const podLen = isHabanero ? 0.056 : isBiquinho ? 0.036 : 0.092;
        const podRad = isHabanero ? 0.024 : isBiquinho ? 0.017 : 0.014;
        const podCount = isBiquinho && lod === 0 ? 2 : 1;
        for (let pc = 0; pc < podCount; pc++) {
          const pAng = la + pc * 0.62;
          const pOx = pc === 0 ? 0 : Math.cos(pAng) * 0.022;
          const pOz = pc === 0 ? 0 : Math.sin(pAng) * 0.022;
          appendCappedBezierTube(surface, {
            curve: {
              p0: [pos[0] + pOx, pos[1], pos[2] + pOz],
              p1: [pos[0] + pOx + Math.cos(pAng) * (isBiquinho ? 0.006 : 0.01), pos[1] - podLen * 0.35, pos[2] + pOz + Math.sin(pAng) * (isBiquinho ? 0.006 : 0.01)],
              p2: [pos[0] + pOx + Math.cos(pAng) * (isBiquinho ? 0.015 : 0.022), pos[1] - podLen * 0.72, pos[2] + pOz + Math.sin(pAng) * (isBiquinho ? 0.015 : 0.022)],
              p3: [pos[0] + pOx + Math.cos(pAng) * (isBiquinho ? 0.028 : 0.032), pos[1] - podLen, pos[2] + pOz + Math.sin(pAng) * (isBiquinho ? 0.028 : 0.032)],
            },
            segments: isBiquinho ? (lod === 0 ? 7 : 4) : (lod === 0 ? 6 : 4),
            sides: isHabanero ? (lod === 0 ? 8 : 5) : (lod === 0 ? 7 : 5),
            radiusStart: podRad * 0.9,
            radiusEnd: isBiquinho ? 0.0014 : 0.0025,
            colorStart: primaryColor,
            colorEnd: tint(primaryColor, isBiquinho ? 1.15 : 1.1),
            radiusProfile: (t, a) => {
              if (isHabanero) {
                return (1 + 0.16 * Math.cos(a * 4)) * Math.sin(clamp(t * 0.85 + 0.12, 0.05, 0.98) * Math.PI);
              }
              if (isBiquinho) {
                // Plump rounded shoulder tapering sharply into curved beak tip
                return (t < 0.62 ? Math.sin((t / 0.62) * Math.PI * 0.68) * 1.15 : lerp(0.95, 0.12, (t - 0.62) / 0.38));
              }
              return Math.sin(clamp(t * 0.85 + 0.12, 0.05, 0.98) * Math.PI);
            },
          });
        }
      }
    }
  }
}

export function buildWorldVegetableProp(variant: string, ctx: VegBuildContext): boolean {
  switch (variant) {
    case 'pumpkin-vine':
    case 'winter-squash':
    case 'chayote':
    case 'maxixe':
      buildCucurbitVine(variant, ctx);
      return true;
    case 'turnip':
    case 'parsnip':
    case 'daikon':
    case 'taro-yam':
    case 'fennel':
      buildRootOrBulbVegetable(variant, ctx);
      return true;
    case 'bok-choy':
    case 'rhubarb':
    case 'celery':
    case 'brussels-sprouts':
    case 'taioba':
    case 'ora-pro-nobis':
    case 'warrigal-greens':
    case 'chili-pepper':
      buildLeafyStalkOrPANC(variant, ctx);
      return true;
    default:
      return false;
  }
}
