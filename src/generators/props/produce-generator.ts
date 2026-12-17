/**
 * Pure procedural 3D generator for all 48 detached fruits, berries, vegetables,
 * nuts, grains, and harvested mushrooms (`category: 'produce'`).
 *
 * Every variant supports:
 * - presentation: 'whole' | 'halved' | 'cluster'
 * - ripeness: 'unripe' | 'ripe' | 'overripe' | 'rotten'
 * - subType cultivar variations
 * - LOD 0 / 1 / 2 and bottom-center pivot flush on y = 0
 *
 * Pure geometry module (zero DOM, zero Three.js dependencies).
 */

import { appendCappedBezierTube } from '../../core/geometry/botanical-primitives';
import { createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  clamp,
  lerp,
  mixVectors,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createDeterministicRandom } from '../../core/random';
import type {
  NaturePropRecipe,
  ProducePresentation,
  ProduceRipeness,
  ProduceVariant,
  PropMeshSlot,
} from '../../model/assets/nature-prop';
import { appendRoundedFruitLeaf } from './fruit-helpers';
import {
  appendHalvedCrossSection,
  appendProduceLatheShell,
  appendProduceStemAndCalyx,
  appendProduceSurfaceSpikes,
  appendSimpleEllipsoid,
  applyRipenessPalette,
  buildLocalFrame,
  groundProduceBuffersToZeroY,
  localDirToWorld,
  localToWorld,
} from './produce-primitives';
import type { HalvedInteriorKind, LocalFrame, RipenessPalette } from './produce-primitives';

interface ProduceShapeProfile {
  readonly radiusAt: (t: number, form: number) => number;
  readonly bendXAt?: (t: number, form: number, radius: number) => number;
  readonly interior: HalvedInteriorKind;
  readonly ribs?: number;
  readonly ribDepth?: number;
  readonly sharpRibs?: boolean;
  readonly grooveDepth?: number;
  readonly bumpFreq?: number;
  readonly bumpAmp?: number;
  readonly dimpleTop?: number;
  readonly dimpleBottom?: number;
  readonly addStem?: boolean;
  readonly addLeaf?: boolean;
  readonly calyxLobes?: number;
  readonly crownLeaves?: number;
  readonly spikes?: {
    readonly count: number;
    readonly lengthRatio: number;
    readonly radiusRatio: number;
    readonly upwardTilt?: number;
    readonly tipHex?: string;
  };
  readonly stripes?: number;
  readonly pitScaleRatio?: [number, number, number];
  readonly seedCount?: number;
  readonly seedHex?: string;
  readonly restingTiltX?: number;
  readonly clusterLayout?: 'trio' | 'pile' | 'bunch' | 'ring';
}

const DEFAULT_GLOBE = (t: number): number => Math.sin(t * Math.PI);

