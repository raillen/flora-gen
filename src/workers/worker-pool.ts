/**
 * Browser-Native Flora Worker Pool with Progress, Cancellation, and Node.js Fallback.
 *
 * - In browsers supporting `Worker`, spawns a bounded pool of module workers (`flora-worker.ts`)
 *   and transfers geometry buffers with zero-copy `ArrayBuffer` transfer lists.
 * - In headless Node.js / SSR / test environments where `Worker` is unavailable, executes
 *   `buildSpeciesMorphologyBuffers` asynchronously on microtask ticks with identical API semantics.
 */

import type { AssetLod } from '../model/assets/contract';
import type { ProductionProfileId, SpeciesDefinition } from '../model/assets/species-definition';
import { buildSpeciesMorphologyBuffers } from '../core/botany/species-builder';
import type { SpeciesMorphologyBuffers } from '../core/botany/species-builder';
import type { MorphologyWorkerRequest, WorkerOutboundMessage } from './worker-protocol';

export interface WorkerJobOptions {
  readonly species: SpeciesDefinition;
  readonly seed: string;
  readonly profile?: ProductionProfileId;
  readonly lod?: AssetLod;
  readonly ageYears?: number;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: number, stage: string) => void;
}

export interface FloraWorkerPoolStats {
  readonly mode: 'web-worker' | 'main-thread-fallback';
  readonly poolSize: number;
  readonly activeJobs: number;
  readonly queuedJobs: number;
  readonly completedJobs: number;
}

interface PendingJob {
  readonly jobId: string;
  readonly request: MorphologyWorkerRequest;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: number, stage: string) => void;
  readonly resolve: (value: SpeciesMorphologyBuffers) => void;
  readonly reject: (reason: Error) => void;
  abortListener?: () => void;
}

interface WorkerSlot {
  readonly worker: Worker;
  busyJob: PendingJob | null;
}

export class FloraWorkerPool {
  private readonly maxWorkers: number;
  private readonly useWorkers: boolean;
  private readonly slots: WorkerSlot[] = [];
  private readonly queue: PendingJob[] = [];
  private jobCounter = 0;
  private activeFallbackJobs = 0;
  private completedJobs = 0;
  private disposed = false;

  public constructor(options?: { readonly maxWorkers?: number; readonly forceFallback?: boolean }) {
    const hw = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 2;
    this.maxWorkers = Math.max(1, Math.min(4, options?.maxWorkers ?? Math.max(1, Math.min(3, hw - 1))));
    this.useWorkers = !options?.forceFallback && typeof Worker === 'function';
  }

  public getStats(): FloraWorkerPoolStats {
    const activeWorkerJobs = this.slots.reduce((acc, s) => acc + (s.busyJob ? 1 : 0), 0);
    return {
      mode: this.useWorkers ? 'web-worker' : 'main-thread-fallback',
      poolSize: this.useWorkers ? this.slots.length : 1,
      activeJobs: activeWorkerJobs + this.activeFallbackJobs,
      queuedJobs: this.queue.length,
      completedJobs: this.completedJobs,
    };
  }

