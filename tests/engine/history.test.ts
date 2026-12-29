import { describe, expect, it } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { HistoryStack, SetValueCommand, ToggleCandidateCommand } from '../../src/session/commands'
import { readFixture } from '../parity/format'
import { type CommandSpec, gridBoard, hashOf, snapshotHash, toCommand } from './helpers'

interface HistoryOp {
  op: 'execute' | 'undo' | 'redo'
  cmd?: CommandSpec
  label?: string
  result: boolean | string | null
  undo: number
  redo: number
  hash: string
}
interface FinalEntry {
  label: string
  before: string
  after: string
}
interface Sequence {
  seed: number
  grid: string
  ops: HistoryOp[]
  final: { hash: string; undo: FinalEntry[]; redo: FinalEntry[] }
}
const sequences = readFixture<Sequence[]>('history-ops.json')

const digest = (entries: readonly { label: string; before: Parameters<typeof snapshotHash>[0]; after: Parameters<typeof snapshotHash>[0] }[]) =>
  entries.map((e) => ({ label: e.label, before: snapshotHash(e.before), after: snapshotHash(e.after) }))

// Feature: Historique Undo/Redo (REQ-TRV-001, repris par REQ-WEB-004)
describe('REQ-WEB-004 : historique', () => {
  // Scenario REQ-WEB-004-S05 : séquences de commandes de la fixture history-ops
  it.each(sequences.map((s) => [s.seed, s] as const))('rejoue la séquence %i comme Python', (_seed, sequence) => {
    const board = gridBoard(sequence.grid)
    const history = new HistoryStack()
    sequence.ops.forEach((op, step) => {
      const where = `séquence ${sequence.seed}, opération ${step} (${op.op})`
      if (op.op === 'execute') {
        const command = toCommand(op.cmd!)
        expect(command.label, where).toBe(op.label)
        expect(history.execute(command, board), where).toBe(op.result)
      } else if (op.op === 'undo') {
        expect(history.undo(board), where).toBe(op.result)
      } else {
        expect(history.redo(board), where).toBe(op.result)
      }
      expect(history.undoCount(), where).toBe(op.undo)
      expect(history.redoCount(), where).toBe(op.redo)
      expect(hashOf(board), where).toBe(op.hash)
    })
    expect(hashOf(board)).toBe(sequence.final.hash)
    const { undo, redo } = history.exportEntries()
    expect(digest(undo)).toEqual(sequence.final.undo)
    expect(digest(redo)).toEqual(sequence.final.redo)
  })

  // Scenario REQ-WEB-004-S06 : une commande sans effet n'empile rien
  it("n'empile pas une commande sans effet", () => {
    const board = new SudokuBoard()
    const history = new HistoryStack()
    expect(history.execute(new SetValueCommand(0, null), board)).toBe(false)
    expect(history.canUndo).toBe(false)
    expect(history.undoCount()).toBe(0)
  })

  // Scenario REQ-WEB-004-S07 : Undo et Redo sur des piles vides ne font rien
  it('ne fait rien pour Undo et Redo sur des piles vides', () => {
    const board = new SudokuBoard()
    const history = new HistoryStack()
    const before = hashOf(board)
    expect(history.undo(board)).toBeNull()
    expect(history.redo(board)).toBeNull()
    expect(hashOf(board)).toBe(before)
  })

  // Scenario REQ-WEB-004-S08 : une nouvelle commande vide la pile Redo
  it('vide la pile Redo quand une nouvelle commande est exécutée', () => {
    const board = new SudokuBoard()
    const history = new HistoryStack()
    history.execute(new SetValueCommand(0, 5), board)
    history.undo(board)
    expect(history.canRedo).toBe(true)
    history.execute(new ToggleCandidateCommand(1, 3), board)
    expect(history.canRedo).toBe(false)
    expect(history.redoCount()).toBe(0)
  })
})
