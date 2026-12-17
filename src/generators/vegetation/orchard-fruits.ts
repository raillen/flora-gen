import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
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
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { OrchardSpecies, TreeRecipe } from '../../model/assets/tree';
import { appendOrganicWood } from './wood-v7';

export interface OrchardFruitAnchor {
  id: string;
  position: Vector3Tuple;
  direction: Vector3Tuple;
  radius: number;
  isTrunk: boolean;
}

const EVERGREEN_ORCHARD = new Set<OrchardSpecies>([
  'orange',
  'lemon',
  'mango',
  'jabuticaba',
  'durian-tree',
  'lychee-tree',
  'breadfruit-tree',
  'cocoa-tree',
  'cupuacu-tree',
  'acai-tree',
  'pequi-tree',
  'jackfruit-tree',
  'soursop-tree',
  'starfruit-tree',
  'coffee-tree',
]);

// Carefully ACES-calibrated sRGB->Linear botanical fruit palettes
const APPLE_RED_DEEP = srgbHexToLinear('#6c060e');
const APPLE_CRIMSON = srgbHexToLinear('#b00b17');
const APPLE_SCARLET = srgbHexToLinear('#cc1c24');
const APPLE_GOLD_BLUSH = srgbHexToLinear('#e0ab36');
const APPLE_RUSSET = srgbHexToLinear('#6d4d22');
const APPLE_LENTICEL = srgbHexToLinear('#eed39e');

const ORANGE_DEEP = srgbHexToLinear('#c64602');
const ORANGE_MID = srgbHexToLinear('#e86806');
const ORANGE_BRIGHT = srgbHexToLinear('#f58612');

const LEMON_DEEP = srgbHexToLinear('#b28d00');
const LEMON_VIVID = srgbHexToLinear('#deb804');
const LEMON_BRIGHT = srgbHexToLinear('#f0cb0e');
const LEMON_LIME_TIP = srgbHexToLinear('#669b16');

const MANGO_GREEN = srgbHexToLinear('#24661a');
const MANGO_LIME = srgbHexToLinear('#6d9c1c');
const MANGO_GOLD = srgbHexToLinear('#e6940a');
const MANGO_RUBY = srgbHexToLinear('#b8141a');

const JABUTICABA_BLACK = srgbHexToLinear('#07020b');
const JABUTICABA_AUBERGINE = srgbHexToLinear('#140420');
const JABUTICABA_PLUM = srgbHexToLinear('#240a36');
const JABUTICABA_UNRIPE_RED = srgbHexToLinear('#481024');
const JABUTICABA_UNRIPE_GREEN = srgbHexToLinear('#3b5d1e');
const JABUTICABA_CALYX_DOT = srgbHexToLinear('#9a8976');

const PEACH_CREAM = srgbHexToLinear('#ebae5c');
const PEACH_APRICOT = srgbHexToLinear('#e67638');
const PEACH_ROSE = srgbHexToLinear('#c62c28');
const PEACH_CRIMSON = srgbHexToLinear('#8d1620');

const PEAR_GREEN = srgbHexToLinear('#7c9d2e');
const PEAR_GOLD = srgbHexToLinear('#d6b942');
const PEAR_BLUSH = srgbHexToLinear('#b95a2a');

const PLUM_DEEP = srgbHexToLinear('#310e48');
const PLUM_BLOOM = srgbHexToLinear('#642e7c');
const PLUM_CRIMSON = srgbHexToLinear('#842442');

const FIG_NECK = srgbHexToLinear('#5f7c2b');
const FIG_VIOLET = srgbHexToLinear('#4a1c42');
const FIG_DARK = srgbHexToLinear('#260b24');

const DURIAN_OLIVE = srgbHexToLinear('#5f7322');
const DURIAN_OCHRE = srgbHexToLinear('#a28e34');

const LYCHEE_RUBY = srgbHexToLinear('#b81624');
const LYCHEE_ROSE = srgbHexToLinear('#d83a36');

const BREADFRUIT_LIME = srgbHexToLinear('#7aa434');
const BREADFRUIT_CHARTREUSE = srgbHexToLinear('#a8ba44');

const WALNUT_HULL = srgbHexToLinear('#4a7228');
const WALNUT_RUSSET = srgbHexToLinear('#685028');

const COCOA_GOLD = srgbHexToLinear('#d68b18');
const COCOA_CRIMSON = srgbHexToLinear('#842216');
const COCOA_LIME = srgbHexToLinear('#8da428');

const CUPUACU_BROWN = srgbHexToLinear('#5e381c');
const CUPUACU_VELVET = srgbHexToLinear('#7c502c');

const PEQUI_OLIVE = srgbHexToLinear('#4c6b26');
const PEQUI_GOLD = srgbHexToLinear('#898c2c');

const JACKFRUIT_GREEN = srgbHexToLinear('#5c7c22');
const JACKFRUIT_GOLD = srgbHexToLinear('#9a962e');

const SOURSOP_DARK = srgbHexToLinear('#24561e');
const SOURSOP_MID = srgbHexToLinear('#467a2a');

const STARFRUIT_LIME = srgbHexToLinear('#88a81c');
const STARFRUIT_GOLD = srgbHexToLinear('#e0b618');

const COFFEE_CHERRY_RED = srgbHexToLinear('#b2141a');
const COFFEE_CHERRY_DEEP = srgbHexToLinear('#680810');
const COFFEE_CHERRY_AMBER = srgbHexToLinear('#d46c18');

const STEM_WOODY = srgbHexToLinear('#4a331e');
const STEM_GREEN = srgbHexToLinear('#36601e');
const CALYX_GREEN = srgbHexToLinear('#2a5c18');
const CALYX_DRY = srgbHexToLinear('#332417');
const FRUIT_LEAF_BASE = srgbHexToLinear('#215818');
const FRUIT_LEAF_TIP = srgbHexToLinear('#478028');

