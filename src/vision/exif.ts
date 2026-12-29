import type { RgbaImage } from './image'

/** Orientation EXIF (1 à 8) d'un fichier JPEG ; 1 (aucune rotation) si elle est absente ou illisible. */
export function exifOrientation(bytes: Uint8Array): number {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return 1
    const marker = bytes[offset + 1]!
    if (marker === 0xda || marker === 0xd9) return 1
    const length = view.getUint16(offset + 2)
    if (marker === 0xe1 && length >= 16 && String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) === 'Exif') {
      const tiff = offset + 10
      const little = bytes[tiff] === 0x49
      const ifd = tiff + view.getUint32(tiff + 4, little)
      if (ifd + 2 > bytes.length) return 1
      const count = view.getUint16(ifd, little)
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12
        if (entry + 12 > bytes.length) return 1
        if (view.getUint16(entry, little) === 0x0112) {
          const value = view.getUint16(entry + 8, little)
          return value >= 1 && value <= 8 ? value : 1
        }
      }
      return 1
    }
    offset += 2 + length
  }
  return 1
}

/** Applique une orientation EXIF : retourne l'image telle qu'on doit la voir. */
export function applyOrientation(image: RgbaImage, orientation: number): RgbaImage {
  if (orientation === 1) return image
  const { width: w, height: h } = image
  const swap = orientation >= 5
  const width = swap ? h : w
  const height = swap ? w : h
  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let nx: number
      let ny: number
      switch (orientation) {
        case 2: nx = w - 1 - x; ny = y; break
        case 3: nx = w - 1 - x; ny = h - 1 - y; break
        case 4: nx = x; ny = h - 1 - y; break
        case 5: nx = y; ny = x; break
        case 6: nx = h - 1 - y; ny = x; break
        case 7: nx = h - 1 - y; ny = w - 1 - x; break
        default: nx = y; ny = w - 1 - x; break
      }
      const from = (y * w + x) * 4
      const to = (ny * width + nx) * 4
      out[to] = image.data[from]!
      out[to + 1] = image.data[from + 1]!
      out[to + 2] = image.data[from + 2]!
      out[to + 3] = image.data[from + 3]!
    }
  }
  return { width, height, data: out }
}
