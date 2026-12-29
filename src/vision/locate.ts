import { type GrayImage, inkMask, sample, shrink } from './image'

export interface Point {
  x: number
  y: number
}

/**
 * Géométrie d'une grille dans l'image : les quatre coins (haut gauche, haut droit, bas droit, bas gauche) et la
 * courbure des quatre bords, mesurée dans le repère redressé où la grille est le carré unité.
 */
export interface GridGeometry {
  corners: [Point, Point, Point, Point]
  /** Écart de chaque bord à la droite idéale, en fraction de la largeur de la grille, tabulé sur [0, 1]. */
  top: number[]
  bottom: number[]
  left: number[]
  right: number[]
}

const SAMPLES = 64

type Matrix = number[]

/** Homographie (8 coefficients, h33 = 1) qui envoie les quatre points `from` sur les quatre points `to`. */
export function homography(from: readonly Point[], to: readonly Point[]): Matrix {
  const a: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]!
    const { x: u, y: v } = to[i]!
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let row = col + 1; row < 8; row++) if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row
    ;[a[col], a[pivot]] = [a[pivot]!, a[col]!]
    const p = a[col]![col]!
    for (let k = col; k < 9; k++) a[col]![k]! /= p
    for (let row = 0; row < 8; row++) {
      if (row === col) continue
      const f = a[row]![col]!
      for (let k = col; k < 9; k++) a[row]![k]! -= f * a[col]![k]!
    }
  }
  return a.map((row) => row[8]!)
}

export function applyHomography(h: Matrix, x: number, y: number): Point {
  const w = h[6]! * x + h[7]! * y + 1
  return { x: (h[0]! * x + h[1]! * y + h[2]!) / w, y: (h[3]! * x + h[4]! * y + h[5]!) / w }
}

/** Plus grande composante connexe (8 voisins) dont la boîte englobante est à peu près carrée. */
function largestSquareComponent(mask: Uint8Array, width: number, height: number): number[] | null {
  const seen = new Uint8Array(mask.length)
  const stack: number[] = []
  let best: number[] | null = null
  let bestArea = 0
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    const pixels: number[] = []
    let minX = width
    let maxX = 0
    let minY = height
    let maxY = 0
    stack.push(start)
    seen[start] = 1
    while (stack.length > 0) {
      const p = stack.pop()!
      pixels.push(p)
      const x = p % width
      const y = (p - x) / width
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= height) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= width) continue
          const q = ny * width + nx
          if (mask[q] && !seen[q]) {
            seen[q] = 1
            stack.push(q)
          }
        }
      }
    }
    const w = maxX - minX + 1
    const h = maxY - minY + 1
    const aspect = w / h
    const area = w * h
    if (aspect > 0.55 && aspect < 1.8 && area > bestArea && pixels.length > 4 * Math.max(w, h)) {
      best = pixels
      bestArea = area
    }
  }
  if (bestArea < 0.1 * width * height) return null
  return best
}

/** Médiane glissante sur un tableau, pour écarter les mesures isolées. */
function smooth(values: number[]): number[] {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b)
    return window[Math.floor(window.length / 2)]!
  })
}

/** Tabule une série de mesures (u, valeur) sur SAMPLES+1 abscisses régulières, en comblant les trous. */
function tabulate(measures: [number, number][]): number[] {
  const bins: number[][] = Array.from({ length: SAMPLES + 1 }, () => [])
  for (const [u, value] of measures) {
    if (u < -0.02 || u > 1.02) continue
    bins[Math.min(SAMPLES, Math.max(0, Math.round(u * SAMPLES)))]!.push(value)
  }
  const med = bins.map((b) => (b.length ? b.sort((x, y) => x - y)[Math.floor(b.length / 2)]! : Number.NaN))
  for (let i = 0; i <= SAMPLES; i++) {
    if (!Number.isNaN(med[i]!)) continue
    let l = i - 1
    while (l >= 0 && Number.isNaN(med[l]!)) l--
    let r = i + 1
    while (r <= SAMPLES && Number.isNaN(med[r]!)) r++
    if (l < 0 && r > SAMPLES) med[i] = 0
    else if (l < 0) med[i] = med[r]!
    else if (r > SAMPLES) med[i] = med[l]!
    else med[i] = med[l]! + ((med[r]! - med[l]!) * (i - l)) / (r - l)
  }
  return smooth(med)
}

