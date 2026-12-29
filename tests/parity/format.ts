// Format des fixtures de parité exportées depuis Python v2.3 (voir doc/conception/fixtures-parite.md).
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const FIXTURES_DIR = join(import.meta.dirname, '..', 'fixtures', 'parity')

/** Position : 81 cases ; candidats et exclusions en masques (bit d-1 pour le chiffre d). */
export interface EncodedBoard {
  values: (number | null)[]
  givens: number[]
  cands: number[]
  excl: number[]
}

export interface EncodedLink {
  kind: 'strong' | 'weak'
  digit: number
  source: [number, number]
  target: [number, number]
  house: { kind: 'row' | 'col' | 'box'; index: number } | null
  /** Présentes seulement pour un nœud de groupe (AIC groupée). */
  source_cells?: number[]
  target_cells?: number[]
}

export interface EncodedHint {
  strategy_id: string
  title: string
  explanation: string
  focus: number[]
  placements: [number, number][]
  eliminations: [number, number][]
  links: EncodedLink[]
}

export type HintsByStrategy = Record<string, EncodedHint | null>

export interface PositionFixture {
  id: number
  source: string
  hash: string
  board: EncodedBoard
  hints: HintsByStrategy
  filtered: Record<string, HintsByStrategy>
}

export interface Manifest {
  python_tag: string
  python_commit: string
  strategy_order: string[]
  complex_ids: string[]
  configs: Record<string, string[]>
  hash: string
  hint_coverage: Record<string, number>
  counts: { positions: number; runs: number }
}

export interface FixtureError {
  type: string
  message: string | null
}

export function readFixture<T>(name: string): T {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, name), 'utf8')) as T
}

export function listFixtures(sub = ''): string[] {
  return readdirSync(join(FIXTURES_DIR, sub)).sort()
}

/** Empreinte d'une position : sha1 tronqué à 16 caractères de la forme canonique Python. */
export function boardHash(board: EncodedBoard): string {
  const parts: string[] = []
  for (let i = 0; i < 81; i++) {
    const v = board.values[i] === null ? '-' : String(board.values[i])
    parts.push(`${v}${board.givens[i] ? 'g' : ''}:${board.cands[i]}:${board.excl[i]}`)
  }
  return createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16)
}
