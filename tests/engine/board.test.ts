import { describe, expect, it } from 'vitest'
import { type BoardSnapshot, SudokuBoard } from '../../src/engine/board'
import { readFixture } from '../parity/format'
import { gridBoard, hashOf } from './helpers'

interface BoardOp {
  op: string
  idx?: number
  digit?: number | null
  given?: boolean
  cleanup?: boolean
  force?: boolean
  ignore_exclusion?: boolean
  record_exclusion?: boolean
  snapshot?: number
  result: unknown
  error: { type: string; message: string } | null
  hash: string
}
interface Sequence {
  seed: number
  start: string | null
  ops: BoardOp[]
}
const sequences = readFixture<Sequence[]>('board-ops.json')

function apply(board: SudokuBoard, op: BoardOp, snapshots: BoardSnapshot[]): unknown {
  switch (op.op) {
    case 'set_value':
      return board.setValue(op.idx!, op.digit!, { given: op.given, cleanupPeers: op.cleanup })
    case 'add_candidate':
      return board.addCandidate(op.idx!, op.digit!, { force: op.force, ignoreExclusion: op.ignore_exclusion })
    case 'remove_candidate':
      return board.removeCandidate(op.idx!, op.digit!, { recordExclusion: op.record_exclusion })
    case 'populate':
      return board.populateCandidatesForDigit(op.digit!)
    case 'clear_keep_givens':
      board.clearNonGivenValuesAndKeepGivens()
      return null
    case 'allowed_digits':
      return board.allowedDigits(op.idx!)
    case 'snapshot':
      snapshots.push(board.snapshot())
      return snapshots.length - 1
    case 'restore':
      board.restore(snapshots[op.snapshot!]!)
      return null
    default:
      throw new Error(`opération inconnue : ${op.op}`)
  }
}

// Feature: Grille identique à la version Python (REQ-WEB-004)
describe('REQ-WEB-004 : opérations de grille', () => {
  // Scenario REQ-WEB-004-S01 : séquences d'opérations de la fixture board-ops
  it.each(sequences.map((s) => [s.seed, s] as const))('rejoue la séquence %i comme Python', (_seed, sequence) => {
    const board = sequence.start === null ? new SudokuBoard() : gridBoard(sequence.start)
    const snapshots: BoardSnapshot[] = []
    sequence.ops.forEach((op, step) => {
      let result: unknown = null
      let error: { type: string; message: string } | null = null
      try {
        result = apply(board, op, snapshots)
      } catch (e) {
        error = { type: (e as Error).name, message: (e as Error).message }
      }
      const where = `séquence ${sequence.seed}, opération ${step} (${op.op})`
      expect(error, where).toEqual(op.error)
      if (op.error === null) expect(result, where).toEqual(op.result)
      expect(hashOf(board), where).toBe(op.hash)
    })
  })

  // Scenario REQ-WEB-004-S02 : chiffre hors de 1 à 9 → ValueError
  it('refuse un chiffre hors de 1 à 9 sans modifier la grille', () => {
    const board = new SudokuBoard()
    const before = hashOf(board)
    for (const digit of [0, 10, -1, 1.5]) {
      expect(() => board.setValue(0, digit)).toThrowError(expect.objectContaining({ name: 'ValueError' }))
      expect(() => board.addCandidate(0, digit)).toThrowError(expect.objectContaining({ name: 'ValueError' }))
      expect(() => board.removeCandidate(0, digit)).toThrowError(expect.objectContaining({ name: 'ValueError' }))
      expect(() => board.populateCandidatesForDigit(digit)).toThrowError(expect.objectContaining({ name: 'ValueError' }))
    }
    expect(hashOf(board)).toBe(before)
  })

  // Scenario REQ-WEB-004-S03 : restaurer un instantané de mauvaise taille → ValueError
  it('refuse un instantané de 80 cases', () => {
    const board = new SudokuBoard()
    expect(() => board.restore(board.snapshot().slice(0, 80))).toThrowError(
      expect.objectContaining({ name: 'ValueError', message: 'Snapshot invalide : 81 cases attendues.' }),
    )
  })

  // Scenario REQ-WEB-004-S04 : un instantané restauré redonne exactement la position
  it('restaure valeurs, énoncés, candidats et exclusions', () => {
    const board = gridBoard('Grille96')
    for (let d = 1; d <= 9; d++) board.populateCandidatesForDigit(d)
    board.removeCandidate(1, board.candidates(1)[0]!)
    board.setValue(2, 5)
    const snapshot = board.snapshot()
    const hash = hashOf(board)
    board.clearNonGivenValuesAndKeepGivens()
    board.setValue(40, 7)
    expect(hashOf(board)).not.toBe(hash)
    board.restore(snapshot)
    expect(hashOf(board)).toBe(hash)
  })

  it('ne laisse pas un instantané changer après coup', () => {
    const board = new SudokuBoard()
    const snapshot = board.snapshot()
    board.setValue(0, 3)
    expect(snapshot[0]!.value).toBeNull()
    expect(Object.isFrozen(snapshot[0])).toBe(true)
  })
})
