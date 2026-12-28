import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const isSingleFile = process.env.SINGLEFILE === '1'

export default defineConfig({
  plugins: isSingleFile ? [react(), viteSingleFile()] : [react()],
  build: isSingleFile
    ? {
        outDir: 'dist-single',
        assetsInlineLimit: 100000000,
        cssCodeSplit: false,
      }
    : undefined,
})
