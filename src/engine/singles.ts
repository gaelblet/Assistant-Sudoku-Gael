import type { SudokuBoard } from './board'
import { CELLS, HOUSES } from './topology'

/** Un chiffre à poser dans une case. */
export interface Placement {
  cell: number
  digit: number
}

/** Première case vide qui n'a plus qu'un candidat (Naked Single, REQ-SOL-001), dans l'ordre des cases. */
export function findNakedSingle(board: SudokuBoard): Placement | null {
  for (let cell = 0; cell < CELLS; cell++) {
    if (board.value(cell) !== null) continue
    const candidates = board.candidates(cell)
    if (candidates.length === 1) return { cell, digit: candidates[0]! }
  }
  return null
}

/**
 * Premier chiffre qui n'a plus qu'une place dans une maison (Hidden Single, REQ-SOL-002) : les chiffres de 1 à 9, et pour
 * chacun les maisons dans l'ordre de Python (lignes, colonnes, blocs). `digit` limite la recherche à un chiffre.
 */
export function findHiddenSingle(board: SudokuBoard, digit?: number): Placement | null {
  for (let d = digit ?? 1; d <= (digit ?? 9); d++) {
    for (const house of HOUSES) {
      const matching = house.cells.filter((cell) => board.hasCandidate(cell, d))
      if (matching.length === 1) return { cell: matching[0]!, digit: d }
    }
  }
  return null
}

function applyUntilExhausted(board: SudokuBoard, find: (board: SudokuBoard) => Placement | null): Placement[] {
  const placed: Placement[] = []
  for (;;) {
    const next = find(board)
    if (next === null) return placed
    if (!board.setValue(next.cell, next.digit, { given: false, cleanupPeers: true })) return placed
    placed.push(next)
  }
}

/** Pose en boucle tous les Naked Singles, la pose d'un chiffre pouvant en créer d'autres ; retourne les poses dans l'ordre. */
export function applyNakedSinglesUntilExhausted(board: SudokuBoard): Placement[] {
  return applyUntilExhausted(board, findNakedSingle)
}

/** Pose en boucle tous les Hidden Singles, d'après les candidats déjà présents (aucun candidat n'est ajouté). */
export function applyHiddenSinglesUntilExhausted(board: SudokuBoard): Placement[] {
  return applyUntilExhausted(board, (b) => findHiddenSingle(b))
}
