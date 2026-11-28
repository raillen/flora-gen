export type VectorTuple = readonly [number, number, number];
export type AssetLod = 0 | 1 | 2;
export type ConnectorType = 'linear' | 'surface' | 'socket' | 'corner' | 'stack' | 'path';

export interface AssetConnector {
  id: string;
  type: ConnectorType;
  position: VectorTuple;
  rotation: VectorTuple;
  compatibleTags: readonly string[];
}

export interface SupportSurface {
  id: string;
  polygon: readonly VectorTuple[];
  normal: VectorTuple;
}

export interface CollisionBounds {
  min: VectorTuple;
  max: VectorTuple;
}

export interface AssetMetadata {
  dimensions: VectorTuple;
  pivot: VectorTuple;
  bounds: CollisionBounds;
  connectors: readonly AssetConnector[];
  supportSurfaces: readonly SupportSurface[];
  collisionBounds: readonly CollisionBounds[];
  materialSlots: readonly string[];
  lodLevels: readonly AssetLod[];
  styleTags: readonly string[];
  exportSettings: { unitScale: number };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isOption<Value extends string>(value: unknown, options: readonly Value[]): value is Value {
  return typeof value === 'string' && options.some(option => option === value);
}

export function isBoundedNumber(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

export function isValidSeed(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 128;
}

export function isAssetLod(value: unknown): value is AssetLod {
  return value === 0 || value === 1 || value === 2;
}
