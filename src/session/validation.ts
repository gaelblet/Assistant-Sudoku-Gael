import type { SudokuBoard } from '../engine/board'
import type { ValidationOracle } from '../engine/oracle'
import { CELLS, cellLabel } from '../engine/topology'
import type { HistoryStack } from './commands'
import { diffEntry } from './storage'

/** Mode de validation : « off » sans solution unique, « deferred » (sur demande) ou « immediate » (en direct). */
export type ValidationMode = 'off' | 'deferred' | 'immediate'

/** Cases dont la valeur posée par le joueur n'est pas celle de la solution (énoncés exclus), REQ-UI-011. */
export function wrongCells(board: SudokuBoard, oracle: ValidationOracle): Set<number> {
  const wrong = new Set<number>()
  if (!oracle.isActive()) return wrong
  for (let cell = 0; cell < CELLS; cell++) {
    const value = board.value(cell)
    if (value !== null && !board.isGiven(cell) && !oracle.checkPlacement(cell, value)) wrong.add(cell)
  }
  return wrong
}

/** Résultat de « Où est mon erreur ? » : un message et, le cas échéant, la case à sélectionner. */
export interface ErrorReport {
  cell: number | null
  message: string
  /** Vrai si une erreur a été trouvée (la case peut être nulle : élimination fautive). */
  found: boolean
}

/**
 * Première erreur de la partie, comme la version Python : d'abord dans l'historique, dans l'ordre des coups (un chiffre
 * faux encore en place, ou un candidat solution retiré), puis dans le reste de la grille, par ordre de cases.
 */
export function findFirstError(board: SudokuBoard, history: HistoryStack, oracle: ValidationOracle): ErrorReport {
  if (!oracle.isActive()) return { cell: null, message: 'Aucune solution de référence : la validation est indisponible.', found: false }
  const solution = oracle.solution!
  for (const entry of history.exportEntries().undo) {
    const diff = diffEntry(entry)
    if (diff === null) continue
    if (diff.kind === 'placement' && !oracle.checkPlacement(diff.cell, diff.played)) {
      if (board.value(diff.cell) === diff.played) {
        return {
          cell: diff.cell,
          message: `Première erreur : ${diff.played} en ${cellLabel(diff.cell)} (attendu : ${solution[diff.cell]}).`,
          found: true,
        }
      }
    } else if (diff.kind === 'elimination' && !oracle.checkElimination(diff.cell, diff.played)) {
      return {
        cell: null,
        message: `Élimination fautive : candidat ${diff.played} retiré de ${cellLabel(diff.cell)} (c'est la solution de cette case).`,
        found: true,
      }
    }
  }
  // Repli : erreur hors historique (coup groupé, partie chargée sans historique).
  const [first] = [...wrongCells(board, oracle)].sort((a, b) => a - b)
  if (first !== undefined) {
    return {
      cell: first,
      message: `Erreur : ${board.value(first)} en ${cellLabel(first)} (attendu : ${solution[first]}).`,
      found: true,
    }
  }
  return { cell: null, message: 'Aucune erreur détectée dans la partie en cours.', found: false }
}
