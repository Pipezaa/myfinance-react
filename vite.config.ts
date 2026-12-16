import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { readFileSync, writeFileSync } from 'node:fs'

/**
 * Stamp dist/sw.js with a build timestamp so every deploy changes the service
 * worker byte-for-byte and browsers pick up the new app shell.
 */
function swVersionPlugin() {
  return {
    name: 'sw-version',
    apply: 'build' as const,
    closeBundle() {
      const file = path.resolve(import.meta.dirname, 'dist/sw.js')
      try {
        const version = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
        const source = readFileSync(file, 'utf8').replaceAll('__BUILD_VERSION__', version)
        writeFileSync(file, source)
      } catch {
        /* sw.js is optional in some build targets */
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), swVersionPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
