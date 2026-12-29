import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DigitRecognizer } from '../../src/vision/recognizer'
import { type GridReading, readGrid } from '../../src/vision/pipeline'
import { createTesseractRecognizer } from '../../src/vision/tesseract'
import { decodeFixture, grayToPng, VISION_DIR } from './decode'

interface Expected {
  file: string
  kind: 'photo' | 'capture'
  givens: string
}
const expected = JSON.parse(readFileSync(join(VISION_DIR, 'expected.json'), 'utf8')) as Expected[]
const langPath = join(import.meta.dirname, '..', '..', 'node_modules/@tesseract.js-data/eng/4.0.0_best_int')

let recognizer: DigitRecognizer
const readings = new Map<string, GridReading>()
let fetchCalls = 0

beforeAll(async () => {
  // Aucune requête réseau ne doit partir pendant l'analyse (REQ-CAM-001-S04).
  vi.stubGlobal('fetch', () => {
    fetchCalls++
    return Promise.reject(new Error('réseau interdit'))
  })
  recognizer = await createTesseractRecognizer(async (image) => grayToPng(image), { langPath })
  for (const { file } of expected) {
    const reading = await readGrid(decodeFixture(file), recognizer)
    readings.set(file, reading!)
  }
}, 300000)

afterAll(async () => {
  await recognizer?.close()
  vi.unstubAllGlobals()
})

const text = (reading: GridReading) => reading.givens.map((d) => d ?? '.').join('')

// Feature: Lire les chiffres imprimés de la grille (REQ-CAM-003)
describe('REQ-CAM-003 : reconnaissance', () => {
  // Scenario REQ-CAM-003-S01 : cases vides et cases remplies
  it.each(expected.map((e) => [e.file, e] as const))('rend 81 cases, chacune vide ou de 1 à 9, avec une confiance (%s)', (file) => {
    const reading = readings.get(file)!
    expect(reading.givens).toHaveLength(81)
    expect(reading.confidence).toHaveLength(81)
    for (const digit of reading.givens) expect(digit === null || (digit >= 1 && digit <= 9)).toBe(true)
    for (const c of reading.confidence) expect(c >= 0 && c <= 1).toBe(true)
  })

  // Scenario REQ-CAM-003-S02 : précision sur les fixtures
  it('lit les 5 fixtures : captures exactes, au plus une case fausse sur 405 au total', () => {
    let wrong = 0
    for (const { file, kind, givens } of expected) {
      const got = text(readings.get(file)!)
      const bad = [...givens].filter((c, i) => c !== got[i]).length
      if (kind === 'capture') expect(got, file).toBe(givens)
      wrong += bad
    }
    expect(wrong).toBeLessThanOrEqual(1)
  })

  // Scenario REQ-CAM-003-S03 : chiffres fantômes du verso
  it('ignore les chiffres du verso qui transparaissent sur la photo double page', () => {
    const reading = readings.get('giga-105-photo.jpg')!
    const want = expected.find((e) => e.file === 'giga-105-photo.jpg')!.givens
    const ghosts = [...want].map((c, i) => (c === '.' && reading.givens[i] !== null ? i : -1)).filter((i) => i >= 0)
    expect(ghosts).toEqual([])
  })

  it('signale à vérifier les cases lues avec peu de confiance', () => {
    for (const reading of readings.values()) {
      for (const cell of reading.uncertain) {
        expect(reading.givens[cell] === null || reading.confidence[cell]! < 0.75).toBe(true)
      }
      for (let cell = 0; cell < 81; cell++) {
        if (reading.givens[cell] !== null && reading.confidence[cell]! < 0.75) expect(reading.uncertain).toContain(cell)
      }
    }
  })

  // Scenario REQ-CAM-001-S04 : aucune donnée n'est envoyée
  it('n’envoie aucune requête réseau pendant l’analyse', () => {
    expect(fetchCalls).toBe(0)
  })

  it('rend null pour une image sans grille', async () => {
    const data = new Uint8Array(300 * 200 * 4).fill(200)
    expect(await readGrid({ width: 300, height: 200, data }, recognizer)).toBeNull()
  })
})
