// Ce qu'un coup a changé dans la grille : chiffres posés, candidats ajoutés et candidats retirés (REQ-WEB-032).
import { type BoardSnapshot, digitsOf } from '../engine/board'

export interface GridChange {
  /** Cases où un chiffre a été posé. */
  placed: number[]
  /** Candidats ajoutés dans des cases restées vides. */
  added: { cell: number; digit: number }[]
  /** Candidats retirés de cases restées vides (y compris ceux que la pose d'un chiffre retire chez les voisines). */
  removed: { cell: number; digit: number }[]
}

/** Différence entre deux états de la grille. */
export function diffSnapshots(before: BoardSnapshot, after: BoardSnapshot): GridChange {
  const change: GridChange = { placed: [], added: [], removed: [] }
  after.forEach((now, cell) => {
    const was = before[cell]!
    if (was.value === null && now.value !== null) {
      change.placed.push(cell)
      return
    }
    if (now.value !== null) return
    for (const digit of digitsOf(now.cands & ~was.cands)) change.added.push({ cell, digit })
    for (const digit of digitsOf(was.cands & ~now.cands)) change.removed.push({ cell, digit })
  })
  return change
}

export const isEmptyChange = (change: GridChange): boolean => change.placed.length === 0 && change.added.length === 0 && change.removed.length === 0
