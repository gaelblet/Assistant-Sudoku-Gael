// Indices des techniques de résolution : paires et triplets nus et cachés (REQ-WEB-015), portés de solver.py (Python v2.3).
import { type SudokuBoard, digitsOf } from './board'
import { findAic, findGroupedAic } from './aic'
import { findAlsXyWing, findAlsXz } from './als'
import { findSueDeCoq } from './sue-de-coq'
import type { Placement } from './singles'
import { CELLS, HOUSES, type House, PEERS, boxOf, cellLabel, colOf, rowOf } from './topology'

/** Identifiant d'une technique, celui de la version Python. */
export type TechniqueId =
  | 'hidden_single'
  | 'naked_single'
  | 'naked_pair'
  | 'hidden_pair'
  | 'naked_triple'
  | 'hidden_triple'
  | 'x_wing'
  | 'xy_wing'
  | 'xyz_wing'
  | 'x_chain'
  | 'swordfish'
  | 'sashimi_x_wing'
  | 'unique_rectangle'
  | 'hidden_rectangle'
  | 'bug_plus_one'
  | 'sue_de_coq'
  | 'als_xz'
  | 'als_xy_wing'
  | 'aic'
  | 'grouped_aic'

/** Un candidat à retirer d'une case. */
export interface Elimination {
  cell: number
  digit: number
}

/** Lien entre deux candidats d'un même chiffre : fort (dans une maison) ou faible (sans maison dans les chaînes). */
export interface HintLink {
  kind: 'strong' | 'weak'
  digit: number
  source: Elimination
  target: Elimination
  house: { kind: House['kind']; index: number } | null
  /** Cases du nœud source ou cible quand c'est un groupe de plusieurs cases (AIC groupée) ; `source` et `target` désignent alors la première. */
  sourceCells?: number[]
  targetCells?: number[]
}

/** Indice d'une technique : ce qu'il faut regarder (`focus`), ce qu'il faut retirer et pourquoi. */
export interface Hint {
  strategyId: TechniqueId
  title: string
  explanation: string
  focus: number[]
  /** Chiffres à poser (BUG+1), avant les éliminations. */
  placements: Placement[]
  eliminations: Elimination[]
  links: HintLink[]
  /** Chiffre que l'indice concerne (poissons, chaînes) : mis en évidence dans les cases de l'indice. Propre à la version web. */
  digit?: number
  /** Liens à tracer en plus de `links` (poissons) ; ils ne font pas partie de l'indice exporté par Python. Propre à la version web. */
  visualLinks?: HintLink[]
}

/** Techniques proposées à l'écran, de la plus simple à la plus complexe (ordre du moteur Python). */
export const TECHNIQUES: readonly { id: TechniqueId; name: string }[] = [
  { id: 'hidden_single', name: 'Hidden Single' },
  { id: 'naked_single', name: 'Naked Single' },
  { id: 'naked_pair', name: 'Naked Pair' },
  { id: 'hidden_pair', name: 'Hidden Pair' },
  { id: 'naked_triple', name: 'Naked Triple' },
  { id: 'hidden_triple', name: 'Hidden Triple' },
  { id: 'x_wing', name: 'X-Wing' },
  { id: 'xy_wing', name: 'XY-Wing' },
  { id: 'xyz_wing', name: 'XYZ-Wing' },
  { id: 'x_chain', name: 'X-Chain' },
  { id: 'swordfish', name: 'Swordfish' },
  { id: 'sashimi_x_wing', name: 'Sashimi X-Wing' },
  { id: 'unique_rectangle', name: 'Unique Rectangle' },
  { id: 'hidden_rectangle', name: 'Hidden Rectangle' },
  { id: 'bug_plus_one', name: 'BUG+1' },
  { id: 'sue_de_coq', name: 'Sue de Coq' },
  { id: 'als_xz', name: 'ALS-XZ' },
  { id: 'als_xy_wing', name: 'ALS-XY-Wing' },
  { id: 'aic', name: 'AIC' },
  { id: 'grouped_aic', name: 'AIC groupée' },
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

function strongLinks(house: House, cells: readonly [number, number], digits: readonly number[]): HintLink[] {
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
        placements: [],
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
        placements: [],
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
        placements: [],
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
        placements: [],
        eliminations,
        links: [],
      }
    }
  }
  return null
}

const popcount = (mask: number): number => digitsOf(mask).length
const sameCells = (x: readonly number[], y: readonly number[]): boolean => x.length === y.length && x.every((c, i) => c === y[i])
const houseOf = (kind: 'row' | 'col', index: number): House => HOUSES.find((h) => h.kind === kind && h.index === index)!
const pairs = (n: number): [number, number][] => combinations(Array.from({ length: n }, (_, i) => i), 2) as [number, number][]

/**
 * Unique Rectangle de type 1 et 2 sur un rectangle qui occupe deux blocs (REQ-SOL-011, REQ-SOL-012). Suppose que la grille a une
 * solution unique : un rectangle dont les quatre cases se réduisent à la même paire donnerait deux solutions.
 */
