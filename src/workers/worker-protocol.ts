/**
 * Typed Worker Protocol & Transferable ArrayBuffer extraction for off-main-thread
 * browser botanical generation.
 */

import type { AssetLod } from '../model/assets/contract';
import type { ProductionProfileId, SpeciesDefinition } from '../model/assets/species-definition';
import type { PackedMeshSlot, SpeciesMorphologyBuffers } from '../core/botany/species-builder';

export interface MorphologyWorkerRequest {
  readonly type: 'generate-species';
  readonly jobId: string;
  readonly species: SpeciesDefinition;
  readonly seed: string;
  readonly profile: ProductionProfileId;
  readonly lod: AssetLod;
  readonly ageYears?: number;
}

export interface MorphologyWorkerCancelRequest {
  readonly type: 'cancel-job';
  readonly jobId: string;
}

export type WorkerInboundMessage = MorphologyWorkerRequest | MorphologyWorkerCancelRequest;

export interface MorphologyWorkerProgressMessage {
  readonly type: 'progress';
  readonly jobId: string;
  readonly progress: number;
  readonly stage: string;
}

export interface MorphologyWorkerSuccessMessage {
  readonly type: 'result';
  readonly jobId: string;
  readonly buffers: SpeciesMorphologyBuffers;
}

export interface MorphologyWorkerErrorMessage {
  readonly type: 'error';
  readonly jobId: string;
  readonly message: string;
  readonly cancelled?: boolean;
}

export type WorkerOutboundMessage =
  | MorphologyWorkerProgressMessage
  | MorphologyWorkerSuccessMessage
  | MorphologyWorkerErrorMessage;

function collectSlotTransferables(slot: PackedMeshSlot, out: Set<ArrayBuffer>): void {
  if (slot.positions.buffer instanceof ArrayBuffer) out.add(slot.positions.buffer);
  if (slot.normals.buffer instanceof ArrayBuffer) out.add(slot.normals.buffer);
  if (slot.uvs.buffer instanceof ArrayBuffer) out.add(slot.uvs.buffer);
  if (slot.colors.buffer instanceof ArrayBuffer) out.add(slot.colors.buffer);
  if (slot.windWeights.buffer instanceof ArrayBuffer) out.add(slot.windWeights.buffer);
  if (slot.indices.buffer instanceof ArrayBuffer) out.add(slot.indices.buffer);
  if (slot.tangents && slot.tangents.buffer instanceof ArrayBuffer) out.add(slot.tangents.buffer);
}

/** Collects all unique transferable `ArrayBuffer`s owned by `SpeciesMorphologyBuffers` for zero-copy `postMessage`. */
export function collectMorphologyTransferables(buffers: SpeciesMorphologyBuffers): Transferable[] {
  const unique = new Set<ArrayBuffer>();

  for (const axis of buffers.graph.axes) {
    if (axis.points.buffer instanceof ArrayBuffer) unique.add(axis.points.buffer);
    if (axis.radii.buffer instanceof ArrayBuffer) unique.add(axis.radii.buffer);
  }
  for (const mesh of buffers.meshes) {
    collectSlotTransferables(mesh, unique);
  }
  if (buffers.instancedLeafBlade) {
    collectSlotTransferables(buffers.instancedLeafBlade.prototype, unique);
    const inst = buffers.instancedLeafBlade.instances;
    if (inst.positions.buffer instanceof ArrayBuffer) unique.add(inst.positions.buffer);
    if (inst.quaternions.buffer instanceof ArrayBuffer) unique.add(inst.quaternions.buffer);
    if (inst.scales.buffer instanceof ArrayBuffer) unique.add(inst.scales.buffer);
  }
  if (buffers.instancedLeafPetiole) {
    collectSlotTransferables(buffers.instancedLeafPetiole.prototype, unique);
    const inst = buffers.instancedLeafPetiole.instances;
    if (inst.positions.buffer instanceof ArrayBuffer) unique.add(inst.positions.buffer);
    if (inst.quaternions.buffer instanceof ArrayBuffer) unique.add(inst.quaternions.buffer);
    if (inst.scales.buffer instanceof ArrayBuffer) unique.add(inst.scales.buffer);
  }

  return Array.from(unique);
}
