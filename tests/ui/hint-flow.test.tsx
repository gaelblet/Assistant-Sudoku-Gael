// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src/session/game'
import { sameSnapshot } from '../../src/engine/board'
import { runFullEvaluation } from '../../src/engine/evaluation'
import { findNextStep } from '../../src/engine/techniques'
import { decodeBoard } from '../engine/helpers'
import { type EncodedBoard, type PositionFixture, readFixture } from '../parity/format'
import { GameScreen } from '../../src/ui/GameScreen'

const cell = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })
const search = () => fireEvent.click(screen.getByRole('button', { name: 'Chercher' }))
const validate = () => screen.getByRole('button', { name: 'Valider le coup' })
const choose = (name: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Technique' }), { target: { value: name } })

/** Grille vide où L1C1 et L1C2 portent {1,2}, L1C3 {1,2,3} et L1C4 {2,4} : un Naked Pair {1,2} élimine 3 candidats. */
function pairGame(): Game {
  const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
  const notes: Record<number, number[]> = { 0: [1, 2], 1: [1, 2], 2: [1, 2, 3], 3: [2, 4] }
  for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
  return game
}
function show(game: Game) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Chercher, lire et valider un indice (REQ-WEB-016)
describe('REQ-WEB-016 : chercher et valider un indice', () => {
  // Scenario REQ-WEB-016-S08
  it('propose les quatre techniques', () => {
    show(pairGame())
    const options = within(screen.getByRole('combobox', { name: 'Technique' })).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      'Hidden Single',
      'Naked Single',
      'Naked Pair',
      'Hidden Pair',
      'Naked Triple',
      'Hidden Triple',
      'X-Wing',
      'XY-Wing',
      'XYZ-Wing',
      'X-Chain',
      'Swordfish',
      'Sashimi X-Wing',
      'Unique Rectangle',
      'Hidden Rectangle',
      'BUG+1',
      'Sue de Coq',
      'ALS-XZ',
      'ALS-XY-Wing',
      'AIC',
      'AIC groupée',
    ])
  })

  // Scenario REQ-WEB-016-S01
  it('affiche l’explication et active « Valider le coup »', () => {
    show(pairGame())
    expect(validate()).toBeDisabled()
    search()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Naked Pair ({1, 2}) en L1C1 et L1C2 (ligne 1) : éliminer 1 et 2 en L1C3, L1C4.',
    )
    expect(validate()).toBeEnabled()
  })

  // Scenario REQ-WEB-016-S02
  it('surligne les cases de l’indice, les cases touchées et les candidats éliminés', () => {
    show(pairGame())
    search()
    expect(cell('L1C1')).toHaveAttribute('data-hint', 'focus')
    expect(cell('L1C2')).toHaveAttribute('data-hint', 'focus')
    expect(cell('L1C3')).toHaveAttribute('data-hint', 'target')
    expect(cell('L1C4')).toHaveAttribute('data-hint', 'target')
    expect(cell('L1C5')).not.toHaveAttribute('data-hint')
    const eliminated = [...cell('L1C3').querySelectorAll('.hint-elim')].map((e) => e.textContent)
    expect(eliminated).toEqual(['1', '2'])
    expect(cell('L1C3').querySelector('[data-digit="3"]')).not.toHaveClass('hint-elim')
  })

  // Scenario REQ-WEB-016-S03
  it('applique le coup, annonce le résultat et fait disparaître l’indice', () => {
    const game = show(pairGame())
    search()
    fireEvent.click(validate())
    expect(screen.getByRole('status')).toHaveTextContent('Naked Pair {1, 2} appliqué (3 actions).')
    expect(game.board.candidates(2)).toEqual([3])
    expect(game.board.candidates(3)).toEqual([4])
    expect(validate()).toBeDisabled()
    expect(cell('L1C1')).not.toHaveAttribute('data-hint')
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveTextContent('1')
  })

  // Scenario REQ-WEB-016-S04
  it('annule l’indice validé en un seul coup', () => {
    const game = show(pairGame())
    search()
    fireEvent.click(validate())
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(game.board.candidates(2)).toEqual([1, 2, 3])
    expect(game.board.candidates(3)).toEqual([2, 4])
    expect(game.history.undoCount()).toBe(0)
  })

  // Scenario REQ-WEB-016-S05
  it('dit qu’aucun indice n’est détecté, sans rien surligner', () => {
    show(pairGame())
    choose('hidden_triple')
    search()
    expect(screen.getByRole('status')).toHaveTextContent('Aucun indice détecté pour Hidden Triple.')
    expect(screen.getByRole('status')).not.toHaveTextContent('Touche magique')
    expect(validate()).toBeDisabled()
    expect(document.querySelector('[data-hint]')).toBeNull()
  })

  // Scenario REQ-WEB-016-S06
  it('invite à annoter la grille quand elle n’a aucun candidat', () => {
    show(Game.fromGivens(Array.from({ length: 81 }, () => null)))
    search()
    expect(screen.getByRole('status')).toHaveTextContent('Aucun indice détecté pour Naked Pair : la grille n’a pas de candidats.')
    expect(screen.getByRole('status')).toHaveTextContent('Touche magique')
  })

  // Scenario REQ-WEB-016-S07
  it.each([
    ['pose d’un chiffre', () => {
      fireEvent.click(cell('L5C5'))
      fireEvent.click(within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name: '5' }))
    }],
    ['changement de technique', () => choose('naked_triple')],
    ['Touche magique', () => fireEvent.click(screen.getByRole('button', { name: /Touche magique/ }))],
  ])('fait disparaître l’indice après : %s', (_name, action) => {
    show(pairGame())
    search()
    expect(validate()).toBeEnabled()
    action()
    expect(validate()).toBeDisabled()
    expect(document.querySelector('[data-hint]')).toBeNull()
  })

  // Scenario REQ-WEB-016-S07 (suite) : Annuler et Rétablir
  it('fait disparaître l’indice après Annuler et après Rétablir', () => {
    show(pairGame())
    search()
    fireEvent.click(validate())
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(validate()).toBeDisabled()
    search()
    expect(validate()).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }))
    expect(validate()).toBeDisabled()
    expect(document.querySelector('[data-hint]')).toBeNull()
  })
})