const PRODUCE_SHAPE_PROFILES: Partial<Record<ProduceVariant, ProduceShapeProfile>> = {
  'produce-apple': {
    radiusAt: (t, form) =>
      Math.pow(Math.sin(t * Math.PI), 0.72) *
      (0.86 + 0.16 * t + 0.12 * form * Math.exp(-Math.pow((t - 0.64) / 0.24, 2))),
    interior: 'pome',
    ribs: 5,
    ribDepth: 0.035,
    dimpleTop: 0.11,
    dimpleBottom: 0.07,
    addStem: true,
    addLeaf: true,
    clusterLayout: 'trio',
  },
  'produce-pear': {
    radiusAt: (t, form) => {
      const belly = Math.exp(-Math.pow((t - 0.30) / 0.28, 2)) * 1.05;
      const neck = Math.exp(-Math.pow((t - 0.74) / 0.24, 2)) * (0.52 + 0.16 * (1 - form));
      return Math.sin(t * Math.PI) * Math.max(0.28, belly + neck * 0.56);
    },
    interior: 'pome',
    dimpleTop: 0.04,
    dimpleBottom: 0.04,
    addStem: true,
    addLeaf: true,
    clusterLayout: 'trio',
  },
  'produce-peach': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.84) * (1.02 - 0.08 * t),
    interior: 'stone',
    grooveDepth: 0.14,
    dimpleTop: 0.08,
    addStem: true,
    addLeaf: true,
    pitScaleRatio: [0.34, 0.24, 0.26],
    clusterLayout: 'trio',
  },
  'produce-orange': {
    radiusAt: (t, form) => Math.pow(Math.sin(t * Math.PI), 0.88) * (1.04 - 0.06 * form),
    interior: 'citrus',
    bumpFreq: 14,
    bumpAmp: 0.018,
    dimpleTop: 0.03,
    addStem: true,
    addLeaf: true,
    calyxLobes: 5,
    clusterLayout: 'trio',
  },
  'produce-lemon': {
    radiusAt: t => {
      const body = Math.pow(Math.sin(t * Math.PI), 0.92);
      const umbo = (Math.exp(-Math.pow((t - 0.95) / 0.08, 2)) + Math.exp(-Math.pow((t - 0.05) / 0.08, 2))) * 0.22;
      return clamp(body + umbo, 0, 1.04);
    },
    interior: 'citrus',
    bumpFreq: 12,
    bumpAmp: 0.02,
    addStem: true,
    addLeaf: true,
    restingTiltX: 1.48,
    clusterLayout: 'trio',
  },
  'produce-pomegranate': {
    radiusAt: t => {
      const globe = Math.pow(Math.sin(Math.min(1, t / 0.86) * Math.PI), 0.84);
      const crown = t > 0.82 ? 0.28 + Math.sin(((t - 0.82) / 0.18) * Math.PI) * 0.12 : 0;
      return Math.max(globe, crown);
    },
    interior: 'seeded-ring',
    ribs: 6,
    ribDepth: 0.045,
    calyxLobes: 6,
    seedCount: 18,
    seedHex: '#a40e24',
    clusterLayout: 'trio',
  },
  'produce-fig': {
    radiusAt: t => Math.sin(t * Math.PI) * lerp(1.12, 0.34, Math.pow(t, 1.25)),
    interior: 'seeded-ring',
    ribs: 12,
    ribDepth: 0.025,
    addStem: true,
    seedCount: 16,
    seedHex: '#d8705c',
    clusterLayout: 'trio',
  },
  'produce-persimmon': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.74) * 1.12,
    interior: 'solid',
    ribs: 4,
    ribDepth: 0.04,
    dimpleTop: 0.08,
    addStem: true,
    calyxLobes: 4,
    clusterLayout: 'trio',
  },
  'produce-strawberry': {
    radiusAt: t => Math.sin(t * Math.PI) * lerp(0.28, 1.08, Math.pow(t, 0.62)),
    interior: 'seeded-ring',
    bumpFreq: 11,
    bumpAmp: 0.026,
    calyxLobes: 6,
    seedCount: 10,
    seedHex: '#f6d658',
    clusterLayout: 'pile',
  },
  'produce-plum': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.88),
    interior: 'stone',
    grooveDepth: 0.11,
    addStem: true,
    pitScaleRatio: [0.28, 0.24, 0.22],
    clusterLayout: 'trio',
  },
  'produce-mango': {
    radiusAt: t => Math.sin(t * Math.PI) * (0.94 + 0.14 * Math.sin(t * Math.PI * 1.3)),
    bendXAt: (t, form, r) => Math.sin(t * Math.PI) * r * (0.16 + form * 0.18),
    interior: 'stone',
    addStem: true,
    addLeaf: true,
    pitScaleRatio: [0.30, 0.36, 0.16],
    restingTiltX: 1.32,
    clusterLayout: 'trio',
  },
  'produce-cocoa': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.96) * (0.84 + 0.16 * Math.sin(t * Math.PI)),
    interior: 'cocoa-beans',
    ribs: 10,
    ribDepth: 0.12,
    bumpFreq: 10,
    bumpAmp: 0.024,
    addStem: true,
    restingTiltX: 1.44,
    clusterLayout: 'trio',
  },
  'produce-cupuacu': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.62) * 0.92,
    interior: 'cocoa-beans',
    ribs: 5,
    ribDepth: 0.03,
    bumpFreq: 8,
    bumpAmp: 0.02,
    addStem: true,
    restingTiltX: 1.46,
    clusterLayout: 'trio',
  },
  'produce-pequi': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.80) * 1.04,
    interior: 'stone',
    ribs: 3,
    ribDepth: 0.085,
    addStem: true,
    pitScaleRatio: [0.46, 0.34, 0.38],
    clusterLayout: 'trio',
  },
  'produce-jabuticaba': {
    radiusAt: DEFAULT_GLOBE,
    interior: 'stone',
    pitScaleRatio: [0.34, 0.34, 0.34],
    clusterLayout: 'pile',
  },
  'produce-pitanga': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.78) * 1.06,
    interior: 'stone',
    ribs: 8,
    ribDepth: 0.16,
    dimpleTop: 0.08,
    dimpleBottom: 0.06,
    addStem: true,
    pitScaleRatio: [0.34, 0.32, 0.32],
    clusterLayout: 'pile',
  },
  'produce-guava': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.86) * (0.96 + 0.08 * Math.sin(t * Math.PI)),
    interior: 'seeded-ring',
    bumpFreq: 9,
    bumpAmp: 0.022,
    calyxLobes: 4,
    seedCount: 16,
    seedHex: '#e6c864',
    clusterLayout: 'trio',
  },
  'produce-passionfruit': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.88),
    interior: 'seeded-ring',
    addStem: true,
    calyxLobes: 3,
    seedCount: 18,
    seedHex: '#181410',
    clusterLayout: 'trio',
  },
  'produce-starfruit': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.86) * 0.96,
    interior: 'star',
    ribs: 5,
    ribDepth: 0.38,
    sharpRibs: true,
    addStem: true,
    restingTiltX: 1.48,
    clusterLayout: 'trio',
  },
  'produce-dragonfruit': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.84) * 0.94,
    interior: 'seeded-ring',
    seedCount: 18,
    seedHex: '#161414',
    spikes: { count: 24, lengthRatio: 0.30, radiusRatio: 0.16, upwardTilt: 0.85, tipHex: '#6ea82a' },
    clusterLayout: 'trio',
  },
  'produce-avocado': {
    radiusAt: t => {
      const belly = Math.exp(-Math.pow((t - 0.34) / 0.28, 2));
      const neck = Math.exp(-Math.pow((t - 0.72) / 0.26, 2));
      return Math.pow(Math.sin(t * Math.PI), 0.70) * clamp(0.68 + 0.36 * belly + 0.12 * neck - 0.14 * t, 0.4, 1.08);
    },
    interior: 'stone',
    bumpFreq: 14,
    bumpAmp: 0.032,
    dimpleTop: 0.03,
    addStem: true,
    pitScaleRatio: [0.42, 0.30, 0.36],
    clusterLayout: 'trio',
  },
  'produce-pineapple': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.62) * 0.94,
    interior: 'solid',
    bumpFreq: 10,
    bumpAmp: 0.065,
    crownLeaves: 20,
    clusterLayout: 'trio',
  },
  'produce-coconut': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.82) * 0.98,
    interior: 'coconut-hollow',
    ribs: 3,
    ribDepth: 0.055,
    bumpFreq: 12,
    bumpAmp: 0.022,
    calyxLobes: 3,
    clusterLayout: 'trio',
  },
  'produce-papaya': {
    radiusAt: t => Math.sin(t * Math.PI) * (0.76 + 0.26 * Math.sin(t * Math.PI * 0.9)),
    interior: 'seeded-ring',
    ribs: 5,
    ribDepth: 0.045,
    addStem: true,
    seedCount: 18,
    seedHex: '#1a1816',
    restingTiltX: 1.46,
    clusterLayout: 'trio',
  },
  'produce-watermelon': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.84) * 1.02,
    interior: 'seeded-ring',
    stripes: 11,
    addStem: true,
    seedCount: 16,
    seedHex: '#1a1410',
    restingTiltX: 1.52,
    clusterLayout: 'trio',
  },
  'produce-durian': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.84) * 0.94,
    interior: 'cocoa-beans',
    ribs: 5,
    ribDepth: 0.06,
    addStem: true,
    spikes: { count: 44, lengthRatio: 0.22, radiusRatio: 0.13, upwardTilt: 0.15, tipHex: '#6a5824' },
    clusterLayout: 'trio',
  },
  'produce-lychee': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.86) * (0.94 + 0.08 * t),
    interior: 'stone',
    bumpFreq: 14,
    bumpAmp: 0.055,
    addStem: true,
    pitScaleRatio: [0.36, 0.30, 0.30],
    clusterLayout: 'pile',
  },
  'produce-date': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.72) * 0.68,
    interior: 'stone',
    pitScaleRatio: [0.24, 0.36, 0.22],
    restingTiltX: 1.48,
    clusterLayout: 'pile',
  },
  'produce-prickly-pear': {
    radiusAt: t => Math.sin(t * Math.PI) * lerp(0.76, 1.02, Math.pow(t, 0.55)),
    interior: 'seeded-ring',
    dimpleTop: 0.10,
    bumpFreq: 10,
    bumpAmp: 0.032,
    seedCount: 14,
    seedHex: '#3c2418',
    spikes: { count: 16, lengthRatio: 0.09, radiusRatio: 0.05, upwardTilt: 0.20, tipHex: '#c8b878' },
    clusterLayout: 'trio',
  },
  'produce-breadfruit': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.86),
    interior: 'solid',
    bumpFreq: 14,
    bumpAmp: 0.048,
    addStem: true,
    clusterLayout: 'trio',
  },
  'produce-soursop': {
    radiusAt: t => Math.sin(t * Math.PI) * lerp(0.55, 1.06, Math.pow(t, 0.6)),
    bendXAt: (t, _f, r) => Math.sin(t * Math.PI) * r * 0.16,
    interior: 'seeded-ring',
    seedCount: 14,
    seedHex: '#181412',
    addStem: true,
    spikes: { count: 32, lengthRatio: 0.16, radiusRatio: 0.09, upwardTilt: -0.35, tipHex: '#284a1c' },
    clusterLayout: 'trio',
  },
  'produce-pumpkin': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.74) * 1.14,
    interior: 'cocoa-beans',
    ribs: 10,
    ribDepth: 0.13,
    dimpleTop: 0.14,
    dimpleBottom: 0.09,
    addStem: true,
    seedHex: '#f0e2be',
    clusterLayout: 'trio',
  },
  'produce-tomato': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.78) * 1.08,
    interior: 'seeded-ring',
    ribs: 6,
    ribDepth: 0.05,
    dimpleTop: 0.08,
    addStem: true,
    calyxLobes: 6,
    seedCount: 14,
    seedHex: '#f2d672',
    clusterLayout: 'pile',
  },
  'produce-carrot': {
    radiusAt: t => {
      if (t < 0.08) return Math.sin((t / 0.08) * Math.PI * 0.5) * 0.20;
      if (t > 0.92) return Math.cos(((t - 0.92) / 0.08) * Math.PI * 0.5) * 0.92;
      return lerp(0.20, 0.94, Math.pow(t, 0.78));
    },
    interior: 'rings',
    bumpFreq: 18,
    bumpAmp: 0.018,
    crownLeaves: 9,
    restingTiltX: 1.46,
    clusterLayout: 'pile',
  },
  'produce-potato': {
    radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.76) * (0.92 + 0.12 * Math.sin(t * Math.PI * 2.1)),
    interior: 'solid',
    bumpFreq: 6,
    bumpAmp: 0.065,
    restingTiltX: 1.44,
    clusterLayout: 'pile',
  },
  'produce-onion-garlic': {
    radiusAt: t => {
      const bulb = Math.pow(Math.sin(Math.min(1, t / 0.84) * Math.PI), 0.82) * 1.05;
      const neck = t > 0.78 ? lerp(0.32, 0.08, (t - 0.78) / 0.22) : 0;
      return Math.max(bulb, neck);
    },
    interior: 'rings',
    ribs: 8,
    ribDepth: 0.04,
    addStem: true,
    clusterLayout: 'trio',
  },
};

