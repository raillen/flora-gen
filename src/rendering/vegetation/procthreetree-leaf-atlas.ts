import { evaluateLeafHalfWidth } from '../../core/botany/leaf-outline';
import type { LeafOutlineConfig } from '../../core/botany/leaf-outline';
import { clamp } from '../../core/geometry/vector';
import type { OrnamentalPreset, TreeParameters, TreeSeason, TreeSpecies } from '../../model/assets/tree';
import type { PbrPixelSet } from './pbr-engine';

type Rgb = [number, number, number];

export type SingleLeafAtlasKind =
  | 'oak'
  | 'maple'
  | 'fan'
  | 'round'
  | 'diamond'
  | 'lance'
  | 'ovate'
  | 'ellipse'
  | 'palmate'
  | 'bipinnate'
  | 'needle'
  | 'pine'
  | 'scale';

export interface SingleLeafPalette {
  base: Rgb;
  tip: Rgb;
  vein: Rgb;
  twig: Rgb;
}

const { abs, cos, exp, max, min, PI, pow, round, sin } = Math;

function sat(v: number): number {
  return clamp(v, 0, 1);
}

function smooth(x: number): number {
  return x * x * (3 - 2 * x);
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const f = sat(t);
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ];
}

function hash2i(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = smooth(fx);
  const sy = smooth(fy);
  const n00 = hash2i(x0, y0, seed);
  const n10 = hash2i(x0 + 1, y0, seed);
  const n01 = hash2i(x0, y0 + 1, seed);
  const n11 = hash2i(x0 + 1, y0 + 1, seed);
  return n00 + (n10 - n00) * sx + ((n01 + (n11 - n01) * sx) - (n00 + (n10 - n00) * sx)) * sy;
}

export function resolveSingleLeafAtlasKind(
  species: TreeSpecies,
  ornamental?: OrnamentalPreset,
): SingleLeafAtlasKind {
  if (ornamental) {
    if (
      ornamental === 'ipe-yellow'
      || ornamental === 'ipe-pink'
      || ornamental === 'ipe-purple'
      || ornamental === 'ipe-white'
      || ornamental === 'paineira'
    ) {
      return 'palmate';
    }
    if (ornamental === 'jacaranda' || ornamental === 'flamboyant' || ornamental === 'acacia') {
      return 'bipinnate';
    }
    if (ornamental === 'magnolia') return 'ellipse';
    return 'ovate';
  }

  switch (species) {
    case 'oak':
    case 'breadfruit-tree':
      return 'oak';
    case 'maple':
    case 'japanese-maple':
    case 'fig-tree':
      return 'maple';
    case 'ginkgo':
      return 'fan';
    case 'aspen':
      return 'round';
    case 'birch':
    case 'poplar':
      return 'diamond';
    case 'willow':
    case 'eucalyptus':
    case 'olive':
    case 'mango':
    case 'peach':
    case 'tea-tree':
    case 'giant-bamboo':
    case 'banksia':
    case 'durian-tree':
    case 'lychee-tree':
      return 'lance';
    case 'orange':
    case 'lemon':
    case 'rubber-tree':
    case 'cocoa-tree':
    case 'cupuacu-tree':
    case 'jackfruit-tree':
    case 'soursop-tree':
    case 'coffee-tree':
      return 'ellipse';
    case 'baobab':
    case 'kapok':
    case 'cecropia':
    case 'pequi-tree':
      return 'palmate';
    case 'umbrella-acacia':
    case 'brazilwood':
    case 'pau-ferro':
      return 'bipinnate';
    case 'pine':
    case 'scots-pine':
      return 'pine';
    case 'spruce':
    case 'cedar':
    case 'larch':
      return 'needle';
    case 'cypress':
    case 'araucaria':
    case 'sequoia':
      return 'scale';
    default:
      return 'ovate';
  }
}

interface LeafEvalSample {
  alpha: number;
  vein: number;
  isStem: boolean;
  tintBias: number;
}

/**
 * Evaluate ProcThreeTree's exact botanical single-leaf silhouette, petiole stem, and venation
 * in local tile coordinates: u ∈ [0, 1], v ∈ [0, 1] where v = 0 is the petiole base and v = 1 is the apex.
 */