// Feature: rectangles et BUG+1 à l'écran (REQ-WEB-018)
describe('REQ-WEB-018 : rectangles et BUG+1', () => {
  // Scenario REQ-WEB-018-S02
  it('cherche et valide un Unique Rectangle Type 1', () => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    const notes: Record<number, number[]> = { 2: [1, 2], 3: [1, 2], 11: [1, 2], 12: [1, 2, 5] }
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    show(game)
    choose('unique_rectangle')
    search()
    for (const l of ['L1C3', 'L1C4', 'L2C3']) expect(cell(l)).toHaveAttribute('data-hint', 'focus')
    expect(cell('L2C4')).toHaveAttribute('data-hint', 'focus')
    fireEvent.click(validate())
    expect(game.board.candidates(12)).toEqual([5])
    expect(game.history.undoCount()).toBe(1)
  })

  // Scenarios REQ-WEB-018-S03 et S04
  it('pose le chiffre d’un BUG+1, sélectionne la case, et Annuler le retire', () => {
    const p = readFixture<PositionFixture[]>('positions.json').find((x) => x.hints.bug_plus_one)!
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(decodeBoard(p.board as EncodedBoard).snapshot())
    show(game)
    choose('bug_plus_one')
    search()
    const [cellIndex, digit] = p.hints.bug_plus_one!.placements[0]!
    const label = `L${Math.floor(cellIndex / 9) + 1}C${(cellIndex % 9) + 1}`
    expect(cell(label)).toHaveAttribute('data-hint', 'target')
    expect(screen.getByRole('status')).toHaveTextContent(`poser ${digit} en ${label}`)
    fireEvent.click(validate())
    expect(game.board.value(cellIndex)).toBe(digit)
    expect(cell(label)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(`BUG+1 (${digit} en ${label}) appliqué`)
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(game.board.value(cellIndex)).toBeNull()
    expect(game.board.candidates(cellIndex).length).toBe(3)
  })
})

