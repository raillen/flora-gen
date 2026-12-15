/**
 * Bounded in-memory ephemeral artifact store for generated 3D binaries (.glb, .obj, .zip, .json).
 * Enables code agents and HTTP clients to download generated models via a short-lived signed URL
 * without transferring multi-megabyte base64 payloads inside JSON-RPC tool responses.
 */

import { randomBytes } from 'node:crypto';

export interface StoredArtifact {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface ArtifactStoreOptions {
  readonly maxEntries?: number;
  readonly maxTotalBytes?: number;
  readonly ttlMs?: number;
}

const ARTIFACT_ID_PATTERN = /^[a-f0-9]{24}$/;

export function isValidArtifactId(id: unknown): id is string {
  return typeof id === 'string' && ARTIFACT_ID_PATTERN.test(id);
}

export class EphemeralArtifactStore {
  private readonly maxEntries: number;
  private readonly maxTotalBytes: number;
  private readonly ttlMs: number;
  private readonly entries = new Map<string, StoredArtifact>();
  private totalBytes = 0;

  constructor(options: ArtifactStoreOptions = {}) {
    this.maxEntries = Math.max(4, options.maxEntries ?? 32);
    this.maxTotalBytes = Math.max(4 * 1024 * 1024, options.maxTotalBytes ?? 64 * 1024 * 1024);
    this.ttlMs = Math.max(30_000, options.ttlMs ?? 15 * 60 * 1000);
  }

  private pruneExpired(nowMs: number): void {
    for (const [id, item] of this.entries.entries()) {
      if (item.expiresAtMs <= nowMs) {
        this.entries.delete(id);
        this.totalBytes -= item.bytes.byteLength;
      }
    }
  }

  private evictUntilWithinBudget(incomingBytes: number): void {
    while (
      this.entries.size > 0
      && (this.entries.size >= this.maxEntries || this.totalBytes + incomingBytes > this.maxTotalBytes)
    ) {
      const oldestKey = this.entries.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (oldest) {
        this.totalBytes -= oldest.bytes.byteLength;
      }
    }
  }

  put(input: {
    readonly filename: string;
    readonly mimeType: string;
    readonly bytes: Uint8Array;
    readonly metadata?: Readonly<Record<string, unknown>>;
  }): StoredArtifact {
    const nowMs = Date.now();
    this.pruneExpired(nowMs);
    this.evictUntilWithinBudget(input.bytes.byteLength);

    const id = randomBytes(12).toString('hex');
    const artifact: StoredArtifact = {
      id,
      filename: input.filename,
      mimeType: input.mimeType,
      bytes: input.bytes,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + this.ttlMs,
      metadata: input.metadata ?? {},
    };

    this.entries.set(id, artifact);
    this.totalBytes += input.bytes.byteLength;
    return artifact;
  }

  get(id: string): StoredArtifact | undefined {
    if (!isValidArtifactId(id)) return undefined;
    const nowMs = Date.now();
    const item = this.entries.get(id);
    if (!item) return undefined;
    if (item.expiresAtMs <= nowMs) {
      this.entries.delete(id);
      this.totalBytes -= item.bytes.byteLength;
      return undefined;
    }
    return item;
  }

  stats(): { readonly count: number; readonly totalBytes: number; readonly maxTotalBytes: number } {
    this.pruneExpired(Date.now());
    return {
      count: this.entries.size,
      totalBytes: this.totalBytes,
      maxTotalBytes: this.maxTotalBytes,
    };
  }
}
