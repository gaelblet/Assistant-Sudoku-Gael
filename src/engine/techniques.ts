// Indices des techniques de résolution : paires et triplets nus et cachés (REQ-WEB-015), portés de solver.py (Python v2.3).
import { type SudokuBoard, digitsOf } from './board'
import { HOUSES, type House, cellLabel } from './topology'

/** Identifiant d'une technique, celui de la version Python. */
export type TechniqueId = 'naked_pair' | 'hidden_pair' | 'naked_triple' | 'hidden_triple'

/** Un candidat à retirer d'une case. */
export interface Elimination {
  cell: number
  digit: number
}

/** Lien fort entre deux candidats d'un même chiffre dans une maison. */
export interface StrongLink {
  kind: 'strong'
  digit: number
  source: Elimination
  target: Elimination
  house: { kind: House['kind']; index: number }
}

/** Indice d'une technique : ce qu'il faut regarder (`focus`), ce qu'il faut retirer et pourquoi. */
export interface Hint {
  strategyId: TechniqueId
  title: string
  explanation: string
  focus: number[]
  eliminations: Elimination[]
  links: StrongLink[]
}

/** Techniques proposées à l'écran, dans l'ordre du moteur Python. */
export const TECHNIQUES: readonly { id: TechniqueId; name: string }[] = [
  { id: 'naked_pair', name: 'Naked Pair' },
  { id: 'hidden_pair', name: 'Hidden Pair' },
  { id: 'naked_triple', name: 'Naked Triple' },
  { id: 'hidden_triple', name: 'Hidden Triple' },
]

const HOUSE_NAMES = { row: 'ligne', col: 'colonne', box: 'bloc' } as const
const houseLabel = (house: House): string => `${HOUSE_NAMES[house.kind]} ${house.index + 1}`
const unique = <T>(items: readonly T[]): T[] => [...new Set(items)]
const list = (labels: readonly string[]): string => labels.join(', ')

/** Combinaisons de `size` éléments, dans l'ordre d'`itertools.combinations`. */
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

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

function strongLinks(house: House, cells: readonly [number, number], digits: readonly number[]): StrongLink[] {
  return digits.map((digit) => ({
    kind: 'strong',
    digit,
    source: { cell: cells[0], digit },
    target: { cell: cells[1], digit },
    house: { kind: house.kind, index: house.index },
  }))
}

/** Deux cases d'une maison qui n'ont que la même paire {a, b} : a et b sortent des autres cases (REQ-SOL-004). */
export function findNakedPair(board: SudokuBoard, digit?: number): Hint | null {
  for (const house of HOUSES) {
    const pool = house.cells.filter((cell) => board.value(cell) === null && board.candidates(cell).length === 2)
    for (const [c1, c2] of combinations(pool, 2) as [number, number][]) {
      const pair = board.candidateMask(c1)
      if (pair !== board.candidateMask(c2)) continue
      const [a, b] = digitsOf(pair) as [number, number]
      if (digit !== undefined && digit !== a && digit !== b) continue
      const eliminations: Elimination[] = []
      for (const other of house.cells) {
        if (other === c1 || other === c2) continue
        for (const d of [a, b]) if (board.hasCandidate(other, d)) eliminations.push({ cell: other, digit: d })
      }
      if (eliminations.length === 0) continue
      const targets = list(unique(eliminations.map((e) => cellLabel(e.cell))))
      return {
        strategyId: 'naked_pair',
        title: `Naked Pair {${a}, ${b}}`,
        explanation: `Naked Pair ({${a}, ${b}}) en ${cellLabel(c1)} et ${cellLabel(c2)} (${houseLabel(house)}) : éliminer ${a} et ${b} en ${targets}.`,
        focus: [c1, c2],
        eliminations,
        links: strongLinks(house, [c1, c2], [a, b]),
      }
    }
  }
  return null
}

/** Deux chiffres qui n'ont que les deux mêmes places dans une maison : les autres candidats de ces cases sortent (REQ-SOL-005). */
export function findHiddenPair(board: SudokuBoard, digit?: number): Hint | null {
  for (const house of HOUSES) {
    const unsolved = house.cells.filter((cell) => board.value(cell) === null)
    if (unsolved.length < 2) continue
    for (const [a, b] of combinations(DIGITS, 2) as [number, number][]) {
      if (digit !== undefined && digit !== a && digit !== b) continue
      const cellsA = unsolved.filter((cell) => board.hasCandidate(cell, a))
      const cellsB = unsolved.filter((cell) => board.hasCandidate(cell, b))
      if (cellsA.length !== 2 || cellsA[0] !== cellsB[0] || cellsA[1] !== cellsB[1] || cellsB.length !== 2) continue
      const [c1, c2] = [...cellsA].sort((x, y) => x - y) as [number, number]
      const eliminations: Elimination[] = []
      for (const cell of [c1, c2]) {
        for (const d of board.candidates(cell)) if (d !== a && d !== b) eliminations.push({ cell, digit: d })
      }
      if (eliminations.length === 0) continue
      const removed = list(eliminations.map((e) => `${e.digit} en ${cellLabel(e.cell)}`))
      return {
        strategyId: 'hidden_pair',
        title: `Hidden Pair {${a}, ${b}}`,
        explanation: `Hidden Pair ({${a}, ${b}}) en ${cellLabel(c1)} et ${cellLabel(c2)} (${houseLabel(house)}) : éliminer ${removed}.`,
        focus: [c1, c2],
        eliminations,
        links: strongLinks(house, [c1, c2], [a, b]),
      }
    }
  }
  return null
}

