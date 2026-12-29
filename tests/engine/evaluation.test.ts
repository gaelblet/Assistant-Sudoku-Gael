import { describe, expect, it } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { findPointing, runFullEvaluation } from '../../src/engine/evaluation'
import { findHiddenSingle } from '../../src/engine/singles'
import { FullEvaluationCommand, HistoryStack } from '../../src/session/commands'
import { readFixture } from '../parity/format'
import { gridBoard, hashOf } from './helpers'

interface Run {
  grid: string
  config: string
  steps: { phase: string; report?: { passes: number; added: number; pointing: number; hidden: number; digits: number[][] }; hash: string }[]
}
const runs = readFixture<Run[]>('engine-runs.json')
// La première étape de chaque résolution est l'évaluation complète de la grille de l'énoncé, quelle que soit la configuration.
const firstSteps = new Map(runs.map((r) => [r.grid, r.steps[0]!]))

// Feature: Touche magique, évaluation complète (REQ-SOL-014, repris par REQ-WEB-008)
describe('REQ-WEB-008 : évaluation complète', () => {
  // Scenario REQ-WEB-008-S01 : parité avec Python sur les grilles de data
  it.each([...firstSteps.keys()])('rend le même rapport et la même grille que Python pour %s', (name) => {
    const expected = firstSteps.get(name)!
    const board = gridBoard(name)
    // Parité avec Python v2.3 : sans la réduction ligne → bloc, qui est propre à la version web.
    const report = runFullEvaluation(board, { boxLineReduction: false })
    expect(report.passes).toBe(expected.report!.passes)
    expect(report.added).toBe(expected.report!.added)
    expect(report.pointing).toBe(expected.report!.pointing)
    expect(report.hidden).toBe(expected.report!.hidden)
    expect(report.digits.map((d) => [d.digit, d.added, d.pointing, d.hidden])).toEqual(expected.report!.digits)
    expect(hashOf(board)).toBe(expected.hash)
  })

  // Scenario REQ-WEB-008-S02 : une seconde évaluation ne change plus rien
  it('converge : la dernière passe ne change rien et une seconde évaluation est sans effet', () => {
    const board = gridBoard('Maestro-45')
    const first = runFullEvaluation(board)
    expect(first.passes).toBeGreaterThanOrEqual(2)
    const hash = hashOf(board)
    const second = runFullEvaluation(board)
    expect(second.passes).toBe(1)
    expect([second.added, second.pointing, second.hidden]).toEqual([0, 0, 0])
    expect(hashOf(board)).toBe(hash)
  })

  // Scenario REQ-WEB-008-S03 : un seul coup annulable
  it('tient en une entrée d’historique que Annuler retire entièrement', () => {
    const board = gridBoard('Grille96')
    const before = hashOf(board)
    const history = new HistoryStack()
    const command = new FullEvaluationCommand()
    expect(history.execute(command, board)).toBe(true)
    expect(history.undoCount()).toBe(1)
    expect(command.report!.hidden).toBeGreaterThan(0)
    expect(hashOf(board)).not.toBe(before)
    expect(history.undo(board)).toBe('Évaluation complète (Touche magique)')
    expect(hashOf(board)).toBe(before)
    expect(history.execute(new FullEvaluationCommand(), board)).toBe(true)
    expect(history.execute(new FullEvaluationCommand(), board)).toBe(false)
    expect(history.undoCount()).toBe(1)
  })

  // Scenario REQ-WEB-008-S04 : un candidat retiré à la main n'est pas remis
  it('ne remet pas un candidat que le joueur a retiré', () => {
    const board = gridBoard('Maestro-45')
    for (let d = 1; d <= 9; d++) board.populateCandidatesForDigit(d)
    const cell = Array.from({ length: 81 }, (_, i) => i).find((i) => board.candidates(i).length > 3)!
    const digit = board.candidates(cell)[0]!
    board.removeCandidate(cell, digit)
    runFullEvaluation(board)
    expect(board.hasCandidate(cell, digit)).toBe(false)
    expect(board.value(cell)).not.toBe(digit)
  })

  it('trouve un hidden single et un pointage sur des positions construites', () => {
    const board = new SudokuBoard()
    // 5 dans un carré de 2 × 2 cases du bloc 1 : aucune maison n'a une seule place, donc pas de hidden single.
    for (const cell of [0, 1, 9, 10]) board.addCandidate(cell, 5, { force: true })
    expect(findHiddenSingle(board, 5)).toBeNull()
    for (const cell of [1, 9, 10]) board.removeCandidate(cell, 5, { recordExclusion: false })
    expect(findHiddenSingle(board, 5)).toEqual({ cell: 0, digit: 5 })
    // 7 en L1C1 et L1C2 seulement dans le bloc 1 : aligné sur la ligne 1 ; on retire 7 de L1C5.
    const pointing = new SudokuBoard()
    for (const cell of [0, 1, 4]) pointing.addCandidate(cell, 7, { force: true })
    pointing.addCandidate(30, 7, { force: true })
    expect(findPointing(pointing, 7)).toEqual([4])
    expect(findPointing(pointing, 3)).toBeNull()
  })
})
