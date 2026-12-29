// ALS-XZ (REQ-SOL-023, REQ-WEB-026), porté de ALSXZStrategy de Python v2.5.
import { type SudokuBoard, digitsOf } from './board'
import type { Hint } from './techniques'
import { CELLS, HOUSES, PEERS, cellLabel } from './topology'

/** Ensemble presque verrouillé : N cases vides d'une même maison dont les candidats réunis comptent N + 1 chiffres. */
interface AlmostLockedSet {
  cells: number[]
  digits: number[]
}

const MAX_SIZE = 4
/** Taille maximale des ensembles d'un ALS-XY-Wing : au-delà, les triplets d'ensembles sont trop nombreux. */
const XY_MAX_SIZE = 3
const ALL = (1n << 81n) - 1n
const bit = (cell: number): bigint => 1n << BigInt(cell)
const PEER_MASKS: bigint[] = PEERS.map((peers) => peers.reduce((mask, peer) => mask | bit(peer), 0n))

function popcount(mask: bigint): number {
  let n = 0
  for (let m = mask; m > 0n; m >>= 1n) if (m & 1n) n++
  return n
}

function combinations<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  const walk = (start: number, chosen: T[]) => {
    if (chosen.length === size) {
      out.push(chosen)
      return
    }
    for (let i = start; i < items.length; i++) walk(i + 1, [...chosen, items[i]!])
  }
  walk(0, [])
  return out
}

/** Tous les ALS de 1 à 4 cases, triés par première case, puis par taille, puis par cases. */
export function findAlmostLockedSets(board: SudokuBoard): AlmostLockedSet[] {
  const found = new Map<string, AlmostLockedSet>()
  for (const house of HOUSES) {
    const free = house.cells.filter((cell) => board.value(cell) === null && board.candidateMask(cell) !== 0)
    for (let size = 1; size <= Math.min(MAX_SIZE, free.length); size++) {
      for (const combo of combinations(free, size)) {
        const union = combo.reduce((mask, cell) => mask | board.candidateMask(cell), 0)
        const digits = digitsOf(union)
        if (digits.length !== size + 1) continue
        const cells = [...combo].sort((a, b) => a - b)
        const key = cells.join(',')
        if (!found.has(key)) found.set(key, { cells, digits })
      }
    }
  }
  return [...found.values()].sort((a, b) => {
    if (a.cells[0] !== b.cells[0]) return a.cells[0]! - b.cells[0]!
    if (a.cells.length !== b.cells.length) return a.cells.length - b.cells.length
    for (let i = 0; i < Math.min(a.cells.length, b.cells.length); i++) if (a.cells[i] !== b.cells[i]) return a.cells[i]! - b.cells[i]!
    return 0
  })
}

/**
 * ALS-XZ : deux ensembles presque verrouillés disjoints qui partagent un chiffre restreint X (chaque case à X de l'un voit chaque case à
 * X de l'autre) et un autre chiffre Z : Z est dans l'un des deux ensembles, donc éliminé des cases hors des ensembles qui voient
 * toutes les cases à Z des deux. Meilleure paire : le moins de cases au total, puis le plus d'éliminations. Le chiffre imposé est ignoré.
 */
export function findAlsXz(board: SudokuBoard): Hint | null {
  const sets = findAlmostLockedSets(board)
  if (sets.length < 2) return null
  const candidateMask: bigint[] = Array.from({ length: 10 }, () => 0n)
  for (let cell = 0; cell < CELLS; cell++) {
    if (board.value(cell) !== null) continue
    for (const d of board.candidates(cell)) candidateMask[d] = candidateMask[d]! | bit(cell)
  }
  const infos = sets.map((als) => {
    let cellsMask = 0n
    const reach = new Map<number, bigint>()
    for (const cell of als.cells) {
      cellsMask |= bit(cell)
      for (const d of board.candidates(cell)) reach.set(d, (reach.get(d) ?? ALL) & PEER_MASKS[cell]!)
    }
    return { als, cellsMask, reach }
  })
  let best: { size: number; negCount: number; a: AlmostLockedSet; b: AlmostLockedSet; x: number; z: number; mask: bigint } | null = null
  for (let i = 0; i < infos.length; i++) {
    const a = infos[i]!
    for (let j = i + 1; j < infos.length; j++) {
      const b = infos[j]!
      if (a.cellsMask & b.cellsMask) continue
      const common = a.als.digits.filter((d) => b.als.digits.includes(d))
      if (common.length < 2) continue
      for (const x of common) {
        const bXCells = b.als.cells.filter((cell) => board.hasCandidate(cell, x)).reduce((mask, cell) => mask | bit(cell), 0n)
        if (bXCells & (ALL ^ a.reach.get(x)!)) continue
        for (const z of common) {
          if (z === x) continue
          const mask = candidateMask[z]! & a.reach.get(z)! & b.reach.get(z)! & (ALL ^ (a.cellsMask | b.cellsMask))
          if (mask === 0n) continue
          const size = a.als.cells.length + b.als.cells.length
          const negCount = -popcount(mask)
          if (best === null || size < best.size || (size === best.size && negCount < best.negCount)) {
            best = { size, negCount, a: a.als, b: b.als, x, z, mask }
          }
        }
      }
    }
  }
  if (best === null) return null
  const { a, b, x, z, mask } = best
  const targets = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => (mask >> BigInt(cell)) & 1n)
  const label = (als: AlmostLockedSet) => als.cells.map(cellLabel).join(', ')
  const reason = targets.length === 1 ? `ce candidat voit tous les ${z} des deux ensembles` : `ces candidats voient tous les ${z} des deux ensembles`
  return {
    strategyId: 'als_xz',
    title: `ALS-XZ (${a.cells.length}+${b.cells.length} cases)`,
    explanation: `ALS-XZ : ALS ${label(a)} (${a.digits.join(', ')}) et ALS ${label(b)} (${b.digits.join(', ')}) ; le ${x} est restreint, donc le ${z} est dans l'un des deux ensembles → éliminer ${targets.map((cell) => `${z}@${cellLabel(cell)}`).join(', ')}, car ${reason}.`,
    focus: [...a.cells, ...b.cells],
    placements: [],
    eliminations: targets.map((cell) => ({ cell, digit: z })),
    links: [],
  }
}

