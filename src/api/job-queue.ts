/**
 * Bounded asynchronous generation job queue with SSRF-hardened, HMAC-SHA256-signed webhooks.
 * Supports non-blocking generation of large 3D batches, 2.5D sprite packs, 3D biomes, and engine packs.
 */

import { createHmac, randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isRecord } from '../model/assets/contract';
import type { EphemeralArtifactStore } from './artifact-store';
import { generateFlora25dAsset, generateFlora25dBatchZip } from './flora-25d-engine';
import { generateFloraBiome3d } from './flora-biome-engine';
import { generateFlora3dAsset, generateFlora3dBatchZip } from './flora-engine';
import { generateFloraEnginePackZip } from './flora-engine-pack';

export const ASYNC_JOB_TYPES = [
  'generate-3d',
  'batch-3d',
  'generate-25d',
  'batch-25d',
  'generate-biome',
  'engine-pack',
] as const;

export type AsyncJobType = (typeof ASYNC_JOB_TYPES)[number];
export type AsyncJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface WebhookDeliverySummary {
  readonly configured: boolean;
  readonly status: 'pending' | 'delivered' | 'failed' | 'skipped';
  readonly attempts: number;
  readonly statusCode?: number;
  readonly deliveredAt?: string;
  readonly error?: string;
}

export interface AsyncJobResult {
  readonly artifactId: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteLength: number;
  readonly generationTimeMs: number;
  readonly downloadPath: string;
  readonly downloadUrl?: string;
  readonly summary: Readonly<Record<string, unknown>>;
}

export interface AsyncJobRecord {
  readonly id: string;
  readonly type: AsyncJobType;
  readonly status: AsyncJobStatus;
  readonly createdAt: string;
  readonly startedAt?: string;
  readonly completedAt?: string;
  readonly result?: AsyncJobResult;
  readonly error?: string;
  readonly webhook?: WebhookDeliverySummary;
}

export interface WebhookValidationOptions {
  /** Comma-separated or array of allowed hostnames (defaults to process.env.FLORA_WEBHOOK_ALLOWLIST). */
  readonly allowedHosts?: readonly string[];
  /** Internal test hook ONLY: permits loopback HTTP callbacks when explicitly enabled in unit tests. */
  readonly allowLoopbackForTests?: boolean;
  /** Optional custom DNS resolver (defaults to node:dns/promises lookup). */
  readonly lookupImpl?: (hostname: string) => Promise<readonly { readonly address: string }[]>;
}

export interface AsyncJobManagerOptions {
  readonly artifactStore: EphemeralArtifactStore;
  readonly maxJobs?: number;
  readonly maxPending?: number;
  readonly ttlMs?: number;
  readonly webhookSecret?: string;
  readonly webhookAllowedHosts?: readonly string[];
  readonly allowLoopbackWebhooksForTests?: boolean;
  readonly fetchImpl?: typeof fetch;
  readonly lookupImpl?: (hostname: string) => Promise<readonly { readonly address: string }[]>;
}

const JOB_ID_RE = /^[a-f0-9]{24}$/;

export function isValidJobId(value: unknown): value is string {
  return typeof value === 'string' && JOB_ID_RE.test(value);
}

export function isAsyncJobType(value: unknown): value is AsyncJobType {
  return typeof value === 'string' && (ASYNC_JOB_TYPES as readonly string[]).includes(value);
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const octets = ip.split('.').map(part => Number(part));
  if (octets.length !== 4 || octets.some(o => !Number.isInteger(o) || o < 0 || o > 255)) {
    return true;
  }
  const [a, b] = octets as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 & 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const normalized = rawIp.trim().toLowerCase();
  const version = isIP(normalized);
  if (version === 4) {
    return isPrivateOrReservedIpv4(normalized);
  }
  if (version === 6) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    if (normalized.startsWith('ff')) return true; // multicast
    const mappedV4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized);
    if (mappedV4?.[1]) {
      return isPrivateOrReservedIpv4(mappedV4[1]);
    }
    return false;
  }
  return true;
}