/** Jeu sur une position de la fixture où la Touche magique n'a plus rien à ajouter, avec l'étape suivante voulue. */
function stableGame(wanted: (step: ReturnType<typeof findNextStep>) => boolean): { game: Game; step: NonNullable<ReturnType<typeof findNextStep>> } {
  for (const p of readFixture<PositionFixture[]>('positions.json')) {
    const board = decodeBoard(p.board as EncodedBoard)
    const step = findNextStep(board)
    if (step === null || !wanted(step)) continue
    const evaluated = decodeBoard(p.board as EncodedBoard)
    runFullEvaluation(evaluated)
    if (!sameSnapshot(evaluated.snapshot(), board.snapshot())) continue
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(board.snapshot())
    return { game, step }
  }
  throw new Error('Aucune position de la fixture ne convient')
}
const magic = () => fireEvent.click(screen.getByRole('button', { name: /Touche magique/ }))
const isSingle = (step: string | null) => step === 'naked_single' || step === 'hidden_single'

// Feature: aides compactes et suggestion par présélection (REQ-WEB-025)
describe('REQ-WEB-025 : aides compactes', () => {
  const aids = () => within(screen.getByRole('group', { name: 'Aides à la résolution' }))
  const list = () => screen.getByRole('combobox', { name: 'Technique' })

  // Scenarios REQ-WEB-025-S01 et S02
  it('range la Touche magique et la liste côte à côte, Chercher et Valider en dessous, sans boutons de singles', () => {
    show(pairGame())
    expect(aids().getByRole('button', { name: /Touche magique/ })).toBeInTheDocument()
    expect(aids().getByRole('combobox', { name: 'Technique' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Naked Single' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hidden Single' })).toBeNull()
    const below = within(screen.getByRole('group', { name: 'Chercher une technique' }))
    expect(below.getByRole('button', { name: 'Chercher' })).toBeInTheDocument()
    expect(below.getByRole('button', { name: 'Valider le coup' })).toBeInTheDocument()
    const names = within(list()).getAllByRole('option').map((o) => o.textContent)
    expect(names.slice(0, 2)).toEqual(['Hidden Single', 'Naked Single'])
  })

  // Scenarios REQ-WEB-025-S03 et S04
  it('prépositionne la liste sur la technique suggérée, sans bouton de plus, puis Chercher montre l’indice', () => {
    const { game, step } = stableGame((s) => s !== null && !isSingle(s))
    show(game)
    expect(list()).toHaveValue('naked_pair')
    const buttons = document.querySelectorAll('button').length
    magic()
    expect(list()).toHaveValue(step)
    expect(screen.getByRole('status')).toHaveTextContent('Touche magique : rien à ajouter')
    expect(screen.getByRole('status')).toHaveTextContent('Technique suggérée : ')
    expect(screen.getByRole('status')).toHaveTextContent('touchez Chercher')
    expect(game.history.undoCount()).toBe(0)
    expect(validate()).toBeDisabled()
    expect(document.querySelectorAll('button').length).toBe(buttons)
    search()
    expect(validate()).toBeEnabled()
    expect(document.querySelector('[data-hint]')).not.toBeNull()
  })

  // Scenario REQ-WEB-025-S05
  it('suggère un single, que Chercher illustre sans le poser', () => {
    const { game, step } = stableGame(isSingle)
    show(game)
    magic()
    const name = step === 'naked_single' ? 'Naked Single' : 'Hidden Single'
    expect(list()).toHaveValue(step)
    expect(screen.getByRole('status')).toHaveTextContent(`Technique suggérée : ${name}`)
    search()
    expect(game.history.undoCount()).toBe(0)
    expect(screen.getByRole('status')).toHaveTextContent(`${name} :`)
    fireEvent.click(validate())
    expect(game.history.undoCount()).toBe(1)
  })

  // Scenario REQ-WEB-025-S06
  it('dit qu’aucune technique ne permet d’avancer et garde le choix du joueur', () => {
    // Grille vide déjà évaluée : 9 candidats partout, aucune technique n'y trouve quoi que ce soit.
    const evaluated = Game.fromGivens(Array.from({ length: 81 }, () => null))
    evaluated.magic()
    show(evaluated)
    choose('x_wing')
    magic()
    expect(screen.getByRole('status')).toHaveTextContent('Aucune technique disponible ne permet d’avancer.')
    expect(list()).toHaveValue('x_wing')
  })

  // Scenario REQ-WEB-025-S07
  it('ne touche pas à la liste quand la Touche magique a ajouté des candidats', () => {
    show(Game.fromGivens(Array.from({ length: 81 }, () => null)))
    choose('swordfish')
    magic()
    expect(screen.getByRole('status')).toHaveTextContent('729 candidats ajoutés')
    expect(screen.getByRole('status')).not.toHaveTextContent('suggérée')
    expect(list()).toHaveValue('swordfish')
  })

  // Scenario REQ-WEB-025-S08
  it('cherche la technique que le joueur a choisie après la suggestion', () => {
    const { game, step } = stableGame((s) => s !== null && !isSingle(s))
    show(game)
    magic()
    const other = step === 'bug_plus_one' ? 'naked_pair' : 'bug_plus_one'
    choose(other)
    expect(list()).toHaveValue(other)
    search()
    expect(screen.getByRole('status')).toHaveTextContent(/Aucun indice détecté pour|BUG\+1|Naked Pair/)
    expect(list()).toHaveValue(other)
  })
})

