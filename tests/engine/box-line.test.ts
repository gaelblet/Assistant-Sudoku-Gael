import { describe, expect, it } from 'vitest'
import { solveUnique } from '../../src/engine/backtracking'
import { SudokuBoard } from '../../src/engine/board'
import { findBoxLineReduction, runDigitCycle, runFullEvaluation } from '../../src/engine/evaluation'
import { cellLabel } from '../../src/engine/topology'
import { type GridFixture, givensBoard, gridFixture, MAESTRO_102_82, maestro102 } from './helpers'
import { readFixture } from '../parity/format'

const L5C4 = 4 * 9 + 3
const L5C6 = 4 * 9 + 5
const L6C4 = 5 * 9 + 3
const L6C6 = 5 * 9 + 5

// Feature: Réduction ligne → bloc, l'autre sens du pointage (REQ-WEB-014)
describe('REQ-WEB-014 : réduction ligne → bloc', () => {
  // Scenario REQ-WEB-014-S01 : le cas de Maestro102-82
  it('retire le 2 de L5C4 et L5C6 quand il n’a plus que L6C4 et L6C6 dans la ligne 6', () => {
    const board = maestro102()
    runFullEvaluation(board)
    expect(board.hasCandidate(L6C4, 2)).toBe(true)
    expect(board.hasCandidate(L6C6, 2)).toBe(true)
    expect(board.hasCandidate(L5C4, 2)).toBe(false)
    expect(board.hasCandidate(L5C6, 2)).toBe(false)
    // Dans le bloc central, le 2 ne reste que dans la ligne 6.
    const box5 = [30, 31, 32, 39, 40, 41, 48, 49, 50]
    expect(box5.filter((c) => board.hasCandidate(c, 2)).map(cellLabel)).toEqual(['L6C4', 'L6C6'])
  })

  // Scenario REQ-WEB-014-S06 : sans la réduction, le comportement est celui de Python v2.3
  it('laisse ces candidats en place sans la réduction, comme Python', () => {
    const board = maestro102()
    runFullEvaluation(board, { boxLineReduction: false })
    expect(board.hasCandidate(L5C4, 2)).toBe(true)
    expect(board.hasCandidate(L5C6, 2)).toBe(true)
  })

  // Scenario REQ-WEB-014-S02 : lignes et colonnes
  it('trouve la réduction pour une ligne comme pour une colonne', () => {
    // Ligne 6 : le 2 n'est qu'en L6C4 et L6C6 ; la ligne 5 déborde du bloc (L5C1), donc seule la ligne 6 réduit.
    const row = new SudokuBoard()
    for (const cell of [48, 50, 39, 41, 36]) row.addCandidate(cell, 2, { force: true })
    expect(findBoxLineReduction(row, 2)).toEqual([39, 41])
    // Colonne 4 : le 2 n'est qu'en L1C4 et L2C4, dans le bloc 2 ; L3C6 du même bloc est retiré.
    const column = new SudokuBoard()
    for (const cell of [3, 12, 23]) column.addCandidate(cell, 2, { force: true })
    expect(findBoxLineReduction(column, 2)).toEqual([23])
  })

  // Scenario REQ-WEB-014-S03 : cas où rien ne se retire
  it('ne retire rien quand la ligne déborde du bloc ou n’a qu’une place', () => {
    const spread = new SudokuBoard()
    for (const cell of [48, 52, 39]) spread.addCandidate(cell, 2, { force: true }) // L6C4 et L6C8 : deux blocs
    expect(findBoxLineReduction(spread, 2)).toBeNull()
    const single = new SudokuBoard()
    for (const cell of [48, 39]) single.addCandidate(cell, 2, { force: true }) // L6C4 seule dans sa ligne : hidden single
    expect(findBoxLineReduction(single, 2)).toBeNull()
    const nothing = new SudokuBoard()
    for (const cell of [48, 50]) nothing.addCandidate(cell, 2, { force: true }) // rien d'autre dans le bloc
    expect(findBoxLineReduction(nothing, 2)).toBeNull()
  })

  // Scenario REQ-WEB-014-S04 : le cycle d'un chiffre l'applique aussi, quand la position le permet
  it('est appliquée par le cycle d’un chiffre, qui ne retire jamais moins de candidats qu’avec le seul pointage', () => {
    const board = maestro102()
    const withReduction = runDigitCycle(board, 2)
    const plain = maestro102()
    const without = runDigitCycle(plain, 2, { boxLineReduction: false })
    expect(withReduction.pointing).toBeGreaterThanOrEqual(without.pointing)
    const count = (b: SudokuBoard) => Array.from({ length: 81 }, (_, i) => b.candidates(i).length).reduce((a, n) => a + n, 0)
    expect(count(board)).toBeLessThanOrEqual(count(plain))
  })

  // Scenario REQ-WEB-014-S05 : jamais de chiffre solution retiré
  const grids = readFixture<GridFixture[]>('grids.json').filter((g) => g.case === 'data')
  it.each(grids.map((g) => [g.name, g] as const))('ne retire aucun chiffre solution sur %s', (name) => {
    const board = givensBoard(gridFixture(name).givens)
    const solution = gridFixture(name).solution!
    runFullEvaluation(board)
    for (let cell = 0; cell < 81; cell++) {
      const value = board.value(cell)
      if (value !== null) expect(value, `${name} ${cellLabel(cell)}`).toBe(solution[cell])
      else expect(board.hasCandidate(cell, solution[cell]!), `${name} ${cellLabel(cell)}`).toBe(true)
    }
  })

  it('ne retire aucun chiffre solution sur Maestro102-82', () => {
    const solution = solveUnique([...MAESTRO_102_82].map((c) => (c === '.' ? null : Number(c))))!
    expect(solution).not.toBeNull()
    const board = maestro102()
    runFullEvaluation(board)
    for (let cell = 0; cell < 81; cell++) {
      const value = board.value(cell)
      if (value !== null) expect(value).toBe(solution[cell])
      else expect(board.hasCandidate(cell, solution[cell]!)).toBe(true)
    }
  })
})
