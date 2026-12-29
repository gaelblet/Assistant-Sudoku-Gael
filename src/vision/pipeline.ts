import { type CellCrop, extractCells } from './cells'
import { type GrayImage, type RgbaImage, rotateGray, toGray } from './image'
import { straighten } from './lines'
import { locateGrid, warpGrid } from './locate'
import type { DigitReading, DigitRecognizer } from './recognizer'

/** Côté, en pixels, du carré où la grille est redressée (80 pixels par case). */
export const SQUARE_SIZE = 720
/** En dessous, une lecture est signalée à l'écran de vérification. */
export const UNCERTAIN_BELOW = 0.75

/** Résultat de la lecture d'une grille photographiée. */
export interface GridReading {
  /** 81 valeurs : le chiffre lu, ou null pour une case vide (ou illisible). */
  givens: (number | null)[]
  /** Confiance de 0 à 1 pour chacune des 81 cases (pour une case vide : confiance qu'elle l'est). */
  confidence: number[]
  /** Cases à vérifier en priorité : chiffre lu avec peu de confiance, ou chiffre présent mais illisible. */
  uncertain: number[]
  /** Grille redressée et remise à l'endroit, pour l'afficher à côté de la reconnaissance. */
  square: GrayImage
  /** Rotation appliquée à la grille pour la remettre à l'endroit, en degrés dans le sens des aiguilles d'une montre. */
  rotation: 0 | 90 | 180 | 270
}

/** Nombre de chiffres lus pour juger de l'orientation. */
const ORIENTATION_SAMPLE = 8
/** Confiance moyenne à partir de laquelle on garde une orientation sans essayer les autres. */
const ORIENTATION_SURE = 0.85
/** Ordre d'essai : droite, retournée (appareil à plat), puis les quarts de tour. */
const TURN_ORDER = [0, 2, 1, 3] as const

/** Confiance moyenne de la lecture d'un échantillon régulier des chiffres d'une orientation. */
async function orientationScore(
  crops: readonly CellCrop[],
  recognizer: DigitRecognizer,
  readings: Map<number, DigitReading>,
): Promise<number> {
  const withDigit = crops.filter((c) => c.hasDigit)
  if (withDigit.length === 0) return 0
  const step = Math.max(1, Math.floor(withDigit.length / ORIENTATION_SAMPLE))
  const sample = withDigit.filter((_, i) => i % step === 0).slice(0, ORIENTATION_SAMPLE)
  let total = 0
  for (const crop of sample) {
    const reading = await recognizer.recognize(crop.image!)
    readings.set(crop.cell, reading)
    total += reading.digit === null ? 0 : reading.confidence
  }
  return total / sample.length
}

/**
 * Lit une grille de Sudoku sur une image : localisation, redressement, orientation, découpe en 81 cases, puis
 * reconnaissance des chiffres. Une grille retournée (appareil à plat, photo à l'envers) est remise à l'endroit : on
 * garde l'orientation où les chiffres sont lus avec le plus de confiance. Retourne null quand aucune grille n'est
 * trouvée. Tout se fait sur des tableaux d'octets.
 */
export async function readGrid(
  image: RgbaImage,
  recognizer: DigitRecognizer,
  onProgress?: (done: number, total: number) => void,
): Promise<GridReading | null> {
  const gray = toGray(image)
  const geometry = locateGrid(gray)
  if (geometry === null) return null
  const base = straighten(warpGrid(gray, geometry, SQUARE_SIZE))

  let best = { turns: 0, score: -1, readings: new Map<number, DigitReading>() }
  for (const turns of TURN_ORDER) {
    const readings = new Map<number, DigitReading>()
    const score = await orientationScore(extractCells(rotateGray(base, turns)), recognizer, readings)
    if (score > best.score) best = { turns, score, readings }
    if (score >= ORIENTATION_SURE) break
  }

  const square = rotateGray(base, best.turns)
  const crops = extractCells(square)
  const withDigit = crops.filter((c) => c.hasDigit)
  const givens: (number | null)[] = Array.from({ length: 81 }, () => null)
  const confidence = crops.map((c) => (c.hasDigit ? 0 : c.presence))
  const uncertain: number[] = []
  let done = 0
  for (const crop of withDigit) {
    const reading = best.readings.get(crop.cell) ?? (await recognizer.recognize(crop.image!))
    givens[crop.cell] = reading.digit
    confidence[crop.cell] = reading.confidence
    if (reading.digit === null || reading.confidence < UNCERTAIN_BELOW) uncertain.push(crop.cell)
    onProgress?.(++done, withDigit.length)
  }
  return { givens, confidence, uncertain, square, rotation: (best.turns * 90) as GridReading['rotation'] }
}