export function findUniqueRectangleTypes12(board: SudokuBoard, digit?: number): Hint | null {
  for (const [r1, r2] of pairs(9)) {
    for (const [k1, k2] of pairs(9)) {
      const rect = [r1 * 9 + k1, r1 * 9 + k2, r2 * 9 + k1, r2 * 9 + k2]
      if (rect.some((cell) => board.value(cell) !== null || board.candidateMask(cell) === 0)) continue
      if (new Set(rect.map(boxOf)).size !== 2) continue
      const common = rect.reduce((mask, cell) => mask & board.candidateMask(cell), 0x1ff)
      if (popcount(common) < 2) continue
      for (const [a, b] of combinations(digitsOf(common), 2) as [number, number][]) {
        if (digit !== undefined && digit !== a && digit !== b) continue
        const pair = (1 << (a - 1)) | (1 << (b - 1))
        const extra = rect.filter((cell) => board.candidateMask(cell) !== pair)
        const coords = list(rect.map(cellLabel))
        if (extra.length === 1) {
          const target = extra[0]!
          const eliminations = [a, b].filter((d) => board.hasCandidate(target, d)).map((d) => ({ cell: target, digit: d }))
          if (eliminations.length > 0) {
            return {
              strategyId: 'unique_rectangle',
              title: `Unique Rectangle Type 1 {${a}, ${b}}`,
              explanation: `Unique Rectangle Type 1 ({${a}, ${b}}) sur [${coords}] : éliminer ${a} et ${b} en ${cellLabel(target)}.`,
              focus: rect,
              placements: [],
              eliminations,
              links: [],
            }
          }
        }
        if (extra.length === 2) {
          const diff0 = board.candidateMask(extra[0]!) & ~pair
          const diff1 = board.candidateMask(extra[1]!) & ~pair
          if (popcount(diff0) === 1 && diff0 === diff1) {
            const d = digitsOf(diff0)[0]!
            const eliminations = PEERS[extra[0]!]!.filter(
              (peer) => PEERS[extra[1]!]!.includes(peer) && !rect.includes(peer) && board.hasCandidate(peer, d),
            ).map((peer) => ({ cell: peer, digit: d }))
            if (eliminations.length > 0) {
              const targets = list(unique(eliminations.map((e) => cellLabel(e.cell))))
              return {
                strategyId: 'unique_rectangle',
                title: `Unique Rectangle Type 2 {${a}, ${b}}`,
                explanation: `Unique Rectangle Type 2 ({${a}, ${b}}, extra ${d}) sur [${coords}] : éliminer ${d} en ${targets}.`,
                focus: rect,
                placements: [],
                eliminations,
                links: [],
              }
            }
          }
        }
      }
    }
  }
  return null
}

/**
 * Unique Rectangle de type 4 (REQ-WEB-030, propre à la version web) : deux cases du rectangle (le « sol ») n'ont que la paire {a, b}, les
 * deux autres (le « toit ») ont a, b et d'autres candidats et partagent une maison où a n'a pas d'autre place que ces deux cases. L'une des
 * deux porte a ; si l'autre portait b, le rectangle serait mortel (deux solutions) : b est retiré des deux cases du toit. Suppose une
 * solution unique. Parcours des rectangles comme Python.
 */
export function findUniqueRectangleType4(board: SudokuBoard, digit?: number): Hint | null {
  for (const [r1, r2] of pairs(9)) {
    for (const [k1, k2] of pairs(9)) {
      const rect = [r1 * 9 + k1, r1 * 9 + k2, r2 * 9 + k1, r2 * 9 + k2]
      if (rect.some((cell) => board.value(cell) !== null || board.candidateMask(cell) === 0)) continue
      if (new Set(rect.map(boxOf)).size !== 2) continue
      const common = rect.reduce((mask, cell) => mask & board.candidateMask(cell), 0x1ff)
      if (popcount(common) < 2) continue
      for (const [a, b] of combinations(digitsOf(common), 2) as [number, number][]) {
        if (digit !== undefined && digit !== a && digit !== b) continue
        const pair = (1 << (a - 1)) | (1 << (b - 1))
        const floor = rect.filter((cell) => board.candidateMask(cell) === pair)
        if (floor.length !== 2) continue
        const roof = rect.filter((cell) => board.candidateMask(cell) !== pair) as [number, number]
        for (const house of HOUSES) {
          if (!roof.every((cell) => house.cells.includes(cell))) continue
          for (const [conjugate, other] of [[a, b], [b, a]] as const) {
            const places = house.cells.filter((cell) => board.hasCandidate(cell, conjugate))
            if (places.length !== 2 || !roof.every((cell) => places.includes(cell))) continue
            const eliminations = roof.filter((cell) => board.hasCandidate(cell, other)).map((cell) => ({ cell, digit: other }))
            if (eliminations.length === 0) continue
            return {
              strategyId: 'unique_rectangle',
              title: `Unique Rectangle Type 4 {${a}, ${b}}`,
              explanation: `Unique Rectangle Type 4 ({${a}, ${b}}) sur [${list(rect.map(cellLabel))}] : ${conjugate} n'est qu'en ${cellLabel(roof[0])} et ${cellLabel(roof[1])} (${houseLabel(house)}) → éliminer ${other} en ${cellLabel(roof[0])} et ${cellLabel(roof[1])}.`,
              focus: rect,
              placements: [],
              eliminations,
              links: [],
              digit: conjugate,
              visualLinks: [linkBetween(board, conjugate, roof[0], roof[1])],
            }
          }
        }
      }
    }
  }
  return null
}