// Feature: singles comme indices (REQ-WEB-021)
describe('REQ-WEB-021 : Naked Single et Hidden Single', () => {
  const maestro = [...'..6.4.3...8..9..5.1.......8.........5...81..962....5..3....9.1.....4...7...2..'].map((c) => (c === '.' ? null : Number(c)))
  // Scenario REQ-WEB-021-S02
  it('illustre un Hidden Single sans le poser', () => {
    const game = Game.fromGivens(maestro)
    for (let d = 1; d <= 9; d++) game.board.populateCandidatesForDigit(d)
    show(game)
    choose('hidden_single')
    search()
    expect(game.history.undoCount()).toBe(0)
    expect(screen.getByRole('status')).toHaveTextContent(/^Hidden Single : \d n'est présent qu'en L\dC\d dans (ligne|colonne|bloc) \d\.$/)
    expect(screen.getByRole('combobox', { name: 'Technique' })).toHaveValue('hidden_single')
    expect(validate()).toBeEnabled()
    expect(document.querySelectorAll('[data-hint="focus"]').length).toBeGreaterThanOrEqual(1)
    expect(document.querySelectorAll('[data-hint="target"]')).toHaveLength(1)
    expect(document.querySelectorAll('.hint-place')).toHaveLength(1)
  })

  // Scenario REQ-WEB-021-S03
  it('pose un seul chiffre à « Valider le coup », sélectionne la case, et Annuler le retire', () => {
    const game = Game.fromGivens(maestro)
    for (let d = 1; d <= 9; d++) game.board.populateCandidatesForDigit(d)
    show(game)
    choose('hidden_single')
    search()
    const target = Number((document.querySelector('[data-hint="target"]') as HTMLElement).dataset.cell)
    fireEvent.click(validate())
    expect(game.board.value(target)).not.toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(/^Hidden Single \(\d\) appliqué \(1 action\)\.$/)
    expect(document.querySelector('[aria-selected="true"]')).toHaveAttribute('data-cell', String(target))
    expect(game.history.undoCount()).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(game.board.value(target)).toBeNull()
    expect(Array.from({ length: 81 }, (_, i) => game.board.value(i)).filter((v) => v !== null)).toHaveLength(21)
  })

  // Scenario REQ-WEB-021-S04
  it('invite à remplir les candidats, puis annonce qu’aucun indice n’existe', () => {
    const game = Game.fromGivens(maestro)
    show(game)
    choose('naked_single')
    search()
    expect(screen.getByRole('status')).toHaveTextContent('Aucun indice détecté pour Naked Single : la grille n’a pas de candidats.')
    magic()
    choose('naked_single')
    search()
    expect(screen.getByRole('status')).toHaveTextContent(/Aucun indice détecté pour Naked Single\.$/)
    expect(validate()).toBeDisabled()
    expect(game.history.undoCount()).toBe(1)
  })
})

