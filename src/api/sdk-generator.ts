/**
 * Generates standalone, zero-dependency TypeScript and Python client SDK files
 * pre-configured for the active Flora Gen server origin.
 */

const SAFE_ORIGIN_RE = /^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/;

/**
 * Strictly validates and normalizes a server origin before embedding it into generated SDK source code.
 * Prevents reflected code/string injection via untrusted Host/Forwarded headers.
 */
export function sanitizeSdkBaseUrl(rawUrl: string | undefined): string {
  const fallback = 'http://localhost:3000';
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!SAFE_ORIGIN_RE.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

/**
 * Generates a standalone, zero-dependency TypeScript ESM client (`flora-gen-client.ts`).
 */
export function generateTypeScriptSdkSource(defaultBaseUrl?: string): string {
  const safeUrl = sanitizeSdkBaseUrl(defaultBaseUrl);
  return `/**
 * Flora Gen — Zero-Dependency TypeScript Client SDK (API v1.4.0)
 * Works in Node.js 20+, Deno, Bun, and modern browsers using native fetch.
 *
 * Example:
 *   import { FloraGenClient } from './flora-gen-client';
 *   const flora = new FloraGenClient({ baseUrl: '${safeUrl}' });
 *   const oak = await flora.generate3d({ species: 'oak', lod: 1, format: 'glb' });
 *   const pack = await flora.generateBatch25d({
 *     defaults: { lod: 2, frameResolution: 48 },
 *     items: [{ mode: 'game-sprites', species: 'sunflower', styleId: 'isometric-2to1' }],
 *   });
 *   const biome = await flora.generateBiome({ preset: 'flower-garden', lod: 2, format: 'glb' });
 */

export interface FloraClientOptions {
  readonly baseUrl?: string;
  readonly apiKey?: string;
}

export interface FloraBinaryDownload {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly mimeType: string;
  readonly artifactId: string | null;
  readonly generationTimeMs: number | null;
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

export class FloraGenClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;

  constructor(options: FloraClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '${safeUrl}').replace(/\\/+$/, '');
    this.apiKey = options.apiKey;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const out: Record<string, string> = { ...extra };
    if (this.apiKey) out.Authorization = \`Bearer \${this.apiKey}\`;
    return out;
  }

  private async json<T = Record<string, unknown>>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(\`\${this.baseUrl}\${path}\`, {
      ...init,
      headers: this.headers(init?.body ? { 'Content-Type': 'application/json' } : undefined),
    });
    const text = await res.text();
    let data: unknown = text;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // keep raw text
    }
    if (!res.ok) {
      const msg =
        data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
          ? (data as { error: string }).error
          : \`Flora Gen API error (\${res.status})\`;
      throw new FloraGenApiError(msg, res.status, data);
    }
    return data as T;
  }

  private async binary(path: string, body: unknown, fallbackName: string): Promise<FloraBinaryDownload> {
    const res = await fetch(\`\${this.baseUrl}\${path}\`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new FloraGenApiError(\`Flora Gen request failed (\${res.status}): \${text}\`, res.status, text);
    }
    const cd = res.headers.get('content-disposition');
    const match = cd ? /filename="([^"]+)"/.exec(cd) : null;
    const genMs = res.headers.get('x-flora-generation-ms');
    return {
      bytes: new Uint8Array(await res.arrayBuffer()),
      filename: match?.[1] ?? fallbackName,
      mimeType: res.headers.get('content-type') ?? 'application/octet-stream',
      artifactId: res.headers.get('x-flora-artifact-id'),
      generationTimeMs: genMs ? Number(genMs) : null,
    };
  }

  health() { return this.json('/api/v1/health'); }
  listCatalog(q?: { category?: string; search?: string; limit?: number }) {
    const p = new URLSearchParams();
    if (q?.category) p.set('category', q.category);
    if (q?.search) p.set('search', q.search);
    if (q?.limit !== undefined) p.set('limit', String(q.limit));
    const qs = p.toString();
    return this.json(\`/api/v1/catalog\${qs ? \`?\${qs}\` : ''}\`);
  }
  listPresets() { return this.json('/api/v1/presets'); }
  list25dPresets() { return this.json('/api/v1/25d/presets'); }
  listBiomes() { return this.json('/api/v1/biomes'); }
  getSpeciesSchema(target: string) { return this.json(\`/api/v1/schema/\${encodeURIComponent(target)}\`); }
  validateRecipe(body: Record<string, unknown>) {
    return this.json('/api/v1/validate', { method: 'POST', body: JSON.stringify(body) });
  }
  generate3d(body: Record<string, unknown>) { return this.binary('/api/v1/generate', body, 'flora-asset.glb'); }
  generateBatch3d(body: Record<string, unknown>) { return this.binary('/api/v1/batch', body, 'flora-batch-3d.zip'); }
  generate25d(body: Record<string, unknown>) { return this.binary('/api/v1/generate-25d', body, 'flora-25d.zip'); }
  generateBatch25d(body: Record<string, unknown>) { return this.binary('/api/v1/batch-25d', body, 'flora-batch-25d.zip'); }
  generateBiome(body: Record<string, unknown>) { return this.binary('/api/v1/generate-biome', body, 'flora-biome.glb'); }
  createBiomeShareLink(body: Record<string, unknown>) {
    return this.json('/api/v1/biomes/share', { method: 'POST', body: JSON.stringify(body) });
  }
  decodeBiomeShareToken(token: string) {
    return this.json(\`/api/v1/biomes/share/\${encodeURIComponent(token)}\`);
  }
  listEngines() { return this.json('/api/v1/engines'); }
  generateEnginePack(body: Record<string, unknown>) {
    return this.binary('/api/v1/generate-engine-pack', body, 'flora-engine-pack.zip');
  }
  submitJob(body: { type: string; payload: Record<string, unknown>; webhookUrl?: string }) {
    return this.json('/api/v1/jobs', { method: 'POST', body: JSON.stringify(body) });
  }
  listJobs(limit = 20) { return this.json(\`/api/v1/jobs?limit=\${limit}\`); }
  getJob(jobId: string) { return this.json(\`/api/v1/jobs/\${encodeURIComponent(jobId)}\`); }
  async waitForJob(jobId: string, pollIntervalMs = 200, timeoutMs = 60000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const res = await this.getJob(jobId) as { job: Record<string, unknown> };
      if (res.job.status === 'completed' || res.job.status === 'failed') return res.job;
      await new Promise(r => setTimeout(r, pollIntervalMs));
    }
    throw new FloraGenApiError(\`Timeout waiting for job \${jobId}\`, 408);
  }
}
`;
}

/**
 * Generates a standalone, zero-dependency Python 3.9+ client (`flora_gen_client.py`)
 * using only the standard library (`urllib.request`, `json`, `pathlib`) — ideal for
 * Blender Python scripts, Godot/Unity pipelines, and code agents without `pip install`.
 */
export function generatePythonSdkSource(defaultBaseUrl?: string): string {
  const safeUrl = sanitizeSdkBaseUrl(defaultBaseUrl);
  return `"""
Flora Gen — Zero-Dependency Python 3 Client SDK (API v1.4.0)
Uses only the Python standard library (works out of the box in Blender Python,
CI pipelines, and code agent sandboxes without pip install).

Example:
    from flora_gen_client import FloraGenClient

    flora = FloraGenClient(base_url="${safeUrl}")
    flora.save_glb("oak", "oak.glb", lod=1)
    flora.save_engine_pack("godot4", "oak", "oak-godot4.zip")
    flora.save_25d_zip("sunflower", "sunflower-iso.zip", mode="game-sprites", style_id="isometric-2to1")
    flora.save_biome_glb("flower-garden", "garden.glb", lod=2, density=0.55)
    share = flora.create_biome_share_link(preset="mixed-forest", seed="PINE-01")
    print(share["shareUrl"])
"""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import re
import time
from typing import Any, Dict, List, Optional, Union
import urllib.error
import urllib.parse
import urllib.request


class FloraGenApiError(RuntimeError):
    """Raised when the Flora Gen REST API returns a non-2xx response."""

    def __init__(self, message: str, status: int, body: Any = None) -> None:
        super().__init__(message)
        self.status = status
        self.body = body


@dataclass(frozen=True)
class FloraBinaryDownload:
    data: bytes
    filename: str
    mime_type: str
    artifact_id: Optional[str]
    generation_time_ms: Optional[int]

    def write_to(self, output_path: Union[str, Path]) -> Path:
        target = Path(output_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(self.data)
        return target


class FloraGenClient:
    """Zero-dependency client for the Flora Gen headless 3D, 2.5D & Biomes API."""

    def __init__(
        self,
        base_url: str = "${safeUrl}",
        api_key: Optional[str] = None,
        timeout: float = 60.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout

    def _headers(self, json_body: bool = False) -> Dict[str, str]:
        headers: Dict[str, str] = {"Accept": "*/*"}
        if json_body:
            headers["Content-Type"] = "application/json"
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def _request_json(
        self,
        path: str,
        method: str = "GET",
        payload: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        raw = json.dumps(payload).encode("utf-8") if payload is not None else None
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=raw,
            headers=self._headers(json_body=raw is not None),
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            text = exc.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(text)
                msg = parsed.get("error", f"Flora Gen API error ({exc.code})")
            except Exception:
                parsed = text
                msg = f"Flora Gen API error ({exc.code}): {text}"
            raise FloraGenApiError(msg, exc.code, parsed) from exc

    def _request_binary(
        self,
        path: str,
        payload: Dict[str, Any],
        fallback_filename: str,
    ) -> FloraBinaryDownload:
        raw = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=raw,
            headers=self._headers(json_body=True),
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                data = resp.read()
                cd = resp.headers.get("Content-Disposition") or ""
                match = re.search(r'filename="([^"]+)"', cd)
                filename = match.group(1) if match else fallback_filename
                gen_ms_raw = resp.headers.get("X-Flora-Generation-Ms")
                return FloraBinaryDownload(
                    data=data,
                    filename=filename,
                    mime_type=resp.headers.get("Content-Type") or "application/octet-stream",
                    artifact_id=resp.headers.get("X-Flora-Artifact-Id"),
                    generation_time_ms=int(gen_ms_raw) if gen_ms_raw and gen_ms_raw.isdigit() else None,
                )
        except urllib.error.HTTPError as exc:
            text = exc.read().decode("utf-8", errors="replace")
            raise FloraGenApiError(f"Flora Gen binary request failed ({exc.code}): {text}", exc.code, text) from exc

    def health(self) -> Dict[str, Any]:
        return self._request_json("/api/v1/health")

    def list_catalog(
        self,
        category: Optional[str] = None,
        search: Optional[str] = None,
        limit: Optional[int] = None,
    ) -> Dict[str, Any]:
        params: Dict[str, str] = {}
        if category:
            params["category"] = category
        if search:
            params["search"] = search
        if limit is not None:
            params["limit"] = str(limit)
        qs = f"?{urllib.parse.urlencode(params)}" if params else ""
        return self._request_json(f"/api/v1/catalog{qs}")

    def list_presets(self) -> Dict[str, Any]:
        return self._request_json("/api/v1/presets")

    def list_25d_presets(self) -> Dict[str, Any]:
        return self._request_json("/api/v1/25d/presets")

    def list_biomes(self) -> Dict[str, Any]:
        return self._request_json("/api/v1/biomes")

    def get_species_schema(self, target: str) -> Dict[str, Any]:
        return self._request_json(f"/api/v1/schema/{urllib.parse.quote(target, safe='')}")

    def generate_3d(self, **kwargs: Any) -> FloraBinaryDownload:
        fmt = str(kwargs.get("format", "glb"))
        return self._request_binary("/api/v1/generate", kwargs, f"flora-asset.{fmt}")

    def generate_batch_3d(self, items: List[Dict[str, Any]], filename: Optional[str] = None) -> FloraBinaryDownload:
        body: Dict[str, Any] = {"items": items}
        if filename:
            body["filename"] = filename
        return self._request_binary("/api/v1/batch", body, "flora-batch-3d.zip")

    def generate_25d(self, **kwargs: Any) -> FloraBinaryDownload:
        ext = str(kwargs.get("outputFormat", "zip"))
        return self._request_binary("/api/v1/generate-25d", kwargs, f"flora-25d.{ext}")

    def generate_batch_25d(
        self,
        items: List[Dict[str, Any]],
        defaults: Optional[Dict[str, Any]] = None,
        filename: Optional[str] = None,
    ) -> FloraBinaryDownload:
        body: Dict[str, Any] = {"items": items}
        if defaults:
            body["defaults"] = defaults
        if filename:
            body["filename"] = filename
        return self._request_binary("/api/v1/batch-25d", body, "flora-batch-25d.zip")

    def generate_biome(self, **kwargs: Any) -> FloraBinaryDownload:
        fmt = str(kwargs.get("format", "glb"))
        return self._request_binary("/api/v1/generate-biome", kwargs, f"flora-biome.{fmt}")

    def create_biome_share_link(self, **kwargs: Any) -> Dict[str, Any]:
        return self._request_json("/api/v1/biomes/share", method="POST", payload=kwargs)

    def decode_biome_share_token(self, token: str) -> Dict[str, Any]:
        return self._request_json(f"/api/v1/biomes/share/{urllib.parse.quote(token, safe='')}")

    def list_engines(self) -> Dict[str, Any]:
        return self._request_json("/api/v1/engines")

    def generate_engine_pack(self, engine: str = "godot4", **kwargs: Any) -> FloraBinaryDownload:
        payload: Dict[str, Any] = {"engine": engine, **kwargs}
        return self._request_binary("/api/v1/generate-engine-pack", payload, f"flora-{engine}.zip")

    def submit_job(
        self,
        job_type: str,
        payload: Dict[str, Any],
        webhook_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        body: Dict[str, Any] = {"type": job_type, "payload": payload}
        if webhook_url:
            body["webhookUrl"] = webhook_url
        return self._request_json("/api/v1/jobs", method="POST", payload=body)

    def list_jobs(self, limit: int = 20) -> Dict[str, Any]:
        return self._request_json(f"/api/v1/jobs?limit={int(limit)}")

    def get_job(self, job_id: str) -> Dict[str, Any]:
        return self._request_json(f"/api/v1/jobs/{urllib.parse.quote(job_id, safe='')}")

    def wait_for_job(
        self,
        job_id: str,
        poll_interval_s: float = 0.2,
        timeout_s: float = 60.0,
    ) -> Dict[str, Any]:
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            res = self.get_job(job_id)
            job = res.get("job", {})
            if job.get("status") in ("completed", "failed"):
                return job
            time.sleep(poll_interval_s)
        raise FloraGenApiError(f"Timeout waiting for job {job_id}", 408)

    # Convenience file-saving helpers
    def save_glb(self, species: str, output_path: Union[str, Path], **kwargs: Any) -> Path:
        dl = self.generate_3d(species=species, format="glb", **kwargs)
        return dl.write_to(output_path)

    def save_engine_pack(
        self,
        engine: str,
        species: str,
        output_path: Union[str, Path],
        **kwargs: Any,
    ) -> Path:
        dl = self.generate_engine_pack(engine=engine, species=species, **kwargs)
        return dl.write_to(output_path)

    def save_25d_zip(
        self,
        species: str,
        output_path: Union[str, Path],
        mode: str = "game-sprites",
        style_id: Optional[str] = None,
        **kwargs: Any,
    ) -> Path:
        params: Dict[str, Any] = {"species": species, "mode": mode, "outputFormat": "zip", **kwargs}
        if style_id:
            params["styleId"] = style_id
        dl = self.generate_25d(**params)
        return dl.write_to(output_path)

    def save_biome_glb(self, preset: str, output_path: Union[str, Path], **kwargs: Any) -> Path:
        dl = self.generate_biome(preset=preset, format="glb", **kwargs)
        return dl.write_to(output_path)
`;
}