/** Trois cases d'une maison dont les candidats réunis sont trois chiffres : ils sortent des autres cases (REQ-SOL-006). */
export function findNakedTriple(board: SudokuBoard, digit?: number): Hint | null {
  for (const house of HOUSES) {
    const pool = house.cells.filter((cell) => {
      const count = board.candidates(cell).length
      return board.value(cell) === null && count >= 2 && count <= 3
    })
    for (const triple of combinations(pool, 3) as [number, number, number][]) {
      const union = triple.reduce((mask, cell) => mask | board.candidateMask(cell), 0)
      const digits = digitsOf(union)
      if (digits.length !== 3) continue
      const [a, b, c] = digits as [number, number, number]
      if (digit !== undefined && digit !== a && digit !== b && digit !== c) continue
      const eliminations: Elimination[] = []
      for (const other of house.cells) {
        if (triple.includes(other) || board.value(other) !== null) continue
        for (const d of digits) if (board.hasCandidate(other, d)) eliminations.push({ cell: other, digit: d })
      }
      if (eliminations.length === 0) continue
      const targets = list(unique(eliminations.map((e) => cellLabel(e.cell))))
      const [c1, c2, c3] = triple
      return {
        strategyId: 'naked_triple',
        title: `Naked Triple {${a}, ${b}, ${c}}`,
        explanation: `Naked Triple ({${a}, ${b}, ${c}}) en ${cellLabel(c1)}, ${cellLabel(c2)} et ${cellLabel(c3)} (${houseLabel(house)}) : éliminer ${a}, ${b} et ${c} en ${targets}.`,
        focus: [c1, c2, c3],
        eliminations,
        links: [],
      }
    }
  }
  return null
}

/** Trois chiffres confinés à trois cases d'une maison : les autres candidats de ces cases sortent (REQ-SOL-007). */
export function findHiddenTriple(board: SudokuBoard, digit?: number): Hint | null {
  for (const house of HOUSES) {
    const unsolved = house.cells.filter((cell) => board.value(cell) === null)
    if (unsolved.length < 3) continue
    for (const [a, b, c] of combinations(DIGITS, 3) as [number, number, number][]) {
      if (digit !== undefined && digit !== a && digit !== b && digit !== c) continue
      const places = [a, b, c].map((d) => unsolved.filter((cell) => board.hasCandidate(cell, d)))
      if (places.some((cells) => cells.length === 0)) continue
      const union = unique(places.flat())
      if (union.length !== 3) continue
      const [t1, t2, t3] = union.sort((x, y) => x - y) as [number, number, number]
      const eliminations: Elimination[] = []
      for (const cell of [t1, t2, t3]) {
        for (const d of board.candidates(cell)) if (d !== a && d !== b && d !== c) eliminations.push({ cell, digit: d })
      }
      if (eliminations.length === 0) continue
      const removed = list(eliminations.map((e) => `${e.digit} en ${cellLabel(e.cell)}`))
      return {
        strategyId: 'hidden_triple',
        title: `Hidden Triple {${a}, ${b}, ${c}}`,
        explanation: `Hidden Triple ({${a}, ${b}, ${c}}) en ${cellLabel(t1)}, ${cellLabel(t2)} et ${cellLabel(t3)} (${houseLabel(house)}) : éliminer ${removed}.`,
        focus: [t1, t2, t3],
        eliminations,
        links: [],
      }
    }
  }
  return null
}

const FINDERS: Record<TechniqueId, (board: SudokuBoard, digit?: number) => Hint | null> = {
  naked_pair: findNakedPair,
  hidden_pair: findHiddenPair,
  naked_triple: findNakedTriple,
  hidden_triple: findHiddenTriple,
}

/** Premier indice de la technique, ou null. `digit` ne retient que les groupes qui contiennent ce chiffre. */
export function findHint(board: SudokuBoard, id: TechniqueId, digit?: number): Hint | null {
  return FINDERS[id](board, digit)
}

/** Retire les candidats de l'indice (avec mémorisation de l'exclusion). Retourne le nombre de candidats retirés. */
export function applyHint(board: SudokuBoard, hint: Hint): number {
  let applied = 0
  for (const e of hint.eliminations) if (board.removeCandidate(e.cell, e.digit, { recordExclusion: true })) applied++
  return applied
}
