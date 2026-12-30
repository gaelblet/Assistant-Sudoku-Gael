import { type SudokuBoard } from './board'
import { findHiddenSingle } from './singles'
import { HOUSES, boxOf, colOf, rowOf } from './topology'

/** Rapport d'un cycle sur un chiffre : candidats ajoutés, éliminations par pointage, hidden singles posés. */
export interface DigitCycleReport {
  digit: number
  added: number
  pointing: number
  hidden: number
  /** Cases où un hidden single a été posé, dans l'ordre. */
  placed: number[]
}

/** Rapport d'une évaluation complète (Touche magique), avec le détail de chaque cycle. */
export interface FullEvaluationReport {
  passes: number
  added: number
  pointing: number
  hidden: number
  digits: DigitCycleReport[]
}

/** Cases d'où retirer `digit` par pointage d'un bloc sur une ligne ou une colonne (REQ-SOL-003), ou null. */
export function findPointing(board: SudokuBoard, digit: number): number[] | null {
  for (const box of HOUSES.filter((h) => h.kind === 'box')) {
    const noted = box.cells.filter((cell) => board.hasCandidate(cell, digit))
    if (noted.length < 2) continue
    for (const line of [
      { same: new Set(noted.map(rowOf)), kind: 'row' },
      { same: new Set(noted.map(colOf)), kind: 'col' },
    ] as const) {
      if (line.same.size !== 1) continue
      const index = [...line.same][0]!
      const house = HOUSES.find((h) => h.kind === line.kind && h.index === index)!
      const eliminations = house.cells.filter((cell) => boxOf(cell) !== box.index && board.hasCandidate(cell, digit))
      if (eliminations.length > 0) return eliminations
    }
  }
  return null
}

/**
 * Cases d'où retirer `digit` par réduction ligne → bloc (candidats verrouillés dans l'autre sens que le pointage) : si, dans
 * une ligne ou une colonne, toutes les places du chiffre sont dans un même bloc, ce chiffre est dans ce bloc à cet endroit,
 * donc retiré du reste du bloc. Propre à la version web : Python ne fait que le pointage bloc → ligne ou colonne.
 */
export function findBoxLineReduction(board: SudokuBoard, digit: number): number[] | null {
  for (const line of HOUSES.filter((h) => h.kind !== 'box')) {
    const noted = line.cells.filter((cell) => board.hasCandidate(cell, digit))
    if (noted.length < 2) continue
    const boxes = new Set(noted.map(boxOf))
    if (boxes.size !== 1) continue
    const box = HOUSES.find((h) => h.kind === 'box' && h.index === [...boxes][0])!
    const eliminations = box.cells.filter((cell) => !line.cells.includes(cell) && board.hasCandidate(cell, digit))
    if (eliminations.length > 0) return eliminations
  }
  return null
}

/** Réglages de l'évaluation. */
export interface EvaluationOptions {
  /**
   * Applique aussi la réduction ligne → bloc (vrai par défaut). Faux pour retrouver exactement le comportement de Python
   * v2.3, ce que les tests de parité exigent.
   */
  boxLineReduction?: boolean
  /** Pose les hidden singles évidents (vrai par défaut). Faux pour évaluer une copie sans toucher aux chiffres (REQ-WEB-033). */
  hiddenSingles?: boolean
}

/** Pointage du chiffre (bloc → ligne, puis ligne → bloc) appliqué jusqu'à épuisement ; retourne le nombre d'éliminations. */
function applyPointing(board: SudokuBoard, digit: number, options: EvaluationOptions): number {
  let total = 0
  for (;;) {
    const cells = findPointing(board, digit) ?? (options.boxLineReduction === false ? null : findBoxLineReduction(board, digit))
    if (cells === null) return total
    let applied = 0
    for (const cell of cells) if (board.removeCandidate(cell, digit, { recordExclusion: true })) applied++
    if (applied === 0) return total
    total += applied
  }
}

/** Ajoute les candidats d'un chiffre, applique ses pointages et pose ses hidden singles, jusqu'à stabilisation. */
export function runDigitCycle(board: SudokuBoard, digit: number, options: EvaluationOptions = {}): DigitCycleReport {
  const report: DigitCycleReport = { digit, added: board.populateCandidatesForDigit(digit), pointing: 0, hidden: 0, placed: [] }
  report.pointing += applyPointing(board, digit, options)
  while (options.hiddenSingles !== false) {
    const single = findHiddenSingle(board, digit)
    if (single === null) break
    if (!board.setValue(single.cell, digit, { given: false, cleanupPeers: true })) break
    report.hidden++
    report.placed.push(single.cell)
    report.added += board.populateCandidatesForDigit(digit)
    report.pointing += applyPointing(board, digit, options)
  }
  return report
}

/**
 * Évaluation complète, la « Touche magique » de la version Python : tous les chiffres de 1 à 9, en boucle, jusqu'à ce
 * qu'une passe ne change plus rien (REQ-SOL-014). Remplit les candidats permis et non exclus, applique les pointages et
 * pose les hidden singles.
 */
export function runFullEvaluation(board: SudokuBoard, options: EvaluationOptions = {}): FullEvaluationReport {
  const report: FullEvaluationReport = { passes: 0, added: 0, pointing: 0, hidden: 0, digits: [] }
  for (;;) {
    report.passes++
    let changed = false
    for (let digit = 1; digit <= 9; digit++) {
      const cycle = runDigitCycle(board, digit, options)
      report.digits.push(cycle)
      report.added += cycle.added
      report.pointing += cycle.pointing
      report.hidden += cycle.hidden
      if (cycle.added > 0 || cycle.pointing > 0 || cycle.hidden > 0) changed = true
    }
    if (!changed) return report
  }
}
