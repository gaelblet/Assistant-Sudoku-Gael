import { solveUnique } from '../engine/backtracking'
import { SudokuBoard } from '../engine/board'
import type { DigitCycleReport, FullEvaluationReport } from '../engine/evaluation'
import { ValidationOracle } from '../engine/oracle'
import { type Hint, type TechniqueId, findHint } from '../engine/techniques'
import { CELLS } from '../engine/topology'
import {
  ApplyHintCommand,
  HistoryStack,
  DigitCycleCommand,
  FullEvaluationCommand,
  MAGIC_LABEL,
  ResetToGivensCommand,
  SetValueCommand,
  ToggleCandidateCommand,
} from './commands'
import { type Advice, advise } from './advice'
import { type GridChange, diffSnapshots } from './changes'
import { loadGame, saveGame } from './storage'
import { type ErrorReport, findFirstError, wrongCells } from './validation'

/** Les chiffres de l'énoncé d'une grille, sous forme de 81 valeurs (null pour une case vide). */
export function givensOf(board: SudokuBoard): (number | null)[] {
  return Array.from({ length: CELLS }, (_, cell) => (board.isGiven(cell) ? board.value(cell) : null))
}

/** Une partie en cours : grille, historique et solution de référence. Les coups passent tous par l'historique. */
export class Game {
  readonly board: SudokuBoard
  readonly history: HistoryStack
  readonly oracle: ValidationOracle

  private constructor(board: SudokuBoard, history: HistoryStack) {
    this.board = board
    this.history = history
    this.oracle = new ValidationOracle(solveUnique(givensOf(board)))
  }

  /** Nouvelle partie : les chiffres donnés deviennent des énoncés, l'historique est vierge. */
  static fromGivens(givens: readonly (number | null)[]): Game {
    const board = new SudokuBoard()
    givens.forEach((digit, cell) => {
      if (digit !== null) board.setValue(cell, digit, { given: true })
    })
    return new Game(board, new HistoryStack())
  }

  /** Partie enregistrée (schémas 2 et 3). Lève `SyntaxError` ou `ValueError` si le texte n'est pas une partie. */
  static fromText(text: string): Game {
    const { board, history } = loadGame(text)
    return new Game(board, history)
  }

  /** Pose `digit` dans la case, sauf si c'est un énoncé. Retourne true si la grille a changé. */
  placeDigit(cell: number, digit: number): boolean {
    if (this.board.isGiven(cell)) return false
    return this.history.execute(new SetValueCommand(cell, digit), this.board)
  }

  /** Bascule le candidat `digit` de la case. */
  toggleCandidate(cell: number, digit: number): boolean {
    return this.history.execute(new ToggleCandidateCommand(cell, digit), this.board)
  }

  /** Efface la valeur posée dans la case, sauf si c'est un énoncé. */
  erase(cell: number): boolean {
    if (this.board.isGiven(cell)) return false
    return this.history.execute(new SetValueCommand(cell, null), this.board)
  }

  /** Touche magique : candidats, pointages et hidden singles en un coup. Retourne le rapport, ou null si rien n'a changé. */
  magic(): FullEvaluationReport | null {
    const command = new FullEvaluationCommand()
    return this.history.execute(command, this.board) ? command.report : null
  }

  /**
   * Cycle d'un chiffre : candidats, pointages et hidden singles de ce chiffre, en un coup annulable. Retourne le rapport
   * et dit si la grille a changé (sinon l'historique n'a pas d'entrée de plus).
   */
  digitCycle(digit: number): { report: DigitCycleReport; changed: boolean } {
    const command = new DigitCycleCommand(digit)
    const changed = this.history.execute(command, this.board)
    return { report: command.report!, changed }
  }

  /** Premier indice de la technique sur la grille actuelle, sans la modifier. */
  findHint(id: TechniqueId): Hint | null {
    return findHint(this.board, id)
  }
  /** Applique un indice en un coup annulable. Retourne le nombre d'actions (0 : rien n'a changé). */
  applyHint(hint: Hint): number {
    const command = new ApplyHintCommand(hint)
    return this.history.execute(command, this.board) ? command.applied : 0
  }
  /** Vrai si la Touche magique figure déjà dans l'historique Annuler : elle a servi dans cette partie, y compris avant sa réouverture. */
  hasUsedMagic(): boolean {
    return this.history.exportEntries().undo.some((entry) => entry.label === MAGIC_LABEL)
  }

  /** Ce que le dernier coup de l'historique a changé, ou null s'il n'y en a pas. */
  lastChange(): GridChange | null {
    const entry = this.history.exportEntries().undo.at(-1)
    return entry === undefined ? null : diffSnapshots(entry.before, entry.after)
  }

  /** Cases dont la valeur posée est fausse d'après la solution de référence. */
  wrongCells(): Set<number> {
    return wrongCells(this.board, this.oracle)
  }

  /** Première erreur de la partie, sans modifier la grille ni l'historique. */
  findFirstError(): ErrorReport {
    return findFirstError(this.board, this.history, this.oracle)
  }

  /** Conseil du bouton « Indice ? » : l'erreur du joueur, sinon la prochaine action. Ne modifie ni la grille ni l'historique. */
  advise(): Advice {
    return advise(this.board, this.findFirstError())
  }

  /** Vrai si au moins une case vide porte un candidat. */
  hasCandidates(): boolean {
    for (let cell = 0; cell < CELLS; cell++) if (this.board.candidateMask(cell) !== 0) return true
    return false
  }

  /** Vrai si la partie a quelque chose à perdre : historique, valeurs jouées, candidats ou exclusions. */
  hasProgress(): boolean {
    if (this.history.canUndo || this.history.canRedo) return true
    for (let cell = 0; cell < CELLS; cell++) {
      const played = this.board.value(cell) !== null && !this.board.isGiven(cell)
      if (played || this.board.candidateMask(cell) !== 0 || this.board.excludedMask(cell) !== 0) return true
    }
    return false
  }

  /** Revient aux seuls énoncés (valeurs jouées, candidats et exclusions effacés) et vide l'historique. Retourne false si rien n'était à effacer. */
  reset(): boolean {
    const had = this.hasProgress()
    new ResetToGivensCommand().apply(this.board)
    this.history.clear()
    return had
  }

  undo(): string | null {
    return this.history.undo(this.board)
  }

  redo(): string | null {
    return this.history.redo(this.board)
  }

  /** Texte du fichier de partie, avec annotation des erreurs : identique à celui de la version Python. */
  exportText(): string {
    return saveGame(this.board, this.history, this.oracle)
  }

  /** Texte compact pour la reprise automatique, sans annotation d'erreurs. */
  autosaveText(): string {
    return saveGame(this.board, this.history, null, undefined)
  }
}
