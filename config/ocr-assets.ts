import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

const require = createRequire(import.meta.url)

/**
 * Fichiers de la reconnaissance de chiffres, servis par l'application elle-même sous `ocr/` (aucun CDN) :
 * le worker de Tesseract.js, son cœur WebAssembly (variante SIMD, moteur LSTM seul) et les données « eng ».
 * Ils sont émis dans `dist/ocr/` à la construction, et servis depuis `node_modules` en développement.
 */
export const OCR_FILES = [
  { name: 'worker.min.js', resolve: () => join(dirname(require.resolve('tesseract.js/package.json')), 'dist', 'worker.min.js'), type: 'text/javascript' },
  {
    name: 'tesseract-core-simd-lstm.wasm.js',
    resolve: () => join(dirname(require.resolve('tesseract.js-core/package.json')), 'tesseract-core-simd-lstm.wasm.js'),
    type: 'text/javascript',
  },
  {
    name: 'eng.traineddata.gz',
    resolve: () => join(dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int', 'eng.traineddata.gz'),
    type: 'application/gzip',
  },
] as const

export function ocrAssets(): Plugin {
  let base = '/'
  return {
    name: 'ocr-assets',
    configResolved(config) {
      base = config.base
    },
    generateBundle() {
      for (const file of OCR_FILES) {
        this.emitFile({ type: 'asset', fileName: `ocr/${file.name}`, source: readFileSync(file.resolve()) })
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? '').split('?')[0]!
        const file = OCR_FILES.find((f) => url === `${base}ocr/${f.name}` || url === `/ocr/${f.name}`)
        if (!file) return next()
        response.setHeader('Content-Type', file.type)
        response.end(readFileSync(file.resolve()))
      })
    },
  }
}
