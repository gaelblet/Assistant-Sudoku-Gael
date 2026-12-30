// Conseil du bouton « Indice ? » (REQ-WEB-033) : l'erreur du joueur, sinon la prochaine action, sans rien modifier.
import { SudokuBoard } from '../engine/board'
import { runFullEvaluation } from '../engine/evaluation'
import { type TechniqueId, TECHNIQUES, findNextStep } from '../engine/techniques'
import { CELLS } from '../engine/topology'
import { diffSnapshots } from './changes'
import type { ErrorReport } from './validation'

export type Advice =
  /** Le joueur a fait une erreur : le message la décrit, `cell` est la case à sélectionner (nulle pour un candidat retiré à tort). */
  | { kind: 'error'; cell: number | null; message: string }
  /** Des candidats manquent : les techniques ne sont pas fiables tant que les annotations sont incomplètes. */
  | { kind: 'fill'; message: string }
  /** Un pointage reste à faire et rien de plus simple n'est disponible : la Touche magique l'applique. */
  | { kind: 'pointing'; message: string }
  /** Une technique permet d'avancer : la plus simple. */
  | { kind: 'technique'; technique: TechniqueId; message: string }
  /** Aucune technique disponible ne permet d'avancer. */
  | { kind: 'none'; message: string }
  /** La grille est remplie. */
  | { kind: 'complete'; message: string }

const SINGLES: TechniqueId[] = ['hidden_single', 'naked_single']

/**
 * Conseil pour la grille donnée. `error` est le résultat du contrôle d'erreurs (indisponible sans solution unique). La grille n'est pas
 * modifiée : l'évaluation des candidats se fait sur une copie, sans la passe sur les hidden singles de la Touche magique.
 *
 * Ordre du conseil, comme celui des techniques de Python (Hidden Single, Naked Single, pointage, puis le reste) :
 * 1. l'erreur du joueur ; 2. la grille complète ; 3. des candidats manquants : compléter d'abord les annotations, car une technique cherchée
 * sur des annotations incomplètes pourrait se tromper (des candidats en trop, eux, ne rendent un single ni faux ni trompeur) ; 4. un single ;
 * 5. un pointage en attente ; 6. la technique la plus simple. `nextStep` remplace la recherche de technique (tests).
 */
export function advise(board: SudokuBoard, error: ErrorReport, nextStep: (board: SudokuBoard) => TechniqueId | null = findNextStep): Advice {
  if (error.found) return { kind: 'error', cell: error.cell, message: error.message }
  if (Array.from({ length: CELLS }, (_, cell) => board.value(cell)).every((value) => value !== null)) {
    return { kind: 'complete', message: 'La grille est complète.' }
  }
  const copy = new SudokuBoard()
  copy.restore(board.snapshot())
  const before = copy.snapshot()
  runFullEvaluation(copy, { hiddenSingles: false })
  const change = diffSnapshots(before, copy.snapshot())
  if (change.added.length > 0) {
    return {
      kind: 'fill',
      message: 'Indice : il manque des candidats. Complétez les annotations (la Touche magique les ajoute) avant de chercher une technique.',
    }
  }
  const pointing = change.removed.length > 0
  const next = nextStep(board)
  if (next !== null && (!pointing || SINGLES.includes(next))) {
    const name = TECHNIQUES.find((t) => t.id === next)!.name
    return { kind: 'technique', technique: next, message: `Indice : ${name} permet d’avancer (choisi dans la liste : touchez Chercher).` }
  }
  if (pointing) {
    return {
      kind: 'pointing',
      message: 'Indice : un pointage est possible (des candidats sont à retirer dans une ligne, une colonne ou un bloc). La Touche magique le fait, ou retirez-les à la main.',
    }
  }
  return { kind: 'none', message: 'Indice : aucune technique disponible ne permet d’avancer.' }
}
