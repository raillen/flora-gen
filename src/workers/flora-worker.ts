/**
 * Dedicated Browser Module Web Worker for Flora Gen procedural botanical generation.
 *
 * Runs Space Colonization, L-Systems, Phyllotaxis, and Parametric Organ Generators
 * completely off the main UI thread and transfers zero-copy typed buffers back.
 */

import { buildSpeciesMorphologyBuffers } from '../core/botany/species-builder';
import { collectMorphologyTransferables } from './worker-protocol';
import type {
  MorphologyWorkerErrorMessage,
  MorphologyWorkerProgressMessage,
  MorphologyWorkerSuccessMessage,
  WorkerInboundMessage,
} from './worker-protocol';

interface DedicatedWorkerScopeLike {
  onmessage: ((event: MessageEvent<WorkerInboundMessage>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

const workerScope = self as unknown as DedicatedWorkerScopeLike;
const cancelledJobs = new Set<string>();

workerScope.onmessage = (event: MessageEvent<WorkerInboundMessage>): void => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'cancel-job') {
    cancelledJobs.add(msg.jobId);
    return;
  }

  if (msg.type !== 'generate-species') return;

  const { jobId, species, seed, profile, lod, ageYears } = msg;
  if (cancelledJobs.has(jobId)) {
    cancelledJobs.delete(jobId);
    const errMsg: MorphologyWorkerErrorMessage = {
      type: 'error',
      jobId,
      message: 'Job cancelled before execution.',
      cancelled: true,
    };
    workerScope.postMessage(errMsg);
    return;
  }

  try {
    const buffers = buildSpeciesMorphologyBuffers(species, {
      seed,
      profile,
      lod,
      ageYears,
      onProgress: (progress, stage) => {
        const progMsg: MorphologyWorkerProgressMessage = {
          type: 'progress',
          jobId,
          progress,
          stage,
        };
        workerScope.postMessage(progMsg);
      },
    });

    if (cancelledJobs.has(jobId)) {
      cancelledJobs.delete(jobId);
      const errMsg: MorphologyWorkerErrorMessage = {
        type: 'error',
        jobId,
        message: 'Job cancelled during execution.',
        cancelled: true,
      };
      workerScope.postMessage(errMsg);
      return;
    }

    const transferables = collectMorphologyTransferables(buffers);
    const okMsg: MorphologyWorkerSuccessMessage = {
      type: 'result',
      jobId,
      buffers,
    };
    workerScope.postMessage(okMsg, transferables);
  } catch (error) {
    const errMsg: MorphologyWorkerErrorMessage = {
      type: 'error',
      jobId,
      message: error instanceof Error ? error.message : String(error),
    };
    workerScope.postMessage(errMsg);
  }
};