function buildSingleStandardProduce(
  variant: ProduceVariant,
  subType: string,
  frame: LocalFrame,
  rx: number,
  height: number,
  rz: number,
  halved: boolean,
  formFactor: number,
  accentFactor: number,
  irregularity: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  foliage: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const profile = PRODUCE_SHAPE_PROFILES[variant];
  if (!profile) return;

  const isGarlic = variant === 'produce-onion-garlic' && subType === 'white-garlic';
  const isTurnip = variant === 'produce-carrot' && subType === 'turnip-white';
  const isCassava = variant === 'produce-potato' && subType === 'cassava-root';
  const isRambutan = variant === 'produce-lychee' && subType === 'rambutan-hairy';
  const isCantaloupe = variant === 'produce-watermelon' && subType === 'cantaloupe-melon';

  const rows = lod === 2 ? 10 : lod === 1 ? 14 : 18;
  const cols = lod === 2 ? 12 : lod === 1 ? 18 : 24;

  const radiusAt = (t: number): number => {
    if (isTurnip) return Math.pow(Math.sin(t * Math.PI), 0.82) * lerp(0.35, 1.15, Math.pow(t, 0.52));
    if (isCassava) return Math.pow(Math.sin(t * Math.PI), 0.48) * 0.62;
    return profile.radiusAt(t, formFactor);
  };
  const bendXAt = profile.bendXAt
    ? (t: number) => profile.bendXAt!(t, formFactor, rx)
    : undefined;

  const ribs = isGarlic ? 8 : isCantaloupe ? 10 : profile.ribs ?? 0;
  const ribDepth = isGarlic ? 0.14 : isCantaloupe ? 0.055 : profile.ribDepth ?? 0;

  appendProduceLatheShell(surface, {
    frame,
    height,
    radiusX: rx,
    radiusZ: rz,
    rows,
    cols,
    halved,
    ribs,
    ribDepth,
    sharpRibs: profile.sharpRibs,
    grooveDepth: profile.grooveDepth,
    bumpFreq: profile.bumpFreq,
    bumpAmp: profile.bumpAmp,
    dimpleTop: profile.dimpleTop,
    dimpleBottom: profile.dimpleBottom,
    irregularity,
    seed,
    stripeCount: isCantaloupe ? 0 : profile.stripes,
    stripeColor: profile.stripes ? palette.accent : undefined,
    blushColor: variant === 'produce-mango' || variant === 'produce-peach' ? palette.flesh : undefined,
    palette,
    radiusAt,
    bendXAt,
  });

  if (halved) {
    const pitScale: [number, number, number] | undefined = profile.pitScaleRatio
      ? [rx * profile.pitScaleRatio[0], height * profile.pitScaleRatio[1], rz * profile.pitScaleRatio[2]]
      : undefined;
    appendHalvedCrossSection(petals, soil, {
      frame,
      height,
      radiusX: rx,
      radiusZ: rz,
      rows,
      interior: profile.interior,
      ribs,
      ribDepth,
      sharpRibs: profile.sharpRibs,
      grooveDepth: profile.grooveDepth,
      bumpFreq: profile.bumpFreq,
      bumpAmp: profile.bumpAmp,
      dimpleTop: profile.dimpleTop,
      dimpleBottom: profile.dimpleBottom,
      irregularity,
      palette,
      radiusAt,
      bendXAt,
      seedCount: profile.seedCount,
      seedColor: profile.seedHex ? srgbHexToLinear(profile.seedHex) : undefined,
      pitScale,
      lod,
      seed,
    });
  }

  const spikeCfg = isRambutan
    ? { count: 48, lengthRatio: 0.28, radiusRatio: 0.045, upwardTilt: 0.35, tipHex: '#7ca232' }
    : profile.spikes;
  if (spikeCfg && accentFactor > 0.1) {
    appendProduceSurfaceSpikes(
      variant === 'produce-dragonfruit' ? foliage : surface,
      frame,
      height,
      rx,
      rz,
      radiusAt,
      {
        count: spikeCfg.count,
        spikeLength: rx * spikeCfg.lengthRatio * (0.7 + accentFactor * 0.35),
        spikeBaseRadius: rx * spikeCfg.radiusRatio,
        colorBase: palette.skin,
        colorTip: spikeCfg.tipHex ? srgbHexToLinear(spikeCfg.tipHex) : palette.accent,
        halved,
        upwardTilt: spikeCfg.upwardTilt,
        lod,
        seed,
      },
    );
  }

  if (profile.addStem || profile.addLeaf || profile.calyxLobes || profile.crownLeaves) {
    appendProduceStemAndCalyx(soil, foliage, frame, height * (1 - (profile.dimpleTop ?? 0) * 0.8), rx, accentFactor, palette, {
      stemLength: profile.addStem ? rx * (variant === 'produce-pumpkin' ? 0.56 : 0.48) : 0,
      stemRadius: rx * (variant === 'produce-pumpkin' ? 0.12 : 0.068),
      addLeaf: profile.addLeaf && !halved,
      calyxLobes: profile.calyxLobes,
      crownLeaves: halved ? Math.round((profile.crownLeaves ?? 0) * 0.65) : profile.crownLeaves,
      lod,
      seed,
    });
  }
}

function buildCashewProduce(
  frame: LocalFrame,
  rx: number,
  height: number,
  rz: number,
  halved: boolean,
  accentFactor: number,
  irregularity: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const appleH = height * 0.74;
  const radiusAt = (t: number): number => Math.sin(t * Math.PI) * lerp(0.58, 1.08, Math.pow(t, 0.55));
  const rows = lod === 2 ? 10 : 16;
  const cols = lod === 2 ? 12 : 20;

  appendProduceLatheShell(surface, {
    frame,
    height: appleH,
    radiusX: rx,
    radiusZ: rz,
    rows,
    cols,
    halved,
    ribs: 4,
    ribDepth: 0.05,
    irregularity,
    seed,
    palette,
    radiusAt,
  });

  if (halved) {
    appendHalvedCrossSection(petals, soil, {
      frame,
      height: appleH,
      radiusX: rx,
      radiusZ: rz,
      rows,
      interior: 'solid',
      ribs: 4,
      ribDepth: 0.05,
      irregularity,
      palette,
      radiusAt,
      lod,
      seed,
    });
  }

  // Iconic curved kidney cashew nut crowning the cashew apple
  if (accentFactor > 0.05) {
    const nutH = height * 0.34;
    const nutColor = mixVectors(palette.accent, srgbHexToLinear('#6a6454'), 0.4);
    const p0 = localToWorld(frame, 0, appleH * 0.94, 0);
    const p1 = localToWorld(frame, rx * 0.18, appleH + nutH * 0.45, 0);
    const p2 = localToWorld(frame, rx * 0.56, appleH + nutH * 0.78, 0);
    const p3 = localToWorld(frame, rx * 0.44, appleH + nutH * 0.30, 0);
    appendCappedBezierTube(soil, {
      curve: { p0, p1, p2, p3 },
      segments: lod === 2 ? 7 : 11,
      sides: lod === 2 ? 7 : 10,
      radiusStart: rx * 0.30,
      radiusEnd: rx * 0.17,
      radiusProfile: (t: number) => 0.78 + 0.34 * Math.sin(t * Math.PI),
      colorStart: scaleVector(nutColor, 0.78),
      colorEnd: nutColor,
      windStart: 0,
      windEnd: 0,
    });
  }
}