function evaluateSingleLeaf(
  kind: SingleLeafAtlasKind,
  u: number,
  v: number,
  variant: number,
  customOutline: LeafOutlineConfig | undefined,
  speck: number,
  mottling: number,
  out: LeafEvalSample,
): void {
  const signed = (u - 0.5) * 2;
  const x = abs(signed);
  const side = signed < 0 ? -1 : 1;
  const f = (v - 0.115) / 0.875;
  const lobes = sin(PI * sat(f));
  const stem = x < 0.032 && v >= 0.004 && v < 0.32;

  out.isStem = false;
  out.tintBias = 0;

  // Custom Leaf Designer override from Studio UI
  if (customOutline) {
    const halfW = f > 0 && f < 1 ? evaluateLeafHalfWidth(customOutline, f, side) : 0;
    const insideBlade = f > 0 && f < 1 && x < halfW;
    out.alpha = insideBlade || stem ? 1 : 0;
    out.isStem = stem && !insideBlade;
    const rib = exp(-x * 62);
    const lateral = f - x * (0.24 + 0.06 * variant) + 0.015 * side;
    const dist = abs(lateral * 8 - round(lateral * 8));
    out.vein = rib + 0.68 * exp(-dist * 22) * (1 - 0.72 * x);
    return;
  }

  // Conifer shoots & scale sprays (ported from ProcThreeTree/src/foliage.js `needles`)
  if (kind === 'needle' || kind === 'pine' || kind === 'scale') {
    if (kind === 'scale') {
      const rows = 8;
      const rise = 0.34;
      const phase = (v - rise * x) * rows + side * 0.24;
      const row = round(phase);
      const reach = (0.78 + 0.10 * cos(row * 16 + variant)) * (1 - 0.04 * row);
      const overlap = abs(sin((x * 15 + v * 18) * PI));
      const width = (0.36 + 0.09 * overlap) * sat((reach - x) * 4);
      const centerAxis = x < 0.085 * (1 - v * 0.60) && v >= 0.004 && v < 0.96;
      const scaleLeaf = row >= 1 && row <= rows - 1 && abs(phase - row) < width;
      out.alpha = centerAxis || scaleLeaf ? 1 : 0;
      out.isStem = centerAxis && v < 0.16;
      out.vein = 0.44 * overlap + 0.34 * exp(-abs(phase - row) * 11);
      return;
    }

    const isPine = kind === 'pine';
    const pairs = isPine ? 9 : 14;
    const tuft = isPine ? 3 : 1;
    const rise = isPine ? 0.44 : 0.32;
    const stemEnd = 1 - rise * 0.92;
    const pitch = (stemEnd - 0.06) / pairs;
    const row =
      (v - 0.06 - rise * x - 0.035 * x * x * side - 0.025 * x * (1 - x) * sin(7 * v + variant)) / pitch
      + 0.16 * side;
    const cap = sat((v - stemEnd + pitch) / (1 - stemEnd + pitch));
    const angle = Math.atan2(x, cap);
    const fan = angle * (tuft === 1 ? 21 : 25) + 0.52 * sin(5 * angle + variant + side) + 0.28 * cap;
    const spike = round(fan / PI);
    const end = 0.84 + 0.11 * cos(4.9 * spike + variant + side) - 0.18 * x;
    const crown = cap > 0 && angle < 0.66 && cap < end && abs(sin(fan)) * cap < 0.60 * sat((end - cap) * 7);
    const woodyAxis = x < 0.040 * (1 - 0.62 * cap) && v >= 0.004 && v < 0.95;
    let alpha = crown || woodyAxis;
    let vein = 0;

    for (let j = 0; j < tuft; j++) {
      const k = (j + 0.5) / tuft - 0.5;
      const local = row + k * x * (tuft > 2 ? 1.95 : 1.05) + 0.18 * sin(v * 15 + side + variant) * x;
      const id = round(local);
      if (id < 0 || id >= pairs) continue;
      const jitter = sin(13.53 * id + 22.7 * j + variant + side);
      const length = (0.82 + 0.14 * jitter) * (0.68 + 0.32 * sin((PI * (id + 0.5)) / pairs));
      if (x > length) continue;
      const d = abs(local - id + 0.24 * jitter * x + 0.10 * sin(5.7 * id + variant));
      const width = (tuft === 1 ? 0.39 : 0.14) * sat((length - x) * 8 + 0.04);
      if (d < width) {
        alpha = true;
        vein = max(vein, 0.60 * (1 - d / width));
      }
    }
    out.alpha = alpha ? 1 : 0;
    out.isStem = woodyAxis && !crown && vein < 0.1;
    out.vein = vein + 0.42 * exp(-x * 52);
    return;
  }

  // Bipinnate compound leaf (Jacaranda / Flamboyant / Acacia — ported from `foliage.js` `broadleafSpray`)
  if (kind === 'bipinnate') {
    const pairs = 7;
    const pinnae = 9;
    const start = 0.11;
    const end = 0.78;
    const pitch = (end - start) / (pairs - 1);
    const along = (v - start - 0.15 * x - 0.02 * x * x) / pitch;
    const i = min(pairs - 1, max(0, round(along)));
    const age = i / max(1, pairs - 1);
    const reach = (0.93 - 0.28 * age * age) * (0.97 + 0.03 * sin(4.8 * i + variant + side));
    const t = x / reach;
    const d = abs(along - i);
    const axis = x < 0.026 && v >= 0.004 && v < 0.90;
    const apex = sat((v - end) / (0.97 - end));
    const tip = x < 0.16 * pow(sin(PI * apex), 0.62);
    let lateral = false;
    let vein = 0;
    if (t < 1 && d < 0.68) {
      const cell = t * (pinnae + 0.4) - 0.65 * d - 0.25;
      const distance = abs(cell - round(cell));
      const fraction = d / (0.46 - 0.16 * t * t);
      const w = (0.36 + 0.04 * sin(4 * cell + i + variant)) * pow(sin(PI * sat(fraction)), 0.52);
      lateral = d < 0.055 || (cell > -0.46 && cell < pinnae - 0.48 && fraction < 1 && distance < w);
      vein = 0.72 * exp(-d * 24) + 0.50 * exp(-distance * 18);
    }
    out.alpha = axis || tip || lateral ? 1 : 0;
    out.isStem = axis && !tip && !lateral;
    out.vein = axis || tip ? exp(-x * 52) : vein;
    return;
  }

  // Palmate 5-finger leaf (Ipês, Baobab, Paineira — ported from `maps.js:419-440`)
  if (kind === 'palmate') {
    const angle = Math.atan2(signed, (f - 0.17) * 1.50);
    const half = 2; // 5 leaflets
    const interval = 1.24 / half;
    const finger = max(-half, min(half, round(angle / interval)));
    const delta = angle - finger * interval;
    const length = 1.16 - (0.28 * abs(finger)) / half;
    const radius = Math.hypot(signed, (f - 0.17) * 1.50);
    const along = (radius * cos(delta)) / length;
    const across = radius * abs(sin(delta));
    const maxWidth = 0.205 * pow(sin(PI * sat(along)), 0.86) * (0.86 + along * 0.22);
    const blade = along > 0 && along < 1 && across < maxWidth;
    out.alpha = stem || blade ? 1 : 0;
    out.isStem = stem && !blade;
    out.vein = exp(-across * 88) + 0.38 * exp(-abs(sin(24 * along - across * 14)) * 8);
    return;
  }

  // Ginkgo notched dichotomous fan leaf (ported from `maps.js:396-417`)
  if (kind === 'fan') {
    const angle = Math.atan2(x * 0.88, f - 0.16);
    const radius = Math.hypot(x * 0.88, f - 0.16);
    const notch = (0.12 + 0.07 * variant) * exp(-x * 12) + 0.015 * sin(angle * 13 + side * variant);
    const rim = 0.82 + 0.014 * sin(angle * 39 + variant) - notch;
    const blade = angle < 1.34 - 0.04 * variant + 0.05 * side && radius < rim && f > 0.02;
    out.alpha = stem || blade ? 1 : 0;
    out.isStem = stem && !blade;
    const branch = abs(sin(angle * 17));
    const split = sat((radius - 0.16) * 3.6);
    out.vein =
      0.74 * exp(-abs(branch - 0.68 * split) * 9)
      + 0.40 * exp(-abs(abs(cos(angle * 34)) - 0.70 * sat((radius - 0.45) * 3.7)) * 9) * split;
    out.tintBias = 0.16 * radius;
    return;
  }

  // Maple 5-lobed palmate blade (ported from `maps.js:645-700`)
  if (kind === 'maple') {
    const dy = (f - 0.38) * 1.48;
    const angle = Math.atan2(signed, dy);
    const radial = Math.hypot(signed, dy);
    const lobeCount = 5;
    const a = angle * lobeCount;
    const sector = abs(((angle * lobeCount) / PI + 10.5) % 2 - 1);
    const wave = 1 - sector;
    const depth = 0.44;
    const basal = sat((-cos(angle) - 0.1) * 1.32);
    const web = sin(wave * PI);
    const lobe = pow(wave, 1.05) + web * (0.09 + 0.14 * cos(3.6 * a + side * 0.28));
    const reach = (0.96 - 0.08 * abs(sin(angle))) * (1 - basal * 0.46);
    const tooth = 0.026 * (sin(44 * angle + variant) + 0.46 * sin(88 * angle + side));
    const edge = reach * (1 - depth + depth * lobe) + tooth;
    const blade = f > 0.02 && f < 0.99 && radial < edge;
    out.alpha = stem || blade ? 1 : 0;
    out.isStem = stem && !blade;
    const line = abs(sin(a * 0.5)) * radial;
    const branch = abs(sin(radial * 25 - 6 * line));
    out.vein = 0.88 * exp(-line * 30) + 0.46 * exp(-branch * 11);
    return;
  }

  // Oak scalloped lobed blade (ported from `maps.js:259-282`)
  const rib = exp(-x * 64);
  const serration = 0.024 * sin(f * 36 * PI + variant * 1.7 + side * 0.4);
  let outline = 0;
  let lateral = f - x * (0.20 + 0.06 * variant) + 0.015 * side;
  let ribs = 9;

  if (kind === 'oak') {
    const scallop = cos((f - 0.115 * x) * PI * (9.2 + variant * 0.55) + 0.52 * side + 0.18 * sin(22 * f));
    outline =
      (0.76 + 0.17 * scallop - 0.036 * cos(2 * Math.acos(clamp(scallop, -1, 1))))
      * pow(lobes, 0.48)
      * (0.72 + 0.52 * f)
      + serration * 0.25;
    lateral = f - 0.148 * x + 0.017 * side;
    ribs = 7;
  } else if (kind === 'round') {
    outline = 0.92 * pow(lobes, 0.52) * (1.10 - 0.44 * f) + 0.024 * sin(f * 18 * PI * 2 + variant);
    ribs = 8;
  } else if (kind === 'diamond') {
    const peak = 0.36;
    const shape = f < peak ? pow(sat(f / peak), 0.72) : pow(sat((1 - f) / (1 - peak)), 0.88);
    outline = 0.88 * shape + 0.028 * abs(sin(f * 24 * PI + variant));
    ribs = 9;
  } else if (kind === 'lance') {
    outline = 0.86 * pow(lobes, 0.62) * (1.02 - 0.16 * f) + serration * 0.18;
    ribs = 14;
  } else if (kind === 'ellipse') {
    outline = 0.88 * pow(lobes, 0.56) * (0.98 + 0.08 * sin(PI * f));
    ribs = 10;
  } else {
    // Ovate (cherry, apple, banyan, jatoba, mangrove, quaresmeira, manaca, jabuticaba)
    outline = 0.89 * pow(lobes, 0.54) * (1.12 - 0.34 * f) + serration * 0.42;
    ribs = 10;
  }

  const blade = f > 0 && f < 1 && x < outline;
  out.alpha = blade || stem ? 1 : 0;
  out.isStem = stem && !blade;
  const dist = abs(lateral * ribs - round(lateral * ribs));
  const network = abs(sin(lateral * 135 - 30 * x + speck * 0.72 + 1.6 * mottling));
  out.vein = rib + 0.70 * exp(-dist * 22) * (1 - 0.76 * x) + 0.22 * exp(-network * 9);
}

