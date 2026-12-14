/**
 * Pure parametric botanical leaf silhouette & margin primitives.
 *
 * Zero DOM, zero Three.js dependencies.
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/leaf-design.js`),
 * authored in strict TypeScript for Flora Gen's procedural foliage & PBR leaf painters.
 */

export const LEAF_OUTLINE_SHAPES = [
  'ovate',
  'elliptic',
  'lanceolate',
  'cordate',
  'fiddle',
  'spoon',
  'bilobed',
  'mitten',
  'lobed',
] as const;

export type LeafOutlineShape = typeof LEAF_OUTLINE_SHAPES[number];

export const LEAF_MARGIN_STYLES = [
  'entire',
  'serrate',
  'double',
  'scalloped',
  'spiny',
  'wavy',
] as const;

export type LeafMarginStyle = typeof LEAF_MARGIN_STYLES[number];

export interface LeafOutlineConfig {
  readonly shape: LeafOutlineShape;
  readonly margin: LeafMarginStyle;
  /** Number of teeth/lobes along one side of the blade. Defaults to 10. */
  readonly toothCount?: number;
  /** Tooth/lobe indentation depth in [0, 0.45]. Defaults to 0.14. */
  readonly toothDepth?: number;
  /** Optional asymmetry shift for mitten / falcate blades in [-0.3, 0.3]. Defaults to 0. */
  readonly asymmetry?: number;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * Evaluates base half-width in [0, 1.15] at normalized blade length `t` in [0, 1]
 * (0 = petiole base, 1 = apex) and side sign (`+1` right, `-1` left).
 */
export function evaluateLeafBaseHalfWidth(
  shape: LeafOutlineShape,
  t: number,
  side: 1 | -1 = 1,
): number {
  if (t <= 0 || t >= 1) return 0;

  switch (shape) {
    case 'ovate':
      // Broadest below the midpoint (~0.35), tapering smoothly to an acute tip.
      return clamp(Math.sin(Math.PI * Math.pow(t, 0.72)) * (1.04 - 0.16 * t), 0, 1.08);
    case 'elliptic':
      // Classic symmetrical oval widest near 0.5.
      return clamp(Math.sin(Math.PI * Math.pow(t, 0.92)), 0, 1.02);
    case 'lanceolate':
      // Slender spear-like blade (willow, eucalyptus, peach).
      return clamp(Math.sin(Math.PI * Math.pow(t, 0.66)) * (0.48 - 0.10 * t), 0, 0.55);
    case 'cordate': {
      // Heart-shaped base with basal auricles tapering sharply to an acuminate apex.
      const heart = Math.sin(Math.PI * Math.pow(t, 0.58)) * (1.12 - 0.32 * t);
      const notch = t < 0.12 ? 0.68 + 0.32 * (t / 0.12) : 1;
      return clamp(heart * notch, 0, 1.12);
    }
    case 'fiddle': {
      // Pandurate (fiddle-leaf fig / Quercus marilandica): constricted waist, broad upper lobe.
      const env = Math.sin(Math.PI * Math.pow(t, 0.95));
      const waist = 1 - 0.36 * Math.exp(-Math.pow((t - 0.38) / 0.14, 2));
      const upperFlare = 1 + 0.24 * Math.exp(-Math.pow((t - 0.72) / 0.18, 2));
      return clamp(env * waist * upperFlare, 0, 1.12);
    }
    case 'spoon': {
      // Spatulate: narrow elongated base expanding into a rounded apical paddle.
      const blade = Math.sin(Math.PI * Math.pow(t, 1.45));
      const stalk = t < 0.45 ? 0.26 + 0.74 * Math.pow(t / 0.45, 1.6) : 1;
      return clamp(blade * stalk * 1.05, 0, 1.08);
    }
    case 'bilobed': {
      // Bauhinia / Ginkgo-inspired twin apical lobes split by a central cleft near t -> 1.
      const env = Math.sin(Math.PI * Math.pow(t, 0.85)) * 1.06;
      const apicalNotch = t > 0.78 ? Math.max(0.18, 1 - Math.pow((t - 0.78) / 0.22, 1.5) * 0.78) : 1;
      return clamp(env * apicalNotch, 0, 1.1);
    }
    case 'mitten': {
      // Sassafras-like asymmetric thumb lobe on one side.
      const env = Math.sin(Math.PI * Math.pow(t, 0.78)) * 0.92;
      const thumb = side > 0 ? 0.34 * Math.exp(-Math.pow((t - 0.54) / 0.13, 2)) : 0;
      return clamp(env + thumb, 0, 1.15);
    }
    case 'lobed': {
      // Pinnately lobed oak/maple silhouette.
      const env = Math.sin(Math.PI * Math.pow(t, 0.84));
      const lobeWave = 0.66 + 0.38 * Math.pow(Math.abs(Math.sin(t * Math.PI * 3.6)), 0.75);
      return clamp(env * lobeWave * 1.04, 0, 1.12);
    }
  }
}

/**
 * Evaluates margin modulation factor in [0.55, 1.12] along normalized blade length `t`.
 * Tapered to 1.0 at petiole (`t ~ 0`) and apex (`t ~ 1`) so leaf tips never clip jaggedly.
 */
export function evaluateLeafMarginModulation(
  margin: LeafMarginStyle,
  t: number,
  toothCount = 10,
  toothDepth = 0.14,
): number {
  if (margin === 'entire' || t <= 0.04 || t >= 0.96) return 1;
  const count = Math.max(3, Math.min(32, toothCount));
  const depth = clamp(toothDepth, 0, 0.42);
  // Smooth envelope fades margin relief cleanly near base and tip.
  const envelope = Math.sin(Math.PI * clamp((t - 0.04) / 0.92, 0, 1));
  const phase = t * count;
  const frac = phase - Math.floor(phase);

  switch (margin) {
    case 'serrate': {
      // Forward-pointing sawtooth profile (steep leading edge, gentle trailing slope).
      const saw = frac < 0.78 ? frac / 0.78 : (1 - frac) / 0.22;
      return 1 - depth * envelope * (1 - saw);
    }
    case 'double': {
      // Primary serration modulated by secondary finer teeth (birch / elm).
      const primary = frac < 0.75 ? frac / 0.75 : (1 - frac) / 0.25;
      const finePhase = (t * count * 2.5) % 1;
      const secondary = finePhase < 0.7 ? finePhase / 0.7 : (1 - finePhase) / 0.3;
      const combined = primary * 0.72 + secondary * 0.28;
      return 1 - depth * envelope * (1 - combined);
    }
    case 'scalloped': {
      // Crenate rounded lobes with shallow sharp sinuses.
      const arch = Math.sin(frac * Math.PI);
      return 1 - depth * envelope * (1 - Math.sqrt(Math.max(0, arch)));
    }
    case 'spiny': {
      // Holly-like concave scallops peaking in sharp outward spines.
      const cusp = Math.pow(Math.abs(2 * frac - 1), 2.2);
      return 1 + depth * envelope * (cusp * 1.15 - 0.65);
    }
    case 'wavy': {
      // Sinuate gentle undulation.
      const wave = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * Math.max(3, count * 0.5));
      return 1 - depth * 0.75 * envelope * (1 - wave);
    }
  }
}

