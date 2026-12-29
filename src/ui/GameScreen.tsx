import { useEffect, useReducer, useRef, useState } from 'react'
import { conflictingCells, findConflicts } from '../engine/conflicts'
import { cellLabel } from '../engine/topology'
import { writeAutosave } from '../session/autosave'
import type { Game } from '../session/game'
import { Grid } from './Grid'
import { downloadText, timestampedName } from './download'
import { keyAction, moveSelection } from './keys'
import { Keypad, type Mode } from './Keypad'

export interface GameScreenProps {
  game: Game
  onNewGrid: () => void
  onOpenText: (text: string) => void
}

/** Écran de jeu : grille, saisie, annotations, Annuler/Rétablir, export et import. */
export function GameScreen({ game, onNewGrid, onOpenText }: GameScreenProps) {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const [selected, setSelected] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode>('digit')
  const [warning, setWarning] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  /** Après tout coup : réaffiche et enregistre la partie dans le navigateur. */
  const changed = () => {
    const saved = writeAutosave(game)
    setWarning(
      saved.ok ? null : "La reprise automatique est indisponible : enregistrez la partie dans un fichier pour la garder.",
    )
    refresh()
  }

  /** Message de la dernière touche magique ; il disparaît au coup suivant. */
  const quiet = () => setSummary(null)

  const magic = () => {
    const report = game.magic()
    setSummary(
      report === null
        ? 'Touche magique : rien à ajouter, les candidats sont à jour.'
        : `Touche magique : ${report.passes} passe${report.passes > 1 ? 's' : ''}, ${report.added} candidat${report.added > 1 ? 's' : ''} ajouté${report.added > 1 ? 's' : ''}, ${report.pointing} pointage${report.pointing > 1 ? 's' : ''}, ${report.hidden} hidden single${report.hidden > 1 ? 's' : ''} posé${report.hidden > 1 ? 's' : ''}.`,
    )
    changed()
  }

  /** Naked Singles ou Hidden Singles en boucle : compte rendu comme dans la version Python, sélection sur la dernière pose. */
  const singles = (name: 'Naked Single' | 'Hidden Single') => {
    const placed = name === 'Naked Single' ? game.nakedSingles() : game.hiddenSingles()
    if (placed.length === 0) {
      setSummary(
        game.hasCandidates()
          ? `Aucun ${name} détecté.`
          : `Aucun ${name} détecté : la grille n’a pas de candidats. Lancez la Touche magique ou annotez la grille.`,
      )
    } else {
      setSummary(
        `${placed.length} ${name}${placed.length > 1 ? 's' : ''} posé${placed.length > 1 ? 's' : ''} jusqu’à épuisement : ${placed
          .map((p) => `${p.digit} en ${cellLabel(p.cell)}`)
          .join(', ')}.`,
      )
      setSelected(placed[placed.length - 1]!.cell)
    }
    changed()
  }

  const enter = (digit: number) => {
    quiet()
    if (selected === null) return
    if (mode === 'digit') game.placeDigit(selected, digit)
    else game.toggleCandidate(selected, digit)
    changed()
  }
  const erase = () => {
    quiet()
    if (selected === null) return
    game.erase(selected)
    changed()
  }
  const undo = () => {
    quiet()
    game.undo()
    changed()
  }
  const redo = () => {
    quiet()
    game.redo()
    changed()
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = keyAction(event)
      if (action === null) return
      event.preventDefault()
      switch (action.kind) {
        case 'digit':
          enter(action.digit)
          break
        case 'erase':
          erase()
          break
        case 'toggle-mode':
          setMode((m) => (m === 'digit' ? 'note' : 'digit'))
          break
        case 'undo':
          undo()
          break
        case 'redo':
          redo()
          break
        case 'move':
          setSelected((cell) => moveSelection(cell ?? 0, action.key))
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const conflicts = conflictingCells(findConflicts(game.board))

  return (
    <main className="screen play">
      <div className="board-area">
        <Grid board={game.board} selected={selected} onSelect={setSelected} conflicts={conflicts} />
      </div>
      <div className="controls">
        <div className="history" role="group" aria-label="Historique">
          <button type="button" onClick={undo} disabled={!game.history.canUndo}>
            Annuler
          </button>
          <button type="button" onClick={redo} disabled={!game.history.canRedo}>
            Rétablir
          </button>
          <span className="counts" aria-live="polite">
            {game.history.undoCount()} coup{game.history.undoCount() > 1 ? 's' : ''}
          </span>
        </div>
        <Keypad mode={mode} onMode={setMode} onDigit={enter} onErase={erase} />
        <div className="solving" role="group" aria-label="Aides à la résolution">
          <button type="button" className="magic" onClick={magic}>
            <span aria-hidden="true">✨ </span>Touche magique
          </button>
          <button type="button" onClick={() => singles('Naked Single')}>
            Naked Single
          </button>
          <button type="button" onClick={() => singles('Hidden Single')}>
            Hidden Single
          </button>
        </div>
        {summary !== null && (
          <p className="status" role="status">
            {summary}
          </p>
        )}
        <div className="files" role="group" aria-label="Fichiers">
          <button type="button" onClick={() => downloadText(timestampedName(), game.exportText())}>
            Enregistrer
          </button>
          <button type="button" onClick={() => fileInput.current?.click()}>
            Ouvrir
          </button>
          <button type="button" onClick={onNewGrid}>
            Nouvelle grille
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Fichier de partie"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onOpenText(await file.text())
            }}
          />
        </div>
        {warning !== null && (
          <p className="warning" role="alert">
            {warning}
          </p>
        )}
      </div>
    </main>
  )
}