function buildBananaProduce(
  presentation: ProducePresentation,
  rx: number,
  height: number,
  formFactor: number,
  accentFactor: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  detailCount: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const count = presentation === 'cluster' ? clamp(Math.round(detailCount), 4, 7) : 1;
  const rows = lod === 2 ? 10 : 16;
  const cols = 6; // Crisp smooth banana ridges
  const len = Math.max(rx * 2.15, height * 1.22);
  const tubeR = len * (0.086 + (1 - formFactor) * 0.022);
  const tipBrown = srgbHexToLinear('#3c2614');

  if (presentation === 'halved') {
    // Peeled banana standing upright showing cream edible flesh + 3 peeled skin petals
    const f = buildLocalFrame([0, 0, 0], 0, 0.12, 0);
    const p0 = localToWorld(f, 0, 0, 0);
    const p1 = localToWorld(f, len * 0.08, len * 0.36, 0);
    const p2 = localToWorld(f, len * 0.18, len * 0.72, 0);
    const p3 = localToWorld(f, len * 0.26, len * 0.98, 0);
    appendCappedBezierTube(petals, {
      curve: { p0, p1, p2, p3 },
      segments: rows,
      sides: 10,
      radiusStart: tubeR * 0.82,
      radiusEnd: tubeR * 0.82,
      radiusProfile: (t: number) => Math.sin(clamp(0.15 + t * 0.85, 0, 1) * Math.PI * 0.92),
      colorStart: scaleVector(palette.flesh, 0.9),
      colorEnd: palette.flesh,
      windStart: 0,
      windEnd: 0,
    });
    // Lower unpeeled skin base
    appendCappedBezierTube(surface, {
      curve: {
        p0: localToWorld(f, 0, 0, 0),
        p1: localToWorld(f, len * 0.04, len * 0.18, 0),
        p2: localToWorld(f, len * 0.07, len * 0.34, 0),
        p3: localToWorld(f, len * 0.09, len * 0.48, 0),
      },
      segments: 6,
      sides: cols,
      radiusStart: tubeR * 0.62,
      radiusEnd: tubeR * 1.12,
      colorStart: tipBrown,
      colorEnd: palette.skin,
      windStart: 0,
      windEnd: 0,
    });
    // 3 solid 3D peeled-back skin ribbons anchored directly inside the sleeve rim
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.4;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const bx = len * 0.09;
      const by = len * 0.46;
      appendCappedBezierTube(surface, {
        curve: {
          p0: localToWorld(f, bx + dx * tubeR * 0.85, by, dz * tubeR * 0.85),
          p1: localToWorld(f, bx + dx * tubeR * 1.75, by + tubeR * 0.35, dz * tubeR * 1.75),
          p2: localToWorld(f, bx + dx * tubeR * 2.35, by - len * 0.14, dz * tubeR * 2.35),
          p3: localToWorld(f, bx + dx * tubeR * 2.05, by - len * 0.30, dz * tubeR * 2.05),
        },
        segments: 7,
        sides: 5,
        radiusStart: tubeR * 0.42,
        radiusEnd: tubeR * 0.16,
        radiusProfile: (t: number) => 1.0 - 0.35 * t,
        colorStart: palette.skin,
        colorEnd: tipBrown,
        windStart: 0,
        windEnd: 0,
      });
    }
    return;
  }

  const fingerPitch = count > 1 ? tubeR * 2.24 : 0;
  const halfSpan = fingerPitch * (count - 1) * 0.5;
  const crownX = -len * 0.44;
  const crownY = count > 1 ? len * 0.34 : tubeR * 1.45;
  const tipLift = len * (0.34 + formFactor * 0.22);

  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0.5 : i / (count - 1);
    const zBase = (frac - 0.5) * 2 * halfSpan;
    const fanYaw = (frac - 0.5) * 0.46;
    const fanRoll = (frac - 0.5) * 0.14;
    const frame = buildLocalFrame([0, 0, zBase], fanYaw, 0, fanRoll);
    const crownArcLift = count > 1 ? (1 - Math.pow((frac - 0.5) * 2, 2)) * tubeR * 0.45 : 0;
    const p0 = localToWorld(frame, crownX, crownY + crownArcLift, 0);
    const p1 = localToWorld(frame, -len * 0.14, tubeR * 1.25, 0);
    const p2 = localToWorld(frame, len * 0.20, tubeR * 1.15, 0);
    const p3 = localToWorld(frame, len * 0.50, tipLift, 0);

    appendCappedBezierTube(surface, {
      curve: { p0, p1, p2, p3 },
      segments: rows,
      sides: cols,
      radiusStart: tubeR,
      radiusEnd: tubeR,
      radiusProfile: (t: number) => {
        if (t < 0.10) return lerp(0.36, 0.88, t / 0.10);
        if (t > 0.88) return lerp(0.86, 0.20, (t - 0.88) / 0.12);
        return 0.92 + 0.14 * Math.sin(t * Math.PI);
      },
      colorStart: count === 1 ? mixVectors(tipBrown, palette.skinDark, 0.45) : palette.skinDark,
      colorEnd: palette.skin,
      windStart: 0,
      windEnd: 0,
    });
  }

  // Curved fibrous banana-hand crown connecting the exact pedicel bases
  if (count > 1 && accentFactor > 0.1) {
    appendCappedBezierTube(soil, {
      curve: {
        p0: [crownX - tubeR * 0.35, crownY, -halfSpan * 1.02],
        p1: [crownX - tubeR * 0.65, crownY + tubeR * 0.42, -halfSpan * 0.34],
        p2: [crownX - tubeR * 0.65, crownY + tubeR * 0.42, halfSpan * 0.34],
        p3: [crownX - tubeR * 0.35, crownY, halfSpan * 1.02],
      },
      segments: 8,
      sides: 7,
      radiusStart: tubeR * 0.56,
      radiusEnd: tubeR * 0.56,
      radiusProfile: (t: number) => 0.82 + 0.28 * Math.sin(t * Math.PI),
      colorStart: tipBrown,
      colorEnd: mixVectors(tipBrown, palette.accent, 0.35),
      windStart: 0,
      windEnd: 0,
    });
  }
}

function buildChiliProduce(
  presentation: ProducePresentation,
  subType: string,
  rx: number,
  height: number,
  formFactor: number,
  accentFactor: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  detailCount: number,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  foliage: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const isHabanero = subType === 'habanero-gold';
  const count = presentation === 'cluster' ? clamp(Math.round(detailCount), 3, 6) : 1;
  const len = Math.max(height, rx * 1.5);

  if (isHabanero) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + seed;
      const dist = count === 1 ? 0 : rx * 0.72;
      const f = buildLocalFrame([Math.cos(a) * dist, 0, Math.sin(a) * dist], a, presentation === 'halved' ? 0.35 : 0.2, 0);
      appendProduceLatheShell(surface, {
        frame: f,
        height: height * 0.72,
        radiusX: rx * 0.65,
        radiusZ: rx * 0.65,
        rows: lod === 2 ? 10 : 14,
        cols: lod === 2 ? 12 : 18,
        halved: presentation === 'halved',
        ribs: 4,
        ribDepth: 0.16,
        palette,
        radiusAt: t => Math.sin(t * Math.PI) * lerp(0.45, 1.08, Math.pow(t, 0.55)),
      });
      if (presentation === 'halved') {
        appendHalvedCrossSection(petals, soil, {
          frame: f,
          height: height * 0.72,
          radiusX: rx * 0.65,
          radiusZ: rx * 0.65,
          rows: 10,
          interior: 'seeded-ring',
          palette,
          radiusAt: t => Math.sin(t * Math.PI) * lerp(0.45, 1.08, Math.pow(t, 0.55)),
          seedCount: 10,
          seedColor: srgbHexToLinear('#f4e29c'),
          lod,
          seed,
        });
      }
      appendProduceStemAndCalyx(soil, foliage, f, height * 0.70, rx * 0.55, accentFactor, palette, {
        stemLength: rx * 0.55,
        calyxLobes: 5,
        lod,
        seed: seed + i,
      });
    }
    return;
  }

  for (let i = 0; i < count; i++) {
    const yaw = count === 1 ? 0.25 : (i / count) * TAU + seed;
    const radOff = count === 1 ? 0 : rx * 0.52;
    const frame = buildLocalFrame([Math.cos(yaw) * radOff, 0, Math.sin(yaw) * radOff], yaw, 0, 0);
    const baseR = rx * (subType === 'green-jalapeno' ? 0.34 : 0.22);
    const curve = {
      p0: localToWorld(frame, -len * 0.42, baseR * 1.1, 0),
      p1: localToWorld(frame, -len * 0.12, baseR * 0.75, 0),
      p2: localToWorld(frame, len * 0.22, baseR * (0.45 + formFactor * 0.55), 0),
      p3: localToWorld(frame, len * 0.48, baseR * (1.2 + formFactor * 1.1), 0),
    };
    appendCappedBezierTube(surface, {
      curve,
      segments: lod === 2 ? 10 : 16,
      sides: lod === 2 ? 8 : 12,
      radiusStart: baseR,
      radiusEnd: baseR,
      radiusProfile: (t: number) => Math.pow(1 - t * 0.90, 0.68) * (t < 0.1 ? lerp(0.55, 1, t / 0.1) : 1),
      colorStart: palette.skinDark,
      colorEnd: palette.skin,
      windStart: 0,
      windEnd: 0,
    });
    // Green stem cap on the thick end
    if (accentFactor > 0.08) {
      appendCappedBezierTube(foliage, {
        curve: {
          p0: localToWorld(frame, -len * 0.40, baseR * 1.1, 0),
          p1: localToWorld(frame, -len * 0.50, baseR * 1.25, 0),
          p2: localToWorld(frame, -len * 0.58, baseR * 1.55, 0),
          p3: localToWorld(frame, -len * 0.62, baseR * 1.95, 0),
        },
        segments: 5,
        sides: 6,
        radiusStart: baseR * 0.75,
        radiusEnd: baseR * 0.22,
        colorStart: palette.accent,
        colorEnd: palette.accent,
        windStart: 0,
        windEnd: 0,
      });
    }
    if (presentation === 'halved') {
      // Accent sliced rings with cream seeds resting right in front of the chili
      for (let s = 0; s < 3; s++) {
        const ringF = buildLocalFrame([rx * (-0.35 + s * 0.34), 0, rx * 0.52], s * 0.6, 0, 0);
        appendSimpleEllipsoid(petals, ringF, baseR * 0.85, baseR * 0.45, baseR * 0.85, 6, 10, palette.flesh, palette.skin);
      }
    }
  }
}