/** Curved multi-segment fruiting spur / peduncle connecting a twig cleanly to the fruit's top recess. */
function appendCurvedStem(
  mesh: PlantMeshBuffers<string>,
  curve: CubicBezierCurve,
  r0: number,
  r1: number,
  color: Vector3Tuple,
  windWeight: number,
  rings: number,
): void {
  const sides = 5;
  const start = mesh.positions.length / 3;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const center = sampleCubicBezier(curve, t);
    const next = sampleCubicBezier(curve, Math.min(1, t + 0.05));
    const prev = sampleCubicBezier(curve, Math.max(0, t - 0.05));
    const frame = createOrthonormalBasis(subtractVectors(next, prev));
    const r = r0 + (r1 - r0) * t;
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const n = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      appendMeshVertex(mesh, addVectors(center, scaleVector(n, r)), n, s / sides, t, color, windWeight);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

/** 5-pointed botanical calyx star button (bright green for orange/lemon, dried brown for apple bottom). */
function appendCalyxStar(
  mesh: PlantMeshBuffers<string>,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  outerRadius: number,
  thickness: number,
  color: Vector3Tuple,
  windWeight: number,
  yaw: number,
): void {
  const frame = createOrthonormalBasis(axis, yaw);
  const petals = 5;
  const steps = petals * 2;
  const cIdx = appendMeshVertex(
    mesh,
    addVectors(center, scaleVector(frame.forward, thickness)),
    frame.forward,
    0.5,
    0.5,
    scaleVector(color, 1.08),
    windWeight,
  );
  const rimStart = mesh.positions.length / 3;
  for (let i = 0; i <= steps; i++) {
    const a = (TAU * (i % steps)) / steps;
    const isPoint = i % 2 === 0;
    const r = outerRadius * (isPoint ? 1.0 : 0.44);
    const lift = isPoint ? -thickness * 0.25 : thickness * 0.35;
    const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
    const p = addVectors(center, addVectors(scaleVector(radial, r), scaleVector(frame.forward, lift)));
    const n = normalizeVector(addVectors(scaleVector(frame.forward, 0.78), scaleVector(radial, 0.36)), 1e-9);
    appendMeshVertex(mesh, p, n, 0.5 + 0.4 * Math.cos(a), 0.5 + 0.4 * Math.sin(a), color, windWeight);
  }
  for (let i = 0; i < steps; i++) {
    mesh.indices.push(cIdx, rimStart + i, rimStart + i + 1);
  }
}

/** Sculpted small solid 3D botanical leaf paired at the fruit's stem node for unmistakable orchard realism. */
function appendFruitAccentLeaf(
  mesh: PlantMeshBuffers<string>,
  base: Vector3Tuple,
  dir: Vector3Tuple,
  length: number,
  width: number,
  windWeight: number,
): void {
  const forward = normalizeVector(dir, 1e-9);
  const side = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]), 1e-9);
  const up = normalizeVector(crossProduct(side, forward), 1e-9);
  const start = mesh.positions.length / 3;
  const segsL = 3;
  const segsW = 2;

  for (let i = 0; i <= segsL; i++) {
    const v = i / segsL;
    const halfW = width * 0.5 * Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.78));
    const arch = length * (0.16 * Math.sin(Math.PI * v) - 0.14 * v * v);
    const col = mixVectors(FRUIT_LEAF_BASE, FRUIT_LEAF_TIP, v);
    for (let j = 0; j <= segsW; j++) {
      const u = j / segsW;
      const wOff = (u - 0.5) * 2 * halfW;
      const vCup = Math.abs(u - 0.5) * width * 0.14;
      const p = addVectors(
        addVectors(base, scaleVector(forward, length * v)),
        addVectors(scaleVector(side, wOff), scaleVector(up, arch + vCup)),
      );
      const n = normalizeVector(addVectors(up, scaleVector(side, (u - 0.5) * 0.35)), 1e-9);
      appendMeshVertex(mesh, p, n, u, v, col, windWeight);
    }
  }
  appendQuadGridIndices(mesh, start, segsL, segsW);
  const backStart = mesh.positions.length / 3;
  for (let k = start; k < backStart; k++) {
    const p: Vector3Tuple = [mesh.positions[k * 3]!, mesh.positions[k * 3 + 1]!, mesh.positions[k * 3 + 2]!];
    const n: Vector3Tuple = [-mesh.normals[k * 3]!, -mesh.normals[k * 3 + 1]!, -mesh.normals[k * 3 + 2]!];
    const c: Vector3Tuple = [
      mesh.colors[k * 3]! * 0.84,
      mesh.colors[k * 3 + 1]! * 0.84,
      mesh.colors[k * 3 + 2]! * 0.84,
    ];
    appendMeshVertex(mesh, p, n, mesh.uvs[k * 2]!, mesh.uvs[k * 2 + 1]!, c, windWeight);
  }
  const stride = segsW + 1;
  for (let i = 0; i < segsL; i++) {
    for (let j = 0; j < segsW; j++) {
      const a = backStart + i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      mesh.indices.push(a, c, b, b, c, d);
    }
  }
}