/**
 * Unique Rectangle étendu (REQ-WEB-031, propre à la version web) : six cases sur trois lignes et deux colonnes (ou deux lignes et trois
 * colonnes). On énumère les façons de remplir ces six cases avec leurs candidats sans doublon dans une ligne, une colonne ou un bloc. Deux
 * façons qui donnent exactement les mêmes chiffres dans chaque ligne, colonne et bloc se remplacent l'une par l'autre sans toucher au reste
 * de la grille : une grille à solution unique n'en contient aucune. Un chiffre d'une case qui n'apparaît que dans de telles façons est retiré.
 * Les chiffres des paires forment un triangle, comme {2,6}, {5,6} et {2,5}. Suppose une solution unique.
 */
export function findUniqueRectangleExtended(board: SudokuBoard): Hint | null {
  const triples = combinations(range9, 3) as [number, number, number][]
  // Cases utilisables : vides, de 2 à 4 candidats (au-delà, l'énumération grossit sans que le motif puisse être mortel).
  const usable = Array.from({ length: CELLS }, (_, cell) => {
    const count = board.value(cell) === null ? popcount(board.candidateMask(cell)) : 0
    return count >= 2 && count <= 4
  })
  for (const byRows of [true, false]) {
    for (const lines of triples) {
      const at = (line: number, cross: number): number => (byRows ? line * 9 + cross : cross * 9 + line)
      const okCrosses = range9.filter((cross) => lines.every((line) => usable[at(line, cross)]))
      if (okCrosses.length < 2) continue
      for (const [i, j] of pairs(okCrosses.length)) {
        const crosses = [okCrosses[i]!, okCrosses[j]!]
        const cells = lines.flatMap((line) => crosses.map((cross) => at(line, cross)))
        const masks = cells.map((cell) => board.candidateMask(cell))
        // Deux façons équivalentes diffèrent par l'échange des deux cases d'au moins deux lignes, qui doivent donc partager deux chiffres.
        let swappable = 0
        for (let k = 0; k < 3; k++) if (popcount(masks[2 * k]! & masks[2 * k + 1]!) >= 2) swappable++
        if (swappable < 2) continue
        const options = masks.map((mask) => digitsOf(mask))
        const rowOfCell = cells.map(rowOf)
        const colOfCell = cells.map(colOf)
        const boxOfCell = cells.map(boxOf)
        const assignments: number[][] = []
        const current: number[] = []
        const walk = (i: number) => {
          if (i === cells.length) {
            assignments.push([...current])
            return
          }
          for (const d of options[i]!) {
            let clash = false
            for (let j = 0; j < i && !clash; j++) {
              clash = current[j] === d && (rowOfCell[j] === rowOfCell[i] || colOfCell[j] === colOfCell[i] || boxOfCell[j] === boxOfCell[i])
            }
            if (clash) continue
            current[i] = d
            walk(i + 1)
          }
        }
        walk(0)
        if (assignments.length < 2) continue
        // Signature : les chiffres de chaque ligne, colonne et bloc touchés (une case par emplacement d'unité).
        const unitIds = new Map<string, number>()
        const unitsOf = cells.map((_, i) => [`r${rowOfCell[i]}`, `c${colOfCell[i]}`, `b${boxOfCell[i]}`].map((key) => unitIds.get(key) ?? (unitIds.set(key, unitIds.size), unitIds.size - 1)))
        const signature = (a: readonly number[]): string => {
          const sets = new Array<number>(unitIds.size).fill(0)
          a.forEach((d, i) => {
            for (const unit of unitsOf[i]!) sets[unit] = sets[unit]! | (1 << (d - 1))
          })
          return sets.join(',')
        }
        const groups = new Map<string, number[][]>()
        for (const a of assignments) {
          const key = signature(a)
          if (!groups.has(key)) groups.set(key, [])
          groups.get(key)!.push(a)
        }
        const deadly = new Set<number[]>()
        for (const group of groups.values()) if (group.length >= 2) group.forEach((a) => deadly.add(a))
        if (deadly.size === 0) continue
        const eliminations: { cell: number; digit: number }[] = []
        let emptied = false
        cells.forEach((cell, i) => {
          const kept: number[] = []
          for (const d of options[i]!) {
            const using = assignments.filter((a) => a[i] === d)
            const impossible = using.length > 0 && using.every((a) => deadly.has(a))
            if (impossible) eliminations.push({ cell, digit: d })
            else kept.push(d)
          }
          if (kept.length === 0) emptied = true
        })
        if (emptied || eliminations.length === 0) continue
        eliminations.sort((p, q) => p.cell - q.cell || p.digit - q.digit)
        const digits = [...new Set([...deadly].flatMap((a) => a))].sort((x, y) => x - y)
        return {
          strategyId: 'unique_rectangle',
          title: `Unique Rectangle étendu {${digits.join(', ')}}`,
          explanation: `Unique Rectangle étendu ({${digits.join(', ')}}) sur [${list(cells.map(cellLabel))}] : ces six cases pourraient s'échanger sans changer les chiffres d'aucune ligne, colonne ni bloc (deux solutions) → éliminer ${list(eliminations.map((e) => `${e.digit}@${cellLabel(e.cell)}`))}.`,
          focus: cells,
          placements: [],
          eliminations,
          links: [],
        }
      }
    }
  }
  return null
}

