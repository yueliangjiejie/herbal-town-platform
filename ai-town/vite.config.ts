import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const devApiProxy = process.env.VITE_DEV_API_PROXY?.replace(/\/$/, '');

// https://vitejs.dev/config/
export default defineConfig({
  // Local development keeps /ai-town; production is mounted at /town/ by the gateway.
  base: process.env.VITE_BASE_PATH ?? '/ai-town/',
  plugins: [react()],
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
