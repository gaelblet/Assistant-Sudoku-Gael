import { useEffect, useReducer, useRef, useState } from 'react'
import { conflictingCells, findConflicts } from '../engine/conflicts'
import { cellLabel } from '../engine/topology'
import { writeAutosave } from '../session/autosave'
import type { Game } from '../session/game'
import type { ValidationMode } from '../session/validation'
import { Grid } from './Grid'
import { downloadText, timestampedName } from './download'
import { keyAction, moveSelection } from './keys'
import { Keypad } from './Keypad'
import { type Mode, nextMode } from './mode'

export interface GameScreenProps {
  game: Game
  onNewGrid: () => void
  onOpenText: (text: string) => void
}

/** Écran de jeu : grille, saisie, annotations, Annuler/Rétablir, aides, validation, export et import. */
export function GameScreen({ game, onNewGrid, onOpenText }: GameScreenProps) {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const [selected, setSelected] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode>('digit')
  const [activeDigit, setActiveDigit] = useState<number | null>(null)
  // Comme en Python : validation différée au départ, désactivée si la grille n'a pas une solution unique.
  const [validation, setValidation] = useState<ValidationMode>(game.oracle.isActive() ? 'deferred' : 'off')
  const [menuOpen, setMenuOpen] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  /** Après tout coup : réaffiche et enregistre la partie dans le navigateur. */
  const changed = () => {
    const saved = writeAutosave(game)
    setWarning(
      saved.ok ? null : "La reprise automatique est indisponible : enregistrez la partie dans un fichier pour la garder.",
    )
    refresh()
  }

  /** Efface le dernier message : il ne vaut que jusqu'à l'action suivante. */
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

  const toggleValidation = () => setValidation((v) => (v === 'immediate' ? 'deferred' : v === 'deferred' ? 'immediate' : v))

  /** « Où est mon erreur ? » : sélectionne la première erreur sans toucher à la grille ni à l'historique. */
  const whereIsMyError = () => {
    const report = game.findFirstError()
    if (report.cell !== null) setSelected(report.cell)
    setSummary(report.message)
  }

  /** Réinitialise à l'énoncé, comme en Python : un coup annulable, avec les mêmes messages. */
  const reset = () => {
    setMenuOpen(false)
    if (game.reset()) setSummary('Grille réinitialisée à l’énoncé initial. Annuler permet de la retrouver.')
    else setSummary('La grille est déjà à son état initial.')
    changed()
  }

  /** Passe au mode suivant ; le chiffre évalué n'est mis en évidence que dans le mode Candidat. */
  const cycleMode = () => {
    setMode(nextMode)
    setActiveDigit(null)
  }

  /** Mode Candidat : évalue un chiffre sur toute la grille, comme un clic sur le tableau de suivi de la version Python. */
  const evaluateDigit = (digit: number) => {
    const { report, changed: didChange } = game.digitCycle(digit)
    setActiveDigit(digit)
    if (report.placed.length > 0) setSelected(report.placed[report.placed.length - 1]!)
    const placed = report.placed.length > 0 ? report.placed.map(cellLabel).join(', ') : 'aucun'
    setSummary(
      `Chiffre ${digit} : +${report.added} candidat${report.added > 1 ? 's' : ''}, ${report.pointing} pointage${report.pointing > 1 ? 's' : ''}, ${report.hidden} single${report.hidden > 1 ? 's' : ''} posé${report.hidden > 1 ? 's' : ''} (${placed})${didChange ? '' : ' (aucun changement, historique inchangé)'}.`,
    )
    changed()
  }

  const enter = (digit: number) => {
    quiet()
    if (mode === 'candidate') {
      evaluateDigit(digit)
      return
    }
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
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false)
        return
      }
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
          cycleMode()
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

  // Un appui en dehors du menu le referme.
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen])

  const conflicts = conflictingCells(findConflicts(game.board))
  const wrong = validation === 'immediate' ? game.wrongCells() : undefined
  const undoCount = game.history.undoCount()
  const redoCount = game.history.redoCount()
  const validationLabel = { off: 'OFF', deferred: 'DIFFÉRÉ', immediate: 'IMMÉDIAT' }[validation]

  return (
    <main className="screen play">
      <div className="board-area">
        <Grid
          board={game.board}
          selected={selected}
          onSelect={setSelected}
          conflicts={conflicts}
          wrong={wrong}
          activeDigit={mode === 'candidate' ? activeDigit : null}
        />
      </div>
      <div className="controls">
        <div className="toolbar">
          <div className="history" role="group" aria-label="Historique">
            <button
              type="button"
              className="icon"
              aria-label="Annuler"
              title="Annuler (Ctrl+Z)"
              onClick={undo}
              disabled={!game.history.canUndo}
            >
              <span aria-hidden="true">↶</span>
              <span className="badge" aria-hidden="true">
                {undoCount}
              </span>
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Rétablir"
              title="Rétablir (Ctrl+Y)"
              onClick={redo}
              disabled={!game.history.canRedo}
            >
              <span aria-hidden="true">↷</span>
              <span className="badge" aria-hidden="true">
                {redoCount}
              </span>
            </button>
          </div>
          <button
            type="button"
            className={`toggle mode ${mode}`}
            title="Changer de mode : Chiffre, Annotation, Candidat (Espace)"
            onClick={cycleMode}
          >
            Mode : {{ digit: 'Chiffre', note: 'Annotation', candidate: 'Candidat' }[mode]}
          </button>
          <div className="menu-wrap" ref={menu}>
            <button
              type="button"
              className="icon"
              aria-label="Menu"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              aria-controls="game-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span aria-hidden="true">☰</span>
            </button>
            {menuOpen && (
              <div id="game-menu" className="menu-pop" role="group" aria-label="Fichiers et parties">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    downloadText(timestampedName(), game.exportText())
                  }}
                >
                  Enregistrer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    fileInput.current?.click()
                  }}
                >
                  Ouvrir
                </button>
                <button type="button" onClick={reset}>
                  Réinitialiser
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onNewGrid()
                  }}
                >
                  Nouvelle grille
                </button>
              </div>
            )}
          </div>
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
        <div className="validation" role="group" aria-label="Validation">
          <button
            type="button"
            className={`toggle validation-mode ${validation}`}
            disabled={validation === 'off'}
            title="Valider en direct ou à la demande"
            onClick={toggleValidation}
          >
            Validation : {validationLabel}
          </button>
          <button type="button" disabled={validation === 'off'} onClick={whereIsMyError}>
            Où est mon erreur ?
          </button>
        </div>
        <Keypad onDigit={enter} onErase={erase} activeDigit={mode === 'candidate' ? activeDigit : undefined} />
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
        {warning !== null && (
          <p className="warning" role="alert">
            {warning}
          </p>
        )}
      </div>
    </main>
  )
}
