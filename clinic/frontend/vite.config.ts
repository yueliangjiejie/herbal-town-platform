import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  // Local development uses /; production is mounted at /clinic/ by the gateway.
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins:[vue()],
  server:{port:3000, proxy:{'/api':'http://localhost:8000','/uploads':'http://localhost:8000'}}
})
