// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src/session/game'
import { GameScreen } from '../../src/ui/GameScreen'
import { gridFixture, MAESTRO_102_82 } from '../engine/helpers'

const MAESTRO = gridFixture('Maestro-45').givens
const pad = (name: string) => within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name })
const modeButton = () => screen.getByRole('button', { name: /^Mode :/ })
const history = (name: 'Annuler' | 'Rétablir') => screen.getByRole('button', { name })

function show(game = Game.fromGivens(MAESTRO)) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}
const toCandidateMode = () => {
  fireEvent.click(modeButton())
  fireEvent.click(modeButton())
  expect(modeButton()).toHaveTextContent('Mode : Candidat')
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Mode Candidat, le cycle d'un chiffre en un toucher (REQ-WEB-013)
describe('REQ-WEB-013 : mode Candidat', () => {
  // Scenario REQ-WEB-013-S03 : le chiffre touché est évalué sur toute la grille, sans case sélectionnée
  it('remplit les candidats du chiffre touché, applique ses pointages et pose ses hidden singles', () => {
    const game = show()
    toCandidateMode()
    expect(document.querySelector('[aria-selected="true"]')).toBeNull()
    fireEvent.click(pad('5'))
    const withFive = Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.hasCandidate(i, 5))
    expect(withFive.length).toBeGreaterThan(0)
    expect(Array.from({ length: 81 }, (_, i) => i).some((i) => game.board.hasCandidate(i, 4))).toBe(false)
    expect(game.history.undoCount()).toBe(1)
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Chiffre 5 : \+\d+ candidats?, \d+ pointages?, \d+ singles? posés? \((aucun|L\dC\d(, L\dC\d)*)\)\.$/,
    )
    // Les autres chiffres restent intacts : seuls les 5 ont été évalués.
    expect(
      Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.value(i) === null && game.board.candidates(i).some((d) => d !== 5)),
    ).toEqual([])
  })

  // Scenario REQ-WEB-013-S04 : la dernière case posée est sélectionnée
  it('sélectionne la dernière case posée et annonce les cases', () => {
    const game = show()
    toCandidateMode()
    let placedSomewhere = false
    for (let d = 1; d <= 9 && !placedSomewhere; d++) {
      fireEvent.click(pad(String(d)))
      placedSomewhere = Array.from({ length: 81 }, (_, i) => i).some((i) => game.board.value(i) !== null && !game.board.isGiven(i))
    }
    expect(placedSomewhere).toBe(true)
    const selected = document.querySelector('[aria-selected="true"]') as HTMLElement
    expect(selected).not.toBeNull()
    expect(game.board.value(Number(selected.getAttribute('data-cell')))).not.toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(/\(L\dC\d/)
  })

  // Scenario REQ-WEB-013-S05 : rien à faire
  it('signale qu’il n’y a aucun changement et n’ajoute rien à l’historique', () => {
    const game = show()
    toCandidateMode()
    fireEvent.click(pad('5'))
    const undoBefore = game.history.undoCount()
    fireEvent.click(pad('5'))
    expect(game.history.undoCount()).toBe(undoBefore)
    expect(screen.getByRole('status')).toHaveTextContent('(aucun changement, historique inchangé)')
  })

  // Scenario REQ-WEB-013-S07 : le chiffre évalué est mis en évidence, jusqu'au changement de mode
  it('met en évidence le chiffre évalué sur le pavé et dans les candidats, puis l’oublie en quittant le mode', () => {
    show()
    toCandidateMode()
    fireEvent.click(pad('5'))
    expect(pad('5')).toHaveAttribute('aria-pressed', 'true')
    expect(pad('4')).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelectorAll('.active-digit').length).toBeGreaterThan(0)
    expect([...document.querySelectorAll('.active-digit')].every((e) => e.textContent === '5')).toBe(true)
    fireEvent.click(modeButton()) // retour au mode Chiffre
    expect(document.querySelectorAll('.active-digit')).toHaveLength(0)
    expect(pad('5')).not.toHaveAttribute('aria-pressed')
  })

  // Scenario REQ-WEB-013-S08 : le clavier et Annuler fonctionnent aussi dans ce mode
  it('accepte les chiffres du clavier et s’annule en un coup', () => {
    const game = show()
    toCandidateMode()
    fireEvent.keyDown(window, { key: '7' })
    expect(Array.from({ length: 81 }, (_, i) => i).some((i) => game.board.hasCandidate(i, 7))).toBe(true)
    fireEvent.click(history('Annuler'))
    expect(Array.from({ length: 81 }, (_, i) => i).some((i) => game.board.hasCandidate(i, 7))).toBe(false)
  })
})

// Feature: Réduction ligne → bloc dans l'interface (REQ-WEB-014)
describe('REQ-WEB-014 : réduction ligne → bloc à l’écran', () => {
  const cellByLabel = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })

  // Scenario REQ-WEB-014-S07 : la Touche magique retire le 2 de L5C4 et L5C6
  it('retire le 2 de L5C4 et L5C6 avec la Touche magique sur Maestro102-82', () => {
    show(Game.fromGivens([...MAESTRO_102_82].map((c) => (c === '.' ? null : Number(c)))))
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    const candidates = (label: string) => (cellByLabel(label).getAttribute('aria-label')!.split('candidats ')[1] ?? '').split(' ')
    expect(candidates('L6C4')).toContain('2')
    expect(candidates('L6C6')).toContain('2')
    expect(candidates('L5C4')).not.toContain('2')
    expect(candidates('L5C6')).not.toContain('2')
  })
})
