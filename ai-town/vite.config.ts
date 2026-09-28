import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const devApiProxy = process.env.VITE_DEV_API_PROXY?.replace(/\/$/, '');

// https://vitejs.dev/config/
export default defineConfig({
  // Local development keeps /ai-town; production is mounted at /town/ by the gateway.
  base: process.env.VITE_BASE_PATH ?? '/ai-town/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;
          const pixiPackage = id.match(/\/node_modules\/@pixi\/([^/]+)\//)?.[1];
          if (id.includes('/node_modules/pixi.js/')) return 'pixi-core';
          if (id.includes('/node_modules/pixi-viewport/')) return 'pixi-viewport';
          if (pixiPackage && ['core', 'constants', 'math', 'settings', 'utils', 'runner', 'extensions', 'color'].includes(pixiPackage)) return 'pixi-foundation';
          if (pixiPackage && ['graphics', 'mesh', 'mesh-extras', 'sprite', 'sprite-animated', 'sprite-tiling', 'spritesheet', 'text', 'text-bitmap', 'text-html', 'filters', 'filter-alpha', 'filter-blur', 'filter-color-matrix', 'filter-displacement', 'filter-fxaa', 'filter-noise', 'compressed-textures', 'assets', 'extract', 'prepare', 'particle-container'].includes(pixiPackage)) return 'pixi-rendering';
          if (pixiPackage) return 'pixi-interaction';
        },
      },
    },
  },
  server: {
    allowedHosts: ['ai-town-your-app-name.fly.dev', 'localhost', '127.0.0.1'],
    ...(devApiProxy ? {
      proxy: {
        '/api': {
          target: devApiProxy,
          changeOrigin: true,
        },
      },
    } : {}),
  },
});