function parseAllowedHosts(raw?: readonly string[]): readonly string[] {
  if (raw && raw.length > 0) {
    return raw.map(h => h.trim().toLowerCase()).filter(Boolean);
  }
  const envVal = (process.env.FLORA_WEBHOOK_ALLOWLIST ?? '').trim();
  if (!envVal) return [];
  return envVal
    .split(',')
    .map(h => h.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Validates an outbound webhook URL against SSRF risks:
 * - Blocks non-HTTPS URLs (unless loopback test override is explicitly active)
 * - Blocks embedded credentials
 * - Enforces optional FLORA_WEBHOOK_ALLOWLIST host allowlist
 * - Blocks loopback, private RFC1918, link-local, and cloud metadata hostnames and resolved IPs
 */
export async function validateWebhookUrl(
  rawUrl: unknown,
  options: WebhookValidationOptions = {},
): Promise<string> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0 || rawUrl.length > 1024) {
    throw new Error('webhookUrl inválido ou muito longo.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('webhookUrl malformado.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('webhookUrl não pode conter credenciais embutidas.');
  }

  const allowLoopback = options.allowLoopbackForTests === true;
  if (parsed.protocol !== 'https:' && !(allowLoopback && parsed.protocol === 'http:')) {
    throw new Error('webhookUrl deve usar protocolo HTTPS.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname) {
    throw new Error('webhookUrl sem hostname válido.');
  }

  const allowedHosts = parseAllowedHosts(options.allowedHosts);
  if (allowedHosts.length > 0 && !allowedHosts.includes(hostname)) {
    throw new Error(`Host de webhook não autorizado pela lista FLORA_WEBHOOK_ALLOWLIST: "${hostname}".`);
  }

  if (!allowLoopback) {
    if (
      hostname === 'localhost'
      || hostname.endsWith('.localhost')
      || hostname.endsWith('.local')
      || hostname.endsWith('.internal')
      || hostname === 'metadata.google.internal'
    ) {
      throw new Error('webhookUrl não pode apontar para endereços locais ou internos.');
    }

    if (isIP(hostname) !== 0) {
      if (isPrivateOrReservedIp(hostname)) {
        throw new Error('webhookUrl não pode apontar para IPs privados, loopback ou metadados.');
      }
      return parsed.toString();
    }

    const resolveFn =
      options.lookupImpl
      ?? (async (host: string) => lookup(host, { all: true }));
    let addresses: readonly { readonly address: string }[];
    try {
      addresses = await resolveFn(hostname);
    } catch {
      throw new Error(`Não foi possível resolver o host do webhook: "${hostname}".`);
    }
    if (addresses.length === 0 || addresses.some(entry => isPrivateOrReservedIp(entry.address))) {
      throw new Error('webhookUrl resolve para endereço IP privado ou reservado.');
    }
  }

  return parsed.toString();
}

export function signWebhookPayload(secret: string, timestampSec: string, rawBody: string): string {
  const digest = createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');
  return `sha256=${digest}`;
}

interface InternalJobEntry {
  record: AsyncJobRecord;
  readonly payload: Record<string, unknown>;
  readonly webhookUrl?: string;
  readonly publicBaseUrl?: string;
  readonly expiresAtMs: number;
}

export class AsyncJobManager {
  private readonly artifactStore: EphemeralArtifactStore;
  private readonly maxJobs: number;
  private readonly maxPending: number;
  private readonly ttlMs: number;
  private readonly webhookSecret: string;
  private readonly webhookAllowedHosts?: readonly string[];
  private readonly allowLoopbackWebhooksForTests: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly lookupImpl?: (hostname: string) => Promise<readonly { readonly address: string }[]>;

  private readonly jobs = new Map<string, InternalJobEntry>();
  private readonly pendingQueue: string[] = [];
  private isWorkerRunning = false;

  constructor(options: AsyncJobManagerOptions) {
    this.artifactStore = options.artifactStore;
    this.maxJobs = Math.max(8, options.maxJobs ?? 48);
    this.maxPending = Math.max(2, options.maxPending ?? 8);
    this.ttlMs = Math.max(60_000, options.ttlMs ?? 30 * 60 * 1000);
    this.webhookSecret = (options.webhookSecret ?? process.env.FLORA_WEBHOOK_SECRET ?? '').trim();
    this.webhookAllowedHosts = options.webhookAllowedHosts;
    this.allowLoopbackWebhooksForTests = options.allowLoopbackWebhooksForTests === true;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.lookupImpl = options.lookupImpl;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [id, entry] of this.jobs.entries()) {
      if (entry.expiresAtMs <= now && (entry.record.status === 'completed' || entry.record.status === 'failed')) {
        this.jobs.delete(id);
      }
    }
    while (this.jobs.size >= this.maxJobs) {
      let evicted = false;
      for (const [id, entry] of this.jobs.entries()) {
        if (entry.record.status === 'completed' || entry.record.status === 'failed') {
          this.jobs.delete(id);
          evicted = true;
          break;
        }
      }
      if (!evicted) break;
    }
  }

  async submit(input: {
    readonly type: unknown;
    readonly payload: unknown;
    readonly webhookUrl?: unknown;
    readonly publicBaseUrl?: string;
  }): Promise<AsyncJobRecord> {
    this.pruneExpired();

    if (!isAsyncJobType(input.type)) {
      throw new Error(`Tipo de job inválido: "${String(input.type)}". Use: ${ASYNC_JOB_TYPES.join(', ')}.`);
    }
    if (!isRecord(input.payload)) {
      throw new Error('Campo "payload" do job deve ser um objeto JSON.');
    }
    if (this.pendingQueue.length >= this.maxPending) {
      throw new Error(`Fila de jobs cheia (${this.maxPending} pendentes). Aguarde a conclusão dos jobs atuais.`);
    }

    let validatedWebhookUrl: string | undefined;
    if (input.webhookUrl !== undefined && input.webhookUrl !== null && input.webhookUrl !== '') {
      validatedWebhookUrl = await validateWebhookUrl(input.webhookUrl, {
        allowedHosts: this.webhookAllowedHosts,
        allowLoopbackForTests: this.allowLoopbackWebhooksForTests,
        lookupImpl: this.lookupImpl,
      });
    }

    const id = randomBytes(12).toString('hex');
    const nowMs = Date.now();
    const record: AsyncJobRecord = {
      id,
      type: input.type,
      status: 'queued',
      createdAt: new Date(nowMs).toISOString(),
      ...(validatedWebhookUrl
        ? { webhook: { configured: true, status: 'pending', attempts: 0 } }
        : {}),
    };

    this.jobs.set(id, {
      record,
      payload: input.payload,
      webhookUrl: validatedWebhookUrl,
      publicBaseUrl: input.publicBaseUrl,
      expiresAtMs: nowMs + this.ttlMs,
    });
    this.pendingQueue.push(id);
    this.scheduleWorker();
    return record;
  }

  get(id: string): AsyncJobRecord | undefined {
    if (!isValidJobId(id)) return undefined;
    this.pruneExpired();
    return this.jobs.get(id)?.record;
  }

  list(limit = 20): readonly AsyncJobRecord[] {
    this.pruneExpired();
    const bounded = Math.max(1, Math.min(48, Math.round(limit)));
    return Array.from(this.jobs.values())
      .map(entry => entry.record)
      .reverse()
      .slice(0, bounded);
  }

  stats(): { readonly total: number; readonly pending: number; readonly running: boolean } {
    this.pruneExpired();
    return {
      total: this.jobs.size,
      pending: this.pendingQueue.length,
      running: this.isWorkerRunning,
    };
  }

  private scheduleWorker(): void {
    if (this.isWorkerRunning) return;
    this.isWorkerRunning = true;
    queueMicrotask(() => {
      void this.drainQueue();
    });
  }

  private async drainQueue(): Promise<void> {
    try {
      while (this.pendingQueue.length > 0) {
        const nextId = this.pendingQueue.shift();
        if (!nextId) continue;
        const entry = this.jobs.get(nextId);
        if (!entry) continue;
        await this.executeJob(entry);
      }
    } finally {
      this.isWorkerRunning = false;
      if (this.pendingQueue.length > 0) {
        this.scheduleWorker();
      }
    }
  }

  private async executeJob(entry: InternalJobEntry): Promise<void> {
    entry.record = {
      ...entry.record,
      status: 'running',
      startedAt: new Date().toISOString(),
    };

    try {
      const result = await this.runGeneration(entry.record.type, entry.payload, entry.publicBaseUrl);
      entry.record = {
        ...entry.record,
        status: 'completed',
        completedAt: new Date().toISOString(),
        result,
      };
    } catch (err) {
      entry.record = {
        ...entry.record,
        status: 'failed',
        completedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Falha interna ao executar job.',
      };
    }

    if (entry.webhookUrl) {
      const webhookSummary = await this.deliverWebhook(entry.webhookUrl, entry.record);
      entry.record = {
        ...entry.record,
        webhook: webhookSummary,
      };
    }
  }

  private async runGeneration(
    type: AsyncJobType,
    payload: Record<string, unknown>,
    publicBaseUrl?: string,
  ): Promise<AsyncJobResult> {
    const buildResult = (output: {
      readonly filename: string;
      readonly mimeType: string;
      readonly bytes: Uint8Array;
      readonly byteLength: number;
      readonly generationTimeMs: number;
      readonly summary: Readonly<Record<string, unknown>>;
    }): AsyncJobResult => {
      const artifact = this.artifactStore.put({
        filename: output.filename,
        mimeType: output.mimeType,
        bytes: output.bytes,
        metadata: output.summary,
      });
      const downloadPath = `/api/v1/artifacts/${artifact.id}`;
      return {
        artifactId: artifact.id,
        filename: output.filename,
        mimeType: output.mimeType,
        byteLength: output.byteLength,
        generationTimeMs: output.generationTimeMs,
        downloadPath,
        ...(publicBaseUrl ? { downloadUrl: `${publicBaseUrl}${downloadPath}` } : {}),
        summary: output.summary,
      };
    };

    switch (type) {
      case 'generate-3d': {
        const out = await generateFlora3dAsset(payload);
        return buildResult({
          ...out,
          summary: {
            category: out.category,
            species: out.species,
            seed: out.seed,
            lod: out.lod,
            format: out.format,
            triangles: out.manifest.geometry.triangles,
          },
        });
      }
      case 'batch-3d': {
        const out = await generateFlora3dBatchZip(payload);
        return buildResult({
          ...out,
          summary: { itemCount: out.items.length },
        });
      }
      case 'generate-25d': {
        const out = await generateFlora25dAsset(payload);
        return buildResult({
          ...out,
          summary: {
            mode: out.mode,
            species: out.species,
            seed: out.seed,
            sheetWidth: out.sheetWidth,
            sheetHeight: out.sheetHeight,
            frameCount: out.frameCount,
          },
        });
      }
      case 'batch-25d': {
        const out = await generateFlora25dBatchZip(payload);
        return buildResult({
          ...out,
          summary: { itemCount: out.items.length, totalPixels: out.totalPixels },
        });
      }
      case 'generate-biome': {
        const out = await generateFloraBiome3d(payload);
        return buildResult({
          ...out,
          summary: {
            preset: out.preset,
            seed: out.seed,
            plantCount: out.plantCount,
            triangles: out.triangles,
            colliderCount: out.colliderCount,
          },
        });
      }
      case 'engine-pack': {
        const out = await generateFloraEnginePackZip(payload);
        return buildResult({
          ...out,
          summary: {
            engine: out.engine,
            species: out.species,
            seed: out.seed,
            lods: out.lods,
            trianglesLod0: out.trianglesLod0,
            colliderCount: out.colliderCount,
            entryCount: out.entryNames.length,
          },
        });
      }
    }
  }

  private async deliverWebhook(url: string, job: AsyncJobRecord): Promise<WebhookDeliverySummary> {
    // Re-validate DNS right before delivery to mitigate DNS rebinding
    try {
      await validateWebhookUrl(url, {
        allowedHosts: this.webhookAllowedHosts,
        allowLoopbackForTests: this.allowLoopbackWebhooksForTests,
        lookupImpl: this.lookupImpl,
      });
    } catch (err) {
      return {
        configured: true,
        status: 'failed',
        attempts: 0,
        error: err instanceof Error ? err.message : 'Webhook bloqueado na validação.',
      };
    }

    const eventName = job.status === 'completed' ? 'job.completed' : 'job.failed';
    const bodyJson = JSON.stringify({
      event: eventName,
      version: '1.6.0',
      job: {
        id: job.id,
        type: job.type,
        status: job.status,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        result: job.result,
        error: job.error,
      },
    });

    const maxAttempts = 2;
    let lastStatusCode: number | undefined;
    let lastError: string | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const timestampSec = String(Math.floor(Date.now() / 1000));
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'FloraGen-Webhook/1.6.0',
        'X-Flora-Event': eventName,
        'X-Flora-Job-Id': job.id,
        'X-Flora-Timestamp': timestampSec,
      };
      if (this.webhookSecret) {
        headers['X-Flora-Signature-256'] = signWebhookPayload(this.webhookSecret, timestampSec, bodyJson);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await this.fetchImpl(url, {
          method: 'POST',
          headers,
          body: bodyJson,
          redirect: 'manual',
          signal: controller.signal,
        });
        lastStatusCode = res.status;
        if (res.status >= 200 && res.status < 300) {
          return {
            configured: true,
            status: 'delivered',
            attempts: attempt,
            statusCode: res.status,
            deliveredAt: new Date().toISOString(),
          };
        }
        if (res.status >= 300 && res.status < 400) {
          return {
            configured: true,
            status: 'failed',
            attempts: attempt,
            statusCode: res.status,
            error: 'Redirecionamento HTTP bloqueado no callback de webhook.',
          };
        }
        lastError = `Webhook respondeu com status HTTP ${res.status}.`;
        if (res.status < 500) break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Erro de rede ao entregar webhook.';
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      configured: true,
      status: 'failed',
      attempts: maxAttempts,
      ...(lastStatusCode !== undefined ? { statusCode: lastStatusCode } : {}),
      error: lastError ?? 'Falha ao entregar webhook.',
    };
  }
}
