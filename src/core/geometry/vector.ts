export type Vector3Tuple = [number, number, number];
export type ReadonlyVector3Tuple = readonly [number, number, number];

export const TAU = Math.PI * 2;
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function lerp(start: number, end: number, factor: number): number {
  return start + (end - start) * factor;
}

export function smoothstep01(value: number): number {
  const clamped = clamp(value);
  return clamped * clamped * (3 - 2 * clamped);
}

export function addVectors(first: ReadonlyVector3Tuple, second: ReadonlyVector3Tuple): Vector3Tuple {
  return [first[0] + second[0], first[1] + second[1], first[2] + second[2]];
}

export function subtractVectors(first: ReadonlyVector3Tuple, second: ReadonlyVector3Tuple): Vector3Tuple {
  return [first[0] - second[0], first[1] - second[1], first[2] - second[2]];
}

export function scaleVector(vector: ReadonlyVector3Tuple, factor: number): Vector3Tuple {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor];
}

export function dotProduct(first: ReadonlyVector3Tuple, second: ReadonlyVector3Tuple): number {
  return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

export function crossProduct(first: ReadonlyVector3Tuple, second: ReadonlyVector3Tuple): Vector3Tuple {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0],
  ];
}

export function normalizeVector(vector: ReadonlyVector3Tuple, minimumLength = 1e-12): Vector3Tuple {
  const length = Math.max(minimumLength, Math.hypot(...vector));
  return scaleVector(vector, 1 / length);
}

export function mixVectors(first: ReadonlyVector3Tuple, second: ReadonlyVector3Tuple, factor: number): Vector3Tuple {
  return addVectors(scaleVector(first, 1 - factor), scaleVector(second, factor));
}

export function rotateVectorAroundY(vector: ReadonlyVector3Tuple, angle: number): Vector3Tuple {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [vector[0] * cosine - vector[2] * sine, vector[1], vector[0] * sine + vector[2] * cosine];
}

export function polarPoint(angle: number, radius: number, height: number): Vector3Tuple {
  return [Math.cos(angle) * radius, height, Math.sin(angle) * radius];
}

export function srgbHexToLinear(hex: string): Vector3Tuple {
  const numeric = parseInt(hex.slice(1), 16);
  const toLinear = (byte: number): number => {
    const channel = byte / 255;
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };
  return [toLinear((numeric >> 16) & 255), toLinear((numeric >> 8) & 255), toLinear(numeric & 255)];
}

export function linearChannelToSrgbByte(value: number): number {
  const clamped = clamp(value);
  return 255 * (clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055);
}
