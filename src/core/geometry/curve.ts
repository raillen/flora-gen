import {
  addVectors,
  crossProduct,
  normalizeVector,
  scaleVector,
  subtractVectors,
} from './vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from './vector';

export type CubicBezierCurve = [Vector3Tuple, Vector3Tuple, Vector3Tuple, Vector3Tuple];

export interface OrthonormalBasis {
  right: Vector3Tuple;
  up: Vector3Tuple;
  forward: Vector3Tuple;
}

export function sampleCubicBezier(curve: readonly [ReadonlyVector3Tuple, ReadonlyVector3Tuple, ReadonlyVector3Tuple, ReadonlyVector3Tuple], t: number): Vector3Tuple {
  const inverse = 1 - t;
  return addVectors(
    addVectors(scaleVector(curve[0], inverse * inverse * inverse), scaleVector(curve[1], 3 * inverse * inverse * t)),
    addVectors(scaleVector(curve[2], 3 * inverse * t * t), scaleVector(curve[3], t * t * t)),
  );
}

export function sampleCubicBezierTangent(
  curve: readonly [ReadonlyVector3Tuple, ReadonlyVector3Tuple, ReadonlyVector3Tuple, ReadonlyVector3Tuple],
  t: number,
  epsilon = 0.001,
): Vector3Tuple {
  const ahead = sampleCubicBezier(curve, Math.min(1, t + epsilon));
  const behind = sampleCubicBezier(curve, Math.max(0, t - epsilon));
  return normalizeVector(subtractVectors(ahead, behind));
}

export function createPerpendicularFrame(direction: ReadonlyVector3Tuple): { right: Vector3Tuple; up: Vector3Tuple } {
  const reference: ReadonlyVector3Tuple = Math.abs(direction[1]) > 0.93 ? [1, 0, 0] : [0, 1, 0];
  const right = normalizeVector(crossProduct(direction, reference), 1e-9);
  return { right, up: normalizeVector(crossProduct(right, direction), 1e-9) };
}

export function createOrthonormalBasis(direction: ReadonlyVector3Tuple, rotation = 0): OrthonormalBasis {
  const forward = normalizeVector(direction);
  const reference: ReadonlyVector3Tuple = Math.abs(forward[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0];
  const baseRight = normalizeVector(crossProduct(reference, forward));
  const baseUp = crossProduct(forward, baseRight);
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  return {
    forward,
    right: addVectors(scaleVector(baseRight, cosine), scaleVector(baseUp, sine)),
    up: addVectors(scaleVector(baseRight, -sine), scaleVector(baseUp, cosine)),
  };
}