/** Evaluates sculpted local surface coordinates (lx, ly, lz) for all 21 orchard fruit species. */
function evaluateFruitSurface(
  species: OrchardSpecies,
  v: number,
  phi: number,
  baseRadius: number,
): [number, number, number] {
  const theta = v * Math.PI;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  if (species === 'apple') {
    const shoulder = 0.86 + 0.24 * Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.72)) + 0.10 * v;
    const crownLobes = 1 + 0.045 * Math.cos(5 * phi) * Math.pow(sinT, 1.3);
    const r = baseRadius * sinT * shoulder * crownLobes;
    let y = -cosT * baseRadius * 0.96;
    if (v > 0.76) {
      const k = (v - 0.76) / 0.24;
      y -= baseRadius * 0.34 * k * k;
    }
    if (v < 0.22) {
      const k = (0.22 - v) / 0.22;
      y += baseRadius * 0.22 * k * k;
    }
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'orange') {
    const pebble = 1 + 0.014 * Math.sin(phi * 11 + v * 26) * Math.cos(phi * 7 - v * 19) * sinT;
    const r = baseRadius * sinT * 1.03 * pebble;
    let y = -cosT * baseRadius * 0.92;
    if (v < 0.14) {
      const k = (0.14 - v) / 0.14;
      y += baseRadius * 0.09 * k * k;
    }
    if (v > 0.88) {
      const k = (v - 0.88) / 0.12;
      y -= baseRadius * 0.06 * k * k;
    }
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'lemon') {
    const body = Math.pow(sinT, 1.12) * 0.82;
    const bottomUmbo = Math.exp(-Math.pow((v - 0.08) / 0.075, 2)) * 0.19;
    const topCollar = Math.exp(-Math.pow((v - 0.91) / 0.07, 2)) * 0.13;
    const r = baseRadius * (body + bottomUmbo + topCollar) * (1 + 0.015 * Math.cos(phi * 9 + v * 18) * sinT);
    const y = (-cosT * 1.38 - Math.pow(1 - v, 5) * 0.22 + Math.pow(v, 5) * 0.12) * baseRadius;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'mango') {
    const belly = 0.62 + 0.50 * Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.66));
    const ovalR = baseRadius * sinT * belly;
    const rx = ovalR * 1.06;
    const ry = ovalR * 0.82;
    const spineShiftX = baseRadius * (0.28 * Math.pow(1 - v, 1.9) - 0.14 * Math.sin(Math.PI * Math.pow(v, 0.7)));
    const y = -cosT * baseRadius * 1.48;
    return [Math.cos(phi) * rx + spineShiftX, Math.sin(phi) * ry, y];
  }

  if (species === 'peach' || species === 'plum-tree') {
    const isPlum = species === 'plum-tree';
    const taper = 0.84 + 0.24 * Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.72));
    const cleftAngle = Math.sin(phi * 0.5);
    const sutureGroove = 1 - (isPlum ? 0.14 : 0.19) * Math.exp(-cleftAngle * cleftAngle * 18) * Math.pow(sinT, 0.85);
    const r = baseRadius * sinT * taper * sutureGroove;
    let y = -cosT * baseRadius * (isPlum ? 1.14 : 1.02);
    if (!isPlum && v < 0.20) {
      const k = (0.20 - v) / 0.20;
      y -= baseRadius * 0.12 * k * k;
    }
    if (v > 0.78) {
      const k = (v - 0.78) / 0.22;
      y -= baseRadius * 0.22 * k * k;
    }
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'pear-tree' || species === 'fig-tree') {
    // Classic narrow neck above, plump rounded belly below
    const isFig = species === 'fig-tree';
    const pyriform = 0.42 + 0.72 * Math.pow(1 - v, 0.65);
    const r = baseRadius * sinT * pyriform;
    const y = -cosT * baseRadius * (isFig ? 1.24 : 1.38);
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'starfruit-tree') {
    // Crisp 5-winged starfruit (Carambola) ribs
    const ribs = 0.72 + 0.44 * Math.pow(0.5 + 0.5 * Math.cos(5 * phi), 1.45);
    const r = baseRadius * sinT * ribs;
    const y = -cosT * baseRadius * 1.42;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'cocoa-tree') {
    // 10-furrowed pointed cauliflorous cocoa pod
    const furrows = 1 + 0.14 * Math.cos(10 * phi) * Math.pow(sinT, 0.75);
    const tipTaper = 0.72 + 0.36 * Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.75));
    const r = baseRadius * sinT * tipTaper * furrows;
    const y = -cosT * baseRadius * 1.88;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'cupuacu-tree') {
    // Elongated velvety cylindrical-oval pod
    const body = Math.pow(sinT, 0.76);
    const r = baseRadius * body * 0.88;
    const y = -cosT * baseRadius * 1.72;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'durian-tree') {
    // Spiky oblong ovoid fruit
    const spikes = 1 + 0.16 * Math.pow(Math.max(0, Math.sin(10 * phi) * Math.sin(14 * v)), 1.6) * sinT;
    const r = baseRadius * sinT * spikes * 0.96;
    const y = -cosT * baseRadius * 1.24;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'soursop-tree') {
    // Curved heart-oval with soft recurved dermal projections
    const bump = 1 + 0.08 * Math.pow(Math.max(0, Math.cos(9 * phi + v * 16)), 2) * sinT;
    const r = baseRadius * sinT * (0.76 + 0.28 * Math.pow(v, 0.65)) * bump;
    const shiftX = baseRadius * 0.24 * Math.pow(1 - v, 1.8);
    const y = -cosT * baseRadius * 1.46;
    return [Math.cos(phi) * r + shiftX, Math.sin(phi) * r * 0.92, y];
  }

  if (species === 'jackfruit-tree') {
    // Huge lumpy ovoid aggregate cauliflorous fruit
    const tubercles = 1 + 0.055 * Math.sin(phi * 14 + v * 12) * Math.cos(phi * 8 - v * 18) * sinT;
    const r = baseRadius * sinT * 0.92 * tubercles;
    const y = -cosT * baseRadius * 1.56;
    return [Math.cos(phi) * r, Math.sin(phi) * r * 0.96, y];
  }

  if (species === 'breadfruit-tree') {
    const pebble = 1 + 0.035 * Math.sin(phi * 12 + v * 18) * sinT;
    const r = baseRadius * sinT * 1.02 * pebble;
    const y = -cosT * baseRadius * 1.14;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'pequi-tree') {
    const lobes = 1 + 0.11 * Math.cos(3 * phi) * sinT;
    const r = baseRadius * sinT * 1.04 * lobes;
    const y = -cosT * baseRadius * 0.96;
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  if (species === 'lychee-tree' || species === 'coffee-tree') {
    const isCoffee = species === 'coffee-tree';
    const bump = isCoffee ? 1 : 1 + 0.05 * Math.sin(14 * phi + 18 * v) * sinT;
    const r = baseRadius * sinT * 0.96 * bump;
    const y = -cosT * baseRadius * (isCoffee ? 1.18 : 1.06);
    return [Math.cos(phi) * r, Math.sin(phi) * r, y];
  }

  // Jabuticaba, walnut-tree, fallback: glossy plump spherical-oblate drupe/berry
  const r = baseRadius * sinT * 1.02;
  const y = -cosT * baseRadius * 0.96;
  return [Math.cos(phi) * r, Math.sin(phi) * r, y];
}

