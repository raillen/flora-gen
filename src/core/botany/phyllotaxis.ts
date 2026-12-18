/**
 * Botanical Phyllotaxis Engine — pure mathematical organ arrangement solver.
 *
 * Supports Fibonacci/Vogel spirals (golden angle 137.507764°), helical stems,
 * radial whorls, decussate pairs, opposite/alternate/distichous patterns.
 * Zero DOM and zero Three.js dependencies.
 */

import type { PhyllotaxisPattern } from '../../model/assets/species-definition';
import { GOLDEN_ANGLE, TAU, clamp, crossProduct, lerp, normalizeVector } from '../geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../geometry/vector';
import { createSeededRandom } from '../random';
import type { QuaternionTuple } from './plant-graph';

export interface PhyllotaxisConfig {
  readonly pattern: PhyllotaxisPattern;
  readonly count: number;
  readonly seed?: string;
  /** Surface mode: 'stem' distributes along Y in [0, span], 'disc' uses Vogel planar spiral, 'dome' maps onto hemispherical receptacle. */
  readonly layout?: 'stem' | 'disc' | 'dome';
  /** Stem length or disc/dome radius in meters. */
  readonly span?: number;
  /** Optional stem radius offset from centerline. */
  readonly baseRadius?: number;
  /** Custom divergence angle in degrees (defaults to 137.507764° for Fibonacci / helical). */
  readonly divergenceAngleDeg?: number;
  /** Organs per whorl when pattern === 'whorled'. Defaults to 4. */
  readonly whorlSize?: number;
  /** Pitch angle range [startDeg, endDeg] from stem axis (0° = straight up, 90° = horizontal). */
  readonly pitchRangeDeg?: readonly [number, number];
  /** Scale progression [startScale, endScale] along normalized index t in [0, 1]. */
  readonly scaleRange?: readonly [number, number];
  /** Deterministic jitter amplitudes. */
  readonly angleJitterDeg?: number;
  readonly scaleJitter?: number;
  readonly pitchJitterDeg?: number;
}

export interface PhyllotaxisPlacement {
  readonly index: number;
  /** Normalized progression parameter in [0, 1]. */
  readonly t: number;
  /** Azimuthal angle around stem/receptacle axis in radians. */
  readonly azimuthRad: number;
  /** Pitch away from main axis in radians. */
  readonly pitchRad: number;
  /** Local attachment position in meters. */
  readonly position: Vector3Tuple;
  /** Orthonormal local basis: forward points along organ growth direction. */
  readonly forward: Vector3Tuple;
  readonly up: Vector3Tuple;
  readonly right: Vector3Tuple;
  /** Unit quaternion [x, y, z, w] mapping +Z -> forward, +Y -> up, +X -> right. */
  readonly orientation: QuaternionTuple;
  /** Relative organ scale factor (> 0). */
  readonly scale: number;
}

/** Converts a right-handed orthonormal basis (right=+X, up=+Y, forward=+Z) to a unit quaternion [x, y, z, w]. */
export function basisToQuaternion(
  right: ReadonlyVector3Tuple,
  up: ReadonlyVector3Tuple,
  forward: ReadonlyVector3Tuple,
): QuaternionTuple {
  const m00 = right[0];
  const m01 = up[0];
  const m02 = forward[0];
  const m10 = right[1];
  const m11 = up[1];
  const m12 = forward[1];
  const m20 = right[2];
  const m21 = up[2];
  const m22 = forward[2];

  const trace = m00 + m11 + m22;
  let qx: number;
  let qy: number;
  let qz: number;
  let qw: number;

  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    qw = 0.25 / s;
    qx = (m21 - m12) * s;
    qy = (m02 - m20) * s;
    qz = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(Math.max(1e-12, 1.0 + m00 - m11 - m22));
    qw = (m21 - m12) / s;
    qx = 0.25 * s;
    qy = (m01 + m10) / s;
    qz = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(Math.max(1e-12, 1.0 + m11 - m00 - m22));
    qw = (m02 - m20) / s;
    qx = (m01 + m10) / s;
    qy = 0.25 * s;
    qz = (m12 + m21) / s;
  } else {
    const s = 2.0 * Math.sqrt(Math.max(1e-12, 1.0 + m22 - m00 - m11));
    qw = (m10 - m01) / s;
    qx = (m02 + m20) / s;
    qy = (m12 + m21) / s;
    qz = 0.25 * s;
  }

  const invLen = 1 / Math.max(1e-12, Math.hypot(qx, qy, qz, qw));
  return [qx * invLen, qy * invLen, qz * invLen, qw * invLen];
}

function buildOrientationFromAngles(azimuthRad: number, pitchRad: number): {
  forward: Vector3Tuple;
  up: Vector3Tuple;
  right: Vector3Tuple;
  orientation: QuaternionTuple;
} {
  const sinP = Math.sin(pitchRad);
  const cosP = Math.cos(pitchRad);
  const cosA = Math.cos(azimuthRad);
  const sinA = Math.sin(azimuthRad);

  const forward = normalizeVector([sinP * cosA, cosP, sinP * sinA]);
  const radialOut: Vector3Tuple = [cosA, 0, sinA];
  const worldUp: Vector3Tuple = [0, 1, 0];
  const rightRaw = crossProduct(worldUp, forward);
  const right =
    Math.hypot(rightRaw[0], rightRaw[1], rightRaw[2]) > 1e-5
      ? normalizeVector(rightRaw)
      : normalizeVector([-sinA, 0, cosA]);
  const up = normalizeVector(crossProduct(forward, right));

  // Ensure up faces generally skyward / outward when pitch is steep
  if (up[1] < -0.5 && Math.abs(sinP) < 0.05) {
    const fallbackUp = normalizeVector(radialOut);
    const fallbackRight = normalizeVector(crossProduct(fallbackUp, forward));
    return {
      forward,
      up: fallbackUp,
      right: fallbackRight,
      orientation: basisToQuaternion(fallbackRight, fallbackUp, forward),
    };
  }

  return {
    forward,
    up,
    right,
    orientation: basisToQuaternion(right, up, forward),
  };
}

