import { type BoardSnapshot, sameSnapshot, type SudokuBoard } from '../engine/board'
import {
  type DigitCycleReport,
  type EvaluationOptions,
  type FullEvaluationReport,
  runDigitCycle,
  runFullEvaluation,
} from '../engine/evaluation'
import { applyHiddenSinglesUntilExhausted, applyNakedSinglesUntilExhausted, type Placement } from '../engine/singles'
import { type Hint, applyHint } from '../engine/techniques'
import { cellLabel } from '../engine/topology'

/** Commande réversible qui modifie une grille (REQ-TRV-001). */
export interface Command {
  readonly label: string
  /** Applique la commande. Retourne true si l'état de la grille a changé. */
  apply(board: SudokuBoard): boolean
}

/** Entrée immuable d'historique : état avant et état après une commande. */
export interface HistoryEntry {
  readonly label: string
  readonly before: BoardSnapshot
  readonly after: BoardSnapshot
}

/** Pile Undo/Redo sans doublon à vide, fondée sur des instantanés immuables. */
export class HistoryStack {
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  undoCount(): number {
    return this.undoStack.length
  }

  redoCount(): number {
    return this.redoStack.length
  }

  clear(): void {
    this.undoStack = []
    this.redoStack = []
  }

  /** Copie des deux piles, de la plus ancienne à la plus récente entrée. */
  exportEntries(): { undo: readonly HistoryEntry[]; redo: readonly HistoryEntry[] } {
    return { undo: [...this.undoStack], redo: [...this.redoStack] }
  }

  loadEntries(undo: readonly HistoryEntry[], redo: readonly HistoryEntry[]): void {
    this.undoStack = [...undo]
    this.redoStack = [...redo]
  }

  /** Exécute la commande et empile l'entrée seulement si la grille a changé. */
  execute(command: Command, board: SudokuBoard): boolean {
    const before = board.snapshot()
    const changed = command.apply(board)
    const after = board.snapshot()
    if (!changed || sameSnapshot(before, after)) {
      board.restore(before)
      return false
    }
    this.undoStack.push({ label: command.label, before, after })
    this.redoStack = []
    return true
  }

  /** Annule la dernière commande et retourne son libellé, ou null s'il n'y a rien à annuler. */
  undo(board: SudokuBoard): string | null {
    const entry = this.undoStack.pop()
    if (entry === undefined) return null
    board.restore(entry.before)
    this.redoStack.push(entry)
    return entry.label
  }

  /** Rétablit la dernière commande annulée et retourne son libellé, ou null. */
  redo(board: SudokuBoard): string | null {
    const entry = this.redoStack.pop()
    if (entry === undefined) return null
    board.restore(entry.after)
    this.undoStack.push(entry)
    return entry.label
  }
}

/** Pose, efface ou fixe (énoncé) une valeur. */
export class SetValueCommand implements Command {
  readonly cell: number
  readonly digit: number | null
  readonly given: boolean
  readonly cleanupPeers: boolean

  constructor(cell: number, digit: number | null, given = false, cleanupPeers = true) {
    this.cell = cell
    this.digit = digit
    this.given = given
    this.cleanupPeers = cleanupPeers
  }

  get label(): string {
    if (this.digit === null) return `Effacer ${cellLabel(this.cell)}`
    const mode = this.given ? 'Énoncé' : 'Poser'
    return `${mode} ${this.digit} en ${cellLabel(this.cell)}`
  }

  apply(board: SudokuBoard): boolean {
    return board.setValue(this.cell, this.digit, { given: this.given, cleanupPeers: this.cleanupPeers })
  }
}

/** Bascule un candidat : le retire s'il est présent, sinon l'ajoute si les voisines le permettent. */
export class ToggleCandidateCommand implements Command {
  readonly cell: number
  readonly digit: number

  constructor(cell: number, digit: number) {
    this.cell = cell
    this.digit = digit
  }

  get label(): string {
    return `Basculer candidat ${this.digit} en ${cellLabel(this.cell)}`
  }