/**
 * Generates a crisp 2×2 single-leaf PBR texture atlas ported from ProcThreeTree/src/maps.js.
 *
 * CRITICAL ORIENTATION:
 * Flora Gen uploads foliage maps with `flipY = true`, so pixel `(px, py)` maps to
 * WebGL UV `uvU = (px + 0.5) / size`, `uvV = 1 - (py + 0.5) / size`.
 * Every quadrant has its petiole stem centered at `localV = 0` and tip at `localV = 1`,
 * matching `procthreetree-canopy.ts` blade UVs (`y = 0` rooted on twig -> `y = 1` leaf tip).
 */
export function generateProcThreeTreeLeafAtlas(
  species: TreeSpecies,
  season: TreeSeason,
  health: TreeParameters['health'],
  palette: SingleLeafPalette,
  roughBase: number,
  size = 512,
  ornamental?: OrnamentalPreset,
  customOutline?: LeafOutlineConfig,
): PbrPixelSet {
  const total = size * size;
  const albedo = new Uint8ClampedArray(total * 4);
  const heights = new Float32Array(total);
  const roughness = new Float32Array(total);
  const ao = new Float32Array(total);
  const alphaMask = new Uint8Array(total);

  const kind = resolveSingleLeafAtlasKind(species, ornamental);
  const isAutumn =
    season === 'autumn'
    && kind !== 'pine'
    && kind !== 'scale'
    && (kind !== 'needle' || species === 'larch');
  const seed = species.charCodeAt(0) * 131 + (ornamental ? ornamental.charCodeAt(0) * 53 : 0);
  const petioleColor = mixRgb(palette.twig, palette.base, 0.38);
  const autumnRust: Rgb = mixRgb(palette.base, [0.58, 0.20, 0.06], 0.65);

  const sample: LeafEvalSample = { alpha: 0, vein: 0, isStem: false, tintBias: 0 };
  const margin = 2 / (size * 0.5);

  for (let py = 0; py < size; py++) {
    // Match Three.js `flipY = true`: top of image (`py = 0`) is `uvV = 1`, bottom (`py = size - 1`) is `uvV = 0`.
    const uvV = 1 - (py + 0.5) / size;
    const tileRow = uvV >= 0.5 ? 1 : 0;
    const v = uvV * 2 - tileRow;

    for (let px = 0; px < size; px++) {
      const uvU = (px + 0.5) / size;
      const tileCol = uvU >= 0.5 ? 1 : 0;
      const u = uvU * 2 - tileCol;
      const variant = tileCol + tileRow * 2;
      const idx = py * size + px;

      if (u < margin || u > 1 - margin || v < margin || v > 1 - margin) {
        roughness[idx] = roughBase;
        ao[idx] = 1;
        continue;
      }

      const mottled = valueNoise(u + variant * 1.7, v + variant * 2.3, 7, seed + 11);
      const mottling = valueNoise(u + variant * 3.1, v + variant * 1.3, 18, seed + 29);
      const speck = valueNoise(u + variant * 5.3, v + variant * 4.1, 42, seed + 67);
      const grain = hash2i(px, py, seed + 101) - 0.5;

      evaluateSingleLeaf(kind, u, v, variant, customOutline, speck, mottling, sample);
      if (sample.alpha <= 0) {
        roughness[idx] = roughBase;
        ao[idx] = 1;
        continue;
      }

      alphaMask[idx] = 1;
      const signed = (u - 0.5) * 2;
      const x = abs(signed);
      const f = sat((v - 0.115) / 0.875);
      const vein = clamp(sample.vein, 0, 1.35);
      const mottle = 0.12 * (mottled - 0.5) + 0.08 * (mottling - 0.5) + 0.05 * (speck - 0.5) + 0.03 * grain;
      const freckles = smooth(sat((0.46 * mottled + 0.38 * mottling + 0.16 * speck - 0.68) * 11)) * (health === 'dry' ? 0.55 : 0.24);

      // Blend base -> tip along blade length + raised pale veins + subtle variant shift.
      const tipMix = sat(sample.tintBias + 0.34 * v + 0.22 * vein + 0.06 * variant + 0.38 * mottle);
      let rgb = sample.isStem ? [...petioleColor] as Rgb : mixRgb(palette.base, palette.tip, tipMix);
      if (!sample.isStem && vein > 0.28) {
        rgb = mixRgb(rgb, palette.vein, clamp((vein - 0.28) * 0.42, 0, 0.48));
      }

      // Natural autumn color break unevenly between veins (ProcThreeTree/src/maps.js:757).
      if (isAutumn && !sample.isStem) {
        const ageBreak = smooth(sat(0.56 + mottle * 7.5 + (f - 0.58) * 0.62 + 0.32 * x - 1.35 * vein));
        rgb = mixRgb(rgb, autumnRust, ageBreak * 0.38);
      }

      // Organic micro-value & freckle modulation.
      const value = clamp(0.84 + 0.18 * f + mottle + 0.16 * vein - 0.22 * freckles, 0.45, 1.15);
      const p4 = idx * 4;
      albedo[p4] = round(clamp(rgb[0] * value, 0, 1) * 255);
      albedo[p4 + 1] = round(clamp(rgb[1] * value, 0, 1) * 255);
      albedo[p4 + 2] = round(clamp(rgb[2] * value, 0, 1) * 255);
      albedo[p4 + 3] = 255;

      // Height field: central midrib dome + raised secondary veins + subtle pillowing across lamina.
      heights[idx] = clamp(
        0.48 + 0.16 * (1 - x) + 0.14 * vein + 0.14 * mottle - 0.04 * freckles + 0.02 * sin(38 * x + f * 14),
        0,
        1,
      );
      roughness[idx] = clamp(roughBase - 0.10 * vein + 0.10 * grain + 0.14 * freckles, 0.24, 0.96);
      ao[idx] = clamp(0.82 + 0.18 * f - 0.18 * freckles, 0.42, 1);
    }
  }

  // Dilate opaque leaf RGB/height/roughness/AO 8px into transparent margins so mipmaps have ZERO black halo!
  let frontier = new Uint8Array(alphaMask);
  for (let pass = 0; pass < 8; pass++) {
    const next = new Uint8Array(frontier);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        if (frontier[idx] !== 0) continue;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let hSum = 0;
        let rgSum = 0;
        let aoSum = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= size) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= size || (dx === 0 && dy === 0)) continue;
            const nIdx = ny * size + nx;
            if (frontier[nIdx] === 0) continue;
            const n4 = nIdx * 4;
            rSum += albedo[n4]!;
            gSum += albedo[n4 + 1]!;
            bSum += albedo[n4 + 2]!;
            hSum += heights[nIdx]!;
            rgSum += roughness[nIdx]!;
            aoSum += ao[nIdx]!;
            count++;
          }
        }
        if (count > 0) {
          const p4 = idx * 4;
          albedo[p4] = round(rSum / count);
          albedo[p4 + 1] = round(gSum / count);
          albedo[p4 + 2] = round(bSum / count);
          heights[idx] = hSum / count;
          roughness[idx] = rgSum / count;
          ao[idx] = aoSum / count;
          next[idx] = 1;
        }
      }
    }
    frontier = next;
  }

  // Sobel normal map + scalar RGBA maps
  const normal = new Uint8ClampedArray(total * 4);
  const roughRgba = new Uint8ClampedArray(total * 4);
  const aoRgba = new Uint8ClampedArray(total * 4);
  const heightRgba = new Uint8ClampedArray(total * 4);
  const strength = 2.6 * (size / 512);

  for (let y = 0; y < size; y++) {
    const ym = max(0, y - 1);
    const yp = min(size - 1, y + 1);
    for (let x = 0; x < size; x++) {
      const xm = max(0, x - 1);
      const xp = min(size - 1, x + 1);
      const idx = y * size + x;

      const tl = heights[ym * size + xm]!;
      const t = heights[ym * size + x]!;
      const tr = heights[ym * size + xp]!;
      const l = heights[y * size + xm]!;
      const rVal = heights[y * size + xp]!;
      const bl = heights[yp * size + xm]!;
      const b = heights[yp * size + x]!;
      const br = heights[yp * size + xp]!;

      const dx = (tr + 2 * rVal + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);

      const p4 = idx * 4;
      normal[p4] = round(((-dx * invLen) * 0.5 + 0.5) * 255);
      normal[p4 + 1] = round(((dy * invLen) * 0.5 + 0.5) * 255);
      normal[p4 + 2] = round((invLen * 0.5 + 0.5) * 255);
      normal[p4 + 3] = 255;

      const rgByte = round(clamp(roughness[idx]!, 0, 1) * 255);
      roughRgba[p4] = rgByte;
      roughRgba[p4 + 1] = rgByte;
      roughRgba[p4 + 2] = rgByte;
      roughRgba[p4 + 3] = 255;

      const aoByte = round(clamp(ao[idx]!, 0, 1) * 255);
      aoRgba[p4] = aoByte;
      aoRgba[p4 + 1] = aoByte;
      aoRgba[p4 + 2] = aoByte;
      aoRgba[p4 + 3] = 255;

      const hByte = round(clamp(heights[idx]!, 0, 1) * 255);
      heightRgba[p4] = hByte;
      heightRgba[p4 + 1] = hByte;
      heightRgba[p4 + 2] = hByte;
      heightRgba[p4 + 3] = 255;
    }
  }

  return {
    size,
    albedo,
    normal,
    roughness: roughRgba,
    ao: aoRgba,
    height: heightRgba,
  };
}