/** Unique Rectangle : les types 1 et 2 de Python, puis, s'ils ne trouvent rien, le type 4 et le rectangle étendu propres à la version web. */
export function findUniqueRectangle(board: SudokuBoard, digit?: number): Hint | null {
  return findUniqueRectangleTypes12(board, digit) ?? findUniqueRectangleType4(board, digit) ?? findUniqueRectangleExtended(board)
}

/** Hidden Rectangle : liens forts sur les lignes et colonnes d'un rectangle, le chiffre du « toit » est retiré (REQ-SOL-013). */
export function findHiddenRectangle(board: SudokuBoard, digit?: number): Hint | null {
  for (const [r1, r2] of pairs(9)) {
    for (const [k1, k2] of pairs(9)) {
      const rect = [r1 * 9 + k1, r1 * 9 + k2, r2 * 9 + k1, r2 * 9 + k2] as [number, number, number, number]
      if (rect.some((cell) => board.value(cell) !== null || board.candidateMask(cell) === 0)) continue
      if (new Set(rect.map(boxOf)).size !== 2) continue
      const common = rect.reduce((mask, cell) => mask & board.candidateMask(cell), 0x1ff)
      if (popcount(common) < 2) continue
      const [c11, c12, c21, c22] = rect
      const corners = [
        [c11, c12, c21, c22],
        [c12, c11, c22, c21],
        [c21, c22, c11, c12],
        [c22, c21, c12, c11],
      ] as const
      for (const [a, b] of combinations(digitsOf(common), 2) as [number, number][]) {
        for (const [d, other] of [[a, b], [b, a]] as const) {
          if (digit !== undefined && digit !== d) continue
          for (const [roof, rowMate, colMate, diag] of corners) {
            if (!board.hasCandidate(roof, d)) continue
            if (!(board.hasCandidate(rowMate, other) && board.hasCandidate(colMate, other) && board.hasCandidate(diag, other))) continue
            const roofRow = houseOf('row', rowOf(roof))
            const roofCol = houseOf('col', colOf(roof))
            const oppRow = houseOf('row', rowOf(diag))
            const oppCol = houseOf('col', colOf(diag))
            const places = (house: House, x: number) => house.cells.filter((cell) => board.hasCandidate(cell, x))
            const sorted = (...cells: number[]) => cells.sort((p, q) => p - q)
            if (!sameCells(places(roofRow, d), sorted(roof, rowMate)) || !sameCells(places(roofCol, d), sorted(roof, colMate))) continue
            if (!sameCells(places(oppRow, other), sorted(colMate, diag)) || !sameCells(places(oppCol, other), sorted(rowMate, diag))) continue
            const link = (x: number, from: number, to: number, house: House): HintLink => ({
              kind: 'strong',
              digit: x,
              source: { cell: from, digit: x },
              target: { cell: to, digit: x },
              house: { kind: house.kind, index: house.index },
            })
            return {
              strategyId: 'hidden_rectangle',
              title: `Hidden Rectangle (${d} sur {${a}, ${b}})`,
              explanation: `Hidden Rectangle ({${a}, ${b}}, chiffre ${d}) sur [${list(rect.map(cellLabel))}] : éliminer ${d} en ${cellLabel(roof)}.`,
              focus: rect,
              placements: [],
              eliminations: [{ cell: roof, digit: d }],
              links: [
                link(d, roof, rowMate, roofRow),
                link(d, roof, colMate, roofCol),
                link(other, colMate, diag, oppRow),
                link(other, rowMate, diag, oppCol),
              ],
            }
          }
        }
      }
    }
  }
  return null
}

/** Vrai si, `digit` retiré pivot, chaque chiffre non posé de chaque maison apparaît exactement deux fois. */
function isBugWithout(board: SudokuBoard, pivot: number, digit: number): boolean {
  const mask = (cell: number) => (cell === pivot ? board.candidateMask(cell) & ~(1 << (digit - 1)) : board.candidateMask(cell))
  for (const house of HOUSES) {
    const placed = new Set(house.cells.map((cell) => board.value(cell)).filter((v) => v !== null))
    for (let d = 1; d <= 9; d++) {
      if (placed.has(d)) continue
      if (house.cells.filter((cell) => board.value(cell) === null && mask(cell) & (1 << (d - 1))).length !== 2) return false
    }
  }
  return true
}

/**
 * BUG+1 (« danse des espions », REQ-SOL-021) : toutes les cases vides ont deux candidats sauf une qui en a trois. Le chiffre dont
 * le retrait donnerait un BUG (plusieurs solutions) est la valeur de la case. L'indice est une pose. Suppose une solution unique.
 */
