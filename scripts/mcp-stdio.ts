#!/usr/bin/env tsx
/**
 * Local stdio Model Context Protocol (MCP 2025-03-26) server for Flora Gen 3D.
 * Run with: `npm run mcp` or `npx tsx scripts/mcp-stdio.ts`
 *
 * Allows local code agents (Claude Code, Cursor, Windsurf, Gemini CLI, Codex)
 * to discover all 150+ botanical species and generate validated `.glb`, `.obj`,
 * and Multi-LOD `.zip` files directly into the project folder (confined to
 * `FLORA_OUTPUT_DIR` or `process.cwd()`).
 */

import { createInterface } from 'node:readline';
import { EphemeralArtifactStore } from '../src/api/artifact-store';
import { handleMcpJsonRpcMessage } from '../src/api/mcp-handler';

const artifactStore = new EphemeralArtifactStore();
const allowedOutputDir = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
const publicBaseUrl = process.env.FLORA_PUBLIC_URL?.trim() || 'http://localhost:3000';

const rl = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

function writeJsonRpc(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

rl.on('line', rawLine => {
  const line = rawLine.trim();
  if (!line) return;

  void (async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      writeJsonRpc({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON on stdin.' },
      });
      return;
    }

    const reply = await handleMcpJsonRpcMessage(parsed, {
      artifactStore,
      publicBaseUrl,
      allowedOutputDir,
    });

    if (reply !== null) {
      writeJsonRpc(reply);
    }
  })();
});

process.stderr.write(`[flora-gen-mcp] stdio server ready (output confined to ${allowedOutputDir})\n`);
