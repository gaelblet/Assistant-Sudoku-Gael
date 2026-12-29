import { type GrayImage, inkMask, removeThickBlobs, sample, shrink } from './image'
import { gridLineScore } from './lines'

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

/** Composantes connexes (8 voisins) dont la boîte englobante est à peu près carrée, de la plus grande à la plus petite. */
function squareComponents(mask: Uint8Array, width: number, height: number, limit: number): number[][] {
  const seen = new Uint8Array(mask.length)
  const stack: number[] = []
  const found: { pixels: number[]; area: number }[] = []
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
    if (aspect > 0.55 && aspect < 1.8 && area >= 0.1 * width * height && pixels.length > 4 * Math.max(w, h)) {
      found.push({ pixels, area })
    }
  }
  return found
    .sort((a, b) => b.area - a.area)
    .slice(0, limit)
    .map((c) => c.pixels)
}

/** Résout A·x = b par élimination de Gauss avec pivot (petite matrice carrée). */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(m[row]![col]!) > Math.abs(m[pivot]![col]!)) pivot = row
    ;[m[col], m[pivot]] = [m[pivot]!, m[col]!]
    const p = m[col]![col]!
    if (Math.abs(p) < 1e-12) continue
    for (let k = col; k <= n; k++) m[col]![k]! /= p
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const f = m[row]![col]!
      for (let k = col; k <= n; k++) m[row]![k]! -= f * m[col]![k]!
    }
  }
  return m.map((row) => row[n]!)
}

/** Polynôme de degré `degree` ajusté aux moindres carrés sur des points (x dans [0, 1]) ; coefficients du degré 0 au plus haut. */
function fitPolynomial(points: [number, number][], degree: number): number[] {
  const size = degree + 1
  const a = Array.from({ length: size }, () => new Array<number>(size).fill(0))
  const b = new Array<number>(size).fill(0)
  for (const [x, y] of points) {
    const powers = Array.from({ length: 2 * degree + 1 }, (_, k) => x ** k)
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) a[i]![j]! += powers[i + j]!
      b[i]! += powers[i]! * y
    }
  }
  return solveLinear(a, b)
}

const evaluate = (coefficients: number[], x: number): number => coefficients.reduce((sum, c, k) => sum + c * x ** k, 0)

/**
 * Courbe d'un bord, tabulée sur SAMPLES+1 abscisses régulières. Les mesures sont groupées par abscisse (médiane),
 * puis un polynôme de degré 4 est ajusté en écartant à chaque tour les mesures qui s'en éloignent : un bord de page est
 * lisse, alors qu'un texte ou une ombre collés au cadre ne le sont pas.
 */
function tabulate(measures: [number, number][]): number[] {
  const bins: number[][] = Array.from({ length: SAMPLES + 1 }, () => [])
  for (const [u, value] of measures) {
    if (!Number.isFinite(u) || !Number.isFinite(value) || u < -0.02 || u > 1.02) continue
    bins[Math.min(SAMPLES, Math.max(0, Math.round(u * SAMPLES)))]!.push(value)
  }
  let points: [number, number][] = []
  bins.forEach((b, i) => {
    if (b.length > 0) points.push([i / SAMPLES, b.sort((x, y) => x - y)[Math.floor(b.length / 2)]!])
  })
  if (points.length < 8) return new Array<number>(SAMPLES + 1).fill(0)
  let coefficients = fitPolynomial(points, 4)
  for (const limit of [0.04, 0.02, 0.01]) {
    const kept = points.filter(([x, y]) => Math.abs(y - evaluate(coefficients, x)) <= limit)
    if (kept.length < 8) break
    points = kept
    coefficients = fitPolynomial(points, 4)
  }
  return Array.from({ length: SAMPLES + 1 }, (_, i) => evaluate(coefficients, i / SAMPLES))
}

function lookup(table: number[], t: number): number {
  const f = Math.min(Math.max(t, 0), 1) * SAMPLES
  const i = Math.min(Math.floor(f), SAMPLES - 1)
  return table[i]! + (table[i + 1]! - table[i]!) * (f - i)
}

const WORK_SIDE = 1000

