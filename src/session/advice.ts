// Conseil du bouton « Indice ? » (REQ-WEB-033) : l'erreur du joueur, sinon la prochaine action, sans rien modifier.
import { SudokuBoard } from '../engine/board'
import { runFullEvaluation } from '../engine/evaluation'
import { type TechniqueId, TECHNIQUES, findNextStep } from '../engine/techniques'
import { CELLS } from '../engine/topology'
import type { ErrorReport } from './validation'

export type Advice =
  /** Le joueur a fait une erreur : le message la décrit, `cell` est la case à sélectionner (nulle pour un candidat retiré à tort). */
  | { kind: 'error'; cell: number | null; message: string }
  /** Les candidats ne sont pas à jour : candidats manquants ou pointages à faire. */
  | { kind: 'evaluate'; message: string }
  /** Une technique permet d'avancer : la plus simple. */
  | { kind: 'technique'; technique: TechniqueId; message: string }
  /** Aucune technique disponible ne permet d'avancer. */
  | { kind: 'none'; message: string }
  /** La grille est remplie. */
  | { kind: 'complete'; message: string }

/**
 * Conseil pour la grille donnée. `error` est le résultat du contrôle d'erreurs (indisponible sans solution unique). La grille n'est pas
 * modifiée : l'évaluation des candidats se fait sur une copie, sans la passe sur les hidden singles de la Touche magique (un hidden single
 * en attente est donc conseillé comme technique, et ne fait pas demander la Touche magique).
 */
export function advise(board: SudokuBoard, error: ErrorReport): Advice {
  if (error.found) return { kind: 'error', cell: error.cell, message: error.message }
  if (Array.from({ length: CELLS }, (_, cell) => board.value(cell)).every((value) => value !== null)) {
    return { kind: 'complete', message: 'La grille est complète.' }
  }
  const copy = new SudokuBoard()
  copy.restore(board.snapshot())
  const before = JSON.stringify(copy.snapshot())
  runFullEvaluation(copy, { hiddenSingles: false })
  if (JSON.stringify(copy.snapshot()) !== before) {
    return {
      kind: 'evaluate',
      message: 'Indice : les candidats ne sont pas à jour (candidats manquants ou pointages à faire). Lancez la Touche magique ou annotez la grille.',
    }
  }
  const next = findNextStep(board)
  if (next === null) return { kind: 'none', message: 'Indice : aucune technique disponible ne permet d’avancer.' }
  const name = TECHNIQUES.find((t) => t.id === next)!.name
  return { kind: 'technique', technique: next, message: `Indice : ${name} permet d’avancer (choisi dans la liste : touchez Chercher).` }
}
