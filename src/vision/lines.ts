import { type GrayImage, localMean, sample } from './image'

/** Écart de luminosité plafonné : un trait de grille compte à chaque ligne, un chiffre seulement sur sa hauteur. */
const DARKNESS_CAP = 40

export function profile(square: GrayImage, axis: 'x' | 'y'): Float64Array {
  const size = square.width
  const mean = localMean(square, Math.round(size / 9))
  const sums = new Float64Array(size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      sums[axis === 'x' ? x : y]! += Math.min(DARKNESS_CAP, Math.max(0, mean[i]! - square.data[i]!))
    }
  }
  const smoothed = new Float64Array(size)
  for (let i = 0; i < size; i++) {
    let sum = 0
    let n = 0
    for (let d = -2; d <= 2; d++) {
      if (i + d >= 0 && i + d < size) { sum += sums[i + d]!; n++ }
    }
    smoothed[i] = sum / n
  }
  return smoothed
}

/**
 * Positions des 10 traits (bords compris) le long d'un axe : pour chacun, le pic du profil de luminosité près de sa
 * place théorique. Un pic absent ou incohérent est remplacé par la place déduite de ses voisins.
 */
export function linePositions(values: Float64Array, size: number): number[] {
  const cell = size / 9
  const reach = Math.round(cell * 0.4)
  const found: (number | null)[] = []
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  for (let k = 0; k <= 9; k++) {
    const expected = Math.min(size - 1, Math.max(0, Math.round(k * cell)))
    let best = -1
    let bestValue = -Infinity
    for (let x = Math.max(0, expected - reach); x <= Math.min(size - 1, expected + reach); x++) {
      if (values[x]! > bestValue) {
        bestValue = values[x]!
        best = x
      }
    }
    found.push(bestValue > mean * 1.15 ? best : null)
  }
  // Cohérence : positions croissantes, écarts entre 0,6 et 1,4 case ; sinon on les ignore.
  let last: number | null = null
  const checked = found.map((p, k) => {
    if (p === null) return null
    if (last !== null) {
      const gap = (p - last.valueOf()) / cell
      const steps = k - found.slice(0, k).map((q, i) => (q === last ? i : -1)).reduce((a, b) => Math.max(a, b), -1)
      if (gap < 0.6 * steps || gap > 1.4 * steps) return null
    }
    last = p
    return p
  })
  // Complète les trous par interpolation (ou par la place théorique aux extrémités).
  return checked.map((p, k) => {
    if (p !== null) return p
    let l = k - 1
    while (l >= 0 && checked[l] === null) l--
    let r = k + 1
    while (r <= 9 && checked[r] === null) r++
    const expected = (i: number) => i * cell
    const lv = l >= 0 ? checked[l]! : expected(0)
    const rv = r <= 9 ? checked[r]! : expected(9)
    const lk = l >= 0 ? l : 0
    const rk = r <= 9 ? r : 9
    return lk === rk ? expected(k) : lv + ((rv - lv) * (k - lk)) / (rk - lk)
  })
}

/** Abscisse source d'un pixel de sortie : interpolation entre les traits détectés, qui deviennent équidistants. */
function remap(positions: number[], size: number): Float64Array {
  const cell = size / 9
  const map = new Float64Array(size)
  for (let x = 0; x < size; x++) {
    const t = (x + 0.5) / cell
    const k = Math.min(8, Math.max(0, Math.floor(t)))
    map[x] = positions[k]! + (positions[k + 1]! - positions[k]!) * (t - k) - 0.5
  }
  return map
}

/**
 * Redresse une grille déjà ramenée à un carré quand ses traits ne sont pas équidistants (page courbe, objectif) :
 * chaque colonne et chaque ligne de cases est étirée pour que les 10 traits tombent aux multiples de la case.
 */
export function straighten(square: GrayImage): GrayImage {
  const size = square.width
  const mapX = remap(linePositions(profile(square, 'x'), size), size)
  const mapY = remap(linePositions(profile(square, 'y'), size), size)
  const out = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) out[y * size + x] = sample(square, mapX[x]!, mapY[y]!)
  }
  return { width: size, height: size, data: out }
}

/** Positions mesurées des 10 traits verticaux et des 10 traits horizontaux d'une grille carrée. */
export function gridLinePositions(square: GrayImage): { xs: number[]; ys: number[] } {
  const size = square.width
  return {
    xs: linePositions(profile(square, 'x'), size),
    ys: linePositions(profile(square, 'y'), size),
  }
}

/**
 * Qualité d'une grille redressée : force moyenne des 20 traits (10 par axe) par rapport au profil moyen. Une vraie
 * grille donne des valeurs nettement au-dessus de 1 ; un morceau de table ou de page donne des valeurs proches de 1.
 */
export function gridLineScore(square: GrayImage): number {
  const size = square.width
  const cell = size / 9
  let total = 0
  for (const axis of ['x', 'y'] as const) {
    const values = profile(square, axis)
    const mean = values.reduce((a, b) => a + b, 0) / values.length || 1
    const reach = Math.round(cell * 0.4)
    for (let k = 0; k <= 9; k++) {
      const expected = Math.min(size - 1, Math.round(k * cell))
      let best = 0
      for (let x = Math.max(0, expected - reach); x <= Math.min(size - 1, expected + reach); x++) best = Math.max(best, values[x]!)
      total += Math.min(3, best / mean)
    }
  }
  return total / 20
}