/**
 * Generates deterministic botanical organ placements according to phyllotaxis rules.
 */
export function generatePhyllotaxis(config: PhyllotaxisConfig): readonly PhyllotaxisPlacement[] {
  const count = Math.max(0, Math.round(config.count));
  if (count === 0) return [];

  const rng = createSeededRandom(config.seed ?? `phyllotaxis:${config.pattern}:${count}`);
  const layout = config.layout ?? (config.pattern === 'fibonacci-spiral' || config.pattern === 'radial' ? 'disc' : 'stem');
  const span = Math.max(0.001, config.span ?? 1.0);
  const baseRadius = Math.max(0, config.baseRadius ?? 0);
  const customDivRad = config.divergenceAngleDeg !== undefined ? (config.divergenceAngleDeg * Math.PI) / 180 : GOLDEN_ANGLE;
  const whorlSize = Math.max(2, Math.round(config.whorlSize ?? 4));
  const [pitchStartDeg, pitchEndDeg] = config.pitchRangeDeg ?? [55, 28];
  const [scaleStart, scaleEnd] = config.scaleRange ?? [1.0, 0.72];
  const angleJitterRad = ((config.angleJitterDeg ?? 0) * Math.PI) / 180;
  const pitchJitterRad = ((config.pitchJitterDeg ?? 0) * Math.PI) / 180;
  const scaleJitter = clamp(config.scaleJitter ?? 0, 0, 0.8);

  const placements: PhyllotaxisPlacement[] = [];

  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    let azimuthRad = 0;
    let nodeT = t;

    switch (config.pattern) {
      case 'fibonacci-spiral':
        azimuthRad = i * GOLDEN_ANGLE;
        break;
      case 'helical':
        azimuthRad = i * customDivRad;
        break;
      case 'radial':
        azimuthRad = (i / count) * TAU;
        nodeT = 0.5;
        break;
      case 'whorled': {
        const whorlIndex = Math.floor(i / whorlSize);
        const slotIndex = i % whorlSize;
        const totalWhorls = Math.max(1, Math.ceil(count / whorlSize));
        nodeT = totalWhorls === 1 ? 0.5 : whorlIndex / (totalWhorls - 1);
        const halfStep = (whorlIndex % 2) * (Math.PI / whorlSize);
        azimuthRad = (slotIndex / whorlSize) * TAU + halfStep;
        break;
      }
      case 'decussate': {
        const pairIndex = Math.floor(i / 2);
        const side = i % 2;
        const totalPairs = Math.max(1, Math.ceil(count / 2));
        nodeT = totalPairs === 1 ? 0.5 : pairIndex / (totalPairs - 1);
        azimuthRad = side * Math.PI + (pairIndex % 2) * (Math.PI * 0.5);
        break;
      }
      case 'opposite': {
        const pairIndex = Math.floor(i / 2);
        const side = i % 2;
        const totalPairs = Math.max(1, Math.ceil(count / 2));
        nodeT = totalPairs === 1 ? 0.5 : pairIndex / (totalPairs - 1);
        azimuthRad = side * Math.PI;
        break;
      }
      case 'alternate':
        azimuthRad = (i % 2) * Math.PI + Math.floor(i / 2) * 0.18;
        break;
      case 'distichous':
        azimuthRad = (i % 2) * Math.PI;
        break;
    }

    azimuthRad += (rng() * 2 - 1) * angleJitterRad;
    const basePitchRad = (lerp(pitchStartDeg, pitchEndDeg, nodeT) * Math.PI) / 180;
    const pitchRad = clamp(basePitchRad + (rng() * 2 - 1) * pitchJitterRad, 0.02, Math.PI - 0.02);

    let position: Vector3Tuple;
    if (layout === 'disc') {
      // Vogel's model r = c * sqrt(i + 0.5) guarantees uniform area density across capitula & rosettes
      const radialFrac = config.pattern === 'radial' ? 1.0 : Math.sqrt((i + 0.5) / count);
      const r = baseRadius + radialFrac * span;
      position = [Math.cos(azimuthRad) * r, 0, Math.sin(azimuthRad) * r];
    } else if (layout === 'dome') {
      const radialFrac = config.pattern === 'radial' ? 1.0 : Math.sqrt((i + 0.5) / count);
      const polar = radialFrac * (Math.PI * 0.48);
      const r = (baseRadius + span) * Math.sin(polar);
      const y = (baseRadius + span) * Math.cos(polar);
      position = [Math.cos(azimuthRad) * r, y, Math.sin(azimuthRad) * r];
    } else {
      const y = nodeT * span;
      position = [Math.cos(azimuthRad) * baseRadius, y, Math.sin(azimuthRad) * baseRadius];
    }

    const basis = buildOrientationFromAngles(azimuthRad, pitchRad);
    const baseScale = Math.max(0.05, lerp(scaleStart, scaleEnd, nodeT));
    const scale = Math.max(0.02, baseScale * (1 + (rng() * 2 - 1) * scaleJitter));

    placements.push({
      index: i,
      t: nodeT,
      azimuthRad,
      pitchRad,
      position,
      forward: basis.forward,
      up: basis.up,
      right: basis.right,
      orientation: basis.orientation,
      scale,
    });
  }

  return placements;
}