// Feature: ailes et chaînes à l'écran (REQ-WEB-023)
describe('REQ-WEB-023 : ailes et chaînes', () => {
  // Scenario REQ-WEB-023-S02
  it('cherche et valide un XY-Wing', () => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    const notes: Record<number, number[]> = { 0: [1, 2], 1: [1, 3], 9: [2, 3], 10: [3, 4] }
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    show(game)
    choose('xy_wing')
    search()
    for (const l of ['L1C1', 'L1C2', 'L2C1']) expect(cell(l)).toHaveAttribute('data-hint', 'focus')
    expect(cell('L2C2')).toHaveAttribute('data-hint', 'target')
    expect([...cell('L2C2').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['3'])
    fireEvent.click(validate())
    expect(game.board.candidates(10)).toEqual([4])
    expect(game.history.undoCount()).toBe(1)
  })

  // Scenario REQ-WEB-023-S03
  it('montre toutes les cases d’une X-Chain', () => {
    const p = readFixture<PositionFixture[]>('positions.json').find((x) => x.hints.x_chain)!
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(decodeBoard(p.board as EncodedBoard).snapshot())
    show(game)
    choose('x_chain')
    search()
    const expected = p.hints.x_chain!
    expect(document.querySelectorAll('[data-hint="focus"]').length + document.querySelectorAll('[data-hint="target"]').length).toBeGreaterThanOrEqual(expected.focus.length)
    expect(screen.getByRole('status')).toHaveTextContent(expected.explanation)
    expect(validate()).toBeEnabled()
  })

  // Scenario REQ-WEB-023-S04
  it('suggère une aile ou une chaîne quand elle est la première étape utile', () => {
    const { game, step } = stableGame((s) => s === 'xy_wing' || s === 'xyz_wing' || s === 'x_chain')
    show(game)
    magic()
    expect(screen.getByRole('status')).toHaveTextContent('Technique suggérée :')
    expect(screen.getByRole('combobox', { name: 'Technique' })).toHaveValue(step)
    search()
    expect(validate()).toBeEnabled()
  })
})