function buildBerryOrGrapeClusterProduce(
  variant: ProduceVariant,
  presentation: ProducePresentation,
  rx: number,
  height: number,
  accentFactor: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  detailCount: number,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  foliage: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const isCherry = variant === 'produce-cherry';
  const isGuarana = variant === 'produce-guarana';
  const isGrape = variant === 'produce-grape';
  const isAcai = variant === 'produce-acai';

  if (isCherry) {
    const pairs = presentation === 'cluster' ? clamp(Math.round(detailCount / 2), 2, 4) : 1;
    const berryR = rx * 0.32;
    for (let p = 0; p < pairs; p++) {
      const yaw = (p / pairs) * TAU + seed;
      const cx = pairs === 1 ? 0 : Math.cos(yaw) * rx * 0.38;
      const cz = pairs === 1 ? 0 : Math.sin(yaw) * rx * 0.38;
      const apex: Vector3Tuple = [cx, height * 0.96, cz];
      const sides = presentation === 'whole' ? [1] : [-1, 1];
      for (const s of sides) {
        const bx = cx + s * berryR * 1.08;
        const f = buildLocalFrame([bx, 0, cz + s * berryR * 0.16], yaw, presentation === 'halved' && s > 0 ? 0.35 : 0, 0);
        const isCut = presentation === 'halved' && s > 0;
        appendProduceLatheShell(surface, {
          frame: f,
          height: berryR * 1.85,
          radiusX: berryR,
          radiusZ: berryR,
          rows: lod === 2 ? 8 : 12,
          cols: lod === 2 ? 10 : 14,
          halved: isCut,
          dimpleTop: 0.12,
          palette,
          radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.84),
        });
        if (isCut) {
          appendHalvedCrossSection(petals, soil, {
            frame: f,
            height: berryR * 1.85,
            radiusX: berryR,
            radiusZ: berryR,
            rows: 8,
            interior: 'stone',
            palette,
            radiusAt: t => Math.pow(Math.sin(t * Math.PI), 0.84),
            pitScale: [berryR * 0.34, berryR * 0.36, berryR * 0.32],
            lod,
            seed,
          });
        }
        // Curved green V-stem joining the cherries at the apex
        if (accentFactor > 0.08) {
          appendCappedBezierTube(soil, {
            curve: {
              p0: [bx, berryR * 1.68, cz + s * berryR * 0.16],
              p1: [bx * 0.72 + cx * 0.28, height * 0.65, cz],
              p2: [cx + s * berryR * 0.18, height * 0.88, cz],
              p3: apex,
            },
            segments: 6,
            sides: 5,
            radiusStart: berryR * 0.09,
            radiusEnd: berryR * 0.09,
            colorStart: palette.accent,
            colorEnd: palette.accent,
            windStart: 0,
            windEnd: 0,
          });
        }
      }
      if (accentFactor > 0.35 && p === 0) {
        appendRoundedFruitLeaf(foliage, {
          origin: apex,
          direction: [0.85, -0.18, 0.32],
          length: rx * 0.78,
          width: rx * 0.38,
          rows: 5,
          cols: 2,
          apexRoundness: 0.42,
          droop: 0.28,
          colorBase: scaleVector(palette.accent, 0.8),
          colorTip: palette.accent,
          windBase: 0,
          windTip: 0,
        });
      }
    }
    return;
  }

  // Grape conical bunch, Açaí panicle, Survival Berry cluster, or Guaraná "eye" cluster
  const berryCount =
    presentation === 'whole'
      ? (isGrape ? 16 : isAcai ? 14 : 1)
      : presentation === 'halved'
        ? (isGrape || isAcai ? 12 : 2)
        : clamp(Math.round(detailCount * (isGrape || isAcai ? 3.2 : 1.4)), 6, lod === 2 ? 18 : 34);

  const berryR =
    presentation === 'whole' && !isGrape && !isAcai
      ? rx * 0.78
      : isGrape || isAcai
        ? rx * 0.24
        : rx * 0.34;

  // Woody central rachis stem for grape / açaí / survival sprig
  if ((isGrape || isAcai || berryCount > 1) && accentFactor > 0.1) {
    appendCappedBezierTube(soil, {
      curve: {
        p0: [0, height * 0.14, 0],
        p1: [rx * 0.05, height * 0.48, 0],
        p2: [-rx * 0.04, height * 0.78, 0],
        p3: [rx * 0.10, height * 1.04, 0],
      },
      segments: 6,
      sides: 6,
      radiusStart: rx * 0.035,
      radiusEnd: rx * 0.085,
      colorStart: palette.accent,
      colorEnd: palette.accent,
      windStart: 0,
      windEnd: 0,
    });
    if (accentFactor > 0.3) {
      appendRoundedFruitLeaf(foliage, {
        origin: [rx * 0.04, height * 0.88, 0],
        direction: [-0.82, 0.28, 0.38],
        length: rx * 0.92,
        width: rx * 0.62,
        rows: 5,
        cols: 2,
        apexRoundness: 0.65,
        serrationAmp: 0.12,
        droop: 0.24,
        colorBase: scaleVector(palette.accent, 0.78),
        colorTip: palette.accent,
        windBase: 0,
        windTip: 0,
      });
    }
  }

  for (let i = 0; i < berryCount; i++) {
    const frac = berryCount === 1 ? 0.5 : i / (berryCount - 1);
    const angle = i * GOLDEN_ANGLE + seed * 3.1;
    let bx = 0;
    let by = 0;
    let bz = 0;

    if (berryCount === 1) {
      bx = 0;
      by = 0;
      bz = 0;
    } else if (isGrape || isAcai) {
      // Conical hanging-style bunch resting nicely upright/angled
      const coneR = lerp(rx * 0.14, rx * 0.68, Math.pow(frac, 0.72));
      bx = Math.cos(angle) * coneR;
      bz = Math.sin(angle) * coneR;
      by = frac * height * 0.72;
    } else {
      // Natural survival berry / guaraná handful cluster resting on the ground
      const ringR = i === 0 ? 0 : berryR * (1.28 + Math.floor(i / 6) * 0.85);
      bx = Math.cos(angle) * ringR;
      bz = Math.sin(angle) * ringR;
      by = i === 0 ? berryR * 0.35 : (i % 3 === 0 ? berryR * 0.22 : 0);
    }

    const isCut = presentation === 'halved' && i === 0;
    const f = buildLocalFrame([bx, by, bz], angle * 0.3, isCut ? 0.35 : (i % 3 - 1) * 0.18, 0);

    if (isGuarana) {
      // Iconic opened red capsule revealing snowy-white aril + glossy black seed "eye"
      appendProduceLatheShell(surface, {
        frame: f,
        height: berryR * 1.9,
        radiusX: berryR,
        radiusZ: berryR,
        rows: lod === 2 ? 7 : 10,
        cols: lod === 2 ? 8 : 12,
        halved: true,
        palette,
        radiusAt: DEFAULT_GLOBE,
      });
      const arilF: LocalFrame = {
        origin: localToWorld(f, 0, berryR * 0.24, berryR * 0.12),
        right: f.right,
        up: f.up,
        forward: f.forward,
      };
      appendSimpleEllipsoid(petals, arilF, berryR * 0.76, berryR * 1.42, berryR * 0.68, 6, 8, palette.flesh, scaleVector(palette.flesh, 0.85));
      const pupilF: LocalFrame = {
        origin: localToWorld(f, 0, berryR * 0.44, berryR * 0.44),
        right: f.right,
        up: f.up,
        forward: f.forward,
      };
      appendSimpleEllipsoid(soil, pupilF, berryR * 0.48, berryR * 0.92, berryR * 0.44, 6, 8, palette.accent, scaleVector(palette.accent, 0.7));
    } else {
      appendProduceLatheShell(surface, {
        frame: f,
        height: berryR * 1.92,
        radiusX: berryR,
        radiusZ: berryR,
        rows: lod === 2 ? 7 : 10,
        cols: lod === 2 ? 8 : 12,
        halved: isCut,
        palette,
        radiusAt: DEFAULT_GLOBE,
      });
      if (isCut) {
        appendHalvedCrossSection(petals, soil, {
          frame: f,
          height: berryR * 1.92,
          radiusX: berryR,
          radiusZ: berryR,
          rows: 7,
          interior: 'seeded-ring',
          palette,
          radiusAt: DEFAULT_GLOBE,
          seedCount: 6,
          lod,
          seed,
        });
      }
    }
  }
}

