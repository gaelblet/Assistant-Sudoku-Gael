import { describe, expect, it } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { type Hint, TECHNIQUES, type TechniqueId, applyHint, findHint, findNextStep, findUniqueRectangleExtended, findUniqueRectangleType4, linkBetween } from '../../src/engine/techniques'
import { runFullEvaluation } from '../../src/engine/evaluation'
import { Game } from '../../src/session/game'
import { type EncodedBoard, type EncodedHint, type PositionFixture, readFixture } from '../parity/format'
import { decodeBoard, gridBoard, gridFixture } from './helpers'

const positions = readFixture<PositionFixture[]>('positions.json')
const IDS: TechniqueId[] = ['hidden_single', 'naked_single', 'naked_pair', 'hidden_pair', 'naked_triple', 'hidden_triple', 'x_wing', 'xy_wing', 'xyz_wing', 'x_chain', 'swordfish', 'sashimi_x_wing', 'unique_rectangle', 'hidden_rectangle', 'bug_plus_one', 'als_xz', 'aic', 'grouped_aic']

const IGNORES_DIGIT: TechniqueId[] = ['als_xz', 'aic', 'grouped_aic']

/**
 * Compare l'indice trouvé à celui de Python. Le Unique Rectangle web ajoute le type 4 : quand Python n'a rien, il n'y a rien, ou un type 4.
 */
