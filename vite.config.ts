import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_DATA_REPO ? './' : '/', // GitHub Pages serves the app from a folder
  build: { outDir: 'dist/web', emptyOutDir: true },
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/*.db*'] }, watch: { ignored: ['**/data/**'], awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } } },
  test: { include: ['tests/**/*.test.ts'] },
})