/** Géométrie d'une composante : coins par points extrêmes, puis courbure des bords. Coordonnées de l'image réduite. */
function geometryOf(component: number[], width: number): GridGeometry {
  let tl = 0
  let br = 0
  let tr = 0
  let bl = 0
  let minSum = Infinity
  let maxSum = -Infinity
  let minDiff = Infinity
  let maxDiff = -Infinity
  for (const p of component) {
    const x = p % width
    const y = (p - x) / width
    if (x + y < minSum) { minSum = x + y; tl = p }
    if (x + y > maxSum) { maxSum = x + y; br = p }
    if (x - y > maxDiff) { maxDiff = x - y; tr = p }
    if (x - y < minDiff) { minDiff = x - y; bl = p }
  }
  const pt = (p: number): Point => ({ x: p % width, y: Math.floor(p / width) })
  const corners: [Point, Point, Point, Point] = [pt(tl), pt(tr), pt(br), pt(bl)]
  const h = homography(corners, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])
  // Bords : pour chaque colonne (ou ligne) de la composante, le pixel le plus extérieur, ramené au repère redressé.
  const topBest = new Map<number, number>()
  const bottomBest = new Map<number, number>()
  const leftBest = new Map<number, number>()
  const rightBest = new Map<number, number>()
  for (const p of component) {
    const x = p % width
    const y = (p - x) / width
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
  return { corners, top: tabulate(top), bottom: tabulate(bottom), left: tabulate(left), right: tabulate(right) }
}

/** Qualité minimale (voir `gridLineScore`) pour accepter une grille : en dessous, c'est un morceau de table ou de page. */
const MIN_GRID_SCORE = 1.5
/** Qualité à partir de laquelle on cesse d'essayer des seuils plus tolérants. */
const GOOD_GRID_SCORE = 2.9
const INK_RATIOS = [0.62, 0.72, 0.8]

/**
 * Trouve la grille : parmi les structures fines sombres à peu près carrées (le cadre et les traits, une fois les
 * ombres et les masses épaisses écartées), celle qui, redressée, montre les traits les plus réguliers. Retourne null
 * quand aucune grille n'est trouvée. Les coordonnées sont celles de l'image reçue.
 */
export function locateGrid(gray: GrayImage): GridGeometry | null {
  const { image, scale } = shrink(gray, WORK_SIDE)
  const radius = Math.max(8, Math.round(Math.min(image.width, image.height) / 25))
  const blobRadius = Math.max(3, Math.round(Math.max(image.width, image.height) / 170))
  const found: { geometry: GridGeometry; score: number; area: number }[] = []
  // Plusieurs seuils d'encre : un cadre pâle ou en pleine ombre n'apparaît qu'avec un seuil plus tolérant.
  for (const ratio of INK_RATIOS) {
    const thin = removeThickBlobs(inkMask(image, radius, ratio), image.width, image.height, blobRadius, 2)
    for (const component of squareComponents(thin, image.width, image.height, 3)) {
      const small = geometryOf(component, image.width)
      const geometry: GridGeometry = {
        ...small,
        corners: small.corners.map((c) => ({ x: c.x * scale + (scale - 1) / 2, y: c.y * scale + (scale - 1) / 2 })) as GridGeometry['corners'],
      }
      found.push({ geometry, score: gridLineScore(warpGrid(gray, geometry, 360)), area: quadArea(geometry.corners) })
    }
    if (found.some((f) => f.score >= GOOD_GRID_SCORE && f.area >= 0.25 * gray.width * gray.height)) break
  }
  const top = Math.max(0, ...found.map((f) => f.score))
  if (top < MIN_GRID_SCORE) return null
  // Un morceau de grille (quelques blocs) a aussi des traits réguliers : parmi les candidats presque aussi bien
  // notés que le meilleur, on garde le plus étendu, qui est le cadre entier.
  const plausible = found.filter((f) => f.score >= top * 0.88)
  return plausible.reduce((a, b) => (b.area > a.area ? b : a)).geometry
}

/** Aire d'un quadrilatère (formule des lacets). */
function quadArea(corners: readonly Point[]): number {
  let sum = 0
  for (let i = 0; i < corners.length; i++) {
    const p = corners[i]!
    const q = corners[(i + 1) % corners.length]!
    sum += p.x * q.y - q.x * p.y
  }
  return Math.abs(sum) / 2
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