/** Evaluates botanical skin vertex color per species with realistic striping, blush, and micro-variation. */
function evaluateFruitColor(
  species: OrchardSpecies,
  v: number,
  phi: number,
  ripeness: number,
  shade: number,
): Vector3Tuple {
  const sinT = Math.sin(v * Math.PI);
  const sunCheek = clamp((0.5 + 0.5 * Math.cos(phi - 0.45)) * sinT, 0, 1);

  let col: Vector3Tuple;
  if (species === 'apple') {
    const stripes = 0.5 + 0.5 * Math.sin(phi * 11 + Math.sin(v * 7) * 1.4);
    col = mixVectors(APPLE_RED_DEEP, APPLE_CRIMSON, 0.35 + 0.65 * stripes);
    col = mixVectors(col, APPLE_SCARLET, sunCheek * 0.52);
    const goldPatch = clamp((0.5 - 0.5 * Math.cos(phi - 0.45)) * Math.sin(Math.PI * clamp(v * 1.1, 0, 1)), 0, 1);
    col = mixVectors(col, APPLE_GOLD_BLUSH, goldPatch * (0.26 + 0.18 * (1 - ripeness)));
    if (v > 0.80) {
      col = mixVectors(col, APPLE_RUSSET, clamp((v - 0.80) / 0.18, 0, 1) * 0.72);
    }
    const fleck = Math.sin(phi * 23 + v * 37) * Math.cos(phi * 17 - v * 29);
    if (fleck > 0.82) col = mixVectors(col, APPLE_LENTICEL, 0.24);
  } else if (species === 'orange') {
    col = mixVectors(ORANGE_DEEP, ORANGE_MID, smoothstep(0.12, 0.85, v));
    col = mixVectors(col, ORANGE_BRIGHT, sunCheek * 0.58);
    const pore = 0.96 + 0.08 * (0.5 + 0.5 * Math.sin(phi * 13 + v * 29));
    col = scaleVector(col, pore);
  } else if (species === 'lemon') {
    col = mixVectors(LEMON_DEEP, LEMON_VIVID, smoothstep(0.15, 0.82, v));
    col = mixVectors(col, LEMON_BRIGHT, sunCheek * 0.50);
    if (v < 0.16) {
      col = mixVectors(col, LEMON_LIME_TIP, clamp((0.16 - v) / 0.16, 0, 1) * 0.52);
    } else if (v > 0.86) {
      col = mixVectors(col, LEMON_LIME_TIP, clamp((v - 0.86) / 0.14, 0, 1) * 0.45);
    }
  } else if (species === 'mango') {
    const cheekBroad = clamp(0.5 + 0.5 * Math.cos(phi), 0, 1);
    const upperCrown = smoothstep(0.32, 0.78, v);
    col = mixVectors(MANGO_GREEN, MANGO_LIME, smoothstep(0.06, 0.36, v));
    col = mixVectors(col, MANGO_GOLD, smoothstep(0.20, 0.58, v) * (0.68 + 0.32 * cheekBroad));
    const rubyBlush = clamp(upperCrown * (0.48 + 0.52 * cheekBroad) + smoothstep(0.18, 0.62, v) * Math.pow(cheekBroad, 1.4) * 0.42, 0, 1);
    col = mixVectors(col, MANGO_RUBY, rubyBlush * (0.76 + 0.20 * ripeness));
  } else if (species === 'peach') {
    const cheekBroad = clamp(0.5 + 0.5 * Math.cos(phi), 0, 1);
    col = mixVectors(PEACH_CREAM, PEACH_APRICOT, smoothstep(0.08, 0.68, v));
    col = mixVectors(col, PEACH_ROSE, clamp(cheekBroad * 0.72 + smoothstep(0.42, 0.94, v) * 0.36, 0, 1));
    col = mixVectors(col, PEACH_CRIMSON, Math.pow(cheekBroad, 1.35) * smoothstep(0.30, 0.90, v) * 0.76);
  } else if (species === 'pear-tree') {
    col = mixVectors(PEAR_GREEN, PEAR_GOLD, smoothstep(0.18, 0.84, v));
    col = mixVectors(col, PEAR_BLUSH, sunCheek * 0.42);
  } else if (species === 'plum-tree') {
    col = mixVectors(PLUM_DEEP, PLUM_BLOOM, smoothstep(0.14, 0.85, v));
    col = mixVectors(col, PLUM_CRIMSON, sunCheek * 0.36);
  } else if (species === 'fig-tree') {
    col = mixVectors(FIG_DARK, FIG_VIOLET, smoothstep(0.10, 0.72, v));
    if (v > 0.74) col = mixVectors(col, FIG_NECK, clamp((v - 0.74) / 0.24, 0, 1) * 0.78);
  } else if (species === 'durian-tree') {
    col = mixVectors(DURIAN_OLIVE, DURIAN_OCHRE, 0.35 + 0.55 * sunCheek);
  } else if (species === 'lychee-tree') {
    const bump = 0.5 + 0.5 * Math.sin(14 * phi + 18 * v);
    col = mixVectors(LYCHEE_RUBY, LYCHEE_ROSE, 0.35 + 0.50 * bump);
  } else if (species === 'breadfruit-tree') {
    col = mixVectors(BREADFRUIT_LIME, BREADFRUIT_CHARTREUSE, smoothstep(0.15, 0.85, v));
  } else if (species === 'walnut-tree') {
    col = mixVectors(WALNUT_HULL, WALNUT_RUSSET, ripeness * 0.35);
  } else if (species === 'cocoa-tree') {
    const basePod = ripeness < 0.28 ? COCOA_LIME : ripeness < 0.62 ? COCOA_GOLD : COCOA_CRIMSON;
    const ridgeShade = 0.82 + 0.24 * (0.5 + 0.5 * Math.cos(10 * phi));
    col = scaleVector(basePod, ridgeShade);
  } else if (species === 'cupuacu-tree') {
    col = mixVectors(CUPUACU_BROWN, CUPUACU_VELVET, smoothstep(0.2, 0.8, v));
  } else if (species === 'pequi-tree') {
    col = mixVectors(PEQUI_OLIVE, PEQUI_GOLD, sunCheek * 0.45);
  } else if (species === 'jackfruit-tree') {
    col = mixVectors(JACKFRUIT_GREEN, JACKFRUIT_GOLD, 0.30 + 0.50 * sunCheek);
  } else if (species === 'soursop-tree') {
    col = mixVectors(SOURSOP_DARK, SOURSOP_MID, 0.35 + 0.50 * smoothstep(0.2, 0.85, v));
  } else if (species === 'starfruit-tree') {
    const wingGlow = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(5 * phi));
    col = mixVectors(STARFRUIT_LIME, STARFRUIT_GOLD, wingGlow * (0.65 + 0.35 * ripeness));
  } else if (species === 'coffee-tree') {
    col = ripeness < 0.16 ? COFFEE_CHERRY_AMBER : mixVectors(COFFEE_CHERRY_DEEP, COFFEE_CHERRY_RED, 0.45 + 0.55 * sunCheek);
  } else {
    if (ripeness < 0.06) {
      col = mixVectors(JABUTICABA_UNRIPE_GREEN, JABUTICABA_UNRIPE_RED, smoothstep(0.2, 0.85, v));
    } else if (ripeness < 0.14) {
      col = mixVectors(JABUTICABA_UNRIPE_RED, JABUTICABA_PLUM, smoothstep(0.2, 0.85, v));
    } else {
      col = mixVectors(JABUTICABA_BLACK, JABUTICABA_AUBERGINE, smoothstep(0.15, 0.85, v));
      col = mixVectors(col, JABUTICABA_PLUM, sunCheek * 0.28);
    }
    if (v > 0.90) {
      col = mixVectors(col, JABUTICABA_CALYX_DOT, clamp((v - 0.90) / 0.10, 0, 1) * 0.60);
    }
  }

  return scaleVector(col, clamp(shade * (0.86 + 0.20 * v), 0.50, 1.08));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** High-detail sculpted 3D fruit mesh with analytical finite-difference surface normals & species anatomy. */
