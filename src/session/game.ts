import { solveUnique } from '../engine/backtracking'
import { SudokuBoard } from '../engine/board'
import type { DigitCycleReport, FullEvaluationReport } from '../engine/evaluation'
import type { Placement } from '../engine/singles'
import { ValidationOracle } from '../engine/oracle'
import { type Hint, type TechniqueId, findHint } from '../engine/techniques'
import { CELLS } from '../engine/topology'
import {
  ApplyHintCommand,
  HistoryStack,
  DigitCycleCommand,
  FullEvaluationCommand,
  ResetToGivensCommand,
  HiddenSinglesLoopCommand,
  NakedSinglesLoopCommand,
  SetValueCommand,
  ToggleCandidateCommand,
} from './commands'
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

  /** Pose en boucle les Naked Singles ; retourne les poses (liste vide si aucune). */
  nakedSingles(): Placement[] {
    const command = new NakedSinglesLoopCommand()
    return this.history.execute(command, this.board) ? command.placed : []
  }

  /** Pose en boucle les Hidden Singles d'après les candidats présents ; retourne les poses (liste vide si aucune). */
  hiddenSingles(): Placement[] {
    const command = new HiddenSinglesLoopCommand()
    return this.history.execute(command, this.board) ? command.placed : []
  }

  /** Premier indice de la technique sur la grille actuelle, sans la modifier. */
  findHint(id: TechniqueId): Hint | null {
    return findHint(this.board, id)
  }
  /** Applique un indice en un coup annulable. Retourne le nombre de candidats retirés (0 : rien n'a changé). */
  applyHint(hint: Hint): number {
    const command = new ApplyHintCommand(hint)
    return this.history.execute(command, this.board) ? command.applied : 0
  }
  /** Cases dont la valeur posée est fausse d'après la solution de référence. */
  wrongCells(): Set<number> {
    return wrongCells(this.board, this.oracle)
  }

  /** Première erreur de la partie, sans modifier la grille ni l'historique. */
  findFirstError(): ErrorReport {
    return findFirstError(this.board, this.history, this.oracle)
  }

  /** Vrai si au moins une case vide porte un candidat. */
  hasCandidates(): boolean {
    for (let cell = 0; cell < CELLS; cell++) if (this.board.candidateMask(cell) !== 0) return true
    return false
  }

  /** Revient aux seuls énoncés (valeurs jouées, candidats et exclusions effacés), en un coup annulable. Retourne false si rien ne change. */
  reset(): boolean {
    return this.history.execute(new ResetToGivensCommand(), this.board)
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
