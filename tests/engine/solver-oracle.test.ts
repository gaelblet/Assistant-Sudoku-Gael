import { describe, expect, it } from 'vitest'
import { solveUnique } from '../../src/engine/backtracking'
import { ValidationOracle } from '../../src/engine/oracle'
import { readFixture } from '../parity/format'
import type { GridFixture } from './helpers'

const grids = readFixture<GridFixture[]>('grids.json')

// Feature: Solution de référence et oracle (REQ-SOL-016, repris par REQ-WEB-004)
describe('REQ-WEB-004 : solveur et oracle', () => {
  // Scenario REQ-WEB-004-S09 : solutions de la fixture grids
  it.each(grids.map((g) => [g.name, g] as const))('résout %s comme Python', (_name, grid) => {
    const solution = solveUnique(grid.givens)
    expect(solution).toEqual(grid.solution)
    expect(new ValidationOracle(solution).isActive()).toBe(grid.oracle_active)
  })

  // Scenario REQ-WEB-004-S10 : contrôles de l'oracle
  it.each(grids.map((g) => [g.name, g] as const))('rend les mêmes verdicts que Python pour %s', (_name, grid) => {
    const oracle = new ValidationOracle(solveUnique(grid.givens))
    for (const [cell, digit, placementOk, eliminationOk] of grid.oracle_checks) {
      expect(oracle.checkPlacement(cell, digit), `pose ${digit} en ${cell}`).toBe(placementOk)
      expect(oracle.checkElimination(cell, digit), `élimination ${digit} en ${cell}`).toBe(eliminationOk)
    }
  })

  // Scenario REQ-WEB-004-S11 : oracle inactif → tout est accepté
  it("accepte tout quand la grille a plusieurs solutions", () => {
    const grid = grids.find((g) => g.case === 'multiple')!
    const oracle = new ValidationOracle(solveUnique(grid.givens))
    expect(oracle.isActive()).toBe(false)
    expect(oracle.checkPlacement(0, 1)).toBe(true)
    expect(oracle.checkElimination(0, 1)).toBe(true)
  })
})
