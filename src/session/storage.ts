import { type BoardSnapshot, type CellSnapshot, digitBit, digitsOf, SudokuBoard } from '../engine/board'
import { ValueError } from '../engine/errors'
import type { ValidationOracle } from '../engine/oracle'
import { CELLS, cellLabel } from '../engine/topology'
import { type HistoryEntry, HistoryStack } from './commands'

/** Version du format de partie, celle de la version Python v2.3 (REQ-STO-001, REQ-STO-003). */
export const SCHEMA_VERSION = 3
const SUPPORTED_VERSIONS = [2, 3]

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type JsonObject = { [key: string]: Json }

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Représentation textuelle d'une valeur JSON comme `repr` de Python, pour reprendre ses messages d'erreur. */
export function pyRepr(value: unknown): string {
  if (value === null || value === undefined) return 'None'
  if (value === true) return 'True'
  if (value === false) return 'False'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') {
    const quote = value.includes("'") && !value.includes('"') ? '"' : "'"
    return quote + value.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`) + quote
  }
  if (Array.isArray(value)) return `[${value.map(pyRepr).join(', ')}]`
  if (isObject(value)) return `{${Object.entries(value).map(([k, v]) => `${pyRepr(k)}: ${pyRepr(v)}`).join(', ')}}`
  return String(value)
}

/** Valeur de vérité comme `bool` de Python. */
function pyBool(value: unknown): boolean {
  if (value === null || value === undefined || value === false || value === 0 || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  if (isObject(value)) return Object.keys(value).length > 0
  return true
}

/** Conversion `int(d)` de Python pour un chiffre de candidat. */
function pyInt(value: unknown): number {
  if (typeof value === 'number') return Math.trunc(value)
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string' && /^\s*[+-]?\d+\s*$/.test(value)) return Number.parseInt(value, 10)
  throw new ValueError(`int() impossible pour ${pyRepr(value)}`)
}

function serializeSnapshot(snapshot: BoardSnapshot): Json[] {
  return snapshot.map((cell) => ({
    value: cell.value,
    given: cell.given,
    candidates: digitsOf(cell.cands),
    excluded: digitsOf(cell.excl),
  }))
}

function digitMask(raw: unknown[]): number {
  let mask = 0
  for (const item of raw) {
    const digit = pyInt(item)
    if (digit >= 1 && digit <= 9) mask |= digitBit(digit)
  }
  return mask
}

function deserializeSnapshot(raw: unknown): BoardSnapshot {
  if (!Array.isArray(raw) || raw.length !== CELLS) {
    throw new ValueError('Snapshot de grille invalide : 81 cases attendues.')
  }
  const cells: CellSnapshot[] = []
  for (const item of raw) {
    if (!isObject(item)) throw new ValueError('Format de case invalide dans le fichier JSON.')
    const value = item.value ?? null
    if (value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 9)) {
      throw new ValueError(`Valeur de case invalide : ${pyRepr(value)}`)
    }
    const given = pyBool(item.given ?? false)
    const rawCands = 'candidates' in item ? item.candidates : []
    const rawExcl = 'excluded' in item ? item.excluded : []
    if (!Array.isArray(rawCands) || !Array.isArray(rawExcl)) {
      throw new ValueError("Les listes 'candidates' et 'excluded' doivent être des tableaux.")
    }
    cells.push(Object.freeze({ value, given, cands: digitMask(rawCands), excl: digitMask(rawExcl) }))
  }
  return cells
}

/**
 * Premier chiffre d'un ensemble de chiffres dans l'ordre d'itération d'un `set` Python.
 * Les petits entiers sont rangés par `chiffre % 8` dans une table de 8 cases (jusqu'à 4 éléments), ou par valeur
 * dans une table plus grande. Seul le premier compte ici : c'est celui que `next(iter(...))` retourne.
 */
function firstPythonOrder(mask: number, tableOfEight: boolean): number {
  const digits = digitsOf(mask)
  if (!tableOfEight || digits.length > 4) return digits[0]!
  const slot = (d: number): number => {
    if (d === 9) return digits.includes(1) ? 6 : 1
    return d % 8
  }
  return [...digits].sort((a, b) => slot(a) - slot(b) || a - b)[0]!
}

export interface Diff {
  kind: 'placement' | 'elimination'
  cell: number
  played: number
}

/**
 * Action principale d'une entrée d'historique, en comparant avant et après : la première pose d'un chiffre, sinon la
 * première exclusion apparue dans une case vide. Les effacements et les réinitialisations n'ont pas d'action.
 */
export function diffEntry(entry: HistoryEntry): Diff | null {
  let placement: Diff | null = null
  let elimination: Diff | null = null
  for (let cell = 0; cell < CELLS; cell++) {
    const before = entry.before[cell]!
    const after = entry.after[cell]!
    if (before.value === null && after.value !== null && !after.given && placement === null) {
      placement = { kind: 'placement', cell, played: after.value }
    }
    if (after.value === null && before.value === null && elimination === null) {
      const added = after.excl & ~before.excl
      if (added) {
        const copyPath = (digitsOf(after.excl).length >> 2) > digitsOf(before.excl).length
        const tableOfEight = copyPath ? digitsOf(after.excl).length < 5 : true
        elimination = { kind: 'elimination', cell, played: firstPythonOrder(added, tableOfEight) }
      }
    }
  }
  return placement ?? elimination
}

function serializeEntry(entry: HistoryEntry, oracle: ValidationOracle | null): Json {
  const result: JsonObject = {
    label: entry.label,
    before: serializeSnapshot(entry.before),
    after: serializeSnapshot(entry.after),
  }
  if (oracle !== null && oracle.isActive()) {
    const diff = diffEntry(entry)
    if (diff !== null) {
      const ok =
        diff.kind === 'placement'
          ? oracle.checkPlacement(diff.cell, diff.played)
          : oracle.checkElimination(diff.cell, diff.played)
      if (!ok) {
        result.error = {
          kind: diff.kind,
          coord: cellLabel(diff.cell),
          played: diff.played,
          expected: oracle.solution![diff.cell]!,
        }
      }
    }
  }
  return result
}

function deserializeEntry(raw: unknown): HistoryEntry {
  if (!isObject(raw)) throw new ValueError("Entrée d'historique invalide.")
  const label = 'label' in raw ? String(raw.label) : 'Action'
  return { label, before: deserializeSnapshot(raw.before), after: deserializeSnapshot(raw.after) }
}

/** Contenu d'un fichier de partie : la grille et les deux piles, avec annotation des erreurs si l'oracle est actif. */
export function serializeGame(
  board: SudokuBoard,
  history: HistoryStack,
  oracle: ValidationOracle | null = null,
): JsonObject {
  const { undo, redo } = history.exportEntries()
  return {
    schema_version: SCHEMA_VERSION,
    board: serializeSnapshot(board.snapshot()),
    history: {
      undo: undo.map((entry) => serializeEntry(entry, oracle)),
      redo: redo.map((entry) => serializeEntry(entry, oracle)),
    },
  }
}

/** Texte JSON d'une partie, mis en forme comme Python (`indent=2`, sans échappement des accents) ; `indent` indéfini donne un texte compact. */
export function saveGame(
  board: SudokuBoard,
  history: HistoryStack,
  oracle: ValidationOracle | null = null,
  indent: number | undefined = 2,
): string {
  return JSON.stringify(serializeGame(board, history, oracle), null, indent)
}

/** Charge une partie. Accepte les schémas 2 et 3. Lève `SyntaxError` (JSON mal formé) ou `ValueError`. */
export function loadGame(text: string): { board: SudokuBoard; history: HistoryStack } {
  const raw: unknown = JSON.parse(text)
  if (!isObject(raw)) throw new ValueError('Fichier de sauvegarde JSON invalide.')
  const version = raw.schema_version ?? null
  if (typeof version !== 'number' || !SUPPORTED_VERSIONS.includes(version)) {
    throw new ValueError(
      `Version de schéma non prise en charge : ${pyRepr(version)} (attendu : [${SUPPORTED_VERSIONS.join(', ')}]).`,
    )
  }
  const board = new SudokuBoard()
  board.restore(deserializeSnapshot(raw.board))
  const rawHistory = 'history' in raw ? raw.history : {}
  if (!isObject(rawHistory)) throw new ValueError("Section 'history' invalide dans le fichier JSON.")
  const rawUndo = 'undo' in rawHistory ? rawHistory.undo : []
  const rawRedo = 'redo' in rawHistory ? rawHistory.redo : []
  if (!Array.isArray(rawUndo) || !Array.isArray(rawRedo)) {
    throw new ValueError('Les piles \'undo\' et \'redo\' doivent être des listes.')
  }
  const history = new HistoryStack()
  history.loadEntries(rawUndo.map(deserializeEntry), rawRedo.map(deserializeEntry))
  return { board, history }
}
