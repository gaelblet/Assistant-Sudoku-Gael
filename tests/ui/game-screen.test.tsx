// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src/session/game'
import { GameScreen } from '../../src/ui/GameScreen'

const cell = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })
const click = (label: string) => fireEvent.click(cell(label))
const key = (k: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key: k, ...init })
const keypad = (name: string) => within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name })
const history = (name: 'Annuler' | 'Rétablir') => screen.getByRole('button', { name })
const modeButton = () => screen.getByRole('button', { name: /^Mode :/ })
const toNoteMode = () => {
  if (modeButton().textContent !== 'Mode : Annotation') fireEvent.click(modeButton())
}

/** Énoncé minimal : un 9 en L1C1 et un 5 en L2C2. */
function newGame(): Game {
  const givens = Array.from({ length: 81 }, () => null as number | null)
  givens[0] = 9
  givens[10] = 5
  return Game.fromGivens(givens)
}

function show(game = newGame()) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Jouer une grille au doigt ou au clavier (REQ-WEB-006)
describe('REQ-WEB-006 : affichage', () => {
  // Scenario REQ-WEB-006-S01 : affichage d'une partie
  it('montre 81 cases, distingue énoncés et valeurs posées, et place chaque candidat à son chiffre', () => {
    const game = newGame()
    game.placeDigit(2, 4)
    game.toggleCandidate(3, 1)
    game.toggleCandidate(3, 7)
    show(game)
    expect(screen.getAllByRole('gridcell')).toHaveLength(81)
    expect(cell('L1C1')).toHaveClass('given')
    expect(cell('L1C3')).toHaveClass('placed')
    expect(cell('L1C3')).toHaveAccessibleName('L1C3, 4')
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 9, énoncé')
    const candidates = cell('L1C4').querySelectorAll('[data-digit]')
    expect(candidates).toHaveLength(9)
    expect([...candidates].map((c) => c.textContent)).toEqual(['1', '', '', '', '', '', '7', '', ''])
    expect(cell('L1C4')).toHaveAccessibleName('L1C4, vide, candidats 1 7')
  })

  // Scenario REQ-WEB-006-S02 : sélection d'une case
  it('sélectionne la case touchée et l’annonce', () => {
    show()
    click('L3C4')
    expect(cell('L3C4')).toHaveAttribute('aria-selected', 'true')
    expect(cell('L1C1')).toHaveAttribute('aria-selected', 'false')
  })

  // Scenario REQ-WEB-006-S03 : navigation aux flèches avec rebouclage
  it('reboucle aux bords avec les flèches', () => {
    show()
    click('L1C1')
    key('ArrowUp')
    key('ArrowRight')
    expect(cell('L9C2')).toHaveAttribute('aria-selected', 'true')
  })

  it('met en évidence les cases en conflit', () => {
    const game = newGame()
    game.placeDigit(3, 9) // deuxième 9 dans la ligne 1
    show(game)
    expect(cell('L1C1')).toHaveAttribute('data-conflict', 'true')
    expect(cell('L1C4')).toHaveAttribute('data-conflict', 'true')
    expect(cell('L1C2')).not.toHaveAttribute('data-conflict')
  })
})

