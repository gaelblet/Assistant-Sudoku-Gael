// Sue de Coq (REQ-WEB-028) : technique propre à la version web, absente de Python v2.5.
import { type SudokuBoard, digitsOf } from './board'
import type { Hint } from './techniques'
import { HOUSES, type House, cellLabel } from './topology'

const popcount = (mask: number): number => digitsOf(mask).length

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

const unionMask = (board: SudokuBoard, cells: readonly number[]): number => cells.reduce((mask, cell) => mask | board.candidateMask(cell), 0)
const digitList = (mask: number): string => digitsOf(mask).join(', ')
const cellList = (cells: readonly number[]): string => cells.map(cellLabel).join(', ')

/**
 * Sue de Coq : les cases vides I (2 ou 3) au croisement d'un bloc et d'une ligne portent un ensemble D de chiffres ; A est un ensemble
 * presque verrouillé de a cases du reste de la ligne, B de b cases du reste du bloc, leurs candidats sont dans D, ils n'ont aucun
 * chiffre commun, et D compte exactement |I| + a + b chiffres. Les cases de I, A et B se contiennent alors tous les chiffres de D, une
 * fois chacun : les chiffres de A sont dans A ou dans I, donc sortent du reste de la ligne ; ceux de B sortent du reste du bloc ; ceux
 * de D qui ne sont ni dans A ni dans B sont dans I, donc sortent du reste de la ligne et du reste du bloc. Le meilleur indice a le
 * moins de cases, puis le plus d'éliminations. Le chiffre imposé est ignoré.
 */
export function findSueDeCoq(board: SudokuBoard): Hint | null {
  const boxes = HOUSES.filter((h) => h.kind === 'box')
  const lines = HOUSES.filter((h) => h.kind !== 'box')
  let best: { size: number; negCount: number; hint: Hint } | null = null
  for (const box of boxes) {
    for (const line of lines) {
      const crossing = box.cells.filter((cell) => line.cells.includes(cell))
      if (crossing.length !== 3) continue
      const inter = crossing.filter((cell) => board.value(cell) === null && board.candidateMask(cell) !== 0)
      if (inter.length < 2) continue
      const all = unionMask(board, inter)
      const n = inter.length
      if (popcount(all) < n + 2) continue
      const empty = (cell: number) => board.value(cell) === null && board.candidateMask(cell) !== 0
      const subset = (cell: number) => (board.candidateMask(cell) & ~all) === 0
      const lineRest = line.cells.filter((cell) => !box.cells.includes(cell) && empty(cell))
      const boxRest = box.cells.filter((cell) => !line.cells.includes(cell) && empty(cell))
      const poolA = lineRest.filter(subset)
      const poolB = boxRest.filter(subset)
      for (let a = 1; a <= Math.min(3, poolA.length); a++) {
        for (let b = 1; b <= Math.min(3, poolB.length); b++) {
          if (popcount(all) !== n + a + b) continue
          for (const setA of combinations(poolA, a)) {
            const digitsA = unionMask(board, setA)
            if (popcount(digitsA) !== a + 1) continue
            for (const setB of combinations(poolB, b)) {
              const digitsB = unionMask(board, setB)
              if (popcount(digitsB) !== b + 1 || digitsA & digitsB) continue
              const extra = all & ~(digitsA | digitsB)
              const eliminations: { cell: number; digit: number }[] = []
              const strip = (house: House, owned: readonly number[], mask: number) => {
                for (const cell of house.cells) {
                  if (inter.includes(cell) || owned.includes(cell)) continue
                  for (const d of digitsOf(board.candidateMask(cell) & mask)) eliminations.push({ cell, digit: d })
                }
              }
              strip(line, setA, digitsA | extra)
              strip(box, setB, digitsB | extra)
              if (eliminations.length === 0) continue
              eliminations.sort((p, q) => p.cell - q.cell || p.digit - q.digit)
              const size = n + a + b
              const negCount = -eliminations.length
              if (best !== null && !(size < best.size || (size === best.size && negCount < best.negCount))) continue
              const targets = [...new Set(eliminations.map((e) => cellLabel(e.cell)))].join(', ')
              best = {
                size,
                negCount,
                hint: {
                  strategyId: 'sue_de_coq',
                  title: `Sue de Coq (${n}+${a}+${b} cases)`,
                  explanation: `Sue de Coq : croisement ${cellList(inter)} (${digitList(all)}) ; ensemble de la ${line.kind === 'row' ? 'ligne' : 'colonne'} ${cellList(setA)} (${digitList(digitsA)}) ; ensemble du bloc ${cellList(setB)} (${digitList(digitsB)})${extra ? `, ${digitList(extra)} reste dans le croisement` : ''} → éliminer ${eliminations.map((e) => `${e.digit}@${cellLabel(e.cell)}`).join(', ')} (cases : ${targets}).`,
                  focus: [...inter, ...setA, ...setB],
                  placements: [],
                  eliminations,
                  links: [],
                },
              }
            }
          }
        }
      }
    }
  }
  return best === null ? null : (best as { hint: Hint }).hint
}
