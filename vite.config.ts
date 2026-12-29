import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { resolveBase } from './config/base.ts'
import { manifest } from './config/manifest.ts'
import { ocrAssets } from './config/ocr-assets.ts'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  base: resolveBase(command, process.env, isPreview),
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    ocrAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,gz}'],
        // Le cœur de reconnaissance (3,9 Mo) et les données de langue (3 Mo) doivent rester disponibles hors ligne.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    // Les tests de parité parcourent toutes les positions des fixtures avec les recherches les plus lourdes (AIC, ALS) : la machine de
    // développement a 3,7 Go de mémoire et exécute les fichiers en parallèle.
    testTimeout: 30000,
  },
}))
