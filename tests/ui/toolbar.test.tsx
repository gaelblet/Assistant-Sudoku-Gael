// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HistoryStack } from '../../src/session/commands'
import { Game } from '../../src/session/game'
import { saveGame } from '../../src/session/storage'
import { GameScreen } from '../../src/ui/GameScreen'
import { gridFixture } from '../engine/helpers'

const cell = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })
const click = (label: string) => fireEvent.click(cell(label))
const pad = (name: string) => within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name })
const modeButton = () => screen.getByRole('button', { name: /^Mode :/ })
const validationButton = () => screen.getByRole('button', { name: /^Validation :/ })
const whereButton = () => screen.getByRole('button', { name: 'Indice ?' })

const MAESTRO = gridFixture('Maestro-45').givens
const label = (index: number) => `L${Math.floor(index / 9) + 1}C${(index % 9) + 1}`

function show(game: Game, handlers: { onNewGrid?: () => void } = {}) {
  render(<GameScreen game={game} onNewGrid={handlers.onNewGrid ?? (() => {})} onOpenText={() => {}} />)
  return game
}
const emptyCells = (game: Game) => Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.value(i) === null)

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Barre d'outils compacte (REQ-WEB-010)
describe('REQ-WEB-010 : Annuler et Rétablir en flèches', () => {
  // Scenario REQ-WEB-010-S01 : deux petits boutons fléchés avec le nombre de coups
  it('affiche deux boutons fléchés qui portent les nombres de coups annulables et rétablissables', () => {
    show(Game.fromGivens(MAESTRO))
    const undo = screen.getByRole('button', { name: 'Annuler' })
    const redo = screen.getByRole('button', { name: 'Rétablir' })
    expect(undo).toHaveTextContent('↶')
    expect(redo).toHaveTextContent('↷')
    expect(undo).toHaveAttribute('title', 'Annuler (Ctrl+Z)')
    expect(undo).toBeDisabled()
    expect(redo).toBeDisabled()
    click('L1C1')
    const target = emptyCells(Game.fromGivens(MAESTRO))[0]!
    click(label(target))
    fireEvent.click(pad('1'))
    fireEvent.click(pad('2'))
    expect(undo).toHaveTextContent('2')
    expect(redo).toHaveTextContent('0')
    fireEvent.click(undo)
    expect(undo).toHaveTextContent('1')
    expect(redo).toHaveTextContent('1')
    expect(redo).toBeEnabled()
  })
})

describe('REQ-WEB-010 : mode de saisie', () => {
  // Scenario REQ-WEB-010-S02 : un seul bouton, trois modes
  it('passe de chiffre à annotation, candidat, puis chiffre avec un seul bouton qui affiche le mode courant', () => {
    const game = show(Game.fromGivens(MAESTRO))
    const target = emptyCells(game)[0]!
    expect(screen.getAllByRole('button', { name: /^Mode :/ })).toHaveLength(1)
    expect(modeButton()).toHaveTextContent('Mode : Chiffre')
    click(label(target))
    fireEvent.click(modeButton())
    expect(modeButton()).toHaveTextContent('Mode : Annotation')
    fireEvent.click(pad('4'))
    expect(game.board.value(target)).toBeNull()
    // En mode annotation, le chiffre devient candidat (si ses voisines le permettent) au lieu d'être posé.
    expect(game.board.hasCandidate(target, 4)).toBe(game.board.allowedDigits(target).includes(4))
    fireEvent.click(modeButton())
    expect(modeButton()).toHaveTextContent('Mode : Candidat')
    fireEvent.click(modeButton())
    expect(modeButton()).toHaveTextContent('Mode : Chiffre')
    fireEvent.click(pad('4'))
    expect(game.board.value(target)).toBe(4)
  })

  // Scenario REQ-WEB-010-S03 : Espace bascule aussi, et l'étiquette suit
  it('suit la touche Espace', () => {
    show(Game.fromGivens(MAESTRO))
    fireEvent.keyDown(window, { key: ' ' })
    expect(modeButton()).toHaveTextContent('Mode : Annotation')
    fireEvent.keyDown(window, { key: ' ' })
    expect(modeButton()).toHaveTextContent('Mode : Candidat')
    fireEvent.keyDown(window, { key: ' ' })
    expect(modeButton()).toHaveTextContent('Mode : Chiffre')
  })
})