/** Evaluates full parametric leaf half-width combining silhouette shape and margin style. */
export function evaluateLeafHalfWidth(
  config: LeafOutlineConfig,
  t: number,
  side: 1 | -1 = 1,
): number {
  const base = evaluateLeafBaseHalfWidth(config.shape, t, side);
  if (base <= 0) return 0;
  const margin = evaluateLeafMarginModulation(
    config.margin,
    t,
    config.toothCount ?? 10,
    config.toothDepth ?? 0.14,
  );
  const asym = clamp(config.asymmetry ?? 0, -0.3, 0.3);
  const sideScale = 1 + side * asym * Math.sin(Math.PI * t);
  return clamp(base * margin * sideScale, 0, 1.2);
}

/** Samples a closed 2D normalized leaf polygon `[x, y]` in `x in [-0.6, 0.6], y in [0, 1]`. */
export function sampleLeafOutlinePolygon(
  config: LeafOutlineConfig,
  stepsPerSide = 24,
): readonly (readonly [number, number])[] {
  const steps = Math.max(6, Math.min(96, Math.round(stepsPerSide)));
  const points: [number, number][] = [[0, 0]];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    points.push([evaluateLeafHalfWidth(config, t, 1) * 0.5, t]);
  }
  points.push([0, 1]);
  for (let i = steps - 1; i >= 1; i--) {
    const t = i / steps;
    points.push([-evaluateLeafHalfWidth(config, t, -1) * 0.5, t]);
  }
  return points;
}