/**
 * ALS-XY-Wing (propre à la version web, absent de Python) : trois ensembles presque verrouillés disjoints A, B et C ; A et B ont un
 * chiffre restreint commun X, B et C un chiffre restreint commun Y différent de X ; A et C ont un chiffre commun Z différent de X et
 * de Y. Si Z était faux dans A et dans C, A aurait X, donc B n'aurait pas X et aurait Y, donc C n'aurait pas Y, et il lui manquerait
 * deux chiffres (Y et Z) : c'est impossible. Z est donc dans A ou dans C, et sort des cases hors des trois ensembles qui voient tous
 * les Z de A et de C. Le meilleur indice a le moins de cases, puis le plus d'éliminations. Le chiffre imposé est ignoré.
 */
export function findAlsXyWing(board: SudokuBoard): Hint | null {
  const sets = findAlmostLockedSets(board).filter((als) => als.cells.length <= XY_MAX_SIZE)
  if (sets.length < 3) return null
  const candidateMask: bigint[] = Array.from({ length: 10 }, () => 0n)
  for (let cell = 0; cell < CELLS; cell++) {
    if (board.value(cell) !== null) continue
    for (const d of board.candidates(cell)) candidateMask[d] = candidateMask[d]! | bit(cell)
  }
  const infos = sets.map((als) => {
    let cellsMask = 0n
    const reach = new Map<number, bigint>()
    const holders = new Map<number, bigint>()
    for (const cell of als.cells) {
      cellsMask |= bit(cell)
      for (const d of board.candidates(cell)) {
        reach.set(d, (reach.get(d) ?? ALL) & PEER_MASKS[cell]!)
        holders.set(d, (holders.get(d) ?? 0n) | bit(cell))
      }
    }
    return { als, cellsMask, reach, holders }
  })
  type Info = (typeof infos)[number]
  /** Ensembles disjoints de `of` qui ont avec lui le chiffre restreint `x`. */
  const linked = (of: Info, x: number): Info[] =>
    infos.filter(
      (other) =>
        other !== of &&
        !(other.cellsMask & of.cellsMask) &&
        other.holders.has(x) &&
        !(other.holders.get(x)! & (ALL ^ of.reach.get(x)!)),
    )
  let best: { size: number; negCount: number; a: Info; b: Info; c: Info; x: number; y: number; z: number; mask: bigint } | null = null
  for (const b of infos) {
    const byDigit = new Map<number, Info[]>()
    for (const x of b.als.digits) byDigit.set(x, linked(b, x))
    for (const x of b.als.digits) {
      for (const y of b.als.digits) {
        if (y === x) continue
        for (const a of byDigit.get(x)!) {
          for (const c of byDigit.get(y)!) {
            if (a === c || a.cellsMask & c.cellsMask) continue
            for (const z of a.als.digits) {
              if (z === x || z === y || !c.als.digits.includes(z)) continue
              const mask = candidateMask[z]! & a.reach.get(z)! & c.reach.get(z)! & (ALL ^ (a.cellsMask | b.cellsMask | c.cellsMask))
              if (mask === 0n) continue
              const size = a.als.cells.length + b.als.cells.length + c.als.cells.length
              const negCount = -popcount(mask)
              if (best === null || size < best.size || (size === best.size && negCount < best.negCount)) {
                best = { size, negCount, a, b, c, x, y, z, mask }
              }
            }
          }
        }
      }
    }
  }
  if (best === null) return null
  const { a, b, c, x, y, z, mask } = best
  const targets = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => (mask >> BigInt(cell)) & 1n)
  const label = (info: { als: AlmostLockedSet }) => `${info.als.cells.map(cellLabel).join(', ')} (${info.als.digits.join(', ')})`
  const reason = targets.length === 1 ? `ce candidat voit tous les ${z} des ensembles A et C` : `ces candidats voient tous les ${z} des ensembles A et C`
  return {
    strategyId: 'als_xy_wing',
    title: `ALS-XY-Wing (${a.als.cells.length}+${b.als.cells.length}+${c.als.cells.length} cases)`,
    explanation: `ALS-XY-Wing : A ${label(a)}, B ${label(b)}, C ${label(c)} ; le ${x} est restreint entre A et B, le ${y} entre B et C, donc le ${z} est dans A ou dans C → éliminer ${targets.map((cell) => `${z}@${cellLabel(cell)}`).join(', ')}, car ${reason}.`,
    focus: [...a.als.cells, ...b.als.cells, ...c.als.cells],
    placements: [],
    eliminations: targets.map((cell) => ({ cell, digit: z })),
    links: [],
  }
}
