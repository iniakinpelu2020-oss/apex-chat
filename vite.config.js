import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const isSingleFile = process.env.SINGLEFILE === '1'

export default defineConfig({
  plugins: isSingleFile ? [react(), viteSingleFile()] : [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/socket.io': {
        target: 'http://127.0.0.1:3001',
        ws: true,
      },
    },
  },
  build: isSingleFile
    ? {
        outDir: 'dist-single',
        assetsInlineLimit: 100000000,
        cssCodeSplit: false,
      }
    : undefined,
})
