// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src/session/game'
import { GameScreen } from '../../src/ui/GameScreen'
import { gridFixture } from '../engine/helpers'

const NAME = 'Maestro-45'
const magic = () => fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
const highlights = () => ({
  placed: document.querySelectorAll('.cell.magic-placed').length,
  added: document.querySelectorAll('.candidates .magic-added').length,
  removed: document.querySelectorAll('.candidates .magic-removed').length,
  legend: screen.queryByTestId('magic-legend') !== null,
})
const none = { placed: 0, added: 0, removed: 0, legend: false }

function show(game: Game) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}

/**
 * Partie où la Touche magique a déjà servi, puis où l'on a posé quelques bons chiffres de façon qu'une seconde Touche magique pose d'autres
 * chiffres, retire des candidats et laisse des cases vides.
 */
function playedGame(): { game: Game; solution: number[] } {
  for (const name of ['Grille96', 'Grille97', 'Grille98', 'Maestro-45', 'Maestro-71', 'Maestro-78', 'Giga-99', 'Giga-101']) {
    const fixture = gridFixture(name)
    const solution = fixture.solution!
    const game = Game.fromGivens(fixture.givens)
    game.magic()
    for (let n = 0; n < 40; n++) {
      const clone = Game.fromText(game.exportText())
      const report = clone.magic()
      const change = report === null ? null : clone.lastChange()
      const empties = Array.from({ length: 81 }, (_, i) => i).filter((i) => clone.board.value(i) === null)
      if (change !== null && change.placed.length > 0 && change.removed.length > 0 && empties.length > 0) return { game, solution }
      const cell = Array.from({ length: 81 }, (_, i) => i).find((i) => game.board.value(i) === null)
      if (cell === undefined) break
      game.placeDigit(cell, solution[cell]!)
    }
  }
  throw new Error('Aucune situation où la Touche magique pose des chiffres et retire des candidats')
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Touche magique compacte et modifications mises en valeur (REQ-WEB-032)
describe('REQ-WEB-032 : bouton compact', () => {
  // Scenario REQ-WEB-032-S01
  it('affiche une baguette et des étoiles, avec le nom « Touche magique » pour les lecteurs d’écran et en infobulle', () => {
    show(Game.fromGivens(gridFixture(NAME).givens))
    const button = screen.getByRole('button', { name: 'Touche magique' })
    expect(button).toHaveTextContent('🪄✨')
    expect(button).not.toHaveTextContent('Touche')
    expect(button).toHaveAttribute('title', 'Touche magique')
  })
})

describe('REQ-WEB-032 : modifications mises en valeur', () => {
  // Scenario REQ-WEB-032-S02
  it('ne met rien en valeur à la première utilisation', () => {
    show(Game.fromGivens(gridFixture(NAME).givens))
    magic()
    expect(screen.getByRole('status')).toHaveTextContent('Touche magique :')
    expect(highlights()).toEqual(none)
  })

  // Scenario REQ-WEB-032-S03
  it('met en valeur les chiffres posés à la seconde utilisation', () => {
    const { game, solution } = playedGame()
    show(game)
    magic()
    expect(highlights().placed).toBeGreaterThan(0)
    const placed = [...document.querySelectorAll('.cell.magic-placed')].map((c) => Number((c as HTMLElement).dataset.cell))
    for (const cell of placed) expect(game.board.value(cell)).toBe(solution[cell])
    expect(highlights().legend).toBe(true)
  })

  // Scenario REQ-WEB-032-S04
  it('met en vert les candidats ajoutés et garde les candidats retirés barrés en rouge', () => {
    const { game, solution } = playedGame()
    const target = Array.from({ length: 81 }, (_, i) => i).find((i) => game.board.value(i) === null && game.board.candidates(i).length > 2)!
    const digit = game.board.candidates(target).find((d) => d !== solution[target])!
    game.board.removeCandidate(target, digit, { recordExclusion: false })
    show(game)
    magic()
    const cell = document.querySelector(`[data-cell="${target}"]`)!
    expect(cell.querySelector(`[data-digit="${digit}"]`)).toHaveClass('magic-added')
    expect(cell.querySelector(`[data-digit="${digit}"]`)).toHaveTextContent(String(digit))
    expect(screen.getByTestId('magic-legend')).toHaveTextContent('vert')
    expect(screen.getByTestId('magic-legend')).toHaveTextContent('rouge barré')
  })

  it('garde visibles, barrés, les candidats retirés par les chiffres posés', () => {
    show(playedGame().game)
    magic()
    expect(highlights().removed).toBeGreaterThan(0)
    const ghost = document.querySelector('.candidates .magic-removed')!
    expect(ghost.textContent).toMatch(/^[1-9]$/)
  })

  // Scenario REQ-WEB-032-S05
  it.each([
    ['poser un chiffre', () => {
      const cell = [...document.querySelectorAll<HTMLElement>('.cell:not(.given):not(.placed)')][0]!
      fireEvent.click(cell)
      fireEvent.click(screen.getByRole('button', { name: '1' }))
    }],
    ['Annuler', () => fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))],
    ['Chercher une technique', () => fireEvent.click(screen.getByRole('button', { name: 'Chercher' }))],
  ])('la mise en valeur disparaît après : %s', (_name, action) => {
    show(playedGame().game)
    magic()
    expect(highlights().legend).toBe(true)
    action()
    expect(highlights()).toEqual(none)
  })

  // Scenario REQ-WEB-032-S06
  it('ne met rien en valeur quand la Touche magique n’a plus rien à faire', () => {
    show(playedGame().game)
    magic()
    magic()
    expect(screen.getByRole('status')).toHaveTextContent('rien à ajouter')
    expect(highlights()).toEqual(none)
  })

  // Scenario REQ-WEB-032-S07
  it('met en valeur après la réouverture d’une partie dont l’historique contient la Touche magique', () => {
    const reopened = Game.fromText(playedGame().game.exportText())
    expect(reopened.hasUsedMagic()).toBe(true)
    show(reopened)
    magic()
    expect(highlights().placed).toBeGreaterThan(0)
  })

  // Scenario REQ-WEB-032-S08
  it('redevient une première utilisation après Réinitialiser', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const game = show(playedGame().game)
    expect(game.hasUsedMagic()).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }))
    expect(game.hasUsedMagic()).toBe(false)
    magic()
    expect(highlights()).toEqual(none)
  })
})
