import tailwind from 'tailwindcss';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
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
                  500: '#6366f1',
                  600: '#4f46e5',
                  700: '#4338ca',
                },
              },
            },
          },
        }),
      ],
    },
  },
});