// Feature: chiffre et liens visibles (REQ-WEB-024)
describe('REQ-WEB-024 : chiffre et liens tracés', () => {
  const xWing = () => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    const notes: Record<number, number[]> = { 2: [1], 6: [1], 38: [1], 42: [1], 65: [1] }
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    return game
  }
  const lines = () => [...document.querySelectorAll('[data-testid="hint-links"] line')]

  // Scenarios REQ-WEB-024-S07 et S08
  it('X-Wing : le 1 est mis en évidence et quatre liens sont tracés, deux fois anneaux', () => {
    show(xWing())
    choose('x_wing')
    search()
    for (const l of ['L1C3', 'L1C7', 'L5C3', 'L5C7']) {
      expect(cell(l).querySelector('[data-digit="1"]')).toHaveClass('hint-digit')
    }
    expect(lines().map((l) => l.getAttribute('data-kind'))).toEqual(['strong', 'strong', 'weak', 'strong'])
    expect(document.querySelectorAll('[data-testid="hint-links"] circle')).toHaveLength(8)
    expect([...cell('L8C3').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['1'])
  })

  // Scenario REQ-WEB-024-S09
  it('affiche une légende seulement quand l’indice a des liens', () => {
    show(xWing())
    choose('x_wing')
    search()
    expect(screen.getByTestId('legend')).toHaveTextContent('Liens')
    choose('naked_pair')
    expect(screen.queryByTestId('legend')).toBeNull()
  })

  // Scenario REQ-WEB-024-S08 (X-Chain)
  it('trace les liens de la X-Chain, forts et faibles en alternance', () => {
    const p = readFixture<PositionFixture[]>('positions.json').find((x) => x.hints.x_chain)!
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(decodeBoard(p.board as EncodedBoard).snapshot())
    show(game)
    choose('x_chain')
    search()
    expect(lines().map((l) => l.getAttribute('data-kind'))).toEqual(p.hints.x_chain!.links.map((l) => l.kind))
    expect(screen.getByTestId('legend')).toBeInTheDocument()
  })

  // Scenario REQ-WEB-024-S10
  it('retire traits, anneaux et légende quand on valide le coup', () => {
    show(xWing())
    choose('x_wing')
    search()
    fireEvent.click(validate())
    expect(document.querySelector('[data-testid="hint-links"]')).toBeNull()
    expect(screen.queryByTestId('legend')).toBeNull()
    expect(document.querySelector('.hint-digit')).toBeNull()
  })

  // Scenario REQ-WEB-024-S11
  it('laisse sélectionner une case malgré les traits', () => {
    show(xWing())
    choose('x_wing')
    search()
    fireEvent.click(cell('L5C5'))
    expect(cell('L5C5')).toHaveAttribute('aria-selected', 'true')
    expect(lines()).toHaveLength(4)
  })

  // Scenario REQ-WEB-024-S04 (écran)
  it('Sashimi X-Wing : trace des liens et met le chiffre en évidence', () => {
    const p = readFixture<PositionFixture[]>('positions.json').find((x) => x.hints.sashimi_x_wing)!
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(decodeBoard(p.board as EncodedBoard).snapshot())
    show(game)
    choose('sashimi_x_wing')
    search()
    expect(lines().length).toBeGreaterThanOrEqual(3)
    expect(document.querySelectorAll('.hint-digit').length).toBe(p.hints.sashimi_x_wing!.focus.length)
  })
})

