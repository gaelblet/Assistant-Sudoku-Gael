import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import jpeg from 'jpeg-js'
import { PNG } from 'pngjs'
import { applyOrientation, exifOrientation } from '../../src/vision/exif'
import type { GrayImage, RgbaImage } from '../../src/vision/image'

export const VISION_DIR = join(import.meta.dirname, '..', 'fixtures', 'vision')

/** Décode un fichier de fixtures de vision (JPEG avec orientation EXIF appliquée, ou PNG). */
export function decodeFixture(file: string): RgbaImage {
  const bytes = new Uint8Array(readFileSync(join(VISION_DIR, file)))
  if (file.endsWith('.png')) {
    const png = PNG.sync.read(Buffer.from(bytes))
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) }
  }
  const raw = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 1024 })
  return applyOrientation({ width: raw.width, height: raw.height, data: raw.data }, exifOrientation(bytes))
}

export function grayToPng(image: GrayImage): Buffer {
  const png = new PNG({ width: image.width, height: image.height })
  for (let i = 0; i < image.data.length; i++) {
    png.data[i * 4] = png.data[i * 4 + 1] = png.data[i * 4 + 2] = image.data[i]!
    png.data[i * 4 + 3] = 255
  }
  return PNG.sync.write(png)
}
