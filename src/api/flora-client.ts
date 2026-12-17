/**
 * Lightweight, zero-dependency TypeScript client SDK for the Flora Gen REST API (v1.8.0).
 * Works in Node.js 20+, Deno, Bun, and modern browsers using native `fetch`.
 */

export interface FloraClientOptions {
  /** Base URL of the Flora Gen server (e.g. "http://localhost:3000"). */
  readonly baseUrl: string;
  /** Optional Bearer API key when the server enforces FLORA_API_KEY. */
  readonly apiKey?: string;
  /** Optional custom fetch implementation (defaults to globalThis.fetch). */
  readonly fetchImpl?: typeof fetch;
}

export class FloraGenApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = 'FloraGenApiError';
    this.status = status;
    this.body = body;
  }
}

export interface FloraBinaryDownload {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly mimeType: string;
  readonly artifactId: string | null;
  readonly generationTimeMs: number | null;
  readonly headers: Headers;
}

export interface Generate3dClientInput {
  readonly species?: string;
  readonly presetId?: string;
  readonly category?: string;
  readonly seed?: string;
  readonly style?: 'stylized' | 'cartoon';
  readonly lod?: 0 | 1 | 2;
  readonly format?: 'glb' | 'obj' | 'obj-mtl-zip' | 'multi-lod-zip' | 'manifest';
  readonly filename?: string;
  readonly subType?: string;
  readonly presentation?: 'whole' | 'halved' | 'cluster';
  readonly ripeness?: 'unripe' | 'ripe' | 'overripe' | 'rotten';
  readonly supportMode?: 'wall' | 'arch' | 'hanging' | 'ground';
  readonly params?: Record<string, unknown>;
}

export interface Generate25dClientInput {
  readonly mode: 'game-sprites' | 'sprite-stack' | 'impostor';
  readonly species?: string;
  readonly presetId?: string;
  readonly seed?: string;
  readonly style?: 'stylized' | 'cartoon';
  readonly lod?: 0 | 1 | 2;
  readonly subType?: string;
  readonly presentation?: 'whole' | 'halved' | 'cluster';
  readonly ripeness?: 'unripe' | 'ripe' | 'overripe' | 'rotten';
  readonly supportMode?: 'wall' | 'arch' | 'hanging' | 'ground';
  readonly outputFormat?: 'zip' | 'png' | 'manifest';
  readonly styleId?: string;
  readonly preset?: string;
  readonly directions?: number;
  readonly animFrames?: number;
  readonly frameResolution?: number;
  readonly sliceCount?: number;
  readonly sliceResolution?: number;
  readonly sheetLayout?: 'horizontal-strip' | 'vertical-strip' | 'compact-grid';
  readonly gridCols?: number;
  readonly gridRows?: number;
  readonly pixelArtMode?: boolean;
  readonly outlinePixels?: number;
  readonly includeNormalMap?: boolean;
  readonly filename?: string;
}

export interface GenerateBatch25dClientInput {
  readonly filename?: string;
  readonly defaults?: Partial<Generate25dClientInput>;
  readonly items: readonly Generate25dClientInput[];
}

export interface GenerateBiomeClientInput {
  readonly preset?: 'flower-garden' | 'vegetable-farm' | 'fruit-orchard' | 'mixed-forest';
  readonly seed?: string;
  readonly style?: 'stylized' | 'cartoon';
  readonly lod?: 0 | 1 | 2;
  readonly density?: number;
  readonly plotRadius?: number;
  readonly showGround?: boolean;
  readonly groundTheme?: 'garden-meadow' | 'cultivated-beds' | 'orchard-grass' | 'forest-moss';
  readonly environmentCondition?: 'none' | 'snow' | 'moss' | 'storm' | 'lightning' | 'charred' | 'pruned' | 'dead';
  readonly forestAgeYears?: number;
  readonly format?: 'glb' | 'obj' | 'obj-mtl-zip' | 'manifest';
  readonly filename?: string;
  readonly recipe?: Record<string, unknown>;
}

export interface BiomeShareLinkResponse {
  readonly token: string;
  readonly relativeUrl: string;
  readonly shareUrl: string;
  readonly compactPresetMode: boolean;
  readonly preset: string;
  readonly seed: string;
  readonly plantCount: number;
  readonly tokenLength: number;
}

export interface GenerateEnginePackClientInput {
  readonly engine: 'godot4' | 'unity' | 'unreal5';
  readonly species?: string;
  readonly presetId?: string;
  readonly category?: string;
  readonly seed?: string;
  readonly style?: 'stylized' | 'cartoon';
  readonly lod?: 0 | 1 | 2;
  readonly subType?: string;
  readonly presentation?: 'whole' | 'halved' | 'cluster';
  readonly ripeness?: 'unripe' | 'ripe' | 'overripe' | 'rotten';
  readonly supportMode?: 'wall' | 'arch' | 'hanging' | 'ground';
  readonly includeMultiLod?: boolean;
  readonly filename?: string;
}

export interface SubmitAsyncJobClientInput {
  readonly type: 'generate-3d' | 'batch-3d' | 'generate-25d' | 'batch-25d' | 'generate-biome' | 'engine-pack';
  readonly payload: Record<string, unknown>;
  readonly webhookUrl?: string;
}

function parseFilenameFromContentDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="([^"]+)"/.exec(header);
  return match?.[1] ?? fallback;
}

export class FloraGenClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FloraClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: this.buildHeaders(
        init?.body
          ? { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) }
          : (init?.headers as Record<string, string> | undefined),
      ),
    });

    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    if (!response.ok) {
      const msg =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : `Flora Gen API error (${response.status})`;
      throw new FloraGenApiError(msg, response.status, parsed);
    }

    return parsed as T;
  }

  private async requestBinary(path: string, body: unknown, fallbackFilename: string): Promise<FloraBinaryDownload> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      let parsed: unknown = errText;
      try {
        parsed = JSON.parse(errText);
      } catch {
        // plain text error
      }
      const msg =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : `Flora Gen binary request failed (${response.status})`;
      throw new FloraGenApiError(msg, response.status, parsed);
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    const genMsHeader = response.headers.get('x-flora-generation-ms');
    return {
      bytes,
      filename: parseFilenameFromContentDisposition(response.headers.get('content-disposition'), fallbackFilename),
      mimeType: response.headers.get('content-type') ?? 'application/octet-stream',
      artifactId: response.headers.get('x-flora-artifact-id'),
      generationTimeMs: genMsHeader ? Number(genMsHeader) : null,
      headers: response.headers,
    };
  }

  health(): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/health');
  }

  openApiSpec(): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/openapi.json');
  }

  listCatalog(query?: { category?: string; search?: string; limit?: number }): Promise<Record<string, unknown>> {
    const params = new URLSearchParams();
    if (query?.category) params.set('category', query.category);
    if (query?.search) params.set('search', query.search);
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    const qs = params.toString();
    return this.requestJson(`/api/v1/catalog${qs ? `?${qs}` : ''}`);
  }

  listPresets(): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/presets');
  }

  list25dPresets(): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/25d/presets');
  }

  listBiomes(): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/biomes');
  }

  getSpeciesSchema(target: string): Promise<Record<string, unknown>> {
    return this.requestJson(`/api/v1/schema/${encodeURIComponent(target)}`);
  }

  validateRecipe(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/validate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  generate3d(input: Generate3dClientInput): Promise<FloraBinaryDownload> {
    return this.requestBinary('/api/v1/generate', input, `flora-asset.${input.format ?? 'glb'}`);
  }

  generateBatch3d(input: {
    readonly filename?: string;
    readonly items: readonly Generate3dClientInput[];
  }): Promise<FloraBinaryDownload> {
    return this.requestBinary('/api/v1/batch', input, 'flora-batch-3d.zip');
  }

  generate25d(input: Generate25dClientInput): Promise<FloraBinaryDownload> {
    return this.requestBinary('/api/v1/generate-25d', input, `flora-25d.${input.outputFormat ?? 'zip'}`);
  }

  generateBatch25d(input: GenerateBatch25dClientInput): Promise<FloraBinaryDownload> {
    return this.requestBinary('/api/v1/batch-25d', input, 'flora-batch-25d.zip');
  }

  generateBiome(input: GenerateBiomeClientInput): Promise<FloraBinaryDownload> {
    return this.requestBinary('/api/v1/generate-biome', input, `flora-biome.${input.format ?? 'glb'}`);
  }

  createBiomeShareLink(input: GenerateBiomeClientInput): Promise<BiomeShareLinkResponse> {
    return this.requestJson('/api/v1/biomes/share', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  decodeBiomeShareToken(token: string): Promise<{ readonly token: string; readonly recipe: Record<string, unknown> }> {
    return this.requestJson(`/api/v1/biomes/share/${encodeURIComponent(token)}`);
  }

  listEngines(): Promise<Record<string, unknown>> {
    return this.requestJson('/api/v1/engines');
  }

  generateEnginePack(input: GenerateEnginePackClientInput): Promise<FloraBinaryDownload> {
    return this.requestBinary('/api/v1/generate-engine-pack', input, `flora-${input.engine}.zip`);
  }

  submitJob(input: SubmitAsyncJobClientInput): Promise<{ readonly job: Record<string, unknown>; readonly statusUrl: string }> {
    return this.requestJson('/api/v1/jobs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  listJobs(limit = 20): Promise<{ readonly jobs: readonly Record<string, unknown>[]; readonly stats: Record<string, unknown> }> {
    return this.requestJson(`/api/v1/jobs?limit=${encodeURIComponent(String(limit))}`);
  }

  getJob(jobId: string): Promise<{ readonly job: Record<string, unknown> }> {
    return this.requestJson(`/api/v1/jobs/${encodeURIComponent(jobId)}`);
  }

  async waitForJob(
    jobId: string,
    options?: { readonly pollIntervalMs?: number; readonly timeoutMs?: number },
  ): Promise<Record<string, unknown>> {
    const interval = Math.max(50, options?.pollIntervalMs ?? 200);
    const deadline = Date.now() + Math.max(1000, options?.timeoutMs ?? 60_000);
    while (Date.now() < deadline) {
      const { job } = await this.getJob(jobId);
      const status = job.status;
      if (status === 'completed' || status === 'failed') {
        return job;
      }
      await new Promise(resolve => setTimeout(resolve, interval));
    }
    throw new FloraGenApiError(`Timeout aguardando conclusão do job ${jobId}.`, 408);
  }
}
