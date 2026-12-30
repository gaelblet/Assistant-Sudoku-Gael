import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { solveInfo } from '../engine/backtracking'
import { SudokuBoard } from '../engine/board'
import { conflictingCells, findConflicts } from '../engine/conflicts'
import { cellLabel, CELLS } from '../engine/topology'
import { Brand } from './Brand'
import { Grid } from './Grid'
import { keyAction, moveSelection } from './keys'
import { rotatedCell, rotateValues } from './rotate'
import { Keypad } from './Keypad'

export interface SetupScreenProps {
  /** Chiffres de départ (81 valeurs) : vide pour une saisie à la main, ou le résultat d'une reconnaissance. */
  initial?: readonly (number | null)[]
  /** Cases à vérifier en priorité (reconnaissance incertaine). */
  uncertain?: ReadonlySet<number>
  /** Contenu affiché au-dessus de la grille, par exemple la photo redressée ; reçoit le nombre de quarts de tour appliqués. */
  header?: ReactNode | ((quarterTurns: number) => ReactNode)
  /** Propose de pivoter la grille d'un quart de tour (lecture d'une photo mal orientée). */
  rotatable?: boolean
  onStart: (givens: (number | null)[]) => void
  onCancel: () => void
}

function boardOf(values: readonly (number | null)[]): SudokuBoard {
  const board = new SudokuBoard()
  values.forEach((digit, cell) => {
    if (digit !== null) board.setValue(cell, digit, { given: true, cleanupPeers: false })
  })
  return board
}

/** Saisie ou vérification d'une grille avant la partie : chiffres, conflits et contrôle du solveur. */
export function SetupScreen({ initial, uncertain, header, rotatable, onStart, onCancel }: SetupScreenProps) {
  const [turns, setTurns] = useState(0)
  const [values, setValues] = useState<(number | null)[]>(() => Array.from({ length: CELLS }, (_, i) => initial?.[i] ?? null))
  const [selected, setSelected] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const board = useMemo(() => boardOf(values), [values])
  const conflicts = useMemo(() => findConflicts(board), [board])
  const filled = values.filter((v) => v !== null).length
  const verdict = useMemo(() => (conflicts.length === 0 && filled > 0 ? solveInfo(values).status : null), [conflicts, filled, values])

  const turn = () => {
    setValues((current) => rotateValues(current))
    setSelected((cell) => (cell === null ? null : rotatedCell(cell)))
    setTurns((t) => (t + 1) % 4)
    setMessage(null)
  }
  const flagged = useMemo(
    () => (uncertain ? new Set([...uncertain].map((cell) => rotatedCell(cell, turns))) : undefined),
    [uncertain, turns],
  )

  const set = (cell: number, digit: number | null) => {
    setValues((current) => current.map((v, i) => (i === cell ? digit : v)))
    setMessage(null)
  }
  const enter = (digit: number) => selected !== null && set(selected, digit)
  const erase = () => selected !== null && set(selected, null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = keyAction(event)
      if (action === null) return
      if (action.kind === 'digit') enter(action.digit)
      else if (action.kind === 'erase') erase()
      else if (action.kind === 'move') setSelected((cell) => moveSelection(cell ?? 0, action.key))
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const houseName = { row: 'ligne', col: 'colonne', box: 'bloc' }
  const conflictMessage =
    conflicts.length === 0
      ? null
      : `Conflit : deux ${conflicts[0]!.digit} dans la ${houseName[conflicts[0]!.house.kind]} ${conflicts[0]!.house.index + 1} (${conflicts[0]!.cells.map(cellLabel).join(', ')}).`

  const start = () => {
    if (conflictMessage !== null) {
      setMessage(conflictMessage)
      return
    }
    if (filled === 0) {
      setMessage('La grille est vide : saisissez au moins un chiffre.')
      return
    }
    onStart(values)
  }

  const status =
    verdict === 'unique'
      ? 'Solution unique.'
      : verdict === 'none'
        ? 'Cette grille n’a pas de solution : vérifiez les chiffres.'
        : verdict === 'multiple'
          ? 'Cette grille a plusieurs solutions : un chiffre manque peut-être.'
          : ''

  return (
    <main className="screen setup">
      <header className="app-bar">
        <Brand title={rotatable ? 'Vérification de la grille lue' : 'Saisie de la grille'} />
      </header>
      {typeof header === 'function' ? header(turns) : header}
      <div className="board-area">
        <Grid
          board={board}
          selected={selected}
          onSelect={setSelected}
          conflicts={conflictingCells(conflicts)}
          uncertain={flagged}
        />
      </div>
      <div className="controls">
        <div className="message-card">
          <p className="status" role="status">
            {message ?? conflictMessage ?? status}
          </p>
        </div>
        <Keypad onDigit={enter} onErase={erase} />
        <div className="files">
          <button type="button" className="primary" onClick={start}>
            Commencer la partie
          </button>
          {rotatable && (
            <button type="button" onClick={turn}>
              Pivoter la grille
            </button>
          )}
          <button type="button" onClick={onCancel}>
            Retour
          </button>
        </div>
      </div>
    </main>
  )
}
