import { describe, expect, it } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { diffSnapshots, isEmptyChange } from '../../src/session/changes'

// Feature: Touche magique compacte et modifications mises en valeur (REQ-WEB-032), différence entre deux états
describe('REQ-WEB-032 : différence entre deux états de la grille', () => {
  it('relève les chiffres posés, les candidats ajoutés et les candidats retirés', () => {
    const board = new SudokuBoard()
    board.addCandidate(0, 1, { force: true })
    board.addCandidate(0, 2, { force: true })
    board.addCandidate(1, 1, { force: true })
    board.addCandidate(1, 3, { force: true })
    const before = board.snapshot()
    board.addCandidate(0, 5, { force: true })
    board.removeCandidate(0, 2, { recordExclusion: false })
    board.setValue(1, 1) // pose le 1 : la case 1 reçoit une valeur, ses voisines perdent le 1
    board.setValue(30, 7)
    const change = diffSnapshots(before, board.snapshot())
    expect(change.placed).toEqual([1, 30])
    expect(change.added).toEqual([{ cell: 0, digit: 5 }])
    expect(change.removed).toEqual([
      { cell: 0, digit: 1 },
      { cell: 0, digit: 2 },
    ])
  })

  it('ne relève rien quand rien ne change', () => {
    const board = new SudokuBoard()
    board.addCandidate(3, 4, { force: true })
    expect(isEmptyChange(diffSnapshots(board.snapshot(), board.snapshot()))).toBe(true)
  })
})
