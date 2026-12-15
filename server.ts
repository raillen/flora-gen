/**
 * Full-stack Express + Vite entry point for Flora Gen Studio.
 * Serves:
 * - Headless 3D Generation REST API (`/api/v1/*`, `/api/v1/openapi.json`)
 * - Model Context Protocol Streamable HTTP Server (`/mcp`)
 * - Flora Gen 3D Studio Web UI (Vite middleware in dev, static `dist/` in production)
 */

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createFloraApiRouter } from './src/api/express-router';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // 1. Mount REST API & MCP Streamable HTTP routes first
  app.use(createFloraApiRouter());

  // 2. Mount Frontend (Vite dev middleware in dev, pre-built static dist/ in production)
  const distDir = resolve(__dirname, 'dist');
  const distIndex = resolve(distDir, 'index.html');

  if (isProduction && existsSync(distIndex)) {
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get(/^(?!\/api(?:\/|$)|\/mcp(?:\/|$)).*/, (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: __dirname,
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `[flora-gen] Studio + 3D API + MCP running at http://${HOST}:${PORT} (${isProduction ? 'production' : 'development'})`,
    );
  });
}

void startServer();
