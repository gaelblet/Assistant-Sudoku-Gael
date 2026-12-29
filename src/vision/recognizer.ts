import type { GrayImage } from './image'

/** Lecture d'un chiffre isolé : le chiffre et la confiance (de 0 à 1), ou null quand rien n'est lisible. */
export interface DigitReading {
  digit: number | null
  confidence: number
}

/** Moteur de reconnaissance d'un chiffre imprimé (REQ-CAM-003). Remplaçable dans les tests. */
export interface DigitRecognizer {
  recognize(image: GrayImage): Promise<DigitReading>
  close(): Promise<void>
}
