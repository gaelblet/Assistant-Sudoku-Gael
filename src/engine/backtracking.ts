import { CELLS, PEERS } from './topology'

export type SolveStatus = 'unique' | 'none' | 'multiple'

export interface SolveInfo {
  status: SolveStatus
  /** Solution (81 chiffres) quand elle est unique, sinon null. */
  solution: number[] | null
}

/**
 * Solveur complet par retour arrière, avec choix de la case aux moins de possibilités (MRV).
 * Distingue zéro solution (ou conflit), solution unique et plusieurs solutions. S'arrête dès la deuxième solution.
 */
export function solveInfo(values: readonly (number | null)[]): SolveInfo {
  const grid = Array.from({ length: CELLS }, (_, i) => values[i] ?? 0)
  for (let cell = 0; cell < CELLS; cell++) {
    if (grid[cell] === 0) continue
    for (const peer of PEERS[cell]!) if (grid[peer] === grid[cell]) return { status: 'none', solution: null }
  }
  const solutions: number[][] = []
  backtrack(grid, solutions)
  if (solutions.length === 1) return { status: 'unique', solution: solutions[0]! }
  return { status: solutions.length === 0 ? 'none' : 'multiple', solution: null }
}

/** Solution unique (81 chiffres), ou null s'il y a zéro solution, plusieurs solutions ou un conflit. */
export function solveUnique(values: readonly (number | null)[]): number[] | null {
  return solveInfo(values).solution
}

function legalMask(grid: number[], cell: number): number {
  let used = 0
  for (const peer of PEERS[cell]!) if (grid[peer] !== 0) used |= 1 << (grid[peer]! - 1)
  return ~used & 0x1ff
}

function popcount(mask: number): number {
  let n = 0
  for (let m = mask; m; m &= m - 1) n++
  return n
}

function backtrack(grid: number[], solutions: number[][]): void {
  if (solutions.length >= 2) return
  let bestCell = -1
  let bestMask = 0
  let bestCount = 10
  for (let cell = 0; cell < CELLS; cell++) {
    if (grid[cell] !== 0) continue
    const mask = legalMask(grid, cell)
    if (mask === 0) return
    const count = popcount(mask)
    if (count < bestCount) {
      bestCount = count
      bestCell = cell
      bestMask = mask
      if (count === 1) break
    }
  }
  if (bestCell === -1) {
    solutions.push([...grid])
    return
  }
  for (let digit = 1; digit <= 9; digit++) {
    if (!(bestMask & (1 << (digit - 1)))) continue
    grid[bestCell] = digit
    backtrack(grid, solutions)
    grid[bestCell] = 0
    if (solutions.length >= 2) return
  }
}