function buildCornCobProduce(
  presentation: ProducePresentation,
  rx: number,
  height: number,
  accentFactor: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  foliage: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const count = presentation === 'cluster' ? 3 : 1;
  const rows = lod === 2 ? 12 : 18;
  const cols = lod === 2 ? 12 : 18;
  const cobRadiusAt = (t: number): number => Math.sin(t * Math.PI) * lerp(0.92, 0.42, Math.pow(t, 1.4));

  for (let i = 0; i < count; i++) {
    const xOff = count === 1 ? 0 : (i - 1) * rx * 0.86;
    const zOff = count === 1 ? 0 : (i === 1 ? -rx * 0.25 : rx * 0.16);
    const frame = buildLocalFrame([xOff, 0, zOff], (i - 1) * 0.35, presentation === 'halved' ? 0.38 : 0.24, (i - 1) * 0.18);

    appendProduceLatheShell(surface, {
      frame,
      height,
      radiusX: rx * 0.56,
      radiusZ: rx * 0.56,
      rows,
      cols,
      halved: presentation === 'halved' && i === 0,
      ribs: 14,
      ribDepth: 0.04,
      bumpFreq: 16,
      bumpAmp: 0.045,
      palette,
      radiusAt: cobRadiusAt,
    });

    if (presentation === 'halved' && i === 0) {
      appendHalvedCrossSection(petals, soil, {
        frame,
        height,
        radiusX: rx * 0.56,
        radiusZ: rx * 0.56,
        rows,
        interior: 'rings',
        palette,
        radiusAt: cobRadiusAt,
        lod,
        seed,
      });
    }

    // Partially peeled-back husks wrapping the lower half of the cob
    if (accentFactor > 0.1) {
      const huskCount = lod === 2 ? 4 : 6;
      for (let h = 0; h < huskCount; h++) {
        const a = (h / huskCount) * TAU + seed * 0.5;
        if (presentation === 'halved' && a < Math.PI) continue;
        const origin = localToWorld(frame, Math.cos(a) * rx * 0.24, height * 0.04, Math.sin(a) * rx * 0.24);
        const dir = localDirToWorld(frame, Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62);
        appendRoundedFruitLeaf(foliage, {
          origin,
          direction: dir,
          length: height * (0.64 + accentFactor * 0.22),
          width: rx * 0.68,
          rows: 6,
          cols: 2,
          apexRoundness: 0.16,
          arch: 0.10,
          droop: 0.42,
          vFold: 0.22,
          colorBase: scaleVector(palette.accent, 0.76),
          colorTip: mixVectors(palette.accent, srgbHexToLinear('#c8c474'), 0.35),
          windBase: 0,
          windTip: 0.08,
          seed: seed + h,
        });
      }
    }
  }
}

function buildWheatSheafProduce(
  presentation: ProducePresentation,
  rx: number,
  height: number,
  accentFactor: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  detailCount: number,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const stalkCount =
    presentation === 'whole'
      ? 3
      : presentation === 'halved'
        ? 5
        : clamp(Math.round(detailCount * 2.2), 10, lod === 2 ? 14 : 24);
  const rand = createDeterministicRandom(`wheat:${seed}`);

  for (let i = 0; i < stalkCount; i++) {
    const a = i * GOLDEN_ANGLE + seed;
    const baseR = rx * lerp(0.08, 0.46, Math.sqrt((i + 1) / stalkCount));
    const waistR = baseR * 0.42;
    const topR = baseR * (presentation === 'cluster' ? 1.55 : 0.95);
    const stalkH = height * (0.86 + rand() * 0.22);

    const p0: Vector3Tuple = [Math.cos(a) * baseR, 0, Math.sin(a) * baseR];
    const p1: Vector3Tuple = [Math.cos(a) * waistR, stalkH * 0.36, Math.sin(a) * waistR];
    const p2: Vector3Tuple = [Math.cos(a) * topR * 0.72, stalkH * 0.72, Math.sin(a) * topR * 0.72];
    const p3: Vector3Tuple = [Math.cos(a) * topR, stalkH, Math.sin(a) * topR];

    appendCappedBezierTube(soil, {
      curve: { p0, p1, p2, p3 },
      segments: 6,
      sides: 5,
      radiusStart: rx * 0.032,
      radiusEnd: rx * 0.032,
      colorStart: scaleVector(palette.skinDark, 0.8),
      colorEnd: palette.skin,
      windStart: 0,
      windEnd: 0,
    });

    // Plump grain ear crowning each stalk
    const earF = buildLocalFrame(p2, a, 0.24, 0);
    appendProduceLatheShell(surface, {
      frame: earF,
      height: stalkH * 0.32,
      radiusX: rx * 0.11,
      radiusZ: rx * 0.09,
      rows: 6,
      cols: 8,
      bumpFreq: 8,
      bumpAmp: 0.14,
      palette,
      radiusAt: t => Math.sin(t * Math.PI) * 0.95,
    });
  }

  // Twine tie binding the waist of the sheaf
  if (stalkCount >= 3 && accentFactor > 0.08) {
    const tieY = height * 0.36;
    const tieR = rx * 0.26;
    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * TAU;
      const a1 = ((s + 1) / segs) * TAU;
      const am = (a0 + a1) * 0.5;
      appendCappedBezierTube(soil, {
        curve: {
          p0: [Math.cos(a0) * tieR, tieY, Math.sin(a0) * tieR],
          p1: [Math.cos(am) * tieR * 1.04, tieY + 0.005, Math.sin(am) * tieR * 1.04],
          p2: [Math.cos(am) * tieR * 1.04, tieY - 0.005, Math.sin(am) * tieR * 1.04],
          p3: [Math.cos(a1) * tieR, tieY, Math.sin(a1) * tieR],
        },
        segments: 2,
        sides: 5,
        radiusStart: rx * 0.042,
        radiusEnd: rx * 0.042,
        colorStart: palette.accent,
        colorEnd: palette.accent,
        windStart: 0,
        windEnd: 0,
      });
    }
  }

  // In 'halved' mode, scatter a golden threshed pile of grain seeds beside the stalks
  if (presentation === 'halved') {
    const pileF = buildLocalFrame([rx * 0.65, 0, rx * 0.35], 0, 0, 0);
    appendSimpleEllipsoid(petals, pileF, rx * 0.52, height * 0.16, rx * 0.44, 6, 12, palette.flesh, palette.skin);
  }
}

