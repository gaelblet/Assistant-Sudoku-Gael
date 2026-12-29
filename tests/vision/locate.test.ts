import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import jpeg from 'jpeg-js'
import { describe, expect, it } from 'vitest'
import { applyOrientation, exifOrientation } from '../../src/vision/exif'
import { toGray } from '../../src/vision/image'
import { gridLinePositions, straighten } from '../../src/vision/lines'
import { locateGrid, warpGrid } from '../../src/vision/locate'
import { decodeFixture, VISION_DIR } from './decode'

const captures = ['difficile-capture.png', 'maestro-78-capture.png']
const photos = ['giga-104-photo.jpg', 'giga-105-photo.jpg']
const square = (file: string) => {
  const gray = toGray(decodeFixture(file))
  return { gray, geometry: locateGrid(gray) }
}

// Feature: Charger une grille à partir d'une photo (REQ-CAM-001)
describe('REQ-CAM-001 : image', () => {
  // Scenario REQ-CAM-001-S02 : orientation EXIF respectée
  it('lit l’orientation EXIF des photos et les redresse en portrait', () => {
    for (const file of photos) {
      const bytes = new Uint8Array(readFileSync(join(VISION_DIR, file)))
      expect(exifOrientation(bytes), file).toBe(6)
      const raw = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 1024 })
      expect([raw.width, raw.height]).toEqual([4000, 3000])
      const turned = applyOrientation({ width: raw.width, height: raw.height, data: raw.data }, 6)
      expect([turned.width, turned.height]).toEqual([3000, 4000])
    }
  }, 60000)

  it('ne tourne pas une image sans orientation ni un fichier qui n’est pas un JPEG', () => {
    expect(exifOrientation(new Uint8Array([1, 2, 3]))).toBe(1)
    expect(exifOrientation(new Uint8Array(readFileSync(join(VISION_DIR, 'maestro-78-capture.png'))))).toBe(1)
    const tiny = { width: 2, height: 1, data: new Uint8Array([1, 1, 1, 255, 2, 2, 2, 255]) }
    expect(applyOrientation(tiny, 1)).toBe(tiny)
    const rotated = applyOrientation(tiny, 6)
    expect([rotated.width, rotated.height]).toEqual([1, 2])
    expect(rotated.data[0]).toBe(1)
    expect(rotated.data[4]).toBe(2)
    const mirrored = applyOrientation(tiny, 2)
    expect(mirrored.data[0]).toBe(2)
  })
})

// Feature: Trouver la grille dans l'image et la ramener à un carré (REQ-CAM-002)
describe('REQ-CAM-002 : localisation et redressement', () => {
  // Scenario REQ-CAM-002-S02 : capture d'écran droite
  it.each(captures)('trouve les quatre coins d’une grille droite : %s', (file) => {
    const { geometry } = square(file)
    expect(geometry).not.toBeNull()
    const [tl, tr, br, bl] = geometry!.corners
    const width = tr.x - tl.x
    expect(Math.abs(bl.x - tl.x) / width).toBeLessThan(0.01)
    expect(Math.abs(br.x - tr.x) / width).toBeLessThan(0.01)
    expect(Math.abs(tr.y - tl.y) / width).toBeLessThan(0.01)
    expect(Math.abs(br.y - bl.y) / width).toBeLessThan(0.01)
    expect((br.y - tr.y) / width).toBeGreaterThan(0.95)
    expect((br.y - tr.y) / width).toBeLessThan(1.05)
  })

  // Scenario REQ-CAM-002-S03 : photo de papier de travers
  it.each(photos)('redresse une photo de papier : les 10 traits tombent aux multiples de la case (%s)', (file) => {
    const { gray, geometry } = square(file)
    expect(geometry).not.toBeNull()
    const lines = gridLinePositions(straighten(warpGrid(gray, geometry!, 720)))
    for (const positions of [lines.xs, lines.ys]) {
      positions.forEach((p, k) => expect(Math.abs(p - k * 80), `trait ${k} de ${file}`).toBeLessThanOrEqual(5))
    }
  }, 60000)

  // Scenario REQ-CAM-002-S04 : image sans grille
  it('répond « introuvable » pour une image sans grille', () => {
    const width = 600
    const height = 400
    const data = new Uint8Array(width * height)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = 120 + ((x * 7 + y * 13) % 40)
    expect(locateGrid({ width, height, data })).toBeNull()
    expect(locateGrid({ width, height, data: new Uint8Array(width * height).fill(255) })).toBeNull()
  })

  // Scenario REQ-CAM-002-S01 : fonctions sans dépendance au navigateur
  it('s’exécute sous Node, sans canevas ni DOM', () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined')
    expect(typeof (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement).toBe('undefined')
    const { gray, geometry } = square('difficile-capture.png')
    expect(warpGrid(gray, geometry!, 360).data).toHaveLength(360 * 360)
  })
})