export function findBugPlusOne(board: SudokuBoard, digit?: number): Hint | null {
  const empties = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => board.value(cell) === null)
  const triples = empties.filter((cell) => board.candidates(cell).length === 3)
  if (triples.length !== 1) return null
  const pivot = triples[0]!
  if (empties.some((cell) => cell !== pivot && board.candidates(cell).length !== 2)) return null
  const pivotDigits = board.candidates(pivot)
  const solutions = pivotDigits.filter((d) => isBugWithout(board, pivot, d))
  if (solutions.length !== 1) return null
  const placed = solutions[0]!
  if (digit !== undefined && digit !== placed) return null
  const label = cellLabel(pivot)
  return {
    strategyId: 'bug_plus_one',
    title: `BUG+1 (${placed} en ${label})`,
    explanation: `BUG+1 : toutes les cases non résolues n'ont que 2 candidats, sauf ${label} {${pivotDigits.join(', ')}}. Sans ${placed} en ${label}, la grille aurait plusieurs solutions : poser ${placed} en ${label}.`,
    focus: [pivot],
    placements: [{ cell: pivot, digit: placed }],
    eliminations: [],
    links: [],
  }
}

/** Maisons de base d'un poisson : `cell(ligneDeBase, traverse)` donne la case quelle que soit l'orientation. */
function fishGeometry(board: SudokuBoard, d: number, byRows: boolean) {
  const cell = (line: number, cross: number): number => (byRows ? line * 9 + cross : cross * 9 + line)
  const holds = (line: number, cross: number): boolean => board.hasCandidate(cell(line, cross), d)
  return { cell, holds }
}

function fishLabels(lines: number[], crosses: number[], byRows: boolean): [string, string, string, string] {
  const [lineKind, crossKind, lineLetter, crossLetter] = byRows ? ['lignes', 'colonnes', 'L', 'C'] : ['colonnes', 'lignes', 'C', 'L']
  return [
    lineKind!,
    lines.map((n) => `${lineLetter}${n + 1}`).join(', '),
    crossKind!,
    crosses.map((n) => `${crossLetter}${n + 1}`).join(', '),
  ]
}

const range9 = [0, 1, 2, 3, 4, 5, 6, 7, 8]

/** Lien entre deux cases qui voient le chiffre : fort si une de leurs maisons communes n'a que ces deux places, faible sinon. */
export function linkBetween(board: SudokuBoard, d: number, a: number, b: number): HintLink {
  const shared = HOUSES.find(
    (house) => house.cells.includes(a) && house.cells.includes(b) && house.cells.filter((cell) => board.hasCandidate(cell, d)).length === 2,
  )
  return {
    kind: shared ? 'strong' : 'weak',
    digit: d,
    source: { cell: a, digit: d },
    target: { cell: b, digit: d },
    house: shared ? { kind: shared.kind, index: shared.index } : null,
  }
}

/** Relie les cases deux à deux, dans l'ordre donné. */
const chainLinks = (board: SudokuBoard, d: number, cells: readonly number[]): HintLink[] =>
  cells.slice(1).map((cell, i) => linkBetween(board, d, cells[i]!, cell))

/** Poisson de taille `size` sur un chiffre : X-Wing (2) et Swordfish (3), REQ-SOL-018 et REQ-SOL-010. */
function findFish(board: SudokuBoard, digit: number | undefined, size: 2 | 3, id: 'x_wing' | 'swordfish', name: string): Hint | null {
  for (const d of digit !== undefined ? [digit] : DIGITS) {
    for (const byRows of [true, false]) {
      const { cell, holds } = fishGeometry(board, d, byRows)
      const baseLines: { line: number; crosses: number[] }[] = []
      for (const line of range9) {
        const crosses = range9.filter((cross) => holds(line, cross))
        if (crosses.length >= 2 && crosses.length <= size) baseLines.push({ line, crosses })
      }
      for (const combo of combinations(baseLines, size)) {
        const union = [...new Set(combo.flatMap((b) => b.crosses))].sort((x, y) => x - y)
        if (union.length !== size) continue
        const lines = combo.map((b) => b.line)
        const eliminations = union.flatMap((cross) =>
          range9.filter((line) => !lines.includes(line) && holds(line, cross)).map((line) => ({ cell: cell(line, cross), digit: d })),
        )
        if (eliminations.length === 0) continue
        const focus = byRows
          ? lines.flatMap((line) => union.filter((cross) => holds(line, cross)).map((cross) => cell(line, cross)))
          : union.flatMap((cross) => lines.filter((line) => holds(line, cross)).map((line) => cell(line, cross)))
        const [lineKind, lineList, crossKind, crossList] = fishLabels(lines, union, byRows)
        return {
          strategyId: id,
          title: `${name} (${d})`,
          explanation: `${name} sur le chiffre ${d} (${lineKind} ${lineList} / ${crossKind} ${crossList}) : éliminer ${d} en ${list(eliminations.map((e) => cellLabel(e.cell)))}.`,
          focus,
          placements: [],
          eliminations,
          links: [],
          digit: d,
          visualLinks: [
            ...lines.flatMap((line) => chainLinks(board, d, union.filter((cross) => holds(line, cross)).map((cross) => cell(line, cross)))),
            ...union.flatMap((cross) => chainLinks(board, d, lines.filter((line) => holds(line, cross)).map((line) => cell(line, cross)))),
          ],
        }
      }
    }
  }
  return null
}

/** X-Wing : le chiffre n'a que deux places sur deux lignes (ou colonnes), dans les mêmes deux colonnes (ou lignes). */
export const findXWing = (board: SudokuBoard, digit?: number): Hint | null => findFish(board, digit, 2, 'x_wing', 'X-Wing')

