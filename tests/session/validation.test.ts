import { describe, expect, it } from 'vitest'
import { HistoryStack } from '../../src/session/commands'
import { Game, givensOf } from '../../src/session/game'
import { saveGame } from '../../src/session/storage'
import { findFirstError, wrongCells } from '../../src/session/validation'
import { gridFixture } from '../engine/helpers'

const newGame = () => Game.fromGivens(gridFixture('Maestro-45').givens)
const solutionOf = (game: Game) => game.oracle.solution!
const emptyCells = (game: Game) => Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.value(i) === null)
const wrongDigit = (game: Game, cell: number) => (solutionOf(game)[cell]! % 9) + 1

// Feature: Signalement des erreurs du joueur (REQ-UI-011, repris par REQ-WEB-011)
describe('REQ-WEB-011 : cases fausses', () => {
  // Scenario REQ-WEB-011-S04 : un chiffre faux posé est détecté, un bon chiffre non
  it('signale un chiffre faux et ignore un chiffre juste', () => {
    const game = newGame()
    const [a, b] = emptyCells(game)
    game.placeDigit(a!, wrongDigit(game, a!))
    game.placeDigit(b!, solutionOf(game)[b!]!)
    expect([...wrongCells(game.board, game.oracle)]).toEqual([a])
  })

  // Scenario REQ-WEB-011-S07 : énoncés et candidats ne sont jamais signalés
  it('ne signale ni les énoncés ni les candidats', () => {
    const game = newGame()
    game.magic()
    const [cell] = emptyCells(game)
    game.toggleCandidate(cell!, solutionOf(game)[cell!]!) // candidat solution retiré : pas une case fausse
    expect(wrongCells(game.board, game.oracle).size).toBe(0)
    expect(givensOf(game.board).filter((d) => d !== null).length).toBeGreaterThan(0)
  })

  // Scenario REQ-WEB-011-S02 : sans solution unique, rien n'est signalé
  it('ne signale rien quand la grille n’a pas une solution unique', () => {
    const game = Game.fromGivens([5, ...Array.from({ length: 80 }, () => null)])
    expect(game.oracle.isActive()).toBe(false)
    game.placeDigit(40, 5)
    expect(wrongCells(game.board, game.oracle).size).toBe(0)
    expect(findFirstError(game.board, game.history, game.oracle).message).toMatch(/indisponible/)
  })
})

describe('REQ-WEB-011 : où est mon erreur ?', () => {
  // Scenario REQ-WEB-011-S12 : première erreur, dans l'ordre des coups
  it('sélectionne la première erreur dans l’ordre des coups, avec le chiffre posé et attendu', () => {
    const game = newGame()
    const [first, , third] = emptyCells(game)
    const late = emptyCells(game).at(-1)!
    game.placeDigit(late, wrongDigit(game, late)) // posée en premier, mais en dernière case
    game.placeDigit(first!, wrongDigit(game, first!))
    game.placeDigit(third!, solutionOf(game)[third!]!)
    const report = findFirstError(game.board, game.history, game.oracle)
    expect(report.cell).toBe(late)
    expect(report.message).toMatch(new RegExp(`^Première erreur : ${wrongDigit(game, late)} en L\\dC\\d \\(attendu : ${solutionOf(game)[late]}\\)\\.$`))
  })

  // Scenario REQ-WEB-011-S13 : erreur déjà corrigée
  it('saute une erreur déjà corrigée', () => {
    const game = newGame()
    const [cell] = emptyCells(game)
    game.placeDigit(cell!, wrongDigit(game, cell!))
    game.placeDigit(cell!, solutionOf(game)[cell!]!)
    expect(findFirstError(game.board, game.history, game.oracle)).toEqual({
      cell: null,
      message: 'Aucune erreur détectée dans la partie en cours.',
      found: false,
    })
  })

  // Scenario REQ-WEB-011-S09 : erreur absente du journal
  it('trouve quand même un chiffre faux sans entrée dans l’historique, par ordre de cases', () => {
    const base = newGame()
    const [a, b] = emptyCells(base)
    base.placeDigit(b!, wrongDigit(base, b!))
    base.placeDigit(a!, wrongDigit(base, a!))
    const text = saveGame(base.board, new HistoryStack())
    const loaded = Game.fromText(text)
    expect(loaded.history.undoCount()).toBe(0)
    const report = loaded.findFirstError()
    expect(report.cell).toBe(a)
    expect(report.message).toMatch(/^Erreur : \d en L\dC\d \(attendu : \d\)\.$/)
  })

  // Scenario REQ-WEB-011-S10 : aucune erreur
  it('annonce qu’il n’y a aucune erreur', () => {
    const game = newGame()
    const [cell] = emptyCells(game)
    game.placeDigit(cell!, solutionOf(game)[cell!]!)
    expect(game.findFirstError()).toEqual({ cell: null, message: 'Aucune erreur détectée dans la partie en cours.', found: false })
  })

  // Scenario REQ-WEB-011-S11 : élimination fautive
  it('signale un candidat solution retiré, sans sélectionner de case', () => {
    const game = newGame()
    game.magic()
    const cell = emptyCells(game).find((c) => game.board.hasCandidate(c, solutionOf(game)[c]!))!
    const digit = solutionOf(game)[cell]!
    game.toggleCandidate(cell, digit)
    const report = game.findFirstError()
    expect(report.cell).toBeNull()
    expect(report.message).toMatch(new RegExp(`^Élimination fautive : candidat ${digit} retiré de L\\dC\\d \\(c'est la solution de cette case\\)\\.$`))
  })

  // Scenario REQ-WEB-011-S14 : la recherche ne modifie ni la grille ni l'historique
  it('ne modifie ni la grille ni l’historique', () => {
    const game = newGame()
    const [cell] = emptyCells(game)
    game.placeDigit(cell!, wrongDigit(game, cell!))
    const before = game.autosaveText()
    game.findFirstError()
    game.wrongCells()
    expect(game.autosaveText()).toBe(before)
  })
})
