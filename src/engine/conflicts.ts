import type { SudokuBoard } from './board'
import { HOUSES, type House } from './topology'

/** Un chiffre posé deux fois (ou plus) dans une même maison. */
export interface Conflict {
  digit: number
  house: House
  cells: readonly number[]
}

/** Conflits entre valeurs posées (REQ-TRV-002), dans l'ordre des maisons puis des chiffres. */
export function findConflicts(board: SudokuBoard): Conflict[] {
  const conflicts: Conflict[] = []
  for (const house of HOUSES) {
    for (let digit = 1; digit <= 9; digit++) {
      const cells = house.cells.filter((cell) => board.value(cell) === digit)
      if (cells.length > 1) conflicts.push({ digit, house, cells })
    }
  }
  return conflicts
}

/** Cases concernées par au moins un conflit. */
export function conflictingCells(conflicts: readonly Conflict[]): Set<number> {
  return new Set(conflicts.flatMap((c) => c.cells))
}