/** Swordfish : même motif sur trois lignes (ou colonnes) et trois colonnes (ou lignes). */
export const findSwordfish = (board: SudokuBoard, digit?: number): Hint | null => findFish(board, digit, 3, 'swordfish', 'Swordfish')

/**
 * Sashimi X-Wing (REQ-SOL-020) : X-Wing dont un coin manque, complété par des ailerons dans le bloc du coin manquant. Les cases des
 * colonnes de couverture qui sont dans ce bloc, hors des lignes de base, perdent le chiffre.
 */
export function findSashimiXWing(board: SudokuBoard, digit?: number): Hint | null {
  const name = 'Sashimi X-Wing'
  for (const d of digit !== undefined ? [digit] : DIGITS) {
    for (const byRows of [true, false]) {
      const { cell, holds } = fishGeometry(board, d, byRows)
      const positions = range9.map((line) => range9.filter((cross) => holds(line, cross)))
      for (const full of range9) {
        const cover = positions[full]!
        if (cover.length !== 2) continue
        for (const other of range9) {
          if (other === full) continue
          const present = positions[other]!.filter((cross) => cover.includes(cross))
          const fins = positions[other]!.filter((cross) => !cover.includes(cross))
          if (present.length !== 1 || fins.length === 0) continue
          const corner = present[0]!
          const missing = cover.find((cross) => cross !== corner)!
          const finCells = fins.map((f) => cell(other, f))
          const box = boxOf(cell(other, missing))
          if (finCells.some((fin) => boxOf(fin) !== box)) continue
          const targets = cover
            .flatMap((cross) =>
              range9.filter((line) => line !== full && line !== other && holds(line, cross) && boxOf(cell(line, cross)) === box).map((line) => cell(line, cross)),
            )
            .sort((x, y) => x - y)
          if (targets.length === 0) continue
          const focus = [...cover.map((cross) => cell(full, cross)), cell(other, corner), ...finCells].sort((x, y) => x - y)
          const [lineKind, lineList, crossKind, crossList] = fishLabels([full, other].sort((x, y) => x - y), cover, byRows)
          const finWord = finCells.length === 1 ? 'aileron' : 'ailerons'
          return {
            strategyId: 'sashimi_x_wing',
            title: `${name} (${d})`,
            explanation: `${name} sur le chiffre ${d} (${lineKind} ${lineList} / ${crossKind} ${crossList} / ${finWord} ${list(finCells.map(cellLabel))}) : éliminer ${d} en ${list(targets.map(cellLabel))}.`,
            focus,
            placements: [],
            eliminations: targets.map((target) => ({ cell: target, digit: d })),
            links: [],
            digit: d,
            visualLinks: [
              linkBetween(board, d, cell(full, cover[0]!), cell(full, cover[1]!)),
              linkBetween(board, d, cell(full, corner), cell(other, corner)),
              ...finCells.map((fin) => linkBetween(board, d, cell(other, corner), fin)),
            ],
          }
        }
      }
    }
  }
  return null
}

/**
 * Pivot qui voit deux pinces bivaluées {X, Z} et {Y, Z} : Z sort des cases qui voient les deux pinces (XY-Wing, pivot {X, Y}) et
 * aussi le pivot (XYZ-Wing, pivot {X, Y, Z}). Parcours et textes de `_WingStrategy` de Python (REQ-SOL-008, REQ-SOL-019).
 */
function findWing(board: SudokuBoard, digit: number | undefined, kind: 'xy' | 'xyz'): Hint | null {
  const size = kind === 'xy' ? 2 : 3
  const name = kind === 'xy' ? 'XY-Wing' : 'XYZ-Wing'
  for (let pivot = 0; pivot < CELLS; pivot++) {
    if (board.value(pivot) !== null || board.candidates(pivot).length !== size) continue
    const pivotDigits = board.candidates(pivot)
    const assignments: [number, number, number | null][] =
      kind === 'xy'
        ? [[pivotDigits[0]!, pivotDigits[1]!, null]]
        : pivotDigits.map((z) => {
            const [x, y] = pivotDigits.filter((d) => d !== z) as [number, number]
            return [x, y, z]
          })
    for (const [x, y, zFixed] of assignments) {
      const pincersX: [number, number][] = []
      const pincersY: [number, number][] = []
      for (const peer of PEERS[pivot]!) {
        if (board.value(peer) !== null || board.candidates(peer).length !== 2) continue
        const peerDigits = board.candidates(peer)
        for (const [wanted, other, bucket] of [
          [x, y, pincersX],
          [y, x, pincersY],
        ] as const) {
          if (!peerDigits.includes(wanted)) continue
          const rest = peerDigits.filter((d) => d !== wanted)
          if (rest.length === 1 && rest[0] !== other && (zFixed === null || rest[0] === zFixed)) bucket.push([peer, rest[0]!])
        }
      }
      for (const [w1, z1] of pincersX) {
        for (const [w2, z2] of pincersY) {
          if (w1 === w2 || z1 !== z2) continue
          const z = z1
          if (digit !== undefined && digit !== z) continue
          const eliminations = PEERS[w1]!.filter(
            (target) =>
              PEERS[w2]!.includes(target) &&
              (kind === 'xy' || PEERS[pivot]!.includes(target)) &&
              target !== pivot &&
              target !== w1 &&
              target !== w2 &&
              board.hasCandidate(target, z),
          ).map((target) => ({ cell: target, digit: z }))
          if (eliminations.length === 0) continue
          const targets = list(unique(eliminations.map((e) => cellLabel(e.cell))))
          return {
            strategyId: kind === 'xy' ? 'xy_wing' : 'xyz_wing',
            title: kind === 'xy' ? `XY-Wing (${x}/${y} -> ${z})` : `XYZ-Wing (${x}/${y}/${z})`,
            explanation: `${name} pivot ${cellLabel(pivot)} {${pivotDigits.join(', ')}} avec pinces ${cellLabel(w1)} {${x}, ${z}} et ${cellLabel(w2)} {${y}, ${z}} : éliminer ${z} en ${targets}.`,
            focus: [pivot, w1, w2],
            placements: [],
            eliminations,
            links: [],
          }
        }
      }
    }
  }
  return null
}

