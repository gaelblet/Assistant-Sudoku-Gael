import { type SudokuBoard } from './board'
import { HOUSES, boxOf, colOf, rowOf } from './topology'

/** Rapport d'un cycle sur un chiffre : candidats ajoutés, éliminations par pointage, hidden singles posés. */
export interface DigitCycleReport {
  digit: number
  added: number
  pointing: number
  hidden: number
}

/** Rapport d'une évaluation complète (Touche magique), avec le détail de chaque cycle. */
export interface FullEvaluationReport {
  passes: number
  added: number
  pointing: number
  hidden: number
  digits: DigitCycleReport[]
}

/** Case où `digit` n'a plus qu'une place dans une maison (Hidden Single, REQ-SOL-002), maisons dans l'ordre de Python. */
export function findHiddenSingle(board: SudokuBoard, digit: number): number | null {
  for (const house of HOUSES) {
    const matching = house.cells.filter((cell) => board.hasCandidate(cell, digit))
    if (matching.length === 1) return matching[0]!
  }
  return null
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

/** Pointage du chiffre appliqué jusqu'à épuisement ; retourne le nombre d'éliminations enregistrées. */
function applyPointing(board: SudokuBoard, digit: number): number {
  let total = 0
  for (;;) {
    const cells = findPointing(board, digit)
    if (cells === null) return total
    let applied = 0
    for (const cell of cells) if (board.removeCandidate(cell, digit, { recordExclusion: true })) applied++
    if (applied === 0) return total
    total += applied
  }
}

/** Ajoute les candidats d'un chiffre, applique ses pointages et pose ses hidden singles, jusqu'à stabilisation. */
export function runDigitCycle(board: SudokuBoard, digit: number): DigitCycleReport {
  const report: DigitCycleReport = { digit, added: board.populateCandidatesForDigit(digit), pointing: 0, hidden: 0 }
  report.pointing += applyPointing(board, digit)
  for (;;) {
    const cell = findHiddenSingle(board, digit)
    if (cell === null) break
    if (!board.setValue(cell, digit, { given: false, cleanupPeers: true })) break
    report.hidden++
    report.added += board.populateCandidatesForDigit(digit)
    report.pointing += applyPointing(board, digit)
  }
  return report
}

/**
 * Évaluation complète, la « Touche magique » de la version Python : tous les chiffres de 1 à 9, en boucle, jusqu'à ce
 * qu'une passe ne change plus rien (REQ-SOL-014). Remplit les candidats permis et non exclus, applique les pointages et
 * pose les hidden singles.
 */
export function runFullEvaluation(board: SudokuBoard): FullEvaluationReport {
  const report: FullEvaluationReport = { passes: 0, added: 0, pointing: 0, hidden: 0, digits: [] }
  for (;;) {
    report.passes++
    let changed = false
    for (let digit = 1; digit <= 9; digit++) {
      const cycle = runDigitCycle(board, digit)
      report.digits.push(cycle)
      report.added += cycle.added
      report.pointing += cycle.pointing
      report.hidden += cycle.hidden
      if (cycle.added > 0 || cycle.pointing > 0 || cycle.hidden > 0) changed = true
    }
    if (!changed) return report
  }
}
