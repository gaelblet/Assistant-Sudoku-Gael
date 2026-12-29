import { describe, expect, it } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { type Hint, TECHNIQUES, type TechniqueId, applyHint, findHint, findNextStep } from '../../src/engine/techniques'
import { Game } from '../../src/session/game'
import { type EncodedBoard, type EncodedHint, type PositionFixture, readFixture } from '../parity/format'
import { decodeBoard } from './helpers'

const positions = readFixture<PositionFixture[]>('positions.json')
const IDS: TechniqueId[] = ['naked_pair', 'hidden_pair', 'naked_triple', 'hidden_triple', 'x_wing', 'swordfish', 'sashimi_x_wing', 'unique_rectangle', 'hidden_rectangle', 'bug_plus_one']

/** Forme des indices exportés par Python. */
function encode(hint: Hint | null): EncodedHint | null {
  if (hint === null) return null
  return {
    strategy_id: hint.strategyId,
    title: hint.title,
    explanation: hint.explanation,
    focus: hint.focus,
    placements: hint.placements.map((p) => [p.cell, p.digit]),
    eliminations: hint.eliminations.map((e) => [e.cell, e.digit]),
    links: hint.links.map((l) => ({
      kind: l.kind,
      digit: l.digit,
      source: [l.source.cell, l.source.digit],
      target: [l.target.cell, l.target.digit],
      house: l.house,
    })),
  }
}

/** Grille vide où seules les cases données ont des candidats. */
function boardWith(cells: Record<number, number[]>): SudokuBoard {
  const board = new SudokuBoard()
  for (const [cell, digits] of Object.entries(cells)) for (const d of digits) board.addCandidate(Number(cell), d, { force: true })
  return board
}

