/**
 * Real glTF 2.0 / GLB Optimization Pipeline powered by `@gltf-transform/*` + `meshoptimizer`.
 *
 * 100% browser-native & Node.js compatible via `WebIO`.
 * Supports:
 * - `dedup` (deduplicate accessors, meshes, materials, textures)
 * - `prune` (strip unused resources & empty nodes)
 * - `weld` (merge identical vertices for tighter index buffers)
 * - `quantize` (`KHR_mesh_quantization` — opt-in compact attribute encoding)
 * - `meshopt` (`EXT_meshopt_compression` via `meshoptimizer` — opt-in high-ratio engine compression)
 * - Automatic profile defaults (`game` vs `archviz`)
 */

import { WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import type { ProductionProfileId } from '../model/assets/species-definition';
import { validateGlbBuffer } from './glb-validator';
import { getProductionProfileSpec } from './production-profiles';

export interface GlbOptimizationOptions {
  readonly profile?: ProductionProfileId;
  readonly dedup?: boolean;
  readonly prune?: boolean;
  readonly weld?: boolean;
  /** Enables KHR_mesh_quantization. Default false for universal float32 compatibility unless explicitly requested. */
  readonly quantize?: boolean;
  /** Enables EXT_meshopt_compression (requires MeshoptDecoder / Godot 4 / glTFast on import). */
  readonly meshopt?: boolean;
  readonly meshoptLevel?: 'medium' | 'high';
}

export interface GlbOptimizationReport {
  readonly buffer: ArrayBuffer;
  readonly inputBytes: number;
  readonly outputBytes: number;
  readonly savingsBytes: number;
  readonly savingsPercent: number;
  readonly operationsApplied: readonly string[];
  readonly profile: ProductionProfileId;
}

function toUint8Array(input: ArrayBuffer | Uint8Array): Uint8Array {
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

/**
 * Optimizes a valid binary GLB buffer through `@gltf-transform` and validates the output GLB.
 */
export async function optimizeGlbBuffer(
  glbInput: ArrayBuffer | Uint8Array,
  options?: GlbOptimizationOptions,
): Promise<GlbOptimizationReport> {
  const profile: ProductionProfileId = options?.profile ?? 'game';
  const profileDefaults = getProductionProfileSpec(profile).gltfOptimization;

  const enableDedup = options?.dedup ?? profileDefaults.dedup;
  const enablePrune = options?.prune ?? profileDefaults.prune;
  const enableWeld = options?.weld ?? profileDefaults.weld;
  const enableQuantize = options?.quantize ?? profileDefaults.quantize;
  const enableMeshopt = options?.meshopt ?? profileDefaults.meshopt;

  const inputBytes = toUint8Array(glbInput);
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS);

  if (enableMeshopt) {
    await MeshoptEncoder.ready;
    io.registerDependencies({
      'meshopt.encoder': MeshoptEncoder,
    });
  }

  const document = await io.readBinary(inputBytes);
  const operationsApplied: string[] = [];

  if (enableWeld) {
    await document.transform(weld());
    operationsApplied.push('weld');
  }

  if (enableDedup) {
    await document.transform(dedup());
    operationsApplied.push('dedup');
  }

  if (enablePrune) {
    await document.transform(prune());
    operationsApplied.push('prune');
  }

  if (enableQuantize && !enableMeshopt) {
    await document.transform(quantize());
    operationsApplied.push('quantize');
  }

  if (enableMeshopt) {
    await document.transform(
      meshopt({
        encoder: MeshoptEncoder,
        level: options?.meshoptLevel ?? 'medium',
      }),
    );
    operationsApplied.push('meshopt');
  }

  const outputBytes = await io.writeBinary(document);
  const outputBuffer = toExactArrayBuffer(outputBytes);

  const validation = validateGlbBuffer(outputBuffer);
  if (!validation.valid) {
    throw new Error(
      `glTF-Transform produziu GLB inválido: ${validation.errors[0] ?? 'erro estrutural.'}`,
    );
  }

  const inLen = inputBytes.byteLength;
  const outLen = outputBuffer.byteLength;
  const savingsBytes = inLen - outLen;
  const savingsPercent = inLen > 0 ? Math.round((savingsBytes / inLen) * 10_000) / 100 : 0;

  return {
    buffer: outputBuffer,
    inputBytes: inLen,
    outputBytes: outLen,
    savingsBytes,
    savingsPercent,
    operationsApplied,
    profile,
  };
}
