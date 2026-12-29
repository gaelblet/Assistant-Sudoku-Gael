import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'
import type { GrayImage } from './image'
import type { DigitRecognizer } from './recognizer'

export interface TesseractPaths {
  /** Mode de segmentation de Tesseract (PSM) ; « un mot » par défaut, qui a lu les 96 chiffres des fixtures sans erreur. */
  pageSegMode?: PSM
  workerPath?: string
  corePath?: string
  langPath?: string
}

/** Image encodée acceptée par Tesseract : octets PNG (Node) ou Blob (navigateur). */
export type EncodedImage = Blob | Uint8Array | ArrayBuffer

/**
 * Reconnaissance de chiffres avec Tesseract.js (moteur LSTM, chiffres de 1 à 9, un chiffre par image).
 * Tout se passe dans le navigateur : les fichiers du moteur et la langue sont servis par l'application elle-même.
 */
export async function createTesseractRecognizer(
  encode: (image: GrayImage) => Promise<EncodedImage>,
  paths: TesseractPaths = {},
): Promise<DigitRecognizer> {
  const { pageSegMode, ...workerPaths } = paths
  const worker: Worker = await createWorker('eng', OEM.LSTM_ONLY, { ...workerPaths, cacheMethod: 'none', gzip: true })
  await worker.setParameters({
    tessedit_char_whitelist: '123456789',
    tessedit_pageseg_mode: pageSegMode ?? PSM.SINGLE_WORD,
  })
  return {
    async recognize(image) {
      const { data } = await worker.recognize((await encode(image)) as Blob)
      const text = data.text.replace(/\s/g, '')
      const digit = /^[1-9]$/.test(text) ? Number(text) : null
      return { digit, confidence: digit === null ? 0 : Math.max(0, Math.min(1, data.confidence / 100)) }
    },
    async close() {
      await worker.terminate()
    },
  }
}
