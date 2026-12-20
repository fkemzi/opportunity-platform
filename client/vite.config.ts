import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 开发时通过 /api 代理到本地后端；生产环境由 Express 托管 client/dist 静态资源
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 3000,
  },
})