/** XY-Wing : pivot {X, Y} et deux pinces {X, Z} et {Y, Z} ; Z sort des cases qui voient les deux pinces. */
export const findXYWing = (board: SudokuBoard, digit?: number): Hint | null => findWing(board, digit, 'xy')

/** XYZ-Wing : pivot {X, Y, Z} et deux pinces {X, Z} et {Y, Z} ; Z sort des cases qui voient le pivot et les deux pinces. */
export const findXYZWing = (board: SudokuBoard, digit?: number): Hint | null => findWing(board, digit, 'xyz')

/** Liens forts d'un chiffre : une maison où il n'a que deux places (lignes, colonnes, blocs), comme `strong_links_for_digit`. */
function strongLinksForDigit(board: SudokuBoard, d: number): { a: number; b: number; house: House }[] {
  const links: { a: number; b: number; house: House }[] = []
  for (const house of HOUSES) {
    const cells = house.cells.filter((cell) => board.hasCandidate(cell, d))
    if (cells.length === 2) links.push({ a: cells[0]!, b: cells[1]!, house })
  }
  return links
}

const houseRef = (house: House): { kind: House['kind']; index: number } => ({ kind: house.kind, index: house.index })

interface ChainState {
  cell: number
  next: 'strong' | 'weak'
  path: number[]
  links: HintLink[]
}

/**
 * X-Chain (REQ-SOL-009) : chaîne alternée de liens forts et faibles sur un chiffre, qui commence et finit par un lien fort ; toute case
 * qui voit les deux extrémités perd le chiffre. Recherche en largeur comme Python ; la chaîne la plus courte gagne, puis celle qui
 * élimine le plus de candidats.
 */
export function findXChain(board: SudokuBoard, digit?: number): Hint | null {
  let best: { length: number; negElims: number; hint: Hint } | null = null
  for (const d of digit !== undefined ? [digit] : DIGITS) {
    const strong = strongLinksForDigit(board, d)
    if (strong.length < 2) continue
    const strongAdj = new Map<number, { cell: number; house: House }[]>()
    const add = (from: number, cell: number, house: House) => {
      if (!strongAdj.has(from)) strongAdj.set(from, [])
      strongAdj.get(from)!.push({ cell, house })
    }
    for (const link of strong) {
      add(link.a, link.b, link.house)
      add(link.b, link.a, link.house)
    }
    const nodes = [...strongAdj.keys()].sort((p, q) => p - q)
    const strongFrom = (cell: number) => [...(strongAdj.get(cell) ?? [])].sort((p, q) => p.cell - q.cell)
    const weakFrom = (cell: number) => PEERS[cell]!.filter((peer) => board.hasCandidate(peer, d))
    const strongLink = (from: number, to: number, house: House): HintLink => ({
      kind: 'strong',
      digit: d,
      source: { cell: from, digit: d },
      target: { cell: to, digit: d },
      house: houseRef(house),
    })
    for (const start of nodes) {
      const queue: ChainState[] = []
      let head = 0
      const visited = new Set<string>()
      for (const { cell, house } of strongFrom(start)) {
        queue.push({ cell, next: 'weak', path: [start, cell], links: [strongLink(start, cell, house)] })
        visited.add(`${cell}:weak`)
      }
      while (head < queue.length) {
        const { cell: curr, next, path, links } = queue[head++]!
        if (next === 'weak' && links.length >= 3 && curr !== start) {
          const eliminations = PEERS[start]!.filter(
            (peer) => PEERS[curr]!.includes(peer) && !path.includes(peer) && board.hasCandidate(peer, d),
          ).map((peer) => ({ cell: peer, digit: d }))
          if (eliminations.length > 0) {
            const chain = links
              .map((link, i) => {
                const sep = link.kind === 'strong' ? ' = ' : ' - '
                return i === 0 ? `${cellLabel(link.source.cell)}${sep}${cellLabel(link.target.cell)}` : `${sep}${cellLabel(link.target.cell)}`
              })
              .join('')
            const hint: Hint = {
              strategyId: 'x_chain',
              title: `X-Chain (${d})`,
              explanation: `X-Chain sur le chiffre ${d} : ${chain} → éliminer ${d} en ${list(eliminations.map((e) => cellLabel(e.cell)))}.`,
              focus: path,
              placements: [],
              eliminations,
              links,
              digit: d,
            }
            const negElims = -eliminations.length
            if (best === null || links.length < best.length || (links.length === best.length && negElims < best.negElims)) {
              best = { length: links.length, negElims, hint }
            }
            continue
          }
        }
        if (links.length >= 9) continue
        if (next === 'weak') {
          for (const nxt of weakFrom(curr)) {
            if (path.includes(nxt) || visited.has(`${nxt}:strong`)) continue
            visited.add(`${nxt}:strong`)
            const weakLink: HintLink = { kind: 'weak', digit: d, source: { cell: curr, digit: d }, target: { cell: nxt, digit: d }, house: null }
            queue.push({ cell: nxt, next: 'strong', path: [...path, nxt], links: [...links, weakLink] })
          }
        } else {
          for (const { cell: nxt, house } of strongFrom(curr)) {
            if (path.includes(nxt) || visited.has(`${nxt}:weak`)) continue
            visited.add(`${nxt}:weak`)
            queue.push({ cell: nxt, next: 'weak', path: [...path, nxt], links: [...links, strongLink(curr, nxt, house)] })
          }
        }
      }
    }
  }
  return best === null ? null : (best as { hint: Hint }).hint
}

