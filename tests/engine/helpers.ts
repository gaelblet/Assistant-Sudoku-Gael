import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type BoardSnapshot, SudokuBoard } from '../../src/engine/board'
import { solveUnique } from '../../src/engine/backtracking'
import { ValidationOracle } from '../../src/engine/oracle'
import {
  type Command,
  PopulateDigitCandidatesCommand,
  ResetToGivensCommand,
  SetValueCommand,
  ToggleCandidateCommand,
} from '../../src/session/commands'
import { boardHash, type EncodedBoard, FIXTURES_DIR, readFixture } from '../parity/format'

export interface GridFixture {
  name: string
  case: string
  givens: (number | null)[]
  solution: number[] | null
  oracle_active: boolean
  oracle_checks: [number, number, boolean, boolean][]
}

export type CommandSpec =
  | { type: 'toggle'; idx: number; digit: number }
  | { type: 'set_value'; idx: number; digit: number | null; given: boolean; cleanup: boolean }
  | { type: 'populate'; digit: number }
  | { type: 'reset' }

export function encodeSnapshot(snapshot: BoardSnapshot): EncodedBoard {
  return {
    values: snapshot.map((c) => c.value),
    givens: snapshot.map((c) => (c.given ? 1 : 0)),
    cands: snapshot.map((c) => c.cands),
    excl: snapshot.map((c) => c.excl),
  }
}

export const snapshotHash = (snapshot: BoardSnapshot): string => boardHash(encodeSnapshot(snapshot))
export const hashOf = (board: SudokuBoard): string => snapshotHash(board.snapshot())

export function decodeBoard(encoded: EncodedBoard): SudokuBoard {
  const board = new SudokuBoard()
  board.restore(
    encoded.values.map((value, i) => ({
      value,
      given: encoded.givens[i] === 1,
      cands: encoded.cands[i]!,
      excl: encoded.excl[i]!,
    })),
  )
  return board
}

const grids = readFixture<GridFixture[]>('grids.json')

export const gridFixture = (name: string): GridFixture => grids.find((g) => g.name === name)!

/** Grille de l'énoncé seul : les chiffres donnés, sans candidats. */
export function givensBoard(givens: readonly (number | null)[]): SudokuBoard {
  const board = new SudokuBoard()
  givens.forEach((digit, cell) => {
    if (digit !== null) board.setValue(cell, digit, { given: true })
  })
  return board
}

export const gridBoard = (name: string): SudokuBoard => givensBoard(gridFixture(name).givens)

export const oracleOf = (name: string): ValidationOracle => new ValidationOracle(solveUnique(gridFixture(name).givens))

export function toCommand(spec: CommandSpec): Command {
  switch (spec.type) {
    case 'toggle':
      return new ToggleCandidateCommand(spec.idx, spec.digit)
    case 'set_value':
      return new SetValueCommand(spec.idx, spec.digit, spec.given, spec.cleanup)
    case 'populate':
      return new PopulateDigitCandidatesCommand(spec.digit)
    case 'reset':
      return new ResetToGivensCommand()
  }
}

/** Fichier de `data/` copié dans les fixtures. */
export const savedFile = (name: string): string => readFileSync(join(FIXTURES_DIR, 'saves', `${name}.json`), 'utf8')

/**
 * Grille Maestro102-82, signalée par Gaël : après la Touche magique, le 2 n'a plus que deux places dans la ligne 6, L6C4 et
 * L6C6, toutes deux dans le bloc central.
 */
export const MAESTRO_102_82 = [
  '8.7.9.4.1',
  '....5....',
  '.1.....7.',
  '...3.5...',
  '....1....',
  '16..4..35',
  '..24.76..',
  '9.......7',
  '....8....',
].join('')

export const maestro102 = (): SudokuBoard => givensBoard([...MAESTRO_102_82].map((c) => (c === '.' ? null : Number(c))))
