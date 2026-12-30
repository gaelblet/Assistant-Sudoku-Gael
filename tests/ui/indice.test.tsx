// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { runFullEvaluation } from '../../src/engine/evaluation'
import { findHint } from '../../src/engine/techniques'
import { advise } from '../../src/session/advice'
import { Game } from '../../src/session/game'
import { GameScreen } from '../../src/ui/GameScreen'
import { decodeBoard, gridFixture } from '../engine/helpers'
import { type EncodedBoard, type PositionFixture, readFixture } from '../parity/format'

const MAESTRO = gridFixture('Maestro-45')
const solution = MAESTRO.solution!
const hintButton = () => screen.getByRole('button', { name: 'Indice ?' })
const list = () => screen.getByRole('combobox', { name: 'Technique' })
const cell = (index: number) => document.querySelector(`[data-cell="${index}"]`) as HTMLElement
const wrongDigit = (index: number) => (solution[index]! % 9) + 1

function show(game: Game) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}
const evaluated = (): Game => {
  const game = Game.fromGivens(MAESTRO.givens)
  game.magic()
  return game
}
const emptyCells = (game: Game) => Array.from({ length: 81 }, (_, i) => i).filter((i) => game.board.value(i) === null)

const noErrorReport = { cell: null, message: 'Aucune erreur détectée dans la partie en cours.', found: false }
/** Jeu sur une position de la fixture dont le conseil est la technique voulue. */
function gameAdvising(wanted: (technique: string) => boolean): { game: Game; technique: string } {
  for (const p of readFixture<PositionFixture[]>('positions.json')) {
    const board = decodeBoard(p.board as EncodedBoard)
    const advice = advise(board, noErrorReport)
    if (advice.kind !== 'technique' || !wanted(advice.technique)) continue
    const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
    game.board.restore(board.snapshot())
    return { game, technique: advice.technique }
  }
  throw new Error('Aucune position de la fixture ne convient')
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Demander un indice (REQ-WEB-033)
describe('REQ-WEB-033 : bouton « Indice ? »', () => {
  // Scenario REQ-WEB-033-S01
  it('remplace « Où est mon erreur ? » et reste actif sans solution unique', () => {
    show(Game.fromGivens([5, ...Array.from({ length: 80 }, () => null)]))
    expect(hintButton()).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Où est mon erreur ?' })).toBeNull()
  })

  // Scenario REQ-WEB-033-S02
  it('signale un chiffre faux, sélectionne la case, sans rien modifier', () => {
    const game = evaluated()
    const [target] = emptyCells(game)
    game.placeDigit(target!, wrongDigit(target!))
    show(game)
    const undoBefore = game.history.undoCount()
    fireEvent.click(hintButton())
    expect(cell(target!)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(`Première erreur : ${wrongDigit(target!)} en`)
    expect(screen.getByRole('status')).toHaveTextContent(`(attendu : ${solution[target!]})`)
    expect(game.history.undoCount()).toBe(undoBefore)
  })

  // Scenario REQ-WEB-033-S03
  it('signale un candidat solution retiré à tort', () => {
    const game = evaluated()
    const target = emptyCells(game).find((c) => game.board.hasCandidate(c, solution[c]!))!
    game.toggleCandidate(target, solution[target]!)
    show(game)
    fireEvent.click(hintButton())
    expect(screen.getByRole('status')).toHaveTextContent(/^Élimination fautive : candidat \d retiré de L\dC\d/)
  })

  // Scenario REQ-WEB-033-S04
  it('conseille la Touche magique quand les candidats ne sont pas à jour', () => {
    const game = show(Game.fromGivens(MAESTRO.givens))
    const before = JSON.stringify(game.board.snapshot())
    fireEvent.click(hintButton())
    expect(screen.getByRole('status')).toHaveTextContent('Indice : les candidats ne sont pas à jour')
    expect(screen.getByRole('status')).toHaveTextContent('Touche magique')
    expect(JSON.stringify(game.board.snapshot())).toBe(before)
    expect(game.history.undoCount()).toBe(0)
  })

  // Scenario REQ-WEB-033-S05
  it('conseille la technique la plus simple et la prépositionne dans la liste', () => {
    const { game, technique } = gameAdvising((t) => t !== 'hidden_single' && t !== 'naked_single')
    show(game)
    const before = JSON.stringify(game.board.snapshot())
    fireEvent.click(hintButton())
    expect(list()).toHaveValue(technique)
    expect(screen.getByRole('status')).toHaveTextContent('Indice :')
    expect(screen.getByRole('status')).toHaveTextContent('touchez Chercher')
    expect(JSON.stringify(game.board.snapshot())).toBe(before)
    expect(game.history.undoCount()).toBe(0)
    expect(screen.getByRole('button', { name: 'Valider le coup' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Chercher' }))
    expect(screen.getByRole('button', { name: 'Valider le coup' })).toBeEnabled()
  })
})

describe('REQ-WEB-033 : conseil de la prochaine action', () => {
  const board = (cells: Record<number, number[]>): SudokuBoard => {
    const b = new SudokuBoard()
    for (const [c, digits] of Object.entries(cells)) for (const d of digits) b.addCandidate(Number(c), d, { force: true })
    return b
  }
  const noError = { cell: null, message: 'Aucune erreur détectée dans la partie en cours.', found: false }

  // Scenario REQ-WEB-033-S06 : le conseil n'est pas la Touche magique, même si celle-ci poserait des hidden singles
  it('conseille un hidden single en attente plutôt que la Touche magique', () => {
    let seen = 0
    for (const p of readFixture<PositionFixture[]>('positions.json')) {
      const b = decodeBoard(p.board as EncodedBoard)
      if (findHint(b, 'hidden_single') === null) continue
      const advice = advise(b, noError)
      if (advice.kind === 'evaluate') continue
      expect(advice).toMatchObject({ kind: 'technique', technique: 'hidden_single' })
      seen++
    }
    expect(seen).toBeGreaterThan(5)
  })

  // Scenario REQ-WEB-033-S07
  it('dit qu’aucune technique ne permet d’avancer', () => {
    const b = new SudokuBoard()
    for (let d = 1; d <= 9; d++) b.populateCandidatesForDigit(d)
    expect(advise(b, noError)).toEqual({ kind: 'none', message: 'Indice : aucune technique disponible ne permet d’avancer.' })
  })

  // Scenario REQ-WEB-033-S08
  it('dit que la grille est complète', () => {
    const b = new SudokuBoard()
    solution.forEach((d, c) => b.setValue(c, d, { given: true }))
    expect(advise(b, noError)).toEqual({ kind: 'complete', message: 'La grille est complète.' })
  })

  // Scenario REQ-WEB-033-S11
  it('évalue une copie sans poser de hidden singles', () => {
    const b = new SudokuBoard()
    MAESTRO.givens.forEach((d, c) => {
      if (d !== null) b.setValue(c, d, { given: true })
    })
    const withSingles = new SudokuBoard()
    withSingles.restore(b.snapshot())
    runFullEvaluation(withSingles)
    const without = new SudokuBoard()
    without.restore(b.snapshot())
    const report = runFullEvaluation(without, { hiddenSingles: false })
    expect(report.hidden).toBe(0)
    expect(report.added).toBeGreaterThan(0)
    const placed = (x: SudokuBoard) => Array.from({ length: 81 }, (_, i) => x.value(i)).filter((v) => v !== null).length
    expect(placed(without)).toBe(placed(b))
    expect(placed(withSingles)).toBeGreaterThan(placed(b))
    expect(board({ 0: [1] }).candidates(0)).toEqual([1])
  })
})

describe('REQ-WEB-033 : à l’écran', () => {
  // Scenario REQ-WEB-033-S09
  it('conseille quand même une technique sans solution unique', () => {
    const game = Game.fromGivens([5, ...Array.from({ length: 80 }, () => null)])
    show(game)
    fireEvent.click(hintButton())
    expect(screen.getByRole('status')).not.toHaveTextContent(/erreur/i)
    expect(screen.getByRole('status')).toHaveTextContent('Indice :')
  })

  // Scenario REQ-WEB-033-S10
  it('efface l’indice de technique affiché', () => {
    const game = evaluated()
    show(game)
    fireEvent.change(list(), { target: { value: 'hidden_single' } })
    fireEvent.click(screen.getByRole('button', { name: 'Chercher' }))
    fireEvent.click(hintButton())
    expect(screen.getByRole('button', { name: 'Valider le coup' })).toBeDisabled()
    expect(document.querySelector('[data-hint]')).toBeNull()
  })
})