describe('REQ-WEB-006 : saisie', () => {
  // Scenario REQ-WEB-006-S04 : mode chiffre → le chiffre est posé
  it('pose le chiffre en mode chiffre et compte un coup', () => {
    const game = show()
    click('L3C3')
    fireEvent.click(keypad('4'))
    expect(game.board.value(20)).toBe(4)
    expect(game.board.isGiven(20)).toBe(false)
    expect(game.history.undoCount()).toBe(1)
    expect(history('Annuler')).toHaveTextContent('1')
  })

  // Scenario REQ-WEB-006-S05 : mode annotation → le candidat bascule
  it('bascule le candidat en mode annotation', () => {
    const game = show()
    toNoteMode()
    click('L1C2')
    fireEvent.click(keypad('7'))
    expect(game.board.hasCandidate(1, 7)).toBe(true)
    expect(game.board.value(1)).toBeNull()
    fireEvent.click(keypad('7'))
    expect(game.board.hasCandidate(1, 7)).toBe(false)
    expect(game.history.undoCount()).toBe(2)
  })

  // Scenario REQ-WEB-006-S06 : un énoncé ne s'écrase pas
  it('ne modifie pas un énoncé', () => {
    const game = show()
    click('L1C1')
    fireEvent.click(keypad('3'))
    fireEvent.click(keypad('Effacer'))
    key('Backspace')
    expect(game.board.value(0)).toBe(9)
    expect(game.board.isGiven(0)).toBe(true)
    expect(game.history.undoCount()).toBe(0)
  })

  // Scenario REQ-WEB-006-S07 : un chiffre déjà posé dans une maison ne devient pas candidat
  it('refuse un candidat que les voisines interdisent', () => {
    const game = show()
    toNoteMode()
    click('L1C7')
    fireEvent.click(keypad('9'))
    expect(game.board.hasCandidate(6, 9)).toBe(false)
    expect(game.history.undoCount()).toBe(0)
  })

  // Scenario REQ-WEB-006-S08 : effacer une case
  it('efface la valeur posée', () => {
    const game = show()
    click('L3C3')
    fireEvent.click(keypad('4'))
    fireEvent.click(keypad('Effacer'))
    expect(game.board.value(20)).toBeNull()
    expect(game.history.undoCount()).toBe(2)
  })

  // Scenario REQ-WEB-008-S05 : la touche magique en un coup annulable, avec son compte rendu
  it('lance la touche magique : candidats, pointages et hidden singles en une entrée d’historique', () => {
    const givens = [...'..6.4.3...8..9..5.1.......8.........5...81..962....5..3....9.1.....4...7...2..'].map((c) => (c === '.' ? null : Number(c)))
    const game = Game.fromGivens(givens)
    show(game)
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    expect(game.history.undoCount()).toBe(1)
    expect(game.board.candidates(0).length).toBeGreaterThan(0)
    const placed = Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.value(i) !== null && !game.board.isGiven(i))
    expect(placed.length).toBeGreaterThan(0)
    expect(screen.getByRole('status')).toHaveTextContent(/Touche magique : \d+ passes?, \d+ candidats? ajoutés?, \d+ pointages?, \d+ hidden singles? posés?\./)
    // Un second appui n'a plus rien à faire et n'ajoute pas d'entrée.
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    expect(game.history.undoCount()).toBe(1)
    expect(screen.getByRole('status')).toHaveTextContent('rien à ajouter')
    fireEvent.click(history('Annuler'))
    expect(game.board.candidates(0)).toEqual([])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  // Scenario REQ-WEB-006-S10 : saisie au clavier
  it('accepte chiffres, effacement et Espace au clavier', () => {
    const game = show()
    click('L3C3')
    key('4')
    expect(game.board.value(20)).toBe(4)
    key('0')
    expect(game.board.value(20)).toBeNull()
    key(' ')
    expect(modeButton()).toHaveTextContent('Mode : Annotation')
    key('6')
    expect(game.board.hasCandidate(20, 6)).toBe(true)
    key('Delete')
    key(' ')
    key('7')
    key('Backspace')
    expect(game.board.value(20)).toBeNull()
  })

  it('ne fait rien sans case sélectionnée', () => {
    const game = show()
    key('5')
    fireEvent.click(keypad('5'))
    expect(game.history.undoCount()).toBe(0)
  })
})

describe('REQ-WEB-009 : boutons Naked Single et Hidden Single', () => {
  const maestro = [...'..6.4.3...8..9..5.1.......8.........5...81..962....5..3....9.1.....4...7...2..'].map((c) => (c === '.' ? null : Number(c)))
  const solving = () => within(screen.getByRole('group', { name: 'Aides à la résolution' }))

  // Scenario REQ-WEB-009-S07 : les boutons sont à côté de la Touche magique
  it('range Touche magique, Naked Single et Hidden Single dans un même groupe', () => {
    show()
    for (const name of ['Touche magique', 'Naked Single', 'Hidden Single']) {
      expect(solving().getByRole('button', { name })).toBeInTheDocument()
    }
  })

  // Scenario REQ-WEB-009-S08 : Hidden Single pose et annonce
  it('pose les Hidden Singles, les annonce et sélectionne la dernière case posée', () => {
    const game = Game.fromGivens(maestro)
    show(game)
    fireEvent.click(solving().getByRole('button', { name: 'Touche magique' })) // candidats, pointages, hidden singles
    fireEvent.click(history('Annuler'))
    for (let d = 1; d <= 9; d++) game.board.populateCandidatesForDigit(d) // annotations faites à la main
    fireEvent.click(solving().getByRole('button', { name: 'Hidden Single' }))
    expect(screen.getByRole('status')).toHaveTextContent(/^\d+ Hidden Singles? posés? jusqu’à épuisement : (\d en L\dC\d(, )?)+\.$/)
    const last = Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.value(i) !== null && !game.board.isGiven(i)).length
    expect(last).toBeGreaterThan(0)
    expect(document.querySelector('[aria-selected="true"]')).not.toBeNull()
    expect(game.history.undoCount()).toBe(1)
    fireEvent.click(history('Annuler'))
    expect(Array.from({ length: 81 }, (_, i) => game.board.value(i)).filter((v) => v !== null)).toHaveLength(21)
  })

  // Scenario REQ-WEB-009-S09 : Naked Single sans single, avec ou sans candidats
  it('annonce l’absence de single, et invite à remplir les candidats quand il n’y en a pas', () => {
    const game = Game.fromGivens(maestro)
    show(game)
    fireEvent.click(solving().getByRole('button', { name: 'Naked Single' }))
    expect(screen.getByRole('status')).toHaveTextContent('Aucun Naked Single détecté : la grille n’a pas de candidats.')
    fireEvent.click(solving().getByRole('button', { name: 'Touche magique' }))
    fireEvent.click(solving().getByRole('button', { name: 'Naked Single' }))
    expect(screen.getByRole('status')).toHaveTextContent('Aucun Naked Single détecté.')
    expect(game.history.undoCount()).toBe(1)
  })
})

