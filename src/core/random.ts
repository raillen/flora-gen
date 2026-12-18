/**
 * Isolated stage and node sub-seed PRNG utilities (FG-015).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

export const STAGE_SEED_NAMESPACES = [
  'structure',
  'branches',
  'roots',
  'organs',
  'foliage',
  'flowers',
  'fruits',
  'materials',
  'palette',
  'wind',
] as const;

export type StageSeedNamespace = typeof STAGE_SEED_NAMESPACES[number];

/** Deterministic 32-bit FNV-1a hash over UTF-16 code units. */
export function hashSeedValue(input: string): number {
  let state = 2166136261;
  for (let index = 0; index < input.length; index++) {
    state = Math.imul(state ^ input.charCodeAt(index), 16777619);
  }
  return state >>> 0;
}

/** Deterministic Mulberry32 generator returning numbers in [0, 1). */
export function createDeterministicRandom(seed: string): () => number {
  let state = hashSeedValue(seed) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Alias for `createDeterministicRandom` used by botanical morphology and Simplex noise engines. */
export const createSeededRandom = createDeterministicRandom;

/**
 * Derives an isolated sub-seed scoped to a pipeline stage and optional node ID.
 * Changing parameters in one stage (e.g. 'palette' or 'materials') cannot perturb
 * structural or branching RNG streams.
 */
export function deriveStageSeed(
  rootSeed: string,
  stage: StageSeedNamespace,
  nodeId = 'root',
): string {
  return JSON.stringify(['fg-stage-v1', rootSeed, stage, nodeId]);
}

/** Creates a deterministic PRNG bound to a specific stage and hierarchical node ID. */
export function createStageRandom(
  rootSeed: string,
  stage: StageSeedNamespace,
  nodeId = 'root',
): () => number {
  return createDeterministicRandom(deriveStageSeed(rootSeed, stage, nodeId));
}

/**
 * Builds a deterministic hierarchical node identifier (e.g. "trunk:0/branch:2/twig:1")
 * so overrides, anchors, and sub-seeds stay stable across non-structural edits.
 */
export function createDeterministicNodeId(
  parentId: string | null,
  role: string,
  index: number,
): string {
  const safeRole = role.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const segment = `${safeRole || 'node'}:${Math.max(0, Math.trunc(index))}`;
  return parentId ? `${parentId}/${segment}` : segment;
}
