import { createBrowserRecognizer, decodeImageFile, grayToDataUrl } from './browser'
import { readGrid } from './pipeline'

/** Aucune grille n'a été trouvée dans l'image. */
export class GridNotFoundError extends Error {
  constructor() {
    super('Aucune grille trouvée dans l’image.')
    this.name = 'GridNotFoundError'
  }
}

/** Ce que l'écran de vérification reçoit d'une photo analysée. */
export interface PhotoResult {
  givens: (number | null)[]
  /** Cases à vérifier en priorité. */
  uncertain: number[]
  /** Grille redressée, en image PNG (adresse de données). */
  squareUrl: string
}

export type AnalyzePhoto = (file: File, onProgress: (done: number, total: number) => void) => Promise<PhotoResult>

/** Lit une grille sur une photo, entièrement dans le navigateur (REQ-CAM-001 à REQ-CAM-003). */
export const analyzePhoto: AnalyzePhoto = async (file, onProgress) => {
  const image = await decodeImageFile(file)
  const recognizer = await createBrowserRecognizer()
  try {
    const reading = await readGrid(image, recognizer, onProgress)
    if (reading === null) throw new GridNotFoundError()
    return { givens: reading.givens, uncertain: reading.uncertain, squareUrl: grayToDataUrl(reading.square) }
  } finally {
    await recognizer.close()
  }
}