function buildBrazilNutProduce(
  presentation: ProducePresentation,
  subType: string,
  rx: number,
  height: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  detailCount: number,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const isPinhao = subType === 'araucaria-pinhao';
  const isWalnut = subType === 'walnut-shell';

  if (isPinhao) {
    const count = presentation === 'whole' ? 1 : presentation === 'halved' ? 2 : clamp(Math.round(detailCount), 5, 9);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + seed;
      const dist = count === 1 ? 0 : rx * 0.52;
      const isCut = presentation === 'halved' && i === 0;
      const f = buildLocalFrame([Math.cos(a) * dist, 0, Math.sin(a) * dist], a, isCut ? 0.35 : 1.32, 0);
      const rAt = (t: number) => Math.sin(t * Math.PI) * lerp(0.32, 1.0, Math.pow(t, 0.55));
      appendProduceLatheShell(surface, {
        frame: f,
        height: height * 0.85,
        radiusX: rx * 0.32,
        radiusZ: rx * 0.24,
        rows: 10,
        cols: 12,
        halved: isCut,
        ribs: 3,
        ribDepth: 0.10,
        palette,
        radiusAt: rAt,
      });
      if (isCut) {
        appendHalvedCrossSection(petals, soil, {
          frame: f,
          height: height * 0.85,
          radiusX: rx * 0.32,
          radiusZ: rx * 0.24,
          rows: 10,
          interior: 'solid',
          palette,
          radiusAt: rAt,
          lod,
          seed,
        });
      }
    }
    return;
  }

  // Amazonian Ouriço (Brazil nut woody cannonball capsule) or grooved European walnut
  const count = presentation === 'cluster' ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + seed;
    const dist = count === 1 ? 0 : rx * 0.82;
    const f = buildLocalFrame([Math.cos(a) * dist, 0, Math.sin(a) * dist], a * 0.4, presentation === 'halved' ? 0.38 : 0.14, 0);
    appendProduceLatheShell(surface, {
      frame: f,
      height,
      radiusX: rx,
      radiusZ: rx * (isWalnut ? 0.86 : 1.0),
      rows: lod === 2 ? 10 : 14,
      cols: lod === 2 ? 12 : 18,
      halved: presentation === 'halved' && i === 0,
      ribs: isWalnut ? 2 : 0,
      ribDepth: isWalnut ? 0.10 : 0,
      bumpFreq: isWalnut ? 10 : 12,
      bumpAmp: isWalnut ? 0.075 : 0.04,
      palette,
      radiusAt: DEFAULT_GLOBE,
    });
    if (presentation === 'halved' && i === 0) {
      appendHalvedCrossSection(petals, soil, {
        frame: f,
        height,
        radiusX: rx,
        radiusZ: rx * (isWalnut ? 0.86 : 1.0),
        rows: 10,
        interior: 'cocoa-beans',
        palette,
        radiusAt: DEFAULT_GLOBE,
        seedColor: isWalnut ? palette.flesh : srgbHexToLinear('#4a2d18'),
        lod,
        seed,
      });
    }
  }
}

function buildHarvestedMushroomProduce(
  presentation: ProducePresentation,
  subType: string,
  rx: number,
  height: number,
  accentFactor: number,
  palette: RipenessPalette,
  lod: 0 | 1 | 2,
  detailCount: number,
  seed: number,
  surface: PlantMeshBuffers<PropMeshSlot>,
  petals: PlantMeshBuffers<PropMeshSlot>,
  soil: PlantMeshBuffers<PropMeshSlot>,
): void {
  const count = presentation === 'cluster' ? clamp(Math.round(detailCount), 3, 6) : 1;
  const rows = lod === 2 ? 8 : 12;
  const cols = lod === 2 ? 10 : 16;

  for (let i = 0; i < count; i++) {
    const scale = count === 1 ? 1 : lerp(1.0, 0.58, i / Math.max(1, count - 1));
    const a = i * GOLDEN_ANGLE + seed;
    const dist = i === 0 ? 0 : rx * (0.72 + (i % 2) * 0.28);
    const isCut = presentation === 'halved' && i === 0;
    const tilt = isCut ? 0.28 : (i === 0 ? 0.06 : 0.16);
    const frame = buildLocalFrame([Math.cos(a) * dist, 0, Math.sin(a) * dist], a * 0.4, tilt, 0);

    const h = height * scale;
    const r = rx * scale;
    const stipeH = h * (subType === 'bolete' ? 0.62 : subType === 'morel' ? 0.44 : 0.68);
    const stipeR = r * (subType === 'bolete' ? 0.42 : subType === 'bioluminescent' ? 0.18 : 0.24);

    // Mushroom stipe (stem)
    const stipePalette: RipenessPalette = {
      ...palette,
      skin: palette.flesh,
      skinDark: scaleVector(palette.flesh, 0.74),
    };
    const stipeRadiusAt = (t: number) =>
      subType === 'bolete'
        ? lerp(0.95, 0.65, t) + 0.25 * Math.sin(t * Math.PI)
        : lerp(0.95, 0.62, t);
    appendProduceLatheShell(soil, {
      frame,
      height: stipeH,
      radiusX: stipeR,
      radiusZ: stipeR,
      rows: 8,
      cols,
      halved: isCut,
      palette: stipePalette,
      radiusAt: stipeRadiusAt,
    });
    if (isCut) {
      appendHalvedCrossSection(petals, soil, {
        frame,
        height: stipeH,
        radiusX: stipeR,
        radiusZ: stipeR,
        rows: 8,
        interior: 'solid',
        palette: stipePalette,
        radiusAt: stipeRadiusAt,
        lod,
        seed,
      });
    }

    // Mushroom cap silhouette per survival species
    const capY = stipeH * 0.88;
    const capH = h * (subType === 'morel' ? 0.62 : subType === 'chanterelle' ? 0.42 : 0.46);
    const capFrame: LocalFrame = {
      origin: localToWorld(frame, 0, capY, 0),
      right: frame.right,
      up: frame.up,
      forward: frame.forward,
    };
    const capRadiusAt = (t: number): number => {
      if (subType === 'morel') return Math.pow(Math.sin(t * Math.PI), 0.72) * lerp(0.82, 0.26, t);
      if (subType === 'chanterelle') return lerp(0.28, 1.08, Math.pow(t, 0.58)) * (t > 0.85 ? lerp(1.08, 0.12, (t - 0.85) / 0.15) : 1);
      if (subType === 'bioluminescent') return Math.pow(Math.sin(t * Math.PI), 0.64) * lerp(1.05, 0.25, Math.pow(t, 1.2));
      return Math.pow(Math.sin(t * Math.PI), 0.62) * lerp(1.06, 0.35, Math.pow(t, 1.4));
    };

    appendProduceLatheShell(surface, {
      frame: capFrame,
      height: capH,
      radiusX: r * (subType === 'morel' ? 0.58 : 0.96),
      radiusZ: r * (subType === 'morel' ? 0.58 : 0.96),
      rows,
      cols,
      halved: isCut,
      ribs: subType === 'chanterelle' ? 12 : 0,
      ribDepth: subType === 'chanterelle' ? 0.10 : 0,
      bumpFreq: subType === 'morel' ? 14 : 0,
      bumpAmp: subType === 'morel' ? 0.14 : 0,
      palette,
      radiusAt: capRadiusAt,
    });

    if (isCut) {
      appendHalvedCrossSection(petals, soil, {
        frame: capFrame,
        height: capH,
        radiusX: r * (subType === 'morel' ? 0.58 : 0.96),
        radiusZ: r * (subType === 'morel' ? 0.58 : 0.96),
        rows,
        interior: 'solid',
        ribs: subType === 'chanterelle' ? 12 : 0,
        ribDepth: subType === 'chanterelle' ? 0.10 : 0,
        bumpFreq: subType === 'morel' ? 14 : 0,
        bumpAmp: subType === 'morel' ? 0.14 : 0,
        palette,
        radiusAt: capRadiusAt,
        lod,
        seed,
      });
    }

    // Iconic Amanita white wart spots on top of the crimson cap
    if (subType === 'amanita' && accentFactor > 0.1) {
      const spotCount = lod === 2 ? 8 : 14;
      const spotColor = srgbHexToLinear('#f6f4ef');
      for (let s = 0; s < spotCount; s++) {
        const phi = (s * GOLDEN_ANGLE + seed) % TAU;
        if (isCut && phi < Math.PI) continue;
        const t = 0.26 + ((s + 0.5) / spotCount) * 0.56;
        const rad = capRadiusAt(t) * r * 0.95;
        const origin = localToWorld(capFrame, Math.cos(phi) * rad, t * capH, Math.sin(phi) * rad);
        const sf: LocalFrame = { origin, right: capFrame.right, up: capFrame.up, forward: capFrame.forward };
        appendSimpleEllipsoid(petals, sf, r * 0.085, r * 0.075, r * 0.085, 5, 6, spotColor, scaleVector(spotColor, 0.85));
      }
    }
  }
}