function appendSculptedFruit(
  mesh: PlantMeshBuffers<string>,
  species: OrchardSpecies,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  baseRadius: number,
  yaw: number,
  ripeness: number,
  shade: number,
  windWeight: number,
  lod: 0 | 1 | 2,
): void {
  const frame = createOrthonormalBasis(axis, yaw);
  const isDenseSmall = species === 'jabuticaba' || species === 'coffee-tree' || species === 'lychee-tree';
  const latSteps = lod === 0 ? (isDenseSmall ? 7 : 12) : lod === 1 ? 7 : 5;
  const lonSteps = lod === 0 ? (isDenseSmall ? 8 : 14) : lod === 1 ? 8 : 6;
  const start = mesh.positions.length / 3;
  const epsV = 0.015;
  const epsPhi = 0.04;

  const toWorld = (lx: number, ly: number, lz: number): Vector3Tuple =>
    addVectors(
      center,
      addVectors(
        scaleVector(frame.right, lx),
        addVectors(scaleVector(frame.up, ly), scaleVector(frame.forward, lz)),
      ),
    );

  for (let lat = 0; lat <= latSteps; lat++) {
    const v = lat / latSteps;
    for (let lon = 0; lon <= lonSteps; lon++) {
      const u = lon / lonSteps;
      const phi = (TAU * (lon % lonSteps)) / lonSteps;
      const [lx, ly, lz] = evaluateFruitSurface(species, v, phi, baseRadius);
      const point = toWorld(lx, ly, lz);

      const v0 = clamp(v - epsV, 0.002, 0.998);
      const v1 = clamp(v + epsV, 0.002, 0.998);
      const pV0 = evaluateFruitSurface(species, v0, phi, baseRadius);
      const pV1 = evaluateFruitSurface(species, v1, phi, baseRadius);
      const pP0 = evaluateFruitSurface(species, clamp(v, 0.02, 0.98), phi - epsPhi, baseRadius);
      const pP1 = evaluateFruitSurface(species, clamp(v, 0.02, 0.98), phi + epsPhi, baseRadius);

      const dV: Vector3Tuple = [pV1[0] - pV0[0], pV1[1] - pV0[1], pV1[2] - pV0[2]];
      const dP: Vector3Tuple = [pP1[0] - pP0[0], pP1[1] - pP0[1], pP1[2] - pP0[2]];
      const localN = crossProduct(dP, dV);
      const localLen = Math.hypot(localN[0], localN[1], localN[2]);
      let normal: Vector3Tuple;
      if (localLen > 1e-7) {
        const nx = localN[0] / localLen;
        const ny = localN[1] / localLen;
        const nz = localN[2] / localLen;
        normal = normalizeVector(
          addVectors(
            scaleVector(frame.right, nx),
            addVectors(scaleVector(frame.up, ny), scaleVector(frame.forward, nz)),
          ),
          1e-9,
        );
      } else {
        normal = v > 0.5 ? frame.forward : scaleVector(frame.forward, -1);
      }

      const color = evaluateFruitColor(species, v, phi, ripeness, shade);
      appendMeshVertex(mesh, point, normal, u, v, color, windWeight);
    }
  }
  appendQuadGridIndices(mesh, start, latSteps, lonSteps);
}