// Feature: ALS-XZ, AIC et AIC groupée à l'écran (REQ-WEB-027)
describe('REQ-WEB-027 : ensembles presque verrouillés et chaînes', () => {
  const fromFixture = (id: string): { game: Game; fixture: PositionFixture } => {
    const fixture = readFixture<PositionFixture[]>('positions.json').find((x) => x.hints[id])!
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(decodeBoard(fixture.board as EncodedBoard).snapshot())
    return { game, fixture }
  }
  const lines = () => [...document.querySelectorAll('[data-testid="hint-links"] line.hint-link')]

  // Scenario REQ-WEB-027-S02
  it('ALS-XZ : cases des ensembles en jaune, case touchée en vert, élimination validée', () => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    const notes: Record<number, number[]> = { 9: [1, 3], 36: [1, 3], 18: [1, 5] }
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    show(game)
    choose('als_xz')
    search()
    expect(cell('L2C1')).toHaveAttribute('data-hint', 'focus')
    expect(cell('L5C1')).toHaveAttribute('data-hint', 'focus')
    expect(cell('L3C1')).toHaveAttribute('data-hint', 'target')
    expect([...cell('L3C1').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['1'])
    fireEvent.click(validate())
    expect(game.board.candidates(18)).toEqual([5])
    expect(game.history.undoCount()).toBe(1)
  })

  // Scenarios REQ-WEB-027-S03 et S05
  it('AIC : chaque lien est tracé, sans chiffre unique mis en évidence', () => {
    const { game, fixture } = fromFixture('aic')
    show(game)
    choose('aic')
    search()
    expect(lines().map((l) => l.getAttribute('data-kind'))).toEqual(fixture.hints.aic!.links.map((l) => l.kind))
    expect(screen.getByRole('status')).toHaveTextContent(fixture.hints.aic!.explanation)
    expect(document.querySelector('.hint-digit')).toBeNull()
    expect(screen.getByTestId('legend')).toBeInTheDocument()
  })

  // Scenario REQ-WEB-027-S04
  it('AIC groupée : un anneau par case de chaque nœud et un trait fin entre les cases d’un groupe', () => {
    const { game, fixture } = fromFixture('grouped_aic')
    show(game)
    choose('grouped_aic')
    search()
    const links = fixture.hints.grouped_aic!.links
    const rings = links.reduce((n, l) => n + (l.source_cells?.length ?? 1) + (l.target_cells?.length ?? 1), 0)
    const groups = links.reduce((n, l) => n + (l.source_cells ? 1 : 0) + (l.target_cells ? 1 : 0), 0)
    expect(document.querySelectorAll('[data-testid="hint-links"] circle')).toHaveLength(rings)
    expect(document.querySelectorAll('[data-testid="hint-links"] line.hint-group-link')).toHaveLength(groups)
    expect(groups).toBeGreaterThan(0)
    expect(lines()).toHaveLength(links.length)
    expect(validate()).toBeEnabled()
  })

  // Scenario REQ-WEB-027-S06
  it('la Touche magique présélectionne l’une de ces techniques quand elle est la seule utile', () => {
    const { game, step } = stableGame((s) => s === 'als_xz' || s === 'aic' || s === 'grouped_aic')
    show(game)
    magic()
    expect(screen.getByRole('combobox', { name: 'Technique' })).toHaveValue(step)
    expect(screen.getByRole('status')).toHaveTextContent('Technique suggérée :')
    search()
    expect(validate()).toBeEnabled()
  })
})

// Feature: ALS-XY-Wing et Sue de Coq à l'écran (REQ-WEB-029)
describe('REQ-WEB-029 : ALS-XY-Wing et Sue de Coq', () => {
  const withNotes = (notes: Record<number, number[]>, value?: [number, number]): Game => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    if (value) game.board.setValue(value[0], value[1])
    return game
  }

  // Scenario REQ-WEB-029-S02
  it('Sue de Coq : croisement et ensembles en jaune, cases touchées en vert, éliminations validées', () => {
    const game = withNotes({ 0: [1, 2, 3, 4], 1: [1, 2, 3, 4], 5: [1, 2], 10: [3, 4], 6: [1, 2, 5], 7: [3, 6], 11: [3, 4, 7], 19: [1, 4] }, [2, 9])
    show(game)
    choose('sue_de_coq')
    search()
    for (const l of ['L1C1', 'L1C2', 'L1C6', 'L2C2']) expect(cell(l)).toHaveAttribute('data-hint', 'focus')
    for (const l of ['L1C7', 'L2C3', 'L3C2']) expect(cell(l)).toHaveAttribute('data-hint', 'target')
    expect([...cell('L1C7').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['1', '2'])
    fireEvent.click(validate())
    expect(game.board.candidates(6)).toEqual([5])
    expect(game.board.candidates(11)).toEqual([7])
    expect(game.board.candidates(19)).toEqual([1])
    expect(game.history.undoCount()).toBe(1)
  })

  // Scenario REQ-WEB-029-S03
  it('ALS-XY-Wing : trois ensembles en jaune, case touchée en vert, élimination validée', () => {
    const game = withNotes({ 0: [1, 2], 1: [1, 3], 9: [2, 3], 10: [3, 4] })
    show(game)
    choose('als_xy_wing')
    search()
    for (const l of ['L1C1', 'L1C2', 'L2C1']) expect(cell(l)).toHaveAttribute('data-hint', 'focus')
    expect(cell('L2C2')).toHaveAttribute('data-hint', 'target')
    fireEvent.click(validate())
    expect(game.board.candidates(10)).toEqual([4])
    expect(game.history.undoCount()).toBe(1)
  })

  // Scenario REQ-WEB-029-S04
  it('la Touche magique présélectionne l’une de ces techniques quand elle est la plus simple', () => {
    const { game, step } = stableGame((s) => s === 'sue_de_coq' || s === 'als_xy_wing')
    show(game)
    magic()
    expect(screen.getByRole('combobox', { name: 'Technique' })).toHaveValue(step)
    search()
    expect(validate()).toBeEnabled()
  })
})

