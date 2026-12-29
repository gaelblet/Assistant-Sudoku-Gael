// Topologie fixe d'une grille 9×9 (REQ-DOM-001). Les cases sont numérotées de 0 à 80, ligne par ligne.
export const CELLS = 81

export type HouseKind = 'row' | 'col' | 'box'

export interface House {
  readonly kind: HouseKind
  readonly index: number
  readonly cells: readonly number[]
}

export const rowOf = (cell: number): number => Math.floor(cell / 9)
export const colOf = (cell: number): number => cell % 9
export const boxOf = (cell: number): number => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3)

/** Libellé lisible `L1C1` … `L9C9`. */
export const cellLabel = (cell: number): string => `L${rowOf(cell) + 1}C${colOf(cell) + 1}`

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i)
}

const rows: House[] = range(9).map((r) => ({ kind: 'row', index: r, cells: range(9).map((c) => r * 9 + c) }))
const cols: House[] = range(9).map((c) => ({ kind: 'col', index: c, cells: range(9).map((r) => r * 9 + c) }))
const boxes: House[] = range(9).map((b) => ({
  kind: 'box',
  index: b,
  cells: range(9).map((k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3)),
}))

/** 27 maisons : 9 lignes, 9 colonnes, 9 blocs. */
export const HOUSES: readonly House[] = [...rows, ...cols, ...boxes]

/** Les 20 voisines de chaque case (même ligne, colonne ou bloc), triées. */
export const PEERS: readonly (readonly number[])[] = range(CELLS).map((cell) =>
  range(CELLS).filter(
    (other) =>
      other !== cell &&
      (rowOf(other) === rowOf(cell) || colOf(other) === colOf(cell) || boxOf(other) === boxOf(cell)),
  ),
)