  apply(board: SudokuBoard): boolean {
    if (board.value(this.cell) !== null) return false
    if (board.hasCandidate(this.cell, this.digit)) {
      return board.removeCandidate(this.cell, this.digit, { recordExclusion: true })
    }
    return board.addCandidate(this.cell, this.digit, { force: false, ignoreExclusion: true })
  }
}

/** Remplit le candidat `digit` dans toutes les cases où il est permis et non exclu. */
export class PopulateDigitCandidatesCommand implements Command {
  readonly digit: number

  constructor(digit: number) {
    this.digit = digit
  }

  get label(): string {
    return `Candidats ${this.digit}`
  }

  apply(board: SudokuBoard): boolean {
    return board.populateCandidatesForDigit(this.digit) > 0
  }
}

/**
 * Touche magique : évaluation complète (candidats, pointages, hidden singles) en un seul coup annulable. Le rapport
 * de la dernière exécution reste disponible pour l'afficher.
 */
/** Libellé de la Touche magique dans l'historique (identique à celui de la version Python). */
export const MAGIC_LABEL = 'Évaluation complète (Touche magique)'

export class FullEvaluationCommand implements Command {
  readonly label = MAGIC_LABEL
  readonly options: EvaluationOptions
  report: FullEvaluationReport | null = null

  constructor(options: EvaluationOptions = {}) {
    this.options = options
  }

  apply(board: SudokuBoard): boolean {
    const before = board.snapshot()
    this.report = runFullEvaluation(board, this.options)
    return !sameSnapshot(board.snapshot(), before)
  }
}

/**
 * Cycle d'un chiffre (tableau de suivi de la version Python) : candidats du chiffre, pointages et hidden singles de ce
 * chiffre, en un seul coup annulable, au libellé de Python.
 */
export class DigitCycleCommand implements Command {
  readonly digit: number
  readonly options: EvaluationOptions
  report: DigitCycleReport | null = null

  constructor(digit: number, options: EvaluationOptions = {}) {
    this.digit = digit
    this.options = options
  }

  get label(): string {
    return `Cycle candidats & singles (${this.digit})`
  }

  apply(board: SudokuBoard): boolean {
    const before = board.snapshot()
    this.report = runDigitCycle(board, this.digit, this.options)
    return !sameSnapshot(board.snapshot(), before)
  }
}

/** Pose en boucle tous les Naked Singles, en un seul coup annulable (libellé de la version Python). */
export class NakedSinglesLoopCommand implements Command {
  readonly label = 'Boucle Naked Singles'
  placed: Placement[] = []

  apply(board: SudokuBoard): boolean {
    this.placed = applyNakedSinglesUntilExhausted(board)
    return this.placed.length > 0
  }
}

/** Pose en boucle tous les Hidden Singles d'après les candidats présents, en un seul coup annulable. */
export class HiddenSinglesLoopCommand implements Command {
  readonly label = 'Boucle Hidden Singles'
  placed: Placement[] = []

  apply(board: SudokuBoard): boolean {
    this.placed = applyHiddenSinglesUntilExhausted(board)
    return this.placed.length > 0
  }
}

/** Revient à l'énoncé seul. */
export class ResetToGivensCommand implements Command {
  readonly label = "Réinitialiser à l'énoncé"

  apply(board: SudokuBoard): boolean {
    const before = board.snapshot()
    board.clearNonGivenValuesAndKeepGivens()
    return !sameSnapshot(board.snapshot(), before)
  }
}
/** Applique les éliminations d'un indice de technique, en un seul coup annulable portant le titre de l'indice. */
export class ApplyHintCommand implements Command {
  readonly hint: Hint
  /** Nombre de candidats retirés par la dernière exécution. */
  applied = 0
  constructor(hint: Hint) {
    this.hint = hint
  }
  get label(): string {
    return this.hint.title
  }
  apply(board: SudokuBoard): boolean {
    this.applied = applyHint(board, this.hint)
    return this.applied > 0
  }
}