/** Étape suggérée quand la Touche magique ne trouve plus rien : une technique, singles compris. */
export type NextStep = TechniqueId

/**
 * Première technique, par ordre de complexité croissante, qui permet d'avancer sur la grille actuelle, ou null. L'ordre est celui de
 * `TECHNIQUES`, qui suit le moteur Python. Ne modifie pas la grille.
 */
export function findNextStep(board: SudokuBoard): NextStep | null {
  for (const technique of TECHNIQUES) if (findHint(board, technique.id) !== null) return technique.id
  return null
}

/** Premier chiffre qui n'a plus qu'une place dans une maison (REQ-SOL-002) : l'indice met la maison en avant et pose le chiffre. */
export function findHiddenSingleHint(board: SudokuBoard, digit?: number): Hint | null {
  for (const d of digit !== undefined ? [digit] : DIGITS) {
    for (const house of HOUSES) {
      const matching = house.cells.filter((cell) => board.hasCandidate(cell, d))
      if (matching.length !== 1) continue
      const target = matching[0]!
      return {
        strategyId: 'hidden_single',
        title: `Hidden Single (${d})`,
        explanation: `Hidden Single : ${d} n'est présent qu'en ${cellLabel(target)} dans ${houseLabel(house)}.`,
        focus: [...house.cells],
        placements: [{ cell: target, digit: d }],
        eliminations: [],
        links: [],
      }
    }
  }
  return null
}

/** Première case vide qui n'a plus qu'un candidat (REQ-SOL-001). */
export function findNakedSingleHint(board: SudokuBoard, digit?: number): Hint | null {
  for (let cell = 0; cell < CELLS; cell++) {
    if (board.value(cell) !== null) continue
    const candidates = board.candidates(cell)
    if (candidates.length !== 1) continue
    const only = candidates[0]!
    if (digit !== undefined && only !== digit) continue
    return {
      strategyId: 'naked_single',
      title: `Naked Single (${only})`,
      explanation: `Naked Single : ${cellLabel(cell)} n'a plus que ${only} comme candidat.`,
      focus: [cell],
      placements: [{ cell, digit: only }],
      eliminations: [],
      links: [],
    }
  }
  return null
}

const FINDERS: Record<TechniqueId, (board: SudokuBoard, digit?: number) => Hint | null> = {
  hidden_single: findHiddenSingleHint,
  naked_single: findNakedSingleHint,
  naked_pair: findNakedPair,
  hidden_pair: findHiddenPair,
  naked_triple: findNakedTriple,
  hidden_triple: findHiddenTriple,
  x_wing: findXWing,
  xy_wing: findXYWing,
  xyz_wing: findXYZWing,
  x_chain: findXChain,
  swordfish: findSwordfish,
  sashimi_x_wing: findSashimiXWing,
  unique_rectangle: findUniqueRectangle,
  hidden_rectangle: findHiddenRectangle,
  bug_plus_one: findBugPlusOne,
  sue_de_coq: (board) => findSueDeCoq(board),
  als_xz: (board) => findAlsXz(board),
  als_xy_wing: (board) => findAlsXyWing(board),
  aic: (board) => findAic(board),
  grouped_aic: (board) => findGroupedAic(board),
}

/** Premier indice de la technique, ou null. `digit` ne retient que les groupes qui contiennent ce chiffre. */
export function findHint(board: SudokuBoard, id: TechniqueId, digit?: number): Hint | null {
  return FINDERS[id](board, digit)
}

/** Pose les chiffres de l'indice puis retire ses candidats (avec mémorisation de l'exclusion). Retourne le nombre d'actions. */
export function applyHint(board: SudokuBoard, hint: Hint): number {
  let applied = 0
  for (const p of hint.placements) if (board.setValue(p.cell, p.digit, { given: false, cleanupPeers: true })) applied++
  for (const e of hint.eliminations) if (board.removeCandidate(e.cell, e.digit, { recordExclusion: true })) applied++
  return applied
}
