import { describe, expect, it } from 'vitest'
import { type BoardSnapshot, SudokuBoard } from '../../src/engine/board'
import { solveUnique } from '../../src/engine/backtracking'
import { ValidationOracle } from '../../src/engine/oracle'
import { HistoryStack, SetValueCommand, ToggleCandidateCommand } from '../../src/session/commands'
import { loadGame, saveGame, serializeGame } from '../../src/session/storage'
import { type EncodedBoard, readFixture } from '../parity/format'
import { type CommandSpec, decodeBoard, encodeSnapshot, givensBoard, gridBoard, hashOf, oracleOf, savedFile, snapshotHash, toCommand } from './helpers'

interface LoadOk {
  ok: true
  board: EncodedBoard
  hash: string
  undo: { label: string; before: EncodedBoard; after: EncodedBoard }[]
  redo: { label: string; before: EncodedBoard; after: EncodedBoard }[]
  resaved_with_oracle: unknown
  resaved_without_oracle_is_stripped?: boolean
}
interface LoadResult {
  ok: boolean
  board?: EncodedBoard
  hash?: string
  undo?: LoadOk['undo']
  redo?: LoadOk['redo']
  error?: { type: string; message: string | null }
}
const loads = readFixture<Record<string, LoadOk>>('storage-load.json')
const invalids = readFixture<{ name: string; text: string; expected: LoadResult }[]>('storage-invalid.json')
const saves = readFixture<
  {
    seed: number
    grid: string
    ops: { op: 'execute' | 'undo' | 'redo'; cmd?: CommandSpec }[]
    with_oracle: unknown
    errors: number
  }[]
>('storage-save.json')

const entriesOf = (snaps: readonly { label: string; before: BoardSnapshot; after: BoardSnapshot }[]) =>
  snaps.map((e) => ({ label: e.label, before: encodeSnapshot(e.before), after: encodeSnapshot(e.after) }))

function play(gridName: string, ops: { op: 'execute' | 'undo' | 'redo'; cmd?: CommandSpec }[]) {
  const board = gridBoard(gridName)
  const history = new HistoryStack()
  for (const op of ops) {
    if (op.op === 'execute') history.execute(toCommand(op.cmd!), board)
    else if (op.op === 'undo') history.undo(board)
    else history.redo(board)
  }
  return { board, history }
}

const countErrors = (payload: unknown): number => {
  const h = (payload as { history: { undo: object[]; redo: object[] } }).history
  return [...h.undo, ...h.redo].filter((e) => 'error' in e).length
}

// Feature: Sauvegarde et chargement JSON (REQ-WEB-005)
describe('REQ-WEB-005 : sauvegarde', () => {
  // Scenario REQ-WEB-005-S01 : parties de la fixture storage-save
  it.each(saves.map((s) => [s.seed, s] as const))('enregistre la partie %i comme Python, erreurs comprises', (_seed, save) => {
    const { board, history } = play(save.grid, save.ops)
    const payload = serializeGame(board, history, oracleOf(save.grid))
    expect(JSON.parse(JSON.stringify(payload))).toEqual(save.with_oracle)
    expect(countErrors(payload)).toBe(save.errors)
  })

  // Scenario REQ-WEB-005-S02 : sans oracle ou avec un oracle inactif, aucune annotation
  it("n'annote rien sans oracle ou avec un oracle inactif", () => {
    for (const save of saves) {
      const { board, history } = play(save.grid, save.ops)
      expect(countErrors(serializeGame(board, history))).toBe(0)
      expect(countErrors(serializeGame(board, history, new ValidationOracle(null)))).toBe(0)
    }
  })

  // Scenario REQ-WEB-005-S03 : texte identique octet pour octet aux fichiers Python
  it.each(Object.keys(loads))('réécrit %s à l’identique du fichier Python', (name) => {
    const text = savedFile(name)
    const { board, history } = loadGame(text)
    const oracle = new ValidationOracle(solveUnique(board.snapshot().map((c) => (c.given ? c.value : null))))
    // Les fichiers de schéma 2 sont réécrits en schéma 3 : seul le numéro de version change.
    expect(saveGame(board, history, oracle)).toBe(text.replace('"schema_version": 2', '"schema_version": 3'))
  })

  // Scenario REQ-WEB-005-S04 : aller-retour d'une partie jouée
  it('retrouve la grille et les deux piles après enregistrement et rechargement', () => {
    const board = gridBoard('Grille97')
    const history = new HistoryStack()
    for (let digit = 1; digit <= 9; digit++) board.populateCandidatesForDigit(digit)
    const [a, b, c] = Array.from({ length: 81 }, (_, i) => i).filter((i) => board.candidates(i).length > 1)
    history.execute(new SetValueCommand(a!, board.candidates(a!)[0]!), board)
    history.execute(new ToggleCandidateCommand(b!, board.candidates(b!)[0]!), board)
    history.execute(new ToggleCandidateCommand(c!, board.candidates(c!)[0]!), board)
    expect(history.undoCount()).toBe(3)
    history.undo(board)
    history.undo(board)
    const text = saveGame(board, history)
    const loaded = loadGame(text)
    expect(hashOf(loaded.board)).toBe(hashOf(board))
    expect(loaded.history.undoCount()).toBe(1)
    expect(loaded.history.redoCount()).toBe(2)
    loaded.history.redo(loaded.board)
    history.redo(board)
    expect(hashOf(loaded.board)).toBe(hashOf(board))
    loaded.history.redo(loaded.board)
    history.redo(board)
    expect(hashOf(loaded.board)).toBe(hashOf(board))
    expect(loaded.history.canRedo).toBe(false)
    expect(saveGame(loaded.board, loaded.history)).toBe(saveGame(board, history))
  })
})

