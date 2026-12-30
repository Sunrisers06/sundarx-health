import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist/web', emptyOutDir: true },
  // Hosted previews use a host name that is not known here; a local copy keeps Vite's host check.
  server: { allowedHosts: process.env.LOCAL_OPEN === '1' ? undefined : true, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/*.db*'] }, watch: { ignored: ['**/data/**'], awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } } },
  test: { include: ['tests/**/*.test.ts'] },
})
