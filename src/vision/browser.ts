import type { GrayImage, RgbaImage } from './image'
import type { DigitRecognizer } from './recognizer'
import { createTesseractRecognizer } from './tesseract'

/** Le fichier choisi n'a pas pu être lu comme une image. */
export class ImageDecodeError extends Error {
  constructor(message = 'Ce fichier n’est pas une image lisible.') {
    super(message)
    this.name = 'ImageDecodeError'
  }
}

/** Plus grand côté conservé à la lecture : une photo de 12 Mpx tient en mémoire sur un téléphone après réduction. */
const MAX_SIDE = 3000

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/** Décode une photo ou une capture d'écran, en respectant l'orientation EXIF (l'élément `img` l'applique). */
export async function decodeImageFile(file: Blob, maxSide = MAX_SIDE): Promise<RgbaImage> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch {
      throw new ImageDecodeError()
    }
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = canvasOf(width, height)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context === null) throw new ImageDecodeError('Le navigateur ne permet pas de lire cette image.')
    context.drawImage(img, 0, 0, width, height)
    return context.getImageData(0, 0, width, height)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function grayCanvas(image: GrayImage): HTMLCanvasElement {
  const canvas = canvasOf(image.width, image.height)
  const context = canvas.getContext('2d')!
  const out = context.createImageData(image.width, image.height)
  for (let i = 0; i < image.data.length; i++) {
    out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = image.data[i]!
    out.data[i * 4 + 3] = 255
  }
  context.putImageData(out, 0, 0)
  return canvas
}

export function grayToDataUrl(image: GrayImage): string {
  return grayCanvas(image).toDataURL('image/png')
}

export function encodeGrayPng(image: GrayImage): Promise<Blob> {
  return new Promise((resolve, reject) => {
    grayCanvas(image).toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encodage PNG impossible.'))), 'image/png')
  })
}

/** Reconnaissance dans le navigateur, avec les fichiers servis sous `ocr/` par l'application (hors ligne possible). */
export function createBrowserRecognizer(): Promise<DigitRecognizer> {
  const base = `${import.meta.env.BASE_URL}ocr/`
  const absolute = (name: string) => new URL(`${base}${name}`, window.location.href).href
  return createTesseractRecognizer(encodeGrayPng, {
    workerPath: absolute('worker.min.js'),
    corePath: absolute('tesseract-core-simd-lstm.wasm.js'),
    langPath: absolute('').replace(/\/$/, ''),
  })
}
