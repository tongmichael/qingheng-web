import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
export default defineConfig(({ mode }) => ({
  base: './',
  root: __dirname,
  plugins: [vue()],
  resolve: { alias: { '@core': resolve(__dirname, '../../packages/core') } },
  build: {
    outDir: resolve(__dirname, mode === 'static' ? '../../out' : '../../dist/web'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/packages/market/data/') && id.endsWith('snapshot.json'))
            return 'market-snapshot'
        },
      },
    },
  },
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:18930' } },
}))