function lookup(table: number[], t: number): number {
  const f = Math.min(Math.max(t, 0), 1) * SAMPLES
  const i = Math.min(Math.floor(f), SAMPLES - 1)
  return table[i]! + (table[i + 1]! - table[i]!) * (f - i)
}

const WORK_SIDE = 1000

/**
 * Trouve la grille : plus grande composante sombre à peu près carrée (le cadre et les traits), ses quatre coins,
 * puis la courbure de ses bords. Retourne null quand aucune grille n'est trouvée. Les coordonnées sont celles de
 * l'image reçue.
 */
export function locateGrid(gray: GrayImage): GridGeometry | null {
  const { image, scale } = shrink(gray, WORK_SIDE)
  const radius = Math.max(8, Math.round(Math.min(image.width, image.height) / 25))
  const mask = inkMask(image, radius, 0.62)
  const component = largestSquareComponent(mask, image.width, image.height)
  if (component === null) return null

  let tl = 0
  let br = 0
  let tr = 0
  let bl = 0
  let minSum = Infinity
  let maxSum = -Infinity
  let minDiff = Infinity
  let maxDiff = -Infinity
  for (const p of component) {
    const x = p % image.width
    const y = (p - x) / image.width
    if (x + y < minSum) { minSum = x + y; tl = p }
    if (x + y > maxSum) { maxSum = x + y; br = p }
    if (x - y > maxDiff) { maxDiff = x - y; tr = p }
    if (x - y < minDiff) { minDiff = x - y; bl = p }
  }
  const pt = (p: number): Point => ({ x: p % image.width, y: Math.floor(p / image.width) })
  const corners: [Point, Point, Point, Point] = [pt(tl), pt(tr), pt(br), pt(bl)]

  const h = homography(corners, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])
  // Bords : pour chaque colonne (ou ligne) de la composante, le pixel le plus extérieur, ramené au repère redressé.
  const topBest = new Map<number, number>()
  const bottomBest = new Map<number, number>()
  const leftBest = new Map<number, number>()
  const rightBest = new Map<number, number>()
  for (const p of component) {
    const x = p % image.width
    const y = (p - x) / image.width
    if (!topBest.has(x) || y < topBest.get(x)!) topBest.set(x, y)
    if (!bottomBest.has(x) || y > bottomBest.get(x)!) bottomBest.set(x, y)
    if (!leftBest.has(y) || x < leftBest.get(y)!) leftBest.set(y, x)
    if (!rightBest.has(y) || x > rightBest.get(y)!) rightBest.set(y, x)
  }
  const top: [number, number][] = []
  const bottom: [number, number][] = []
  const left: [number, number][] = []
  const right: [number, number][] = []
  for (const [x, y] of topBest) { const q = applyHomography(h, x, y); top.push([q.x, q.y]) }
  for (const [x, y] of bottomBest) { const q = applyHomography(h, x, y); bottom.push([q.x, q.y - 1]) }
  for (const [y, x] of leftBest) { const q = applyHomography(h, x, y); left.push([q.y, q.x]) }
  for (const [y, x] of rightBest) { const q = applyHomography(h, x, y); right.push([q.y, q.x - 1]) }

  const full = corners.map((c) => ({ x: c.x * scale + (scale - 1) / 2, y: c.y * scale + (scale - 1) / 2 })) as [Point, Point, Point, Point]
  return { corners: full, top: tabulate(top), bottom: tabulate(bottom), left: tabulate(left), right: tabulate(right) }
}

/**
 * Redresse la grille en une image carrée de `size` pixels de côté : le carré unité est ramené à l'image par
 * l'homographie des coins, plus un déplacement qui suit la courbure des quatre bords.
 */
export function warpGrid(gray: GrayImage, geometry: GridGeometry, size: number): GrayImage {
  const back = homography(
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
    geometry.corners,
  )
  const out = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) {
    const v = (j + 0.5) / size
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size
      const du = (1 - u) * lookup(geometry.left, v) + u * lookup(geometry.right, v)
      const dv = (1 - v) * lookup(geometry.top, u) + v * lookup(geometry.bottom, u)
      const q = applyHomography(back, u + du, v + dv)
      out[j * size + i] = sample(gray, q.x, q.y)
    }
  }
  return { width: size, height: size, data: out }
}
