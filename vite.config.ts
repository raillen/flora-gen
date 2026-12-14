import tailwind from 'tailwindcss';
import { fileURLToPath } from 'node:url';
import { build, defineConfig } from 'vite';
import type { Plugin } from 'vite';

function standalonePresentation(): Plugin {
  const moduleName = 'virtual:flora-presentation';
  const resolvedModule = `\0${moduleName}`;
  return {
    name: 'flora-presentation',
    resolveId(source) {
      return source === moduleName ? resolvedModule : undefined;
    },
    async load(identifier) {
      if (identifier !== resolvedModule) return;
      const result = await build({
        configFile: false,
        logLevel: 'error',
        build: {
          write: false,
          minify: true,
          target: 'es2020',
          lib: {
            entry: fileURLToPath(new URL('./src/export/presentation-viewer.ts', import.meta.url)),
            name: 'FloraPresentation',
            formats: ['iife'],
          },
        },
      });
      const outputs = Array.isArray(result) ? result : [result];
      const files = outputs.flatMap(output => 'output' in output ? output.output : []);
      const entry = files[0];
      if (!entry || files.length !== 1 || entry.type !== 'chunk' || entry.imports.length || entry.dynamicImports.length) {
        throw new Error('A apresentação precisa de um único script autônomo.');
      }
      return `export const presentationScript = ${JSON.stringify(entry.code)};`;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [standalonePresentation()],
  ...(process.env.FLORA_STANDALONE === '1'
    ? {
        build: {
          outDir: 'dist-standalone',
          assetsInlineLimit: () => true,
          cssCodeSplit: false,
          rollupOptions: { output: { inlineDynamicImports: true } },
        },
      }
    : {}),
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  css: {
    postcss: {
      plugins: [
        tailwind({
          content: ['./index.html', './src/**/*.ts'],
          theme: {
            extend: {
              fontFamily: {
                sans: ['Inter', 'sans-serif'],
                mono: ['JetBrains Mono', 'monospace'],
              },
              colors: {
                brand: {
                  50: '#eef2ff',
                  100: '#e0e7ff',
                  500: '#2f8a5b',
                  600: '#1f6b45',
                  700: '#185438',
                },
              },
            },
          },
        }),
      ],
    },
  },
});
