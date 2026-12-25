import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base so the same build works at a domain root or under /repo-name/ on GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
})