// Feature: Unique Rectangle Type 4 à l'écran (REQ-WEB-030)
describe('REQ-WEB-030 : Unique Rectangle Type 4 à l’écran', () => {
  // Scenario REQ-WEB-030-S08 : le motif de L2C4, L2C6, L4C4 et L4C6
  it('montre le rectangle et le lien fort du 6, puis retire le 2 des deux cases du toit', () => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    const notes: Record<number, number[]> = { 12: [2, 6], 14: [2, 6], 30: [1, 2, 5, 6], 32: [2, 4, 5, 6], 28: [2, 3, 7], 33: [4, 9] }
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    show(game)
    choose('unique_rectangle')
    search()
    for (const l of ['L2C4', 'L2C6', 'L4C4', 'L4C6']) expect(cell(l)).toHaveAttribute('data-hint', 'focus')
    expect(screen.getByRole('status')).toHaveTextContent('Unique Rectangle Type 4 ({2, 6})')
    expect(document.querySelectorAll('[data-testid="hint-links"] line.hint-link.strong')).toHaveLength(1)
    expect(cell('L4C4').querySelector('[data-digit="6"]')).toHaveClass('hint-digit')
    expect([...cell('L4C4').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['2'])
    expect([...cell('L4C6').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['2'])
    fireEvent.click(validate())
    expect(game.board.candidates(30)).toEqual([1, 5, 6])
    expect(game.board.candidates(32)).toEqual([4, 5, 6])
    expect(game.history.undoCount()).toBe(1)
  })
})

// Feature: Unique Rectangle étendu à l'écran (REQ-WEB-031)
describe('REQ-WEB-031 : Unique Rectangle étendu à l’écran', () => {
  // Scenario REQ-WEB-031-S08 : le motif de unique-rectangle-bug-2
  it('montre les six cases et retire le 2 et le 5 de L9C6', () => {
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    const notes: Record<number, number[]> = { 12: [2, 6], 14: [2, 6], 30: [5, 6], 32: [5, 6], 75: [2, 5], 77: [2, 4, 5] }
    for (const [c, digits] of Object.entries(notes)) for (const d of digits) game.board.addCandidate(Number(c), d, { force: true })
    show(game)
    choose('unique_rectangle')
    search()
    for (const l of ['L2C4', 'L2C6', 'L4C4', 'L4C6', 'L9C4', 'L9C6']) expect(cell(l)).toHaveAttribute('data-hint', 'focus')
    expect(screen.getByRole('status')).toHaveTextContent('Unique Rectangle étendu ({2, 5, 6})')
    expect([...cell('L9C6').querySelectorAll('.hint-elim')].map((e) => e.textContent)).toEqual(['2', '5'])
    fireEvent.click(validate())
    expect(game.board.candidates(77)).toEqual([4])
    expect(game.history.undoCount()).toBe(1)
  })
})
