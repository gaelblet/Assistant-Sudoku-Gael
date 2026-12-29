import { type GrayImage, inkMask } from './image'

/** Case découpée dans la grille redressée : présence d'un chiffre et image normalisée de ce chiffre. */
export interface CellCrop {
  cell: number
  /** Confiance qu'un chiffre est présent (de 0 à 1) : proche de 0 pour une case vide, de 1 pour un chiffre net. */
  presence: number
  hasDigit: boolean
  /** Chiffre seul, noir sur fond blanc, centré dans un carré de CROP_SIZE pixels ; null si la case est vide. */
  image: GrayImage | null
}

export interface ExtractOptions {
  /** Côté de l'image normalisée d'un chiffre, en pixels. */
  cropSize?: number
  /** Hauteur du chiffre dans cette image. */
  digitHeight?: number
  /** Seuil d'encre : un pixel est de l'encre s'il est plus sombre que ce ratio de la moyenne locale. */
  inkRatio?: number
  /** Rayon de la moyenne locale, en cases. */
  inkRadius?: number
  /** Dessine le chiffre avec des niveaux de gris plutôt qu'en noir et blanc. */
  smooth?: boolean
}

/** Proportion de chaque côté d'une case ignorée, où passent les traits de la grille. */
const MARGIN = 0.12
/** Part minimale de la zone centrale couverte d'encre pour parler de chiffre. */
const MIN_INK = 0.02
const FULL_INK = 0.07

/** Composantes connexes (8 voisins) d'un masque ; retourne pour chacune sa liste de pixels. */
function components(mask: Uint8Array, width: number, height: number): number[][] {
  const seen = new Uint8Array(mask.length)
  const result: number[][] = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    const pixels: number[] = []
    const stack = [start]
    seen[start] = 1
    while (stack.length > 0) {
      const p = stack.pop()!
      pixels.push(p)
      const x = p % width
      const y = (p - x) / width
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          const q = ny * width + nx
          if (mask[q] && !seen[q]) {
            seen[q] = 1
            stack.push(q)
          }
        }
      }
    }
    result.push(pixels)
  }
  return result
}

/** Découpe une grille redressée (carré de 9×9 cases) et isole le chiffre de chacune des 81 cases. */
export function extractCells(square: GrayImage, options: ExtractOptions = {}): CellCrop[] {
  const CROP_SIZE = options.cropSize ?? 64
  const DIGIT_HEIGHT = options.digitHeight ?? 40
  const size = square.width
  const cellSize = size / 9
  const radius = Math.round(cellSize * (options.inkRadius ?? 0.6))
  const mask = inkMask(square, radius, options.inkRatio ?? 0.68)
  const crops: CellCrop[] = []
  for (let cell = 0; cell < 81; cell++) {
    const x0 = Math.round((cell % 9) * cellSize + cellSize * MARGIN)
    const y0 = Math.round(Math.floor(cell / 9) * cellSize + cellSize * MARGIN)
    const side = Math.round(cellSize * (1 - 2 * MARGIN))
    const inner = new Uint8Array(side * side)
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) inner[y * side + x] = mask[(y0 + y) * size + x0 + x]!
    // Les composantes qui touchent le bord de la zone sont des restes de traits de grille, pas des chiffres.
    const kept = components(inner, side, side).filter((pixels) => {
      if (pixels.length < 12) return false
      let minX = side
      let maxX = 0
      let minY = side
      let maxY = 0
      let touches = false
      for (const p of pixels) {
        const x = p % side
        const y = (p - x) / side
        if (x === 0 || y === 0 || x === side - 1 || y === side - 1) touches = true
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
      if (!touches) return true
      // Au contact du bord : reste d'un trait de la grille (long, ou décentré), sauf s'il s'agit d'un chiffre qui frôle le bord.
      const spansSide = maxX - minX + 1 >= 0.85 * side || maxY - minY + 1 >= 0.85 * side
      const cx = (minX + maxX) / 2 / side
      const cy = (minY + maxY) / 2 / side
      return !spansSide && cx > 0.25 && cx < 0.75 && cy > 0.25 && cy < 0.75
    })
    const ink = kept.reduce((n, pixels) => n + pixels.length, 0)
    const ratio = ink / (side * side)
    if (ratio < MIN_INK) {
      crops.push({ cell, presence: Math.max(0, Math.min(1, 1 - ratio / MIN_INK)), hasDigit: false, image: null })
      continue
    }
    let minX = side
    let maxX = 0
    let minY = side
    let maxY = 0
    const digit = new Uint8Array(side * side)
    for (const pixels of kept) {
      for (const p of pixels) {
        const x = p % side
        const y = (p - x) / side
        digit[p] = 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    const h = maxY - minY + 1
    const w = maxX - minX + 1
    const scale = DIGIT_HEIGHT / h
    const outW = Math.max(1, Math.round(w * scale))
    const out = new Uint8Array(CROP_SIZE * CROP_SIZE).fill(255)
    const offX = Math.floor((CROP_SIZE - outW) / 2)
    const offY = Math.floor((CROP_SIZE - DIGIT_HEIGHT) / 2)
    for (let y = 0; y < DIGIT_HEIGHT; y++) {
      for (let x = 0; x < outW; x++) {
        // Le pixel de sortie est noir si une part notable de son empreinte dans la zone d'origine est de l'encre.
        const sx0 = minX + Math.floor(x / scale)
        const sx1 = Math.max(sx0 + 1, minX + Math.ceil((x + 1) / scale))
        const sy0 = minY + Math.floor(y / scale)
        const sy1 = Math.max(sy0 + 1, minY + Math.ceil((y + 1) / scale))
        let on = 0
        let total = 0
        for (let sy = sy0; sy < sy1 && sy < side; sy++) {
          for (let sx = sx0; sx < sx1 && sx < side; sx++) {
            total++
            on += digit[sy * side + sx]!
          }
        }
        out[(offY + y) * CROP_SIZE + offX + x] =
          total === 0 ? 255 : (options.smooth ?? true) ? Math.round(255 * (1 - on / total)) : on / total >= 0.5 ? 0 : 255
      }
    }
    crops.push({
      cell,
      presence: Math.max(0, Math.min(1, (ratio - MIN_INK) / (FULL_INK - MIN_INK) * 0.5 + 0.5)),
      hasDigit: true,
      image: { width: CROP_SIZE, height: CROP_SIZE, data: out },
    })
  }
  return crops
}
