import { describe, expect, it } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { runFullEvaluation } from '../../src/engine/evaluation'
import {
  applyHiddenSinglesUntilExhausted,
  applyNakedSinglesUntilExhausted,
  findHiddenSingle,
  findNakedSingle,
} from '../../src/engine/singles'
import { FullEvaluationCommand, HiddenSinglesLoopCommand, HistoryStack, NakedSinglesLoopCommand } from '../../src/session/commands'
import { type EncodedBoard, type PositionFixture, readFixture } from '../parity/format'
import { decodeBoard, gridBoard, hashOf } from './helpers'

const positions = readFixture<PositionFixture[]>('positions.json')
interface Run {
  grid: string
  steps: { phase: string; count?: number; hints?: { placements: [number, number][] }[]; hash: string }[]
}
const runs = readFixture<Run[]>('engine-runs.json')
const placementOf = (hint: { placements: [number, number][] } | null) => (hint ? hint.placements[0]! : null)

// Feature: Naked Single et Hidden Single (REQ-SOL-001, REQ-SOL-002, repris par REQ-WEB-009)
describe('REQ-WEB-009 : détection des singles', () => {
  // Scenario REQ-WEB-009-S01 : parité du premier Naked Single sur les 157 positions
  it('trouve le même premier Naked Single que Python sur chaque position de la fixture', () => {
    let found = 0
    for (const p of positions) {
      const board = decodeBoard(p.board as EncodedBoard)
      const single = findNakedSingle(board)
      const expected = placementOf(p.hints.naked_single)
      expect(single ? [single.cell, single.digit] : null, `position ${p.id}`).toEqual(expected)
      if (single) found++
    }
    expect(found).toBeGreaterThan(30)
  })

  // Scenario REQ-WEB-009-S02 : parité du premier Hidden Single sur les 157 positions
  it('trouve le même premier Hidden Single que Python sur chaque position de la fixture', () => {
    let found = 0
    for (const p of positions) {
      const board = decodeBoard(p.board as EncodedBoard)
      const single = findHiddenSingle(board)
      const expected = placementOf(p.hints.hidden_single)
      expect(single ? [single.cell, single.digit] : null, `position ${p.id}`).toEqual(expected)
      if (single) found++
    }
    expect(found).toBeGreaterThan(30)
  })

  // Scenario REQ-WEB-009-S03 : la boucle des Naked Singles après la Touche magique, comme Python
  it.each(runs.filter((r, i) => runs.findIndex((x) => x.grid === r.grid) === i).map((r) => [r.grid, r] as const))(
    'pose les mêmes Naked Singles que Python après la Touche magique sur %s',
    (name, run) => {
      const step = run.steps[1]!
      expect(step.phase).toBe('naked_singles')
      const board = gridBoard(name)
      runFullEvaluation(board, { boxLineReduction: false })
      const placed = applyNakedSinglesUntilExhausted(board)
      expect(placed.map((p) => [p.cell, p.digit])).toEqual(step.hints!.map((h) => h.placements[0]))
      expect(placed).toHaveLength(step.count!)
      expect(hashOf(board)).toBe(step.hash)
    },
  )
})

describe('REQ-WEB-009 : boucles de singles', () => {
  // Scenario REQ-WEB-009-S04 : la pose d'un chiffre crée un nouveau single, posé dans la même boucle
  it('pose en cascade les Naked Singles jusqu’à épuisement', () => {
    const board = new SudokuBoard()
    board.addCandidate(0, 7, { force: true }) // L1C1 : {7}
    board.addCandidate(1, 7, { force: true }) // L1C2 : {7, 5}
    board.addCandidate(1, 5, { force: true })
    const placed = applyNakedSinglesUntilExhausted(board)
    expect(placed).toEqual([
      { cell: 0, digit: 7 },
      { cell: 1, digit: 5 },
    ])
    expect(board.value(0)).toBe(7)
    expect(board.value(1)).toBe(5)
  })

  // Scenario REQ-WEB-009-S05 : les Hidden Singles se posent d'après les candidats présents, sans en ajouter
  it('pose les Hidden Singles d’après les candidats présents, sans ajouter de candidat', () => {
    const board = gridBoard('Maestro-45')
    expect(applyHiddenSinglesUntilExhausted(board)).toEqual([]) // aucun candidat : rien à faire
    for (let d = 1; d <= 9; d++) board.populateCandidatesForDigit(d)
    const candidatesBefore = Array.from({ length: 81 }, (_, i) => board.candidateMask(i))
    const placed = applyHiddenSinglesUntilExhausted(board)
    expect(placed.length).toBeGreaterThan(0)
    for (let i = 0; i < 81; i++) if (board.value(i) === null) expect(board.candidateMask(i) & ~candidatesBefore[i]!).toBe(0)
    expect(applyHiddenSinglesUntilExhausted(board)).toEqual([])
  })

  // Scenario REQ-WEB-009-S06 : chaque boucle tient en un seul coup annulable
  it('empile une seule entrée par boucle et ignore une boucle sans effet', () => {
    const board = gridBoard('Maestro-45')
    const history = new HistoryStack()
    expect(history.execute(new HiddenSinglesLoopCommand(), board)).toBe(false)
    expect(history.execute(new FullEvaluationCommand(), board)).toBe(true)
    const before = hashOf(board)
    const naked = new NakedSinglesLoopCommand()
    const hidden = new HiddenSinglesLoopCommand()
    const ranNaked = history.execute(naked, board)
    const ranHidden = history.execute(hidden, board)
    expect(history.undoCount()).toBe(1 + Number(ranNaked) + Number(ranHidden))
    while (history.undoCount() > 1) history.undo(board)
    expect(hashOf(board)).toBe(before)
  })
})