/** Appends species-authentic sculpted 3D fruits (twig-anchored crown fruits or cauliflorous trunk berries/pods). */
export function appendOrchardFruits(
  mesh: PlantMeshBuffers<string>,
  species: OrchardSpecies,
  anchors: readonly OrchardFruitAnchor[],
  recipe: TreeRecipe,
): number {
  if (species === 'acai-tree') return 0; // Açaí panicles are emitted directly by palm-tree.ts on the palm crownshaft
  const parameters = recipe.parameters;
  if (parameters.health === 'dead' || parameters.bloomStage === 'bare') return 0;
  if (parameters.season === 'winter' && !EVERGREEN_ORCHARD.has(species)) return 0;

  const lod = recipe.lod;
  const ageScale = parameters.age === 'young' ? 0.67 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const scaleFactor = clamp((parameters.flowerScale ?? 1) * (lod === 2 ? 1.16 : 1), 0.65, 1.8);
  const density = clamp(parameters.leafDensity ?? 0.9, 0.1, 1.2);
  let placed = 0;

  if (species === 'jabuticaba') {
    const trunkAnchors = anchors.filter(a => a.isTrunk);
    const step = lod === 0 ? 1 : lod === 1 ? 2 : 3;
    const berryBaseR = height * 0.0112 * scaleFactor;

    for (let i = 0; i < trunkAnchors.length; i += step) {
      const anchor = trunkAnchors[i]!;
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `jabuticaba-${anchor.id}-${i}`));
      if (rng() > density * 0.98) continue;
      const cushionCount = lod === 0 ? 3 : lod === 1 ? 2 : 1;
      for (let c = 0; c < cushionCount; c++) {
        const patchTheta = rng() * TAU;
        const patchYCenter = (rng() - 0.5) * 0.44;
        const berriesInCushion = lod === 0 ? 5 + Math.floor(rng() * 5) : lod === 1 ? 4 : 2;
        for (let b = 0; b < berriesInCushion; b++) {
          const theta = patchTheta + (rng() - 0.5) * 0.95;
          const yOff = patchYCenter + (rng() - 0.5) * 0.24;
          const berryR = berryBaseR * (0.74 + rng() * 0.40);
          const radial = anchor.radius + berryR * 0.62;
          const pos: Vector3Tuple = [
            anchor.position[0] + Math.cos(theta) * radial,
            anchor.position[1] + yOff,
            anchor.position[2] + Math.sin(theta) * radial,
          ];
          const axis = normalizeVector([Math.cos(theta), 0.15 + (rng() - 0.5) * 0.3, Math.sin(theta)], 1e-9);
          appendSculptedFruit(
            mesh,
            'jabuticaba',
            pos,
            axis,
            berryR,
            rng() * TAU,
            rng(),
            0.90 + rng() * 0.16,
            0.03,
            lod,
          );
          placed++;
        }
      }
    }
    return placed;
  }

  if (species === 'cocoa-tree' || species === 'jackfruit-tree') {
    // True cauliflory along trunk & stout scaffold anchors: hanging large cocoa pods or massive jackfruits
    const isJackfruit = species === 'jackfruit-tree';
    const trunkAnchors = anchors.filter(a => a.isTrunk);
    const step = lod === 0 ? 1 : lod === 1 ? 2 : 3;
    const baseR = height * (isJackfruit ? 0.044 : 0.024) * scaleFactor;

    for (let i = 0; i < trunkAnchors.length; i += step) {
      const anchor = trunkAnchors[i]!;
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${species}-${anchor.id}-${i}`));
      if (rng() > density * 0.94) continue;
      const podsHere = isJackfruit ? (lod === 0 && rng() < 0.45 ? 2 : 1) : lod === 0 ? 2 : 1;
      for (let p = 0; p < podsHere; p++) {
        const theta = rng() * TAU;
        const r = baseR * (0.86 + rng() * 0.28);
        const radial = anchor.radius + r * 0.95;
        const attachPt: Vector3Tuple = [
          anchor.position[0] + Math.cos(theta) * anchor.radius,
          anchor.position[1] + (rng() - 0.5) * 0.22,
          anchor.position[2] + Math.sin(theta) * anchor.radius,
        ];
        const podCenter: Vector3Tuple = [
          anchor.position[0] + Math.cos(theta) * radial,
          attachPt[1] - r * (isJackfruit ? 1.85 : 2.10),
          anchor.position[2] + Math.sin(theta) * radial,
        ];
        const podTop: Vector3Tuple = [podCenter[0], podCenter[1] + r * (isJackfruit ? 1.48 : 1.78), podCenter[2]];
        if (lod < 2) {
          appendCurvedStem(
            mesh,
            [attachPt, podTop, podTop, podTop],
            Math.max(0.008, r * 0.16),
            Math.max(0.006, r * 0.12),
            STEM_WOODY,
            0.04,
            3,
          );
        }
        const axis = normalizeVector([Math.cos(theta) * 0.18, 1, Math.sin(theta) * 0.18], 1e-9);
        appendSculptedFruit(mesh, species, podCenter, axis, r, rng() * TAU, rng(), 0.90 + rng() * 0.14, 0.04, lod);
        placed++;
      }
    }
    return placed;
  }

  // Crown-fruiting orchard trees
  const rawCrownAnchors = anchors.filter(a => !a.isTrunk);
  if (rawCrownAnchors.length === 0) return 0;

  let minY = Infinity;
  let maxY = -Infinity;
  for (const a of rawCrownAnchors) {
    if (a.position[1] < minY) minY = a.position[1];
    if (a.position[1] > maxY) maxY = a.position[1];
  }
  const spanY = Math.max(0.5, maxY - minY);
  const bandCount = 5;
  const bands: Array<Array<{ anchor: OrchardFruitAnchor; key: number }>> = Array.from({ length: bandCount }, () => []);
  for (const a of rawCrownAnchors) {
    const bIdx = Math.min(bandCount - 1, Math.max(0, Math.floor(((a.position[1] - minY) / spanY) * bandCount)));
    const key = createAssetRandom(deriveAssetSeed(recipe.seed, `orchard-order-${species}-${a.id}`))();
    bands[bIdx]!.push({ anchor: a, key });
  }
  for (const b of bands) b.sort((x, y) => x.key - y.key);

  const crownAnchors: OrchardFruitAnchor[] = [];
  const cursors = new Array<number>(bandCount).fill(0);
  const order = [4, 2, 0, 3, 1];
  while (crownAnchors.length < rawCrownAnchors.length) {
    let added = false;
    for (const bIdx of order) {
      const band = bands[bIdx]!;
      const cur = cursors[bIdx]!;
      if (cur < band.length) {
        crownAnchors.push(band[cur]!.anchor);
        cursors[bIdx] = cur + 1;
        added = true;
      }
    }
    if (!added) break;
  }

  const baseRadiusMap: Record<Exclude<OrchardSpecies, 'jabuticaba' | 'cocoa-tree' | 'jackfruit-tree' | 'acai-tree'>, number> = {
    apple: height * 0.032,
    orange: height * 0.033,
    lemon: height * 0.025,
    mango: height * 0.029,
    peach: height * 0.029,
    'durian-tree': height * 0.038,
    'lychee-tree': height * 0.019,
    'breadfruit-tree': height * 0.040,
    'fig-tree': height * 0.022,
    'pear-tree': height * 0.028,
    'plum-tree': height * 0.024,
    'walnut-tree': height * 0.022,
    'cupuacu-tree': height * 0.028,
    'pequi-tree': height * 0.027,
    'soursop-tree': height * 0.032,
    'starfruit-tree': height * 0.025,
    'coffee-tree': height * 0.017,
  };
  const fruitRadius = baseRadiusMap[species] * scaleFactor;
  const maxPerAnchor = species === 'lychee-tree' || species === 'coffee-tree' ? (lod === 0 ? 3 : 2) : lod === 0 ? 2 : 1;
  const maxCrownFruits = Math.max(8, Math.round((lod === 0 ? 44 : lod === 1 ? 24 : 12) * clamp(density, 0.25, 1.25)));
  const minFruitGap = fruitRadius * 2.1;
  const placedCenters: Vector3Tuple[] = [];
  const keepProb = clamp((lod === 0 ? 0.86 : lod === 1 ? 0.56 : 0.36) * density, 0.22, 0.96);

  for (let i = 0; i < crownAnchors.length && placed < maxCrownFruits; i++) {
    const anchor = crownAnchors[i]!;
    const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `orchard-${species}-${anchor.id}-${i}`));
    if (rng() > keepProb) continue;

    const twigDir = normalizeVector(anchor.direction, 1e-9);
    const radialHoriz = Math.hypot(anchor.position[0], anchor.position[2]);
    const outX = radialHoriz > 0.05 ? anchor.position[0] / radialHoriz : twigDir[0];
    const outZ = radialHoriz > 0.05 ? anchor.position[2] / radialHoriz : twigDir[2];
    const count = rng() < 0.52 ? maxPerAnchor : 1;

    for (let f = 0; f < count && placed < maxCrownFruits; f++) {
      const a = rng() * TAU;
      const fRad = fruitRadius * (0.88 + rng() * 0.26);
      const isLongDrop = species === 'mango' || species === 'cupuacu-tree' || species === 'soursop-tree' || species === 'durian-tree';
      const spurReach = isLongDrop
        ? fRad * (2.4 + rng() * 1.3)
        : species === 'orange' || species === 'lemon' || species === 'starfruit-tree'
          ? fRad * (2.2 + rng() * 1.3)
          : fRad * (1.4 + rng() * 1.1);
      const dropLen = isLongDrop
        ? fRad * (2.7 + rng() * 1.4)
        : species === 'apple' || species === 'pear-tree' || species === 'lemon'
          ? fRad * (1.45 + rng() * 0.65)
          : fRad * (1.15 + rng() * 0.50);

      const attachX = anchor.position[0] + (twigDir[0] * 0.45 + outX * 0.55) * spurReach + Math.cos(a) * fRad * 0.72;
      const attachY = anchor.position[1] + (rng() - 0.5) * fRad * 0.45;
      const attachZ = anchor.position[2] + (twigDir[2] * 0.45 + outZ * 0.55) * spurReach + Math.sin(a) * fRad * 0.72;

      const fruitCenter: Vector3Tuple = [attachX, attachY - dropLen, attachZ];
      if (
        placedCenters.some(
          c => Math.hypot(c[0] - fruitCenter[0], c[1] - fruitCenter[1], c[2] - fruitCenter[2]) < minFruitGap,
        )
      ) {
        continue;
      }
      placedCenters.push(fruitCenter);

      const topPoleOffset =
        species === 'mango' || species === 'soursop-tree'
          ? fRad * 1.42
          : species === 'cupuacu-tree'
            ? fRad * 1.66
            : species === 'lemon' || species === 'pear-tree' || species === 'starfruit-tree'
              ? fRad * 1.36
              : fRad * 0.88;
      const fruitTop: Vector3Tuple = [fruitCenter[0], fruitCenter[1] + topPoleOffset, fruitCenter[2]];
      const axis = normalizeVector([(rng() - 0.5) * 0.22, 1, (rng() - 0.5) * 0.22], 1e-9);
      const outwardYaw = Math.atan2(fruitCenter[2], fruitCenter[0]);
      const yaw = outwardYaw + (rng() - 0.5) * 0.9;
      const windW = clamp(0.28 + (anchor.position[1] / Math.max(1, height)) * 0.42, 0.1, 0.85);

      if (lod < 2) {
        const stemColor = species === 'orange' || species === 'lemon' || species === 'starfruit-tree' ? STEM_GREEN : STEM_WOODY;
        const midCurve: Vector3Tuple = [
          (anchor.position[0] + fruitTop[0]) * 0.5 + outX * fRad * 0.28,
          Math.max(anchor.position[1], fruitTop[1]) + fRad * 0.26,
          (anchor.position[2] + fruitTop[2]) * 0.5 + outZ * fRad * 0.28,
        ];
        appendCurvedStem(
          mesh,
          [anchor.position, midCurve, mixVectors(midCurve, fruitTop, 0.62), fruitTop],
          Math.max(0.0045, fRad * 0.12),
          Math.max(0.0032, fRad * 0.088),
          stemColor,
          windW * 0.85,
          isLongDrop ? 5 : 4,
        );
      }

      appendSculptedFruit(mesh, species, fruitCenter, axis, fRad, yaw, rng(), 0.92 + rng() * 0.14, windW, lod);

      if (lod === 0) {
        if (species === 'apple' || species === 'pear-tree') {
          const bottomRecess = addVectors(fruitCenter, scaleVector(axis, -fRad * 0.86));
          appendCalyxStar(mesh, bottomRecess, scaleVector(axis, -1), fRad * 0.28, fRad * 0.08, CALYX_DRY, windW, yaw);
          const leafDir = normalizeVector([Math.cos(yaw + 0.7), 0.32, Math.sin(yaw + 0.7)], 1e-9);
          appendFruitAccentLeaf(mesh, fruitTop, leafDir, fRad * 1.35, fRad * 0.82, windW);
        } else if (species === 'orange' || species === 'lemon' || species === 'starfruit-tree') {
          const calyxPos = addVectors(fruitCenter, scaleVector(axis, topPoleOffset));
          appendCalyxStar(mesh, calyxPos, axis, fRad * 0.38, fRad * 0.12, CALYX_GREEN, windW, yaw);
          const leafDir = normalizeVector([Math.cos(yaw), 0.24, Math.sin(yaw)], 1e-9);
          appendFruitAccentLeaf(mesh, calyxPos, leafDir, fRad * 1.25, fRad * 0.70, windW);
        } else if (species === 'peach' || species === 'plum-tree') {
          const leafDir = normalizeVector([Math.cos(yaw + 1.1), 0.26, Math.sin(yaw + 1.1)], 1e-9);
          appendFruitAccentLeaf(mesh, fruitTop, leafDir, fRad * 1.55, fRad * 0.56, windW);
        } else if (species === 'mango' || species === 'soursop-tree' || species === 'pequi-tree') {
          appendCalyxStar(mesh, fruitTop, axis, fRad * 0.26, fRad * 0.08, CALYX_GREEN, windW, yaw);
        }
      }

      placed++;
    }
  }
  return placed;
}

/** Appends iconic descending aerial prop roots from primary horizontal Banyan (Figueira) limbs cleanly into y = 0. */
export function appendBanyanAerialRoots(
  barkMesh: PlantMeshBuffers<string>,
  primaryLimbs: readonly CubicBezierCurve[],
  trunkRadius: number,
  lod: 0 | 1 | 2,
  random: (id: string) => () => number,
): void {
  const maxRoots = lod === 0 ? 18 : lod === 1 ? 11 : 6;
  let emitted = 0;

  for (let i = 0; i < primaryLimbs.length && emitted < maxRoots; i++) {
    const limb = primaryLimbs[i]!;
    const slots = lod === 0 ? [0.36, 0.58, 0.78] : lod === 1 ? [0.46, 0.72] : [0.56];
    for (let s = 0; s < slots.length && emitted < maxRoots; s++) {
      const rng = random(`banyan-aerial-${i}-${s}`);
      if (rng() > 0.86) continue;
      const top = sampleCubicBezier(limb, slots[s]!);
      const horizDist = Math.hypot(top[0], top[2]);
      // Keep aerial prop roots visibly outside the main trunk column so the colonnade reads unmistakably
      if (horizDist < trunkRadius * 1.8 || top[1] < 0.9) continue;

      const swayAngle = rng() * TAU;
      const swayAmt = trunkRadius * (0.26 + rng() * 0.36);
      const isSturdyPillar = s === 0 || rng() < 0.45;
      const rootRadius = Math.max(0.018, trunkRadius * (isSturdyPillar ? 0.18 + rng() * 0.08 : 0.09 + rng() * 0.06));
      const groundPoint: Vector3Tuple = [
        top[0] + Math.cos(swayAngle) * swayAmt * 0.45,
        0,
        top[2] + Math.sin(swayAngle) * swayAmt * 0.45,
      ];
      const curve: CubicBezierCurve = [
        groundPoint,
        [
          top[0] + Math.cos(swayAngle + 0.6) * swayAmt * 0.65,
          top[1] * 0.34,
          top[2] + Math.sin(swayAngle + 0.6) * swayAmt * 0.65,
        ],
        [
          top[0] - Math.cos(swayAngle) * swayAmt * 0.42,
          top[1] * 0.72,
          top[2] - Math.sin(swayAngle) * swayAmt * 0.42,
        ],
        [top[0], top[1] + rootRadius * 0.4, top[2]],
      ];

      appendOrganicWood(
        barkMesh,
        curve,
        rootRadius * 1.25,
        rootRadius * 0.86,
        lod === 0 ? 12 : lod === 1 ? 7 : 4,
        lod === 0 ? 8 : 6,
        {
          phase: swayAngle,
          twist: 0.42,
          barkScale: 1.0,
          flare: 0.55,
          rootExposure: 0.45,
          rootCount: 3,
        },
      );
      emitted++;
    }
  }
}

/** Appends iconic arched coastal aerial stilt/prop roots radiating from the lower Red Mangrove trunk cleanly to y = 0. */
export function appendMangroveStiltRoots(
  barkMesh: PlantMeshBuffers<string>,
  trunk: CubicBezierCurve,
  height: number,
  trunkRadius: number,
  lod: 0 | 1 | 2,
  random: (id: string) => () => number,
): void {
  const primaryCount = lod === 0 ? 14 : lod === 1 ? 9 : 6;
  const phase = random('mangrove-stilt-phase')() * TAU;

  for (let i = 0; i < primaryCount; i++) {
    const rng = random(`mangrove-stilt-${i}`);
    const tierFrac = i / Math.max(1, primaryCount - 1);
    const trunkT = 0.12 + tierFrac * 0.26 + (rng() - 0.5) * 0.03;
    const origin = sampleCubicBezier(trunk, clamp(trunkT, 0.10, 0.42));
    const angle = phase + (i * TAU) / primaryCount + (rng() - 0.5) * 0.32;
    // Higher stilts reach farther outward, forming the unmistakable interlocking coastal cage
    const reach =
      Math.max(trunkRadius * 2.4, height * (0.16 + tierFrac * 0.18)) * (0.86 + rng() * 0.30);
    const archPeakY = origin[1] * (0.82 + rng() * 0.18);
    const rootRadius = Math.max(0.018, trunkRadius * (0.28 - 0.08 * tierFrac) * (0.86 + rng() * 0.26));

    const mid1: Vector3Tuple = [
      origin[0] + Math.cos(angle) * reach * 0.42,
      archPeakY,
      origin[2] + Math.sin(angle) * reach * 0.42,
    ];
    const mid2: Vector3Tuple = [
      origin[0] + Math.cos(angle + (rng() - 0.5) * 0.14) * reach * 0.84,
      origin[1] * 0.44,
      origin[2] + Math.sin(angle + (rng() - 0.5) * 0.14) * reach * 0.84,
    ];
    const foot: Vector3Tuple = [
      origin[0] + Math.cos(angle) * reach,
      0,
      origin[2] + Math.sin(angle) * reach,
    ];
    const stiltCurve: CubicBezierCurve = [foot, mid2, mid1, origin];

    appendOrganicWood(
      barkMesh,
      stiltCurve,
      rootRadius * 0.84,
      rootRadius * 1.12,
      lod === 0 ? 12 : lod === 1 ? 8 : 5,
      lod === 0 ? 8 : 6,
      {
        phase: angle,
        twist: 0.28,
        barkScale: 1.0,
        flare: 0.22,
        rootExposure: 0.15,
        rootCount: 2,
      },
    );

    // Secondary forked prop root springing off the arch knee for authentic tangled coastal mangrove depth
    if (lod < 2 && i % 2 === 0) {
      const knee = sampleCubicBezier(stiltCurve, 0.56);
      const forkAngle = angle + (i % 4 === 0 ? 0.44 : -0.44) + (rng() - 0.5) * 0.18;
      const forkReach = reach * (0.48 + rng() * 0.22);
      const forkFoot: Vector3Tuple = [
        knee[0] + Math.cos(forkAngle) * forkReach,
        0,
        knee[2] + Math.sin(forkAngle) * forkReach,
      ];
      const forkCurve: CubicBezierCurve = [
        forkFoot,
        [knee[0] + Math.cos(forkAngle) * forkReach * 0.72, knee[1] * 0.46, knee[2] + Math.sin(forkAngle) * forkReach * 0.72],
        [knee[0] + Math.cos(forkAngle) * forkReach * 0.30, knee[1] * 0.90, knee[2] + Math.sin(forkAngle) * forkReach * 0.30],
        knee,
      ];
      appendOrganicWood(
        barkMesh,
        forkCurve,
        rootRadius * 0.56,
        rootRadius * 0.74,
        lod === 0 ? 8 : 5,
        6,
        {
          phase: forkAngle,
          twist: 0.22,
          barkScale: 1.0,
          flare: 0.14,
          rootExposure: 0,
          rootCount: 0,
        },
      );
    }
  }
}