describe('REQ-WEB-006 : Annuler et Rétablir', () => {
  // Scenario REQ-WEB-006-S11 : annuler puis rétablir
  it('annule trois coups puis en rétablit un', () => {
    const game = show()
    for (const [label, digit] of [['L3C3', '4'], ['L3C4', '6'], ['L3C5', '8']] as const) {
      click(label)
      fireEvent.click(keypad(digit))
    }
    expect(game.history.undoCount()).toBe(3)
    for (let i = 0; i < 3; i++) fireEvent.click(history('Annuler'))
    expect([20, 21, 22].map((c) => game.board.value(c))).toEqual([null, null, null])
    fireEvent.click(history('Rétablir'))
    expect([20, 21, 22].map((c) => game.board.value(c))).toEqual([4, null, null])
  })

  // Scenario REQ-WEB-006-S12 : boutons désactivés
  it('désactive Annuler et Rétablir tant qu’il n’y a rien à faire', () => {
    show()
    expect(history('Annuler')).toBeDisabled()
    expect(history('Rétablir')).toBeDisabled()
    click('L3C3')
    key('4')
    expect(history('Annuler')).toBeEnabled()
    expect(history('Rétablir')).toBeDisabled()
  })

  // Scenario REQ-WEB-006-S13 : raccourcis clavier
  it('annule avec Ctrl+Z et rétablit avec Ctrl+Y ou Ctrl+Maj+Z', () => {
    const game = show()
    click('L3C3')
    key('4')
    key('z', { ctrlKey: true })
    expect(game.board.value(20)).toBeNull()
    key('y', { ctrlKey: true })
    expect(game.board.value(20)).toBe(4)
    key('z', { ctrlKey: true })
    key('Z', { ctrlKey: true, shiftKey: true })
    expect(game.board.value(20)).toBe(4)
  })

  // Scenario REQ-WEB-006-S14 : un nouveau coup après une annulation vide Rétablir
  it('désactive Rétablir après un nouveau coup', () => {
    show()
    click('L3C3')
    key('4')
    fireEvent.click(history('Annuler'))
    expect(history('Rétablir')).toBeEnabled()
    key('5')
    expect(history('Rétablir')).toBeDisabled()
  })
})