function expectParity(id: TechniqueId, hint: Hint | null, expected: EncodedHint | null, label: string): void {
  if (id === 'unique_rectangle' && expected === null && hint !== null) {
    expect(hint.title, label).toMatch(/^Unique Rectangle (Type 4|étendu) /)
    return
  }
  expect(encode(hint), label).toEqual(expected)
}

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
      ...(l.sourceCells ? { source_cells: l.sourceCells } : {}),
      ...(l.targetCells ? { target_cells: l.targetCells } : {}),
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
describe('REQ-WEB-015 : parité avec Python v2.5', () => {
  // Scenarios REQ-WEB-015-S01 à S04 : une technique par scénario, sur les 157 positions
  it.each(IDS)('%s : indice identique sur chaque position de la fixture', (id) => {
    let found = 0
    for (const p of positions) {
      const hint = findHint(decodeBoard(p.board as EncodedBoard), id)
      expectParity(id, hint, p.hints[id]!, `position ${p.id}`)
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
          // ALS-XZ, AIC et AIC groupée ignorent le chiffre imposé : la variante est celle de la recherche sans chiffre.
          if (IGNORES_DIGIT.includes(id)) {
            expect(hints[id], `position ${p.id}, ${id}, ${digit}`).toEqual(p.hints[id])
            checked++
            continue
          }
          expectParity(id, findHint(decodeBoard(p.board as EncodedBoard), id, Number(digit)), hints[id]!, `position ${p.id}, ${id}, ${digit}`)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  it('propose les techniques dans l’ordre du moteur, les techniques propres à la version web à leur rang de complexité', () => {
    const web = ['sue_de_coq', 'als_xy_wing']
    expect(TECHNIQUES.map((t) => t.id).filter((id) => !web.includes(id))).toEqual(IDS)
    const ids = TECHNIQUES.map((t) => t.id)
    expect(ids.indexOf('sue_de_coq')).toBe(ids.indexOf('als_xz') - 1)
    expect(ids.indexOf('als_xy_wing')).toBe(ids.indexOf('als_xz') + 1)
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

describe('REQ-WEB-021 : singles comme indices', () => {
  // Scenario REQ-WEB-021-S01 (cas construits)
  it('Naked Single : une case, une pose, aucune élimination', () => {
    const hint = findHint(boardWith({ 12: [7] }), 'naked_single')!
    expect(hint.title).toBe('Naked Single (7)')
    expect(hint.explanation).toBe('Naked Single : L2C4 n\'a plus que 7 comme candidat.')
    expect(hint.focus).toEqual([12])
    expect(hint.placements).toEqual([{ cell: 12, digit: 7 }])
    expect(hint.eliminations).toEqual([])
  })

  it('Hidden Single : la maison est mise en avant, le chiffre est posé dans sa seule place', () => {
    const hint = findHint(boardWith({ 0: [1, 2], 1: [2, 3] }), 'hidden_single')!
    expect(hint.title).toBe('Hidden Single (1)')
    expect(hint.explanation).toBe('Hidden Single : 1 n\'est présent qu\'en L1C1 dans ligne 1.')
    expect(hint.focus).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(hint.placements).toEqual([{ cell: 0, digit: 1 }])
  })

  it('pose le chiffre en un coup annulable et nettoie les voisines', () => {
    const g = Game.fromGivens(Array.from({ length: 81 }, () => null))
    g.board.addCandidate(12, 7, { force: true })
    g.board.addCandidate(13, 7, { force: true })
    const hint = g.findHint('naked_single')!
    expect(g.applyHint(hint)).toBe(1)
    expect(g.board.value(12)).toBe(7)
    expect(g.board.hasCandidate(13, 7)).toBe(false)
    expect(g.history.undoCount()).toBe(1)
    g.undo()
    expect(g.board.value(12)).toBeNull()
    expect(g.board.hasCandidate(13, 7)).toBe(true)
  })
})

describe('REQ-WEB-022 : ailes et chaînes', () => {
  // Scenario REQ-WEB-022-S04
  it('XY-Wing : le chiffre commun des pinces sort de la case qui voit les deux', () => {
    const board = boardWith({ 0: [1, 2], 1: [1, 3], 9: [2, 3], 10: [3, 4] })
    const hint = findHint(board, 'xy_wing')!
    expect(hint.title).toBe('XY-Wing (1/2 -> 3)')
    expect(hint.focus).toEqual([0, 1, 9])
    expect(hint.eliminations).toEqual([{ cell: 10, digit: 3 }])
    expect(hint.explanation).toBe('XY-Wing pivot L1C1 {1, 2} avec pinces L1C2 {1, 3} et L2C1 {2, 3} : éliminer 3 en L2C2.')
  })

  // Scenario REQ-WEB-022-S05
  it('XYZ-Wing : la case doit voir aussi le pivot', () => {
    const board = boardWith({ 0: [1, 2, 3], 1: [1, 3], 9: [2, 3], 10: [3, 4] })
    const hint = findHint(board, 'xyz_wing')!
    expect(hint.title).toBe('XYZ-Wing (1/2/3)')
    expect(hint.eliminations).toEqual([{ cell: 10, digit: 3 }])
    expect(hint.explanation).toBe('XYZ-Wing pivot L1C1 {1, 2, 3} avec pinces L1C2 {1, 3} et L2C1 {2, 3} : éliminer 3 en L2C2.')
  })

  // Scenario REQ-WEB-022-S05 (suite) : la case qui ne voit pas le pivot est une cible du XY-Wing seulement
  it('XY-Wing élimine une case qui ne voit pas le pivot, pas le XYZ-Wing', () => {
    const cells = { 3: [1, 3], 27: [2, 3], 30: [3, 4] }
    expect(findHint(boardWith({ 0: [1, 2], ...cells }), 'xy_wing')!.eliminations).toEqual([{ cell: 30, digit: 3 }])
    expect(findHint(boardWith({ 0: [1, 2, 3], ...cells }), 'xyz_wing')).toBeNull()
  })

  // Scenario REQ-WEB-022-S06
  it('ne propose pas une aile sans élimination', () => {
    expect(findHint(boardWith({ 0: [1, 2], 1: [1, 3], 9: [2, 3] }), 'xy_wing')).toBeNull()
    expect(findHint(boardWith({ 0: [1, 2], 1: [1, 3], 9: [2, 4], 10: [3, 4] }), 'xy_wing')).toBeNull()
  })

  // Scenario REQ-WEB-022-S07
  it('X-Chain : une chaîne de liens forts et faibles, liens renvoyés dans l’indice', () => {
    const p = positions.find((x) => x.hints.x_chain)!
    const hint = findHint(decodeBoard(p.board as EncodedBoard), 'x_chain')!
    expect(hint.links.length).toBeGreaterThanOrEqual(3)
    expect(hint.links.length % 2).toBe(1)
    hint.links.forEach((link, i) => expect(link.kind).toBe(i % 2 === 0 ? 'strong' : 'weak'))
    expect(hint.focus).toHaveLength(hint.links.length + 1)
    expect(hint.explanation).toMatch(/^X-Chain sur le chiffre \d : L\dC\d = L\dC\d( [-=] L\dC\d)+ → éliminer \d en /)
  })
})

describe('REQ-WEB-024 : chiffre et liens à tracer', () => {
  const kinds = (hint: Hint) => (hint.visualLinks ?? []).map((l) => l.kind)

  // Scenario REQ-WEB-024-S01
  it('un lien est fort quand la maison n’a que deux places, faible sinon', () => {
    const two = boardWith({ 0: [1], 5: [1] })
    expect(linkBetween(two, 1, 0, 5)).toMatchObject({ kind: 'strong', house: { kind: 'row', index: 0 } })
    const three = boardWith({ 0: [1], 5: [1], 8: [1] })
    expect(linkBetween(three, 1, 0, 5)).toMatchObject({ kind: 'weak', house: null })
  })

  // Scenario REQ-WEB-024-S02
  it('X-Wing : liens forts dans les lignes de base, faible puis fort dans les colonnes', () => {
    const hint = findHint(boardWith({ 2: [1], 6: [1], 38: [1], 42: [1], 65: [1] }), 'x_wing')!
    expect(hint.digit).toBe(1)
    expect(hint.links).toEqual([])
    expect(kinds(hint)).toEqual(['strong', 'strong', 'weak', 'strong'])
    expect(hint.visualLinks!.map((l) => [l.source.cell, l.target.cell])).toEqual([[2, 6], [38, 42], [2, 38], [6, 42]])
  })

  // Scenario REQ-WEB-024-S03
  it('Swordfish : cases consécutives des lignes de base et des colonnes de couverture reliées', () => {
    const hint = findHint(boardWith({ 0: [1], 1: [1], 28: [1], 29: [1], 54: [1], 56: [1], 73: [1] }), 'swordfish')!
    expect(hint.digit).toBe(1)
    expect(hint.visualLinks).toHaveLength(6)
    expect(kinds(hint).filter((k) => k === 'weak')).toHaveLength(1)
  })

  // Scenario REQ-WEB-024-S04
  it('Sashimi X-Wing : ligne pleine, coin, ailerons', () => {
    let checked = 0
    for (const p of positions) {
      if (!p.hints.sashimi_x_wing) continue
      const hint = findHint(decodeBoard(p.board as EncodedBoard), 'sashimi_x_wing')!
      const fins = hint.focus.length - 3
      expect(hint.digit).toBeGreaterThanOrEqual(1)
      expect(hint.visualLinks, `position ${p.id}`).toHaveLength(2 + fins)
      expect(hint.links).toEqual([])
      checked++
    }
    expect(checked).toBeGreaterThan(5)
  })

  // Scenario REQ-WEB-024-S05
  it('X-Chain : le chiffre de la chaîne', () => {
    const p = positions.find((x) => x.hints.x_chain)!
    const hint = findHint(decodeBoard(p.board as EncodedBoard), 'x_chain')!
    expect(hint.digit).toBe(hint.links[0]!.digit)
    expect(hint.visualLinks).toBeUndefined()
  })
})

describe('REQ-WEB-026 : ALS-XZ, AIC et AIC groupée', () => {
  const first = (id: TechniqueId): [PositionFixture, Hint] => {
    const p = positions.find((x) => x.hints[id])!
    return [p, findHint(decodeBoard(p.board as EncodedBoard), id)!]
  }

  // Scenario REQ-WEB-026-S07
  it('ALS-XZ : deux cases {1,3} d’une colonne éliminent le 1 de la troisième', () => {
    const hint = findHint(boardWith({ 9: [1, 3], 36: [1, 3], 18: [1, 5] }), 'als_xz')!
    expect(hint.title).toBe('ALS-XZ (1+1 cases)')
    expect(hint.eliminations).toEqual([{ cell: 18, digit: 1 }])
    expect(hint.focus).toEqual([9, 36])
    expect(hint.explanation).toBe(
      "ALS-XZ : ALS L2C1 (1, 3) et ALS L5C1 (1, 3) ; le 3 est restreint, donc le 1 est dans l'un des deux ensembles → éliminer 1@L3C1, car ce candidat voit tous les 1 des deux ensembles.",
    )
  })

  // Scenario REQ-WEB-026-S08
  it('AIC : liens alternés, impairs, entre 3 et 10, sans candidat répété', () => {
    let checked = 0
    for (const p of positions) {
      if (!p.hints.aic) continue
      const hint = findHint(decodeBoard(p.board as EncodedBoard), 'aic')!
      expect(hint.links.length % 2, `position ${p.id}`).toBe(1)
      expect(hint.links.length).toBeGreaterThanOrEqual(3)
      expect(hint.links.length).toBeLessThanOrEqual(10)
      hint.links.forEach((l, i) => expect(l.kind).toBe(i % 2 === 0 ? 'strong' : 'weak'))
      const nodes = [hint.links[0]!.source, ...hint.links.map((l) => l.target)].map((n) => `${n.cell}:${n.digit}`)
      expect(new Set(nodes).size).toBe(nodes.length)
      expect(hint.title).toBe(`AIC (${hint.links.length} liens)`)
      expect(hint.explanation).toMatch(/^AIC : \d@L\dC\d( [-=] \d@L\dC\d)+ → éliminer /)
      checked++
    }
    expect(checked).toBeGreaterThan(50)
  })

  // Scenario REQ-WEB-026-S09
  it('AIC groupée : au moins un groupe aligné dans un bloc, nœuds sans recouvrement', () => {
    let groups = 0
    for (const p of positions) {
      if (!p.hints.grouped_aic) continue
      const hint = findHint(decodeBoard(p.board as EncodedBoard), 'grouped_aic')!
      const nodes = [
        { digit: hint.links[0]!.source.digit, cells: hint.links[0]!.sourceCells ?? [hint.links[0]!.source.cell] },
        ...hint.links.map((l) => ({ digit: l.target.digit, cells: l.targetCells ?? [l.target.cell] })),
      ]
      expect(nodes.some((n) => n.cells.length > 1), `position ${p.id}`).toBe(true)
      for (const n of nodes) {
        if (n.cells.length < 2) continue
        groups++
        expect(new Set(n.cells.map((c) => Math.floor(Math.floor(c / 9) / 3) * 3 + Math.floor((c % 9) / 3))).size).toBe(1)
        expect(new Set(n.cells.map((c) => Math.floor(c / 9))).size === 1 || new Set(n.cells.map((c) => c % 9)).size === 1).toBe(true)
      }
      const seen = new Set<string>()
      for (const n of nodes) for (const c of n.cells) {
        expect(seen.has(`${n.digit}:${c}`)).toBe(false)
        seen.add(`${n.digit}:${c}`)
      }
      expect(hint.title).toBe(`AIC groupée (${hint.links.length} liens)`)
    }
    expect(groups).toBeGreaterThan(20)
  })

  // Scenario REQ-WEB-026-S10
  it.each(['als_xz', 'aic', 'grouped_aic'] as const)('%s : aucun indice sans candidats ni avec tous les candidats', (id) => {
    expect(findHint(new SudokuBoard(), id)).toBeNull()
    const full = new SudokuBoard()
    for (let d = 1; d <= 9; d++) full.populateCandidatesForDigit(d)
    expect(findHint(full, id)).toBeNull()
  })

  // Scenario REQ-WEB-026-S06
  it('ignore le chiffre imposé', () => {
    const [p, hint] = first('aic')
    const board = decodeBoard(p.board as EncodedBoard)
    expect(findHint(board, 'aic', 7)).toEqual(hint)
  })

  // Scenario REQ-WEB-026-S11 : jamais de chiffre de la solution éliminé, grille par grille, technique la plus simple d'abord
  it.each(['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101', 'grille-bug-annotation'])(
    'résout %s pas à pas sans éliminer un chiffre de la solution',
    (name) => {
      const solution = gridFixture(name).solution!
      const board = gridBoard(name)
      runFullEvaluation(board)
      const used = new Set<string>()
      for (let step = 0; step < 300; step++) {
        const hint = TECHNIQUES.map((t) => findHint(board, t.id)).find((h) => h !== null && h !== undefined)
        if (!hint) break
        used.add(hint.strategyId)
        for (const e of hint.eliminations) expect(solution[e.cell], `${hint.title} élimine ${e.digit} en ${e.cell}`).not.toBe(e.digit)
        for (const pl of hint.placements) expect(solution[pl.cell], hint.title).toBe(pl.digit)
        expect(applyHint(board, hint), hint.title).toBeGreaterThan(0)
        runFullEvaluation(board)
      }
      const solved = Array.from({ length: 81 }, (_, i) => board.value(i)).every((v, i) => v === solution[i])
      expect(solved, `${name} : techniques utilisées ${[...used].join(', ')}`).toBe(true)
    },
    120000,
  )
})

describe('REQ-WEB-028 : ALS-XY-Wing et Sue de Coq', () => {
  const NAMES = ['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101']
  const WEB = ['als_xy_wing', 'sue_de_coq'] as const
  const solutionOf = (source: string): number[] | null => {
    const name = NAMES.find((n) => source.includes(n))
    return name ? (gridFixture(name).solution as number[]) : null
  }
  /** Position cohérente : chaque case vide garde le chiffre de sa solution parmi ses candidats (les positions « perturbées » des fixtures ne le sont pas). */
  const consistent = (board: SudokuBoard, solution: number[]): boolean =>
    Array.from({ length: 81 }, (_, cell) => cell).every((cell) => board.value(cell) !== null || board.hasCandidate(cell, solution[cell]!))
  const cellOf = (label: string): number => (Number(label[1]) - 1) * 9 + Number(label[3]) - 1
  const cellsOf = (text: string): number[] => text.split(', ').map(cellOf)
  const digitsOfText = (text: string): number[] => text.split(', ').map(Number)

  // Scenario REQ-WEB-028-S01
  it('ALS-XY-Wing construit : le chiffre commun à A et C sort de la case qui voit les deux', () => {
    const board = boardWith({ 0: [1, 2], 1: [1, 3], 9: [2, 3], 10: [3, 4] })
    const hint = findHint(board, 'als_xy_wing')!
    expect(hint.title).toBe('ALS-XY-Wing (1+1+1 cases)')
    expect(hint.eliminations).toEqual([{ cell: 10, digit: 3 }])
    expect(hint.explanation).toBe(
      'ALS-XY-Wing : A L1C2 (1, 3), B L1C1 (1, 2), C L2C1 (2, 3) ; le 1 est restreint entre A et B, le 2 entre B et C, donc le 3 est dans A ou dans C → éliminer 3@L2C2, car ce candidat voit tous les 3 des ensembles A et C.',
    )
  })

  // Scenarios REQ-WEB-028-S02 et S03
  it('ALS-XY-Wing : ensembles disjoints, chiffres X, Y, Z distincts, au moins cinquante positions', () => {
    let found = 0
    for (const p of positions) {
      const start = performance.now()
      const hint = findHint(decodeBoard(p.board as EncodedBoard), 'als_xy_wing')
      expect(performance.now() - start).toBeLessThan(1000)
      if (!hint) continue
      found++
      const m = /^ALS-XY-Wing : A (.*?) \((.*?)\), B (.*?) \((.*?)\), C (.*?) \((.*?)\) ; le (\d) est restreint entre A et B, le (\d) entre B et C, donc le (\d) est dans A ou dans C/.exec(hint.explanation)!
      expect(m, hint.explanation).not.toBeNull()
      const cells = [cellsOf(m[1]!), cellsOf(m[3]!), cellsOf(m[5]!)]
      expect(new Set(cells.flat()).size, `position ${p.id}`).toBe(cells.flat().length)
      expect(new Set([m[7], m[8], m[9]]).size).toBe(3)
      expect(digitsOfText(m[2]!)).toContain(Number(m[7]))
      expect(digitsOfText(m[6]!)).toContain(Number(m[9]))
    }
    expect(found).toBeGreaterThanOrEqual(50)
  })

  // Scenario REQ-WEB-028-S05
  it('Sue de Coq construit : 1 et 2 sortent du reste de la ligne, 3 et 4 du reste du bloc', () => {
    const board = boardWith({ 0: [1, 2, 3, 4], 1: [1, 2, 3, 4], 5: [1, 2], 10: [3, 4], 6: [1, 2, 5], 7: [3, 6], 11: [3, 4, 7], 19: [1, 4] })
    board.setValue(2, 9)
    const hint = findHint(board, 'sue_de_coq')!
    expect(hint.title).toBe('Sue de Coq (2+1+1 cases)')
    expect(hint.focus).toEqual([0, 1, 5, 10])
    expect(hint.eliminations).toEqual([
      { cell: 6, digit: 1 },
      { cell: 6, digit: 2 },
      { cell: 11, digit: 3 },
      { cell: 11, digit: 4 },
      { cell: 19, digit: 4 },
    ])
    expect(hint.explanation).toBe(
      'Sue de Coq : croisement L1C1, L1C2 (1, 2, 3, 4) ; ensemble de la ligne L1C6 (1, 2) ; ensemble du bloc L2C2 (3, 4) → éliminer 1@L1C7, 2@L1C7, 3@L2C3, 4@L2C3, 4@L3C2 (cases : L1C7, L2C3, L3C2).',
    )
  })

  // Scenario REQ-WEB-028-S06
  it('Sue de Coq : le chiffre en plus du croisement sort de la ligne et du bloc', () => {
    const board = boardWith({ 0: [1, 2, 5], 1: [3, 4, 5], 2: [1, 2, 3, 4, 5], 5: [1, 2], 10: [3, 4], 6: [5, 8], 7: [1, 9], 11: [5, 6], 19: [3, 7] })
    const hint = findHint(board, 'sue_de_coq')!
    expect(hint.title).toBe('Sue de Coq (3+1+1 cases)')
    expect(hint.eliminations).toEqual([
      { cell: 6, digit: 5 },
      { cell: 7, digit: 1 },
      { cell: 11, digit: 5 },
      { cell: 19, digit: 3 },
    ])
    expect(hint.explanation).toContain('5 reste dans le croisement')
  })

  // Scenario REQ-WEB-028-S07
  it('Sue de Coq : ensembles aux chiffres communs, aucun indice', () => {
    const board = boardWith({ 0: [1, 2, 3, 4], 1: [1, 2, 3, 4], 5: [1, 2], 10: [2, 3], 6: [1, 2, 5] })
    board.setValue(2, 9)
    expect(findHint(board, 'sue_de_coq')).toBeNull()
  })

  // Scenario REQ-WEB-028-S08
  it('Sue de Coq : le croisement doit compter exactement les chiffres des trois groupes', () => {
    const board = boardWith({ 0: [1, 2, 3], 1: [3, 4, 5], 5: [1, 2], 10: [3, 4], 6: [1, 2, 5] })
    board.setValue(2, 9)
    expect(findHint(board, 'sue_de_coq')).toBeNull()
  })

  // Scenario REQ-WEB-028-S04
  it('Sue de Coq trouvé : croisement bloc-ligne, ensembles hors du croisement, chiffres disjoints, bon compte', () => {
    let found = 0
    for (const p of positions) {
      const hint = findHint(decodeBoard(p.board as EncodedBoard), 'sue_de_coq')
      if (!hint) continue
      found++
      const m = /^Sue de Coq : croisement (.*?) \((.*?)\) ; ensemble de la (ligne|colonne) (.*?) \((.*?)\) ; ensemble du bloc (.*?) \((.*?)\)/.exec(hint.explanation)!
      expect(m, hint.explanation).not.toBeNull()
      const inter = cellsOf(m[1]!)
      const lineCells = cellsOf(m[4]!)
      const boxCells = cellsOf(m[6]!)
      const box = (c: number) => Math.floor(Math.floor(c / 9) / 3) * 3 + Math.floor((c % 9) / 3)
      const line = m[3] === 'ligne' ? (c: number) => Math.floor(c / 9) : (c: number) => c % 9
      expect(inter.length).toBeGreaterThanOrEqual(2)
      expect(inter.length).toBeLessThanOrEqual(3)
      expect(new Set(inter.map(box)).size).toBe(1)
      expect(new Set(inter.map(line)).size).toBe(1)
      for (const c of lineCells) {
        expect(line(c)).toBe(line(inter[0]!))
        expect(box(c)).not.toBe(box(inter[0]!))
      }
      for (const c of boxCells) {
        expect(box(c)).toBe(box(inter[0]!))
        expect(line(c)).not.toBe(line(inter[0]!))
      }
      const [da, db] = [digitsOfText(m[5]!), digitsOfText(m[7]!)]
      expect(da.filter((d) => db.includes(d))).toEqual([])
      expect(digitsOfText(m[2]!)).toHaveLength(inter.length + lineCells.length + boxCells.length)
      expect(da).toHaveLength(lineCells.length + 1)
      expect(db).toHaveLength(boxCells.length + 1)
    }
    expect(found).toBeGreaterThanOrEqual(10)
  })

  // Scenario REQ-WEB-028-S09 : positions cohérentes des fixtures
  it.each(WEB)('%s : aucun chiffre de la solution éliminé sur les positions cohérentes des fixtures', (id) => {
    let checked = 0
    for (const p of positions) {
      const solution = solutionOf(p.source)
      if (!solution) continue
      const board = decodeBoard(p.board as EncodedBoard)
      if (!consistent(board, solution)) continue
      const hint = findHint(board, id)
      if (!hint) continue
      for (const e of hint.eliminations) expect(solution[e.cell], `position ${p.id} : ${hint.explanation}`).not.toBe(e.digit)
      checked++
    }
    expect(checked).toBeGreaterThan(5)
  })

  // Scenario REQ-WEB-028-S09 : étapes de la résolution de neuf grilles
  it.each(['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101', 'grille-bug-annotation'])(
    'aucun chiffre de la solution éliminé à chaque étape de la résolution de %s',
    (name) => {
      const solution = gridFixture(name).solution!
      const board = gridBoard(name)
      runFullEvaluation(board)
      for (let step = 0; step < 300; step++) {
        for (const id of WEB) {
          const extra = findHint(board, id)
          for (const e of extra?.eliminations ?? []) expect(solution[e.cell], `${name}, étape ${step} : ${extra!.explanation}`).not.toBe(e.digit)
        }
        const hint = TECHNIQUES.map((t) => findHint(board, t.id)).find((h) => h !== null && h !== undefined)
        if (!hint) break
        applyHint(board, hint)
        runFullEvaluation(board)
      }
      expect(Array.from({ length: 81 }, (_, i) => board.value(i)).every((v, i) => v === solution[i])).toBe(true)
    },
    240000,
  )

  // Scenario REQ-WEB-028-S10
  it.each(WEB)('%s : aucun indice sans candidats ni avec tous les candidats', (id) => {
    expect(findHint(new SudokuBoard(), id)).toBeNull()
    const full = new SudokuBoard()
    for (let d = 1; d <= 9; d++) full.populateCandidatesForDigit(d)
    expect(findHint(full, id)).toBeNull()
  })

  // Scenario REQ-WEB-028-S11
  it.each(WEB)('%s : le chiffre imposé est ignoré', (id) => {
    const p = positions.find((x) => findHint(decodeBoard(x.board as EncodedBoard), id))!
    const board = decodeBoard(p.board as EncodedBoard)
    expect(findHint(board, id, 7)).toEqual(findHint(board, id))
  })
})

describe('REQ-WEB-030 : Unique Rectangle Type 4', () => {
  // Le motif du fichier unique-rectangle-bug : L2C4 et L2C6 {2,6} (cases 12 et 14), L4C4 {1,2,5,6} (30), L4C6 {2,4,5,6} (32)
  const pattern = (extra: Record<number, number[]> = {}) =>
    boardWith({ 12: [2, 6], 14: [2, 6], 30: [1, 2, 5, 6], 32: [2, 4, 5, 6], 28: [2, 3, 7], 33: [4, 9], ...extra })

  // Scenario REQ-WEB-030-S01
  it('retire le 2 des deux cases du toit quand le 6 y est conjugué dans la ligne', () => {
    const hint = findHint(pattern(), 'unique_rectangle')!
    expect(hint.title).toBe('Unique Rectangle Type 4 {2, 6}')
    expect(hint.focus).toEqual([12, 14, 30, 32])
    expect(hint.eliminations).toEqual([
      { cell: 30, digit: 2 },
      { cell: 32, digit: 2 },
    ])
    expect(hint.digit).toBe(6)
    expect(hint.visualLinks).toHaveLength(1)
    expect(hint.visualLinks![0]).toMatchObject({ kind: 'strong', digit: 6 })
    expect(hint.explanation).toBe(
      "Unique Rectangle Type 4 ({2, 6}) sur [L2C4, L2C6, L4C4, L4C6] : 6 n'est qu'en L4C4 et L4C6 (ligne 4) → éliminer 2 en L4C4 et L4C6.",
    )
  })

  // Scenario REQ-WEB-030-S02 : même motif tourné, le lien fort est dans une colonne
  it('lien fort dans une colonne', () => {
    // toit L1C4 (3) et L4C4 (30) dans la colonne 4, sol L1C6 (5) et L4C6 (32) : le 6 n'a pas d'autre place dans la colonne, le 2 en a une (L3C4)
    const board = boardWith({ 3: [1, 2, 5, 6], 30: [2, 4, 5, 6], 5: [2, 6], 32: [2, 6], 21: [2, 9] })
    const hint = findHint(board, 'unique_rectangle')!
    expect(hint.title).toBe('Unique Rectangle Type 4 {2, 6}')
    expect(hint.explanation).toContain('(colonne 4)')
    expect(hint.eliminations).toEqual([
      { cell: 3, digit: 2 },
      { cell: 30, digit: 2 },
    ])
  })

  // Scenario REQ-WEB-030-S03
  it('retire le 6 quand c’est le 2 qui est conjugué', () => {
    const board = boardWith({ 12: [2, 6], 14: [2, 6], 30: [1, 2, 6], 32: [2, 4, 6], 28: [3, 6], 33: [6, 9] })
    const hint = findHint(board, 'unique_rectangle')!
    expect(hint.explanation).toContain('2 n\'est qu\'en L4C4 et L4C6')
    expect(hint.eliminations).toEqual([
      { cell: 30, digit: 6 },
      { cell: 32, digit: 6 },
    ])
  })

  // Scenario REQ-WEB-030-S04
  it('aucun indice sans lien fort : un troisième 6 et un troisième 2 dans la ligne et dans le bloc des deux cases', () => {
    expect(findHint(pattern({ 31: [2, 6, 8] }), 'unique_rectangle')).toBeNull()
  })

  // Scenario REQ-WEB-030-S05
  it('aucun indice pour un rectangle dans un seul bloc ni pour une paire en diagonale', () => {
    // un seul bloc : L1C1, L1C2, L2C1, L2C2
    expect(findHint(boardWith({ 0: [2, 6], 1: [2, 6], 9: [1, 2, 6], 10: [2, 4, 6] }), 'unique_rectangle')).toBeNull()
    // paire en diagonale : le toit (L4C4 et L2C6) ne partage ni ligne, ni colonne, ni bloc
    expect(findHint(boardWith({ 12: [1, 2, 5, 6], 14: [2, 6], 30: [2, 6], 32: [2, 4, 5, 6] }), 'unique_rectangle')).toBeNull()
  })

  // Scenario REQ-WEB-030-S07 : justesse sur les positions cohérentes et les étapes de neuf grilles
  it('ne retire jamais un chiffre de la solution', () => {
    const NAMES = ['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101']
    let found = 0
    for (const p of positions) {
      const name = NAMES.find((n) => p.source.includes(n))
      if (!name) continue
      const solution = gridFixture(name).solution as number[]
      const board = decodeBoard(p.board as EncodedBoard)
      const consistent = Array.from({ length: 81 }, (_, c) => c).every((c) => board.value(c) !== null || board.hasCandidate(c, solution[c]!))
      const hint = consistent ? findUniqueRectangleType4(board) : null
      if (!hint) continue
      found++
      for (const e of hint.eliminations) expect(solution[e.cell], `position ${p.id} : ${hint.explanation}`).not.toBe(e.digit)
    }
    for (const name of ['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101', 'grille-bug-annotation']) {
      const solution = gridFixture(name).solution!
      const board = gridBoard(name)
      runFullEvaluation(board)
      for (let step = 0; step < 300; step++) {
        const extra = findUniqueRectangleType4(board)
        for (const e of extra?.eliminations ?? []) expect(solution[e.cell], `${name}, étape ${step} : ${extra!.explanation}`).not.toBe(e.digit)
        if (extra) found++
        const hint = TECHNIQUES.map((t) => findHint(board, t.id)).find((h) => h !== null && h !== undefined)
        if (!hint) break
        applyHint(board, hint)
        runFullEvaluation(board)
      }
    }
    expect(found).toBeGreaterThanOrEqual(0)
  }, 240000)
})

describe('REQ-WEB-031 : Unique Rectangle étendu', () => {
  // Le motif de unique-rectangle-bug-2 : L2C4 et L2C6 {2,6} (12, 14), L4C4 et L4C6 {5,6} (30, 32), L9C4 {2,5} (75), L9C6 {2,4,5} (77)
  const hexagon = (cells: Record<number, number[]> = {}) => boardWith({ 12: [2, 6], 14: [2, 6], 30: [5, 6], 32: [5, 6], 75: [2, 5], 77: [2, 4, 5], ...cells })

  // Scenario REQ-WEB-031-S01
  it('retire le 2 et le 5 de L9C6, qui garde le 4', () => {
    const hint = findHint(hexagon(), 'unique_rectangle')!
    expect(hint.title).toBe('Unique Rectangle étendu {2, 5, 6}')
    expect(hint.focus).toEqual([12, 14, 30, 32, 75, 77])
    expect(hint.eliminations).toEqual([
      { cell: 77, digit: 2 },
      { cell: 77, digit: 5 },
    ])
    expect(hint.explanation).toBe(
      "Unique Rectangle étendu ({2, 5, 6}) sur [L2C4, L2C6, L4C4, L4C6, L9C4, L9C6] : ces six cases pourraient s'échanger sans changer les chiffres d'aucune ligne, colonne ni bloc (deux solutions) → éliminer 2@L9C6, 5@L9C6.",
    )
  })

  // Scenario REQ-WEB-031-S02 : transposé (deux lignes sur trois colonnes)
  it('deux lignes sur trois colonnes', () => {
    const board = boardWith({ 28: [2, 6], 46: [2, 6], 30: [5, 6], 48: [5, 6], 35: [2, 5], 53: [2, 4, 5] })
    const hint = findHint(board, 'unique_rectangle')!
    expect(hint.title).toBe('Unique Rectangle étendu {2, 5, 6}')
    expect(hint.eliminations).toEqual([
      { cell: 53, digit: 2 },
      { cell: 53, digit: 5 },
    ])
  })

  // Scenario REQ-WEB-031-S03
  it('aucun indice quand les paires ne forment pas un triangle', () => {
    expect(findHint(hexagon({ 30: [5, 7], 32: [5, 7] }), 'unique_rectangle')).toBeNull()
  })

  // Scenario REQ-WEB-031-S04 : colonnes C3 et C4, dans deux piles de blocs
  it('aucun indice quand les deux colonnes sont dans deux piles de blocs', () => {
    expect(findUniqueRectangleExtended(boardWith({ 11: [2, 6], 12: [2, 6], 29: [5, 6], 30: [5, 6], 74: [2, 5], 75: [2, 4, 5] }))).toBeNull()
  })

  // Scenario REQ-WEB-031-S05
  it('aucun indice sur un motif déjà contradictoire', () => {
    expect(findUniqueRectangleExtended(hexagon({ 77: [2, 5] }))).toBeNull()
  })

  // Scenario REQ-WEB-031-S07
  it('ne retire jamais un chiffre de la solution', () => {
    const NAMES = ['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101']
    const start = performance.now()
    for (const p of positions) {
      const name = NAMES.find((n) => p.source.includes(n))
      if (!name) continue
      const solution = gridFixture(name).solution as number[]
      const board = decodeBoard(p.board as EncodedBoard)
      const consistent = Array.from({ length: 81 }, (_, c) => c).every((c) => board.value(c) !== null || board.hasCandidate(c, solution[c]!))
      const hint = consistent ? findUniqueRectangleExtended(board) : null
      for (const e of hint?.eliminations ?? []) expect(solution[e.cell], `position ${p.id} : ${hint!.explanation}`).not.toBe(e.digit)
    }
    for (const name of ['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101', 'grille-bug-annotation']) {
      const solution = gridFixture(name).solution!
      const board = gridBoard(name)
      runFullEvaluation(board)
      for (let step = 0; step < 300; step++) {
        const extra = findUniqueRectangleExtended(board)
        for (const e of extra?.eliminations ?? []) expect(solution[e.cell], `${name}, étape ${step} : ${extra!.explanation}`).not.toBe(e.digit)
        const hint = TECHNIQUES.map((t) => findHint(board, t.id)).find((h) => h !== null && h !== undefined)
        if (!hint) break
        applyHint(board, hint)
        runFullEvaluation(board)
      }
    }
    expect(performance.now() - start).toBeLessThan(120000)
  }, 240000)

  it('une recherche sans motif reste rapide', () => {
    const full = new SudokuBoard()
    for (let d = 1; d <= 9; d++) full.populateCandidatesForDigit(d)
    const start = performance.now()
    expect(findUniqueRectangleExtended(full)).toBeNull()
    expect(performance.now() - start).toBeLessThan(500)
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
  it('suit l’ordre de complexité sur les positions de la fixture (les techniques propres au web comptent à leur rang)', () => {
    const order = TECHNIQUES.map((t) => t.id)
    const webOnly = ['sue_de_coq', 'als_xy_wing', 'unique_rectangle']
    const seen = new Set<string | null>()
    for (const p of positions) {
      const board = decodeBoard(p.board as EncodedBoard)
      const expected = order.find((id) => (webOnly.includes(id) ? p.hints[id] != null || findHint(board, id) !== null : p.hints[id] != null)) ?? null
      expect(findNextStep(board), `position ${p.id}`).toBe(expected)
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
