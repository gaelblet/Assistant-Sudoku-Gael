// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src/session/game'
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
      'Naked Pair',
      'Hidden Pair',
      'Naked Triple',
      'Hidden Triple',
      'Unique Rectangle',
      'Hidden Rectangle',
      'BUG+1',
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
    expect(cell(label)).toHaveAttribute('data-hint', 'focus')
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