// Feature: Trouver un indice de paire ou de triplet (REQ-WEB-015)
describe('REQ-WEB-015 : parité avec Python v2.3', () => {
  // Scenarios REQ-WEB-015-S01 à S04 : une technique par scénario, sur les 157 positions
  it.each(IDS)('%s : indice identique sur chaque position de la fixture', (id) => {
    let found = 0
    for (const p of positions) {
      const hint = findHint(decodeBoard(p.board as EncodedBoard), id)
      expect(encode(hint), `position ${p.id}`).toEqual(p.hints[id])
      if (hint) found++
    }
    expect(found).toBeGreaterThan(0)
  })

  // Scenario REQ-WEB-015-S05 : chiffre imposé
  it('retrouve les indices de Python quand un chiffre est imposé', () => {
    let checked = 0
    for (const p of positions) {
      for (const [digit, hints] of Object.entries(p.filtered)) {
        for (const id of IDS) {
          if (!(id in hints)) continue
          expect(encode(findHint(decodeBoard(p.board as EncodedBoard), id, Number(digit))), `position ${p.id}, ${id}, ${digit}`).toEqual(hints[id])
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  it('propose les techniques dans l’ordre du moteur', () => {
    expect(TECHNIQUES.map((t) => t.id)).toEqual(IDS)
  })
})

describe('REQ-WEB-015 : cas limites', () => {
  // Scenario REQ-WEB-015-S06
  it('ne propose pas une paire nue qui n’élimine rien', () => {
    const board = boardWith({ 0: [1, 2], 1: [1, 2], 2: [3, 4] })
    expect(findHint(board, 'naked_pair')).toBeNull()
  })

  // Scenario REQ-WEB-015-S07
  it.each(IDS)('%s : aucun indice sur une grille sans candidats', (id) => {
    expect(findHint(new SudokuBoard(), id)).toBeNull()
  })

  // Scenario REQ-WEB-015-S08
  it('trouve un Naked Triple aux cases de deux candidats', () => {
    const board = boardWith({ 0: [1, 2], 1: [2, 3], 2: [1, 3], 3: [1, 2, 3, 4], 4: [3, 5] })
    const hint = findHint(board, 'naked_triple')!
    expect(hint.title).toBe('Naked Triple {1, 2, 3}')
    expect(hint.focus).toEqual([0, 1, 2])
    expect(hint.eliminations).toEqual([
      { cell: 3, digit: 1 },
      { cell: 3, digit: 2 },
      { cell: 3, digit: 3 },
      { cell: 4, digit: 3 },
    ])
    expect(hint.explanation).toBe('Naked Triple ({1, 2, 3}) en L1C1, L1C2 et L1C3 (ligne 1) : éliminer 1, 2 et 3 en L1C4, L1C5.')
  })

  it('trouve un Hidden Pair et en retire les autres candidats', () => {
    const board = boardWith({ 0: [1, 2, 5], 1: [1, 2, 6], 2: [5, 6], 3: [5, 6, 7] })
    const hint = findHint(board, 'hidden_pair')!
    expect(hint.title).toBe('Hidden Pair {1, 2}')
    expect(hint.eliminations).toEqual([
      { cell: 0, digit: 5 },
      { cell: 1, digit: 6 },
    ])
    expect(hint.links).toHaveLength(2)
  })
})

describe('REQ-WEB-017 : rectangles et BUG+1', () => {
  // Scenario REQ-WEB-017-S05 : Type 1
  it('Unique Rectangle Type 1 : la case en plus perd les deux chiffres du rectangle', () => {
    const board = boardWith({ 2: [1, 2], 3: [1, 2], 11: [1, 2], 12: [1, 2, 5] })
    const hint = findHint(board, 'unique_rectangle')!
    expect(hint.title).toBe('Unique Rectangle Type 1 {1, 2}')
    expect(hint.eliminations).toEqual([
      { cell: 12, digit: 1 },
      { cell: 12, digit: 2 },
    ])
    expect(hint.explanation).toBe('Unique Rectangle Type 1 ({1, 2}) sur [L1C3, L1C4, L2C3, L2C4] : éliminer 1 et 2 en L2C4.')
  })

  // Scenario REQ-WEB-017-S06 : Type 2
  it('Unique Rectangle Type 2 : le chiffre en plus sort des cases qui voient les deux cases', () => {
    const board = boardWith({ 2: [1, 2], 3: [1, 2], 11: [1, 2, 5], 12: [1, 2, 5], 13: [5, 6] })
    const hint = findHint(board, 'unique_rectangle')!
    expect(hint.title).toBe('Unique Rectangle Type 2 {1, 2}')
    expect(hint.eliminations).toEqual([{ cell: 13, digit: 5 }])
  })

  // Scenario REQ-WEB-017-S07 : un rectangle sur un seul bloc ou sans élimination n'est pas un indice
  it('ignore un rectangle dans un seul bloc et un rectangle sans élimination', () => {
    expect(findHint(boardWith({ 0: [1, 2], 1: [1, 2], 9: [1, 2], 10: [1, 2, 5] }), 'unique_rectangle')).toBeNull()
    expect(findHint(boardWith({ 2: [1, 2], 3: [1, 2], 11: [1, 2], 12: [3, 4] }), 'unique_rectangle')).toBeNull()
  })

  // Scenario REQ-WEB-017-S08 : BUG+1 est une pose
  it('BUG+1 : l’indice de la fixture pose un chiffre, en un coup annulable', () => {
    const p = positions.find((x) => x.hints.bug_plus_one)!
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(decodeBoard(p.board as EncodedBoard).snapshot())
    const hint = game.findHint('bug_plus_one')!
    expect(hint.placements).toHaveLength(1)
    expect(hint.eliminations).toEqual([])
    const { cell, digit } = hint.placements[0]!
    expect(game.applyHint(hint)).toBeGreaterThanOrEqual(1)
    expect(game.board.value(cell)).toBe(digit)
    expect(game.history.undoCount()).toBe(1)
    game.undo()
    expect(game.board.value(cell)).toBeNull()
  })

  // Scenario REQ-WEB-017-S09 : pas de BUG+1 s'il y a deux cases à trois candidats
  it('BUG+1 : aucun indice quand deux cases ont trois candidats', () => {
    expect(findHint(boardWith({ 0: [1, 2, 3], 1: [1, 2, 3] }), 'bug_plus_one')).toBeNull()
  })
})

describe('REQ-WEB-019 : poissons', () => {
  // Scenario REQ-WEB-019-S05
  it('X-Wing sur deux lignes : le chiffre sort de la colonne couverte', () => {
    const board = boardWith({ 2: [1], 6: [1], 38: [1], 42: [1], 65: [1] })
    const hint = findHint(board, 'x_wing')!
    expect(hint.title).toBe('X-Wing (1)')
    expect(hint.eliminations).toEqual([{ cell: 65, digit: 1 }])
    expect(hint.focus).toEqual([2, 6, 38, 42])
    expect(hint.explanation).toBe('X-Wing sur le chiffre 1 (lignes L1, L5 / colonnes C3, C7) : éliminer 1 en L8C3.')
  })

  // Scenario REQ-WEB-019-S06
  it('Swordfish sur trois lignes', () => {
    const board = boardWith({ 0: [1], 1: [1], 28: [1], 29: [1], 54: [1], 56: [1], 73: [1] })
    expect(findHint(board, 'x_wing')).toBeNull()
    const hint = findHint(board, 'swordfish')!
    expect(hint.title).toBe('Swordfish (1)')
    expect(hint.eliminations).toEqual([{ cell: 73, digit: 1 }])
  })

  // Scenario REQ-WEB-019-S07
  it('ne propose pas un X-Wing qui n’élimine rien', () => {
    expect(findHint(boardWith({ 2: [1], 6: [1], 38: [1], 42: [1] }), 'x_wing')).toBeNull()
  })
})

describe('REQ-WEB-020 : prochaine étape', () => {
  // Scenario REQ-WEB-020-S01
  it('suit l’ordre de complexité sur les 157 positions de la fixture', () => {
    const order = ['hidden_single', 'naked_single', ...TECHNIQUES.map((t) => t.id)]
    const seen = new Set<string | null>()
    for (const p of positions) {
      const expected = order.find((id) => p.hints[id] != null) ?? null
      expect(findNextStep(decodeBoard(p.board as EncodedBoard)), `position ${p.id}`).toBe(expected)
      seen.add(expected)
    }
    expect(seen.size).toBeGreaterThan(3)
  })

  // Scenario REQ-WEB-020-S02
  it('ne trouve rien sur une grille sans candidats', () => {
    expect(findNextStep(new SudokuBoard())).toBeNull()
  })

  // Scenario REQ-WEB-020-S03
  it('ne modifie pas la grille', () => {
    for (const p of positions.slice(0, 40)) {
      const board = decodeBoard(p.board as EncodedBoard)
      const before = board.snapshot()
      findNextStep(board)
      expect(board.snapshot()).toEqual(before)
    }
  })
})

describe('REQ-WEB-015 : appliquer un indice', () => {
  const game = () => {
    const g = Game.fromGivens(Array.from({ length: 81 }, () => null))
    for (const [cell, digits] of Object.entries({ 0: [1, 2], 1: [1, 2], 2: [1, 2, 3], 3: [2, 4] })) {
      for (const d of digits) g.board.addCandidate(Number(cell), d, { force: true })
    }
    return g
  }

  // Scenario REQ-WEB-015-S09
  it('retire les candidats et mémorise les exclusions en un coup annulable titré', () => {
    const g = game()
    const hint = g.findHint('naked_pair')!
    expect(g.applyHint(hint)).toBe(3)
    expect(g.board.candidates(2)).toEqual([3])
    expect(g.board.candidates(3)).toEqual([4])
    expect(g.board.excludedMask(2)).toBe(0b11)
    expect(g.history.undoCount()).toBe(1)
    expect(g.undo()).toBe(hint.title)
    expect(g.board.candidates(2)).toEqual([1, 2, 3])
  })

  // Scenario REQ-WEB-015-S10
  it('ne change rien quand l’indice est périmé', () => {
    const g = game()
    const hint = g.findHint('naked_pair')!
    applyHint(g.board, hint)
    expect(g.applyHint(hint)).toBe(0)
    expect(g.history.undoCount()).toBe(0)
  })
})
