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

function readCliFlag(names: readonly string[]): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    for (const name of names) {
      if (arg === name && i + 1 < args.length) {
        return args[i + 1];
      }
      if (arg.startsWith(`${name}=`)) {
        return arg.slice(name.length + 1);
      }
    }
  }
  return undefined;
}

function resolveListenPort(): number {
  const cliPort = Number(readCliFlag(['--port', '-p']));
  if (Number.isInteger(cliPort) && cliPort > 0 && cliPort <= 65535) {
    return cliPort;
  }

  const envPort = process.env.PORT ? Number(process.env.PORT) : undefined;
  const nginxPort = process.env.NGINX_PORT ? Number(process.env.NGINX_PORT) : undefined;
  if (envPort && Number.isInteger(envPort) && envPort > 0 && envPort <= 65535 && envPort !== nginxPort) {
    return envPort;
  }

  const defaultAppPort = process.env.DEFAULT_APP_PORT ? Number(process.env.DEFAULT_APP_PORT) : undefined;
  if (defaultAppPort && Number.isInteger(defaultAppPort) && defaultAppPort > 0 && defaultAppPort <= 65535) {
    return defaultAppPort;
  }

  return 3000;
}

const PORT = resolveListenPort();
const HOST = readCliFlag(['--host']) ?? process.env.HOST ?? '0.0.0.0';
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

  let viteClose: (() => Promise<void>) | undefined;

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
        hmr: process.env.ENABLE_HMR === 'true' ? undefined : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    viteClose = () => vite.close();
  }

  const httpServer = app.listen(PORT, HOST, () => {
    console.log(
      `[flora-gen] Studio + 3D API + MCP running at http://${HOST}:${PORT} (${isProduction ? 'production' : 'development'})`,
    );
  });

  httpServer.on('error', err => {
    console.error(`[flora-gen] Failed to bind http://${HOST}:${PORT}:`, err);
    process.exit(1);
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (viteClose) {
        void viteClose().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch(err => {
  console.error('[flora-gen] Server startup failed:', err);
  process.exit(1);
});
