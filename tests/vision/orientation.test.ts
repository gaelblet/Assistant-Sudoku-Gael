import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { solveInfo } from '../../src/engine/backtracking'
import { applyOrientation } from '../../src/vision/exif'
import { readGrid } from '../../src/vision/pipeline'
import type { DigitRecognizer } from '../../src/vision/recognizer'
import { createTesseractRecognizer } from '../../src/vision/tesseract'
import { decodeFixture, grayToPng, VISION_DIR } from './decode'

const langPath = join(import.meta.dirname, '..', '..', 'node_modules/@tesseract.js-data/eng/4.0.0_best_int')
const expected = JSON.parse(readFileSync(join(VISION_DIR, 'expected.json'), 'utf8')) as { file: string; givens: string }[]
const MAESTRO_80 = expected.find((e) => e.file === 'Maestro-80.jpg')!.givens

let recognizer: DigitRecognizer
let calls = 0
const upright = decodeFixture('Maestro-80.jpg')
const text = (givens: (number | null)[]) => givens.map((d) => d ?? '.').join('')

beforeAll(async () => {
  const inner = await createTesseractRecognizer(async (image) => grayToPng(image), { langPath })
  recognizer = {
    recognize(image) {
      calls++
      return inner.recognize(image)
    },
    close: () => inner.close(),
  }
}, 120000)

afterAll(async () => {
  await recognizer?.close()
})

// Feature: Remettre une grille à l'endroit (REQ-CAM-005)
describe('REQ-CAM-005 : orientation de la grille', () => {
  // Scenario REQ-CAM-005-S01 : grille à l'envers
  it('remet à l’endroit une grille retournée d’un demi-tour', async () => {
    const reading = await readGrid(applyOrientation(upright, 3), recognizer)
    expect(text(reading!.givens)).toBe(MAESTRO_80)
    expect(reading!.rotation).toBe(180)
  }, 120000)

  // Scenario REQ-CAM-005-S02 : quarts de tour
  it.each([
    [6, 270],
    [8, 90],
  ])('remet à l’endroit une grille tournée (orientation EXIF %i, rotation de retour %i°)', async (code, rotation) => {
    const reading = await readGrid(applyOrientation(upright, code), recognizer)
    expect(text(reading!.givens)).toBe(MAESTRO_80)
    expect(reading!.rotation).toBe(rotation)
  }, 120000)

  // Scenario REQ-CAM-005-S03 : grille à l'endroit → aucune autre orientation essayée
  it('n’essaie pas les autres orientations quand la première est sûre', async () => {
    calls = 0
    const reading = await readGrid(upright, recognizer)
    expect(text(reading!.givens)).toBe(MAESTRO_80)
    expect(reading!.rotation).toBe(0)
    // Une lecture par chiffre : l'échantillon d'orientation est réutilisé, rien n'est lu deux fois.
    expect(calls).toBe(MAESTRO_80.replaceAll('.', '').length)
  }, 120000)
})

// Photos prises avec le téléphone à plat : l'orientation EXIF n'est pas fiable, les grilles sont à l'endroit ou à l'envers.
const FLAT_PHOTOS: [string, 0 | 180][] = [
  ['20261229_150132.jpg', 0],
  ['20261229_150147.jpg', 0],
  ['20261229_150312.jpg', 180],
  ['20261229_150404.jpg', 180],
  ['20261229_150416.jpg', 180],
  ['20261229_150427.jpg', 180],
]

describe('REQ-CAM-005 : photos prises à plat', () => {
  // Scenario REQ-CAM-005-S04 : photos à plat des fixtures
  it.each(FLAT_PHOTOS)('lit %s, remise à l’endroit, avec une solution unique', async (file, rotation) => {
    const reading = await readGrid(decodeFixture(file), recognizer)
    expect(reading).not.toBeNull()
    expect(reading!.rotation).toBe(rotation)
    expect(reading!.givens.filter((d) => d !== null).length).toBeGreaterThanOrEqual(17)
    expect(solveInfo(reading!.givens).status).toBe('unique')
    expect(reading!.uncertain).toEqual([])
  }, 120000)
})
