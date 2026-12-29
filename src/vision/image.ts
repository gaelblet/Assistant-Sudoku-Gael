// Images en octets, sans canevas ni DOM : les fonctions de vision se testent sous Node (REQ-CAM-002).

/** Image en niveaux de gris : 0 = noir, 255 = blanc. */
export interface GrayImage {
  readonly width: number
  readonly height: number
  readonly data: Uint8Array
}

/** Image en couleurs, 4 octets par pixel (rouge, vert, bleu, opacité). */
export interface RgbaImage {
  readonly width: number
  readonly height: number
  readonly data: Uint8Array | Uint8ClampedArray
}

export function toGray(image: RgbaImage): GrayImage {
  const out = new Uint8Array(image.width * image.height)
  const src = image.data
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = (src[j]! * 299 + src[j + 1]! * 587 + src[j + 2]! * 114 + 500) / 1000
  }
  return { width: image.width, height: image.height, data: out }
}

/** Réduit l'image par moyenne de blocs pour que son grand côté ne dépasse pas `maxSide`. Retourne aussi le facteur. */
export function shrink(image: GrayImage, maxSide: number): { image: GrayImage; scale: number } {
  const factor = Math.max(1, Math.ceil(Math.max(image.width, image.height) / maxSide))
  if (factor === 1) return { image, scale: 1 }
  const width = Math.floor(image.width / factor)
  const height = Math.floor(image.height / factor)
  const out = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0
      for (let dy = 0; dy < factor; dy++) {
        const row = (y * factor + dy) * image.width + x * factor
        for (let dx = 0; dx < factor; dx++) sum += image.data[row + dx]!
      }
      out[y * width + x] = sum / (factor * factor)
    }
  }
  return { image: { width, height, data: out }, scale: factor }
}

/** Valeur bilinéaire en (x, y), les centres de pixels étant en coordonnées entières ; bords prolongés. */
export function sample(image: GrayImage, x: number, y: number): number {
  const cx = Math.min(Math.max(x, 0), image.width - 1)
  const cy = Math.min(Math.max(y, 0), image.height - 1)
  const x0 = Math.floor(cx)
  const y0 = Math.floor(cy)
  const x1 = Math.min(x0 + 1, image.width - 1)
  const y1 = Math.min(y0 + 1, image.height - 1)
  const fx = cx - x0
  const fy = cy - y0
  const d = image.data
  const w = image.width
  const top = d[y0 * w + x0]! * (1 - fx) + d[y0 * w + x1]! * fx
  const bottom = d[y1 * w + x0]! * (1 - fx) + d[y1 * w + x1]! * fx
  return top * (1 - fy) + bottom * fy
}

/** Moyenne locale sur un carré de côté 2·radius+1, par image intégrale. */
export function localMean(image: GrayImage, radius: number): Float32Array {
  const { width, height, data } = image
  const stride = width + 1
  const integral = new Float64Array(stride * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += data[y * width + x]!
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1]! + row
    }
  }
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const sum =
        integral[y1 * stride + x1]! - integral[y0 * stride + x1]! - integral[y1 * stride + x0]! + integral[y0 * stride + x0]!
      out[y * width + x] = sum / ((x1 - x0) * (y1 - y0))
    }
  }
  return out
}

/**
 * Pixels « encre » : nettement plus sombres que leur voisinage (ratio de la moyenne locale), ce qui garde les traits
 * noirs et les chiffres et laisse de côté les fonds clairs et les traits colorés peu contrastés.
 */
export function inkMask(image: GrayImage, radius: number, ratio: number): Uint8Array {
  const mean = localMean(image, radius)
  const mask = new Uint8Array(image.data.length)
  for (let i = 0; i < mask.length; i++) mask[i] = image.data[i]! < mean[i]! * ratio ? 1 : 0
  return mask
}

/** Seuil d'Otsu d'un histogramme de 256 classes. */
export function otsu(histogram: ArrayLike<number>): number {
  let total = 0
  let sumAll = 0
  for (let i = 0; i < 256; i++) {
    total += histogram[i]!
    sumAll += i * histogram[i]!
  }
  let weightBack = 0
  let sumBack = 0
  let best = 0
  let bestVariance = -1
  for (let t = 0; t < 256; t++) {
    weightBack += histogram[t]!
    if (weightBack === 0) continue
    const weightFront = total - weightBack
    if (weightFront === 0) break
    sumBack += t * histogram[t]!
    const meanBack = sumBack / weightBack
    const meanFront = (sumAll - sumBack) / weightFront
    const variance = weightBack * weightFront * (meanBack - meanFront) ** 2
    if (variance > bestVariance) {
      bestVariance = variance
      best = t
    }
  }
  return best
}

/** Tourne une image de `quarterTurns` quarts de tour dans le sens des aiguilles d'une montre (0 à 3). */
export function rotateGray(image: GrayImage, quarterTurns: number): GrayImage {
  const turns = ((quarterTurns % 4) + 4) % 4
  if (turns === 0) return image
  const { width: w, height: h } = image
  const width = turns === 2 ? w : h
  const height = turns === 2 ? h : w
  const out = new Uint8Array(width * height)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = turns === 1 ? h - 1 - y : turns === 2 ? w - 1 - x : y
      const ny = turns === 1 ? x : turns === 2 ? h - 1 - y : w - 1 - x
      out[ny * width + nx] = image.data[y * w + x]!
    }
  }
  return { width, height, data: out }
}

/** Somme d'un masque 0/1 sur chaque carré de côté 2·radius+1 (bords tronqués), par image intégrale. */
function windowCount(mask: Uint8Array, width: number, height: number, radius: number): Int32Array {
  const stride = width + 1
  const integral = new Int32Array(stride * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += mask[y * width + x]!
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1]! + row
    }
  }
  const out = new Int32Array(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      out[y * width + x] =
        integral[y1 * stride + x1]! - integral[y0 * stride + x1]! - integral[y1 * stride + x0]! + integral[y0 * stride + x0]!
    }
  }
  return out
}

/**
 * Retire d'un masque les masses épaisses (ombres, fond de table, reliure) et ne garde que les structures fines
 * (traits, chiffres) : un pixel est dans une masse si un carré de côté 2·radius+1 est entièrement plein autour de lui,
 * et on efface cette masse élargie de `margin` pixels.
 */
export function removeThickBlobs(mask: Uint8Array, width: number, height: number, radius: number, margin: number): Uint8Array {
  const full = (2 * radius + 1) ** 2
  const counts = windowCount(mask, width, height, radius)
  const core = new Uint8Array(mask.length)
  for (let i = 0; i < core.length; i++) core[i] = counts[i] === full ? 1 : 0
  // Un coin de masse tronqué par le bord de l'image n'atteint jamais la pleine surface : on traite les bords à part.
  const grown = windowCount(core, width, height, radius + margin)
  const out = new Uint8Array(mask.length)
  for (let i = 0; i < out.length; i++) out[i] = mask[i] && grown[i] === 0 ? 1 : 0
  return out
}