describe('REQ-WEB-005 : chargement', () => {
  // Scenario REQ-WEB-005-S05 : chargement des 9 fichiers de data
  it.each(Object.entries(loads))('charge %s comme Python', (name, expected) => {
    const { board, history } = loadGame(savedFile(name))
    expect(hashOf(board)).toBe(expected.hash)
    expect(encodeSnapshot(board.snapshot())).toEqual(expected.board)
    const { undo, redo } = history.exportEntries()
    expect(entriesOf(undo)).toEqual(expected.undo)
    expect(entriesOf(redo)).toEqual(expected.redo)
    expect(undo.every((e) => snapshotHash(e.before).length === 16)).toBe(true)
  })

  const rejected = invalids.filter((c) => !c.expected.ok)
  const tolerated = invalids.filter((c) => c.expected.ok)

  // Scenario REQ-WEB-005-S06 : fichiers invalides de la fixture storage-invalid
  it.each(rejected.map((c) => [c.name, c] as const))('rejette %s comme Python', (_name, c) => {
    let error: Error | null = null
    try {
      loadGame(c.text)
    } catch (e) {
      error = e as Error
    }
    expect(error).not.toBeNull()
    const type = error instanceof SyntaxError ? 'JSONDecodeError' : error!.name
    expect(type).toBe(c.expected.error!.type)
    if (c.expected.error!.message !== null) expect(error!.message).toBe(c.expected.error!.message)
  })

  // Scenario REQ-WEB-005-S07 : fichiers tolérés de la fixture storage-invalid
  it.each(tolerated.map((c) => [c.name, c] as const))('tolère %s comme Python', (_name, c) => {
    const { board, history } = loadGame(c.text)
    expect(hashOf(board)).toBe(c.expected.hash)
    expect(encodeSnapshot(board.snapshot())).toEqual(c.expected.board)
    expect(entriesOf(history.exportEntries().undo)).toEqual(c.expected.undo)
    expect(entriesOf(history.exportEntries().redo)).toEqual(c.expected.redo)
  })

  it('accepte le schéma 2 et refuse les autres versions', () => {
    const text = (version: number) => JSON.stringify({ schema_version: version, board: JSON.parse(saveGame(new SudokuBoard(), new HistoryStack())).board })
    expect(() => loadGame(text(2))).not.toThrow()
    expect(() => loadGame(text(3))).not.toThrow()
    expect(() => loadGame(text(4))).toThrowError(/Version de schéma non prise en charge : 4/)
  })

  it('reconstruit une grille depuis son encodage (garde-fou des helpers)', () => {
    const board = givensBoard(Array.from({ length: 81 }, (_, i) => (i === 0 ? 5 : null)))
    expect(hashOf(decodeBoard(encodeSnapshot(board.snapshot())))).toBe(hashOf(board))
  })
})
