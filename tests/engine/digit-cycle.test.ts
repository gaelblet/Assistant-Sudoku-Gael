import { describe, expect, it } from 'vitest'
import { runDigitCycle } from '../../src/engine/evaluation'
import { DigitCycleCommand, HistoryStack } from '../../src/session/commands'
import { readFixture } from '../parity/format'
import { gridBoard, hashOf } from './helpers'

interface Run {
  grid: string
  steps: { phase: string; report?: { digits: number[][] } }[]
}
const runs = readFixture<Run[]>('engine-runs.json')
const firstPass = new Map(runs.map((r) => [r.grid, r.steps[0]!.report!.digits.slice(0, 9)]))

// Feature: Cycle d'évaluation d'un chiffre (REQ-SOL-014, tableau de suivi REQ-UI-007, repris par REQ-WEB-013)
describe('REQ-WEB-013 : cycle d’un chiffre', () => {
  // Scenario REQ-WEB-013-S01 : parité avec Python, chiffre par chiffre
  it.each([...firstPass.keys()])('rend les mêmes rapports que Python pour les chiffres 1 à 9 de %s', (name) => {
    const board = gridBoard(name)
    const reports = Array.from({ length: 9 }, (_, i) => runDigitCycle(board, i + 1, { boxLineReduction: false }))
    expect(reports.map((r) => [r.digit, r.added, r.pointing, r.hidden])).toEqual(firstPass.get(name))
    expect(reports.every((r) => r.placed.length === r.hidden)).toBe(true)
  })

  // Scenario REQ-WEB-013-S02 : un seul coup annulable, au libellé de Python ; sans effet, rien n'est empilé
  it('tient en une entrée d’historique au libellé de Python et n’empile rien quand il n’y a rien à faire', () => {
    const board = gridBoard('Grille96')
    const before = hashOf(board)
    const history = new HistoryStack()
    const command = new DigitCycleCommand(5)
    expect(command.label).toBe('Cycle candidats & singles (5)')
    expect(history.execute(command, board)).toBe(true)
    expect(command.report!.added).toBeGreaterThan(0)
    expect(history.undoCount()).toBe(1)
    expect(history.execute(new DigitCycleCommand(5), board)).toBe(false)
    expect(history.undoCount()).toBe(1)
    expect(history.undo(board)).toBe('Cycle candidats & singles (5)')
    expect(hashOf(board)).toBe(before)
  })

  // Scenario REQ-WEB-013-S06 : les candidats retirés à la main ne sont pas remis
  it('ne remet pas un candidat que le joueur a retiré', () => {
    const board = gridBoard('Maestro-45')
    runDigitCycle(board, 3)
    const cell = Array.from({ length: 81 }, (_, i) => i).find((i) => board.hasCandidate(i, 3))!
    board.removeCandidate(cell, 3)
    runDigitCycle(board, 3)
    expect(board.hasCandidate(cell, 3)).toBe(false)
  })
})
