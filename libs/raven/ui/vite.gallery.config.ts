import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Serves the page of components the accessibility suite reads; no build and no app holds it.
export default defineConfig({
  root: fileURLToPath(new URL('./e2e/gallery', import.meta.url)),
  cacheDir: fileURLToPath(new URL('./node_modules/.vite-gallery', import.meta.url)),
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