describe('REQ-WEB-010 : menu des fichiers', () => {
  const fileActions = ['Enregistrer', 'Ouvrir', 'Réinitialiser', 'Nouvelle grille']

  // Scenario REQ-WEB-010-S04 : fermé au départ
  it('cache Enregistrer, Ouvrir, Réinitialiser et Nouvelle grille tant que le menu est fermé', () => {
    show(Game.fromGivens(MAESTRO))
    const menu = screen.getByRole('button', { name: 'Menu' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    for (const name of fileActions) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  // Scenario REQ-WEB-010-S05 : ouverture, choix, fermeture
  it('s’ouvre au toucher, se ferme après un choix, avec Échap et en touchant ailleurs', () => {
    const onNewGrid = vi.fn()
    show(Game.fromGivens(MAESTRO), { onNewGrid })
    const menu = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    for (const name of fileActions) expect(screen.getByRole('button', { name })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle grille' }))
    expect(onNewGrid).toHaveBeenCalledOnce()
    expect(menu).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(menu)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(menu)
    fireEvent.pointerDown(cell('L1C1'))
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })
})

// Feature: Validation par l'oracle (REQ-WEB-011)
describe('REQ-WEB-011 : modes de validation', () => {
  const wrong = (game: Game, target: number) => (game.oracle.solution![target]! % 9) + 1
  const play = (target: number, digit: number) => {
    click(label(target))
    fireEvent.click(pad(String(digit)))
  }

  // Scenario REQ-WEB-011-S01 : contrôles actifs, en mode différé
  it('active les contrôles en mode DIFFÉRÉ quand la grille a une solution unique', () => {
    show(Game.fromGivens(MAESTRO))
    expect(validationButton()).toHaveTextContent('Validation : DIFFÉRÉ')
    expect(validationButton()).toBeEnabled()
    expect(whereButton()).toBeEnabled()
  })

  // Scenario REQ-WEB-011-S02 : contrôles désactivés sans solution unique
  it('désactive la validation quand la grille n’a pas une solution unique, mais garde « Indice ? » actif', () => {
    show(Game.fromGivens([5, ...Array.from({ length: 80 }, () => null)]))
    expect(validationButton()).toHaveTextContent('Validation : OFF')
    expect(validationButton()).toBeDisabled()
    expect(whereButton()).toBeEnabled()
  })

  // Scenario REQ-WEB-011-S03 : le bouton alterne
  it('alterne DIFFÉRÉ et IMMÉDIAT', () => {
    show(Game.fromGivens(MAESTRO))
    fireEvent.click(validationButton())
    expect(validationButton()).toHaveTextContent('Validation : IMMÉDIAT')
    fireEvent.click(validationButton())
    expect(validationButton()).toHaveTextContent('Validation : DIFFÉRÉ')
  })

  // Scenario REQ-WEB-011-S04 : chiffre faux posé en mode immédiat
  it('affiche en rouge un chiffre faux dès qu’il est posé en mode IMMÉDIAT', () => {
    const game = show(Game.fromGivens(MAESTRO))
    const [a, b] = emptyCells(game)
    fireEvent.click(validationButton())
    play(a!, wrong(game, a!))
    expect(cell(label(a!))).toHaveAttribute('data-wrong', 'true')
    expect(cell(label(a!))).toHaveAccessibleName(new RegExp(', erreur$'))
    play(b!, game.oracle.solution![b!]!)
    expect(cell(label(b!))).not.toHaveAttribute('data-wrong')
  })

  // Scenario REQ-WEB-011-S05 : bascule vers immédiat avec une erreur déjà en place
  it('signale tout de suite une erreur déjà présente quand on passe en mode IMMÉDIAT', () => {
    const game = show(Game.fromGivens(MAESTRO))
    const [a] = emptyCells(game)
    play(a!, wrong(game, a!))
    expect(cell(label(a!))).not.toHaveAttribute('data-wrong')
    fireEvent.click(validationButton())
    expect(cell(label(a!))).toHaveAttribute('data-wrong', 'true')
  })

  // Scenario REQ-WEB-011-S06 : retour en différé, plus de rouge
  it('retire le rouge en repassant en mode DIFFÉRÉ', () => {
    const game = show(Game.fromGivens(MAESTRO))
    const [a] = emptyCells(game)
    fireEvent.click(validationButton())
    play(a!, wrong(game, a!))
    fireEvent.click(validationButton())
    expect(document.querySelectorAll('[data-wrong]')).toHaveLength(0)
  })

  // Scenario REQ-WEB-011-S07 : énoncés et candidats jamais signalés
  it('ne signale que les chiffres joués faux, jamais les énoncés ni les candidats', () => {
    const game = show(Game.fromGivens(MAESTRO))
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    fireEvent.click(validationButton())
    expect(document.querySelectorAll('[data-wrong]')).toHaveLength(0)
    const [a] = emptyCells(game)
    play(a!, wrong(game, a!))
    expect([...document.querySelectorAll('[data-wrong]')].map((c) => c.getAttribute('data-cell'))).toEqual([String(a)])
  })
})

describe('REQ-WEB-011 : localiser l’erreur avec « Indice ? » (REQ-WEB-033)', () => {
  const wrong = (game: Game, target: number) => (game.oracle.solution![target]! % 9) + 1
  const play = (target: number, digit: number) => {
    click(label(target))
    fireEvent.click(pad(String(digit)))
  }

  // Scenario REQ-WEB-011-S08 : sélectionne la première erreur
  it('sélectionne la case erronée et donne le chiffre posé et le chiffre attendu', () => {
    const game = show(Game.fromGivens(MAESTRO))
    const [a, b] = emptyCells(game)
    play(a!, wrong(game, a!))
    play(b!, game.oracle.solution![b!]!)
    const undoBefore = game.history.undoCount()
    fireEvent.click(whereButton())
    expect(cell(label(a!))).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(
      `Première erreur : ${wrong(game, a!)} en ${label(a!)} (attendu : ${game.oracle.solution![a!]}).`,
    )
    expect(game.history.undoCount()).toBe(undoBefore)
  })

  // Scenario REQ-WEB-011-S09 : erreur hors historique
  it('trouve une erreur absente de l’historique, la première par ordre de cases', () => {
    const base = Game.fromGivens(MAESTRO)
    const [a, b] = emptyCells(base)
    base.placeDigit(b!, wrong(base, b!))
    base.placeDigit(a!, wrong(base, a!))
    const game = Game.fromText(saveGame(base.board, new HistoryStack()))
    show(game)
    fireEvent.click(whereButton())
    expect(cell(label(a!))).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(/^Erreur : \d en L\dC\d \(attendu : \d\)\.$/)
  })

  // Scenario REQ-WEB-011-S10 : aucune erreur
  it('ne signale aucune erreur quand tout est juste : il conseille la suite', () => {
    const game = show(Game.fromGivens(MAESTRO))
    const [a] = emptyCells(game)
    play(a!, game.oracle.solution![a!]!)
    fireEvent.click(whereButton())
    expect(screen.getByRole('status')).not.toHaveTextContent(/erreur/i)
    expect(screen.getByRole('status')).toHaveTextContent('Indice : les candidats ne sont pas à jour')
  })

  // Scenario REQ-WEB-011-S11 : élimination fautive
  it('signale un candidat solution retiré sans changer la sélection', () => {
    const game = show(Game.fromGivens(MAESTRO))
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    const target = emptyCells(game).find((c) => game.board.hasCandidate(c, game.oracle.solution![c]!))!
    fireEvent.click(modeButton())
    click(label(target))
    fireEvent.click(pad(String(game.oracle.solution![target])))
    click('L1C1')
    fireEvent.click(whereButton())
    expect(screen.getByRole('status')).toHaveTextContent(/^Élimination fautive : candidat \d retiré de L\dC\d/)
    expect(cell('L1C1')).toHaveAttribute('aria-selected', 'true')
  })
})

// Feature: Réinitialisation à l'énoncé (REQ-UI-006, repris par REQ-WEB-012)
describe('REQ-WEB-012 : réinitialiser à l’énoncé', () => {
  const menuItem = (name: string) => {
    if (screen.getByRole('button', { name: 'Menu' }).getAttribute('aria-expanded') !== 'true') {
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    }
    return screen.getByRole('button', { name })
  }
  const play = (target: number, digit: number) => {
    click(label(target))
    fireEvent.click(pad(String(digit)))
  }

  const confirm = (answer: boolean) => vi.spyOn(window, 'confirm').mockReturnValue(answer)
  // Scenario REQ-WEB-012-S01 : les énoncés restent, tout le reste est effacé, historique compris
  it('garde l’énoncé et efface valeurs, candidats, exclusions et historique', () => {
    const ask = confirm(true)
    const game = show(Game.fromGivens(MAESTRO))
    const [a, b] = emptyCells(game)
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    play(b!, game.oracle.solution![b!]!)
    game.toggleCandidate(a!, game.board.candidates(a!)[0]!)
    expect(game.history.undoCount()).toBeGreaterThan(0)
    fireEvent.click(menuItem('Réinitialiser'))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(game.history.undoCount()).toBe(0)
    expect(game.history.redoCount()).toBe(0)
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
    for (let i = 0; i < 81; i++) {
      expect(game.board.value(i)).toBe(MAESTRO[i])
      expect(game.board.candidateMask(i)).toBe(0)
      expect(game.board.excludedMask(i)).toBe(0)
    }
    expect(screen.getByRole('status')).toHaveTextContent('Grille réinitialisée à l’énoncé initial. L’historique est effacé.')
  })
  // Scenario REQ-WEB-012-S02 : la réinitialisation ne se défait pas
  it('grise Annuler et Rétablir : la partie d’avant n’est plus récupérable', () => {
    confirm(true)
    const game = show(Game.fromGivens(MAESTRO))
    const [a] = emptyCells(game)
    play(a!, game.oracle.solution![a!]!)
    fireEvent.click(menuItem('Réinitialiser'))
    expect(game.board.value(a!)).toBeNull()
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rétablir' })).toBeDisabled()
  })
  // Scenario REQ-WEB-012-S03 : grille déjà à l'énoncé, sans confirmation
  it('annonce que la grille est déjà à son état initial, sans confirmation', () => {
    const ask = confirm(true)
    const game = show(Game.fromGivens(MAESTRO))
    fireEvent.click(menuItem('Réinitialiser'))
    expect(ask).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('La grille est déjà à son état initial.')
    expect(game.history.undoCount()).toBe(0)
  })
  // Scenario REQ-WEB-012-S05 : confirmation refusée
  it('ne change rien quand la confirmation est refusée', () => {
    const ask = confirm(false)
    const game = show(Game.fromGivens(MAESTRO))
    const [a] = emptyCells(game)
    play(a!, game.oracle.solution![a!]!)
    fireEvent.click(menuItem('Réinitialiser'))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(game.board.value(a!)).toBe(game.oracle.solution![a!])
    expect(game.history.undoCount()).toBe(1)
  })
  // Scenario REQ-WEB-012-S06 : historique seul à effacer
  it('vide l’historique même quand la grille est déjà revenue à l’énoncé par Annuler', () => {
    confirm(true)
    const game = show(Game.fromGivens(MAESTRO))
    const [a] = emptyCells(game)
    play(a!, game.oracle.solution![a!]!)
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(game.history.redoCount()).toBe(1)
    fireEvent.click(menuItem('Réinitialiser'))
    expect(game.history.redoCount()).toBe(0)
    expect(screen.getByRole('status')).toHaveTextContent('Grille réinitialisée à l’énoncé initial. L’historique est effacé.')
  })
  // Scenario REQ-WEB-012-S04 : les candidats retirés à la main reviennent à la Touche magique suivante
  it('oublie les candidats retirés à la main : la Touche magique les remet', () => {
    const game = show(Game.fromGivens(MAESTRO))
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    const target = emptyCells(game).find((c) => game.board.candidates(c).length > 2)!
    const digit = game.board.candidates(target)[0]!
    game.toggleCandidate(target, digit)
    expect(game.board.hasCandidate(target, digit)).toBe(false)
    confirm(true)
    fireEvent.click(menuItem('Réinitialiser'))
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    expect(game.board.hasCandidate(target, digit)).toBe(true)
  })
})