  public generateSpecies(options: WorkerJobOptions): Promise<SpeciesMorphologyBuffers> {
    if (this.disposed) {
      return Promise.reject(new Error('FloraWorkerPool foi encerrado.'));
    }
    if (options.signal?.aborted) {
      return Promise.reject(new Error('Geração cancelada via AbortSignal.'));
    }

    const jobId = `flora-job-${++this.jobCounter}`;
    const request: MorphologyWorkerRequest = {
      type: 'generate-species',
      jobId,
      species: options.species,
      seed: options.seed,
      profile: options.profile ?? 'game',
      lod: options.lod ?? 0,
      ageYears: options.ageYears,
    };

    if (!this.useWorkers) {
      return this.runFallbackJob(request, options);
    }

    return new Promise<SpeciesMorphologyBuffers>((resolve, reject) => {
      const pending: PendingJob = {
        jobId,
        request,
        signal: options.signal,
        onProgress: options.onProgress,
        resolve,
        reject,
      };

      if (options.signal) {
        const onAbort = (): void => {
          this.cancelPendingJob(pending);
        };
        pending.abortListener = onAbort;
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      this.queue.push(pending);
      this.pumpQueue();
    });
  }

  private runFallbackJob(
    request: MorphologyWorkerRequest,
    options: WorkerJobOptions,
  ): Promise<SpeciesMorphologyBuffers> {
    return new Promise<SpeciesMorphologyBuffers>((resolve, reject) => {
      this.activeFallbackJobs += 1;
      queueMicrotask(() => {
        try {
          if (this.disposed || options.signal?.aborted) {
            reject(new Error('Geração cancelada.'));
            return;
          }
          const buffers = buildSpeciesMorphologyBuffers(request.species, {
            seed: request.seed,
            profile: request.profile,
            lod: request.lod,
            ageYears: request.ageYears,
            onProgress: options.onProgress,
          });
          if (options.signal?.aborted) {
            reject(new Error('Geração cancelada.'));
            return;
          }
          this.completedJobs += 1;
          resolve(buffers);
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        } finally {
          this.activeFallbackJobs -= 1;
        }
      });
    });
  }

  private createWorkerSlot(): WorkerSlot | null {
    try {
      const worker = new Worker(new URL('./flora-worker.ts', import.meta.url), {
        type: 'module',
      });
      const slot: WorkerSlot = { worker, busyJob: null };

      worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>): void => {
        const msg = event.data;
        const job = slot.busyJob;
        if (!msg || !job || msg.jobId !== job.jobId) return;

        if (msg.type === 'progress') {
          job.onProgress?.(msg.progress, msg.stage);
          return;
        }

        this.cleanupAbortListener(job);
        slot.busyJob = null;

        if (msg.type === 'result') {
          this.completedJobs += 1;
          job.resolve(msg.buffers);
        } else {
          job.reject(new Error(msg.message || 'Erro no worker botânico.'));
        }
        this.pumpQueue();
      };

      worker.onerror = (event: ErrorEvent): void => {
        const job = slot.busyJob;
        slot.busyJob = null;
        if (job) {
          this.cleanupAbortListener(job);
          job.reject(new Error(event.message || 'Falha inesperada no Flora Web Worker.'));
        }
        this.pumpQueue();
      };

      this.slots.push(slot);
      return slot;
    } catch {
      return null;
    }
  }

  private pumpQueue(): void {
    if (this.disposed || this.queue.length === 0) return;

    while (this.queue.length > 0) {
      let freeSlot = this.slots.find(s => s.busyJob === null) ?? null;
      if (!freeSlot && this.slots.length < this.maxWorkers) {
        freeSlot = this.createWorkerSlot();
      }
      if (!freeSlot) {
        // If worker construction failed completely (e.g. CSP/sandbox), degrade gracefully to fallback
        if (this.slots.length === 0) {
          const next = this.queue.shift()!;
          this.cleanupAbortListener(next);
          this.runFallbackJob(next.request, {
            species: next.request.species,
            seed: next.request.seed,
            profile: next.request.profile,
            lod: next.request.lod,
            ageYears: next.request.ageYears,
            signal: next.signal,
            onProgress: next.onProgress,
          }).then(next.resolve, next.reject);
          continue;
        }
        break;
      }

      const job = this.queue.shift()!;
      if (job.signal?.aborted) {
        this.cleanupAbortListener(job);
        job.reject(new Error('Geração cancelada.'));
        continue;
      }

      freeSlot.busyJob = job;
      freeSlot.worker.postMessage(job.request);
    }
  }

  private cancelPendingJob(job: PendingJob): void {
    this.cleanupAbortListener(job);
    const queuedIdx = this.queue.indexOf(job);
    if (queuedIdx >= 0) {
      this.queue.splice(queuedIdx, 1);
      job.reject(new Error('Geração cancelada antes do início.'));
      return;
    }

    const activeSlot = this.slots.find(s => s.busyJob === job);
    if (activeSlot) {
      activeSlot.worker.postMessage({ type: 'cancel-job', jobId: job.jobId });
      activeSlot.busyJob = null;
      job.reject(new Error('Geração cancelada durante execução.'));
      this.pumpQueue();
    }
  }

  private cleanupAbortListener(job: PendingJob): void {
    if (job.signal && job.abortListener) {
      job.signal.removeEventListener('abort', job.abortListener);
      job.abortListener = undefined;
    }
  }

  public dispose(): void {
    this.disposed = true;
    while (this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.cleanupAbortListener(job);
      job.reject(new Error('FloraWorkerPool encerrado.'));
    }
    for (const slot of this.slots) {
      if (slot.busyJob) {
        this.cleanupAbortListener(slot.busyJob);
        slot.busyJob.reject(new Error('FloraWorkerPool encerrado.'));
        slot.busyJob = null;
      }
      slot.worker.terminate();
    }
    this.slots.length = 0;
  }
}

let sharedPool: FloraWorkerPool | null = null;

/** Returns the lazily-initialized shared Flora Worker Pool singleton. */
export function getSharedFloraWorkerPool(): FloraWorkerPool {
  if (!sharedPool) {
    sharedPool = new FloraWorkerPool();
  }
  return sharedPool;
}