export function generateProducePropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as ProduceVariant;
  const subType = params.subType ?? '';
  const presentation: ProducePresentation = params.presentation ?? 'whole';
  const ripeness: ProduceRipeness = params.ripeness ?? 'ripe';
  const lod = recipe.lod;

  const rand = createDeterministicRandom(`${recipe.seed}:${variant}:${subType}:${presentation}:${ripeness}`);
  const seed = Math.floor(rand() * 10000);

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const palette = applyRipenessPalette(params.primaryColor, params.secondaryColor, params.accentColor, ripeness);
  const rx = params.width * 0.5;
  const rz = params.depth * 0.5;
  const height = params.height * (ripeness === 'rotten' ? 0.92 : 1.0);

  if (variant === 'produce-banana') {
    buildBananaProduce(
      presentation,
      rx,
      height,
      params.formFactor,
      params.accentFactor,
      palette,
      lod,
      params.detailCount,
      surface,
      petals,
      soil,
    );
  } else if (variant === 'produce-chili') {
    buildChiliProduce(
      presentation,
      subType,
      rx,
      height,
      params.formFactor,
      params.accentFactor,
      palette,
      lod,
      params.detailCount,
      seed,
      surface,
      petals,
      foliage,
      soil,
    );
  } else if (
    variant === 'produce-cherry'
    || variant === 'produce-grape'
    || variant === 'produce-acai'
    || variant === 'produce-survival-berry'
    || variant === 'produce-guarana'
  ) {
    buildBerryOrGrapeClusterProduce(
      variant,
      presentation,
      rx,
      height,
      params.accentFactor,
      palette,
      lod,
      params.detailCount,
      seed,
      surface,
      petals,
      foliage,
      soil,
    );
  } else if (variant === 'produce-corn-cob') {
    buildCornCobProduce(
      presentation,
      rx,
      height,
      params.accentFactor,
      palette,
      lod,
      seed,
      surface,
      petals,
      foliage,
      soil,
    );
  } else if (variant === 'produce-wheat-sheaf') {
    buildWheatSheafProduce(
      presentation,
      rx,
      height,
      params.accentFactor,
      palette,
      lod,
      params.detailCount,
      seed,
      surface,
      petals,
      soil,
    );
  } else if (variant === 'produce-brazil-nut') {
    buildBrazilNutProduce(
      presentation,
      subType,
      rx,
      height,
      palette,
      lod,
      params.detailCount,
      seed,
      surface,
      petals,
      soil,
    );
  } else if (variant === 'produce-mushroom') {
    buildHarvestedMushroomProduce(
      presentation,
      subType,
      rx,
      height,
      params.accentFactor,
      palette,
      lod,
      params.detailCount,
      seed,
      surface,
      petals,
      soil,
    );
  } else if (variant === 'produce-cashew') {
    const count = presentation === 'cluster' ? clamp(Math.round(params.detailCount), 2, 5) : 1;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + seed;
      const dist = count === 1 ? 0 : rx * 0.85;
      const f = buildLocalFrame(
        [Math.cos(a) * dist, 0, Math.sin(a) * dist],
        count === 1 ? 0.15 : a,
        presentation === 'halved' ? 0.36 : 0.12,
        0,
      );
      buildCashewProduce(
        f,
        rx * (count > 1 ? 0.86 : 1),
        height * (count > 1 ? 0.88 : 1),
        rz * (count > 1 ? 0.86 : 1),
        presentation === 'halved',
        params.accentFactor,
        params.irregularity,
        palette,
        lod,
        seed + i * 17,
        surface,
        petals,
        soil,
      );
    }
  } else {
    const profile = PRODUCE_SHAPE_PROFILES[variant];
    if (presentation === 'whole') {
      const tilt = profile?.restingTiltX ?? (ripeness === 'rotten' ? 0.28 : 0.08);
      const frame = buildLocalFrame([0, 0, 0], 0.25, tilt, 0.04);
      buildSingleStandardProduce(
        variant,
        subType,
        frame,
        rx,
        height,
        rz,
        false,
        params.formFactor,
        params.accentFactor,
        params.irregularity,
        palette,
        lod,
        seed,
        surface,
        petals,
        foliage,
        soil,
      );
    } else if (presentation === 'halved') {
      // Hero halved showcase: front half tilted open toward camera + companion half angled beside it
      const heroFrame = buildLocalFrame([-rx * 0.42, 0, rx * 0.12], -0.22, 0.42, -0.06);
      buildSingleStandardProduce(
        variant,
        subType,
        heroFrame,
        rx,
        height,
        rz,
        true,
        params.formFactor,
        params.accentFactor,
        params.irregularity,
        palette,
        lod,
        seed,
        surface,
        petals,
        foliage,
        soil,
      );
      const companionFrame = buildLocalFrame([rx * 0.66, 0, -rx * 0.24], 0.65, 0.22, 0.14);
      buildSingleStandardProduce(
        variant,
        subType,
        companionFrame,
        rx * 0.94,
        height * 0.94,
        rz * 0.94,
        true,
        params.formFactor,
        params.accentFactor * 0.6,
        params.irregularity,
        palette,
        lod,
        seed + 41,
        surface,
        petals,
        foliage,
        soil,
      );
    } else {
      // Cluster / pile presentation (natural grouping grounded cleanly on y = 0)
      const count = clamp(Math.round(params.detailCount), 2, 7);
      const layout = profile?.clusterLayout ?? 'trio';
      const spreadScale = layout === 'pile' ? 0.88 : 1.05;
      for (let i = 0; i < count; i++) {
        const a = (i / Math.max(1, count - (count >= 4 ? 1 : 0))) * TAU + seed * 0.3;
        const isTopHero = count >= 4 && i === count - 1;
        const dist = isTopHero ? 0 : rx * spreadScale * (count === 2 ? 0.82 : 1.08);
        const yOff = isTopHero ? height * 0.56 : 0;
        const itemScale = isTopHero ? 0.92 : lerp(1.0, 0.84, (i % 3) * 0.5);
        const tilt = profile?.restingTiltX ? profile.restingTiltX * 0.88 : (i % 2 === 0 ? 0.14 : -0.12);
        const frame = buildLocalFrame(
          [Math.cos(a) * dist, yOff, Math.sin(a) * dist],
          a + 0.5,
          tilt,
          (i % 3 - 1) * 0.12,
        );
        buildSingleStandardProduce(
          variant,
          subType,
          frame,
          rx * itemScale,
          height * itemScale,
          rz * itemScale,
          false,
          params.formFactor,
          params.accentFactor,
          params.irregularity,
          palette,
          lod,
          seed + i * 29,
          surface,
          petals,
          foliage,
          soil,
        );
      }
    }
  }

  const allBuffers = [surface, foliage, petals, soil];
  groundProduceBuffersToZeroY(allBuffers);
  return allBuffers.filter(buf => buf.positions.length > 0 && buf.indices.length > 0);
}
