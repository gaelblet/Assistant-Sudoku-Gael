import { useEffect, useReducer, useRef, useState } from 'react'
import { conflictingCells, findConflicts } from '../engine/conflicts'
import { type Hint, type NextStep, TECHNIQUES, type TechniqueId, findNextStep } from '../engine/techniques'
import { cellLabel } from '../engine/topology'
import { writeAutosave } from '../session/autosave'
import { type GridChange, isEmptyChange } from '../session/changes'
import type { Game } from '../session/game'
import type { ValidationMode } from '../session/validation'
import { Grid } from './Grid'
import { downloadText, timestampedName } from './download'
import { keyAction, moveSelection } from './keys'
import { Keypad } from './Keypad'
import { Brand } from './Brand'
import { GUIDE_URL } from './links'
import { type Mode, nextMode } from './mode'
import { POINTING_LINK, TECHNIQUE_LINKS, type TechniqueLink } from './technique-links'

/** Mot du message qui devient un lien vers une page d'explication (REQ-WEB-034). */
interface MessageLink extends TechniqueLink {
  label: string
}

/** Message de l'écran, dont un mot peut être un lien ouvert dans un nouvel onglet. */
function Message({ text, link }: { text: string; link: MessageLink | null }) {
  const at = link === null ? -1 : text.indexOf(link.label)
  if (link === null || at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <a href={link.url} target="_blank" rel="noopener noreferrer" title={`Explication sur ${link.site} (nouvel onglet)`}>
        {link.label}
      </a>
      {text.slice(at + link.label.length)}
    </>
  )
}

const techniqueLink = (id: TechniqueId): MessageLink => ({ label: TECHNIQUES.find((t) => t.id === id)!.name, ...TECHNIQUE_LINKS[id] })

/** Nom affiché d'une étape suggérée. */
const suggestionName = (step: NextStep): string => TECHNIQUES.find((t) => t.id === step)!.name

/** Fin du message de la Touche magique quand elle n'a rien ajouté : la technique suggérée, ou le constat qu'il n'y en a pas. */
function nextStepText(step: NextStep | null, hasCandidates: boolean): string {
  if (step !== null) return ` Technique suggérée : ${suggestionName(step)} (choisie dans la liste : touchez Chercher).`
  return hasCandidates ? ' Aucune technique disponible ne permet d’avancer.' : ''
}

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
  const [summaryLink, setSummaryLink] = useState<MessageLink | null>(null)
  const [technique, setTechnique] = useState<TechniqueId>('naked_pair')
  const [hint, setHint] = useState<Hint | null>(null)
  const [change, setChange] = useState<GridChange | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  /** Après tout coup : réaffiche et enregistre la partie dans le navigateur. */
  const changed = () => {
    const saved = writeAutosave(game)
    setWarning(
      saved.ok ? null : "La reprise automatique est indisponible : enregistrez la partie dans un fichier pour la garder.",
    )
    setHint(null)
    setChange(null)
    refresh()
  }

  /** Affiche un message ; `link` fait d'un de ses mots un lien d'explication. */
  const say = (text: string | null, link: MessageLink | null = null) => {
    setSummary(text)
    setSummaryLink(link)
  }

  /** Efface le dernier message et l'indice : ils ne valent que jusqu'à l'action suivante. */
  const quiet = () => {
    say(null)
    setHint(null)
    setChange(null)
  }

  /** Cherche la technique choisie : explication, surlignage et « Valider le coup », ou message d'absence d'indice. */
  const search = (id: TechniqueId = technique) => {
    const found = game.findHint(id)
    setTechnique(id)
    setHint(found)
    setChange(null)
    const name = TECHNIQUES.find((t) => t.id === id)!.name
    if (found !== null) say(found.explanation)
    else if (game.hasCandidates()) say(`Aucun indice détecté pour ${name}.`)
    else say(`Aucun indice détecté pour ${name} : la grille n’a pas de candidats. Lancez la Touche magique ou annotez la grille.`)
  }

  /** Valide l'indice affiché : un seul coup annulable, au titre de l'indice. */
  const validateHint = () => {
    if (hint === null) return
    const applied = game.applyHint(hint)
    if (applied > 0 && hint.placements.length > 0) setSelected(hint.placements[0]!.cell)
    say(applied > 0 ? `${hint.title} appliqué (${applied} action${applied > 1 ? 's' : ''}).` : 'Aucune modification appliquée (historique inchangé).')
    changed()
  }

  const magic = () => {
    // À partir de la deuxième utilisation, ce que la Touche magique change est mis en valeur ; la première remplit tout.
    const usedBefore = game.hasUsedMagic()
    const report = game.magic()
    // Rien à ajouter : chercher, du plus simple au plus complexe, ce qui permet d'avancer.
    const next = report === null ? findNextStep(game.board) : null
    say(
      report === null
        ? `Touche magique : rien à ajouter, les candidats sont à jour.${nextStepText(next, game.hasCandidates())}`
        : `Touche magique : ${report.passes} passe${report.passes > 1 ? 's' : ''}, ${report.added} candidat${report.added > 1 ? 's' : ''} ajouté${report.added > 1 ? 's' : ''}, ${report.pointing} pointage${report.pointing > 1 ? 's' : ''}, ${report.hidden} hidden single${report.hidden > 1 ? 's' : ''} posé${report.hidden > 1 ? 's' : ''}.`,
      next === null ? null : techniqueLink(next),
    )
    changed()
    if (usedBefore && report !== null) {
      const found = game.lastChange()
      setChange(found !== null && !isEmptyChange(found) ? found : null)
    }
    if (next !== null) setTechnique(next)
  }

  const toggleValidation = () => setValidation((v) => (v === 'immediate' ? 'deferred' : v === 'deferred' ? 'immediate' : v))

  /** « Indice ? » : signale l'erreur du joueur, sinon conseille la prochaine action (technique choisie dans la liste), sans rien modifier. */
  const askHint = () => {
    const advice = game.advise()
    quiet()
    if (advice.kind === 'error' && advice.cell !== null) setSelected(advice.cell)
    if (advice.kind === 'technique') setTechnique(advice.technique)
    say(advice.message, advice.kind === 'technique' ? techniqueLink(advice.technique) : advice.kind === 'pointing' ? { label: 'pointage', ...POINTING_LINK } : null)
  }

  /** Réinitialise à l'énoncé et vide l'historique, après confirmation : cela ne se défait pas. */
  const reset = () => {
    setMenuOpen(false)
    if (!game.hasProgress()) {
      say('La grille est déjà à son état initial.')
      return
    }
    if (!window.confirm('Réinitialiser efface les coups, les candidats et tout l’historique (Annuler et Rétablir). Cette action ne peut pas être annulée. Continuer ?')) return
    game.reset()
    say('Grille réinitialisée à l’énoncé initial. L’historique est effacé.')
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
    say(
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
      <header className="app-bar">
        <Brand />
        <div className="app-bar-actions">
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
          </div>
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
                  <span aria-hidden="true">💾</span> Enregistrer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    fileInput.current?.click()
                  }}
                >
                  <span aria-hidden="true">📂</span> Ouvrir
                </button>
                <button type="button" onClick={reset}>
                  <span aria-hidden="true">↺</span> Réinitialiser
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onNewGrid()
                  }}
                >
                  <span aria-hidden="true">➕</span> Nouvelle grille
                </button>
                <a className="menu-link" href={GUIDE_URL} target="_blank" rel="noopener noreferrer" title="Ouvre le guide dans un nouvel onglet (connexion nécessaire)" onClick={() => setMenuOpen(false)}>
                  <span aria-hidden="true">📖</span> Guide d’utilisation
                </a>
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
      </header>
      <section className="board-column" aria-label="Grille et messages">
        <div className="board-area">
          <Grid
            board={game.board}
            selected={selected}
            onSelect={setSelected}
            conflicts={conflicts}
            wrong={wrong}
            activeDigit={mode === 'candidate' ? activeDigit : null}
            hint={hint}
            change={change}
          />
        </div>
        <div className="message-card">
          {summary !== null ? (
            <p className="status" role="status">
              <Message text={summary} link={summaryLink} />
            </p>
          ) : (
            <p className="status-empty" aria-hidden="true">
              Touchez une case pour jouer, ou demandez un indice.
            </p>
          )}
          {change !== null && (
            <p className="legend" data-testid="magic-legend">
              Touche magique : <span className="magic-key added">vert</span> posé ou ajouté, <span className="magic-key removed">rouge barré</span> retiré.
            </p>
          )}
          {hint !== null && (hint.links.length > 0 || (hint.visualLinks?.length ?? 0) > 0) && (
            <p className="legend" data-testid="legend">
              Liens :<span className="swatch strong" aria-hidden="true" />fort
              <span className="swatch weak" aria-hidden="true" />faible
            </p>
          )}
          {warning !== null && (
            <p className="warning" role="alert">
              {warning}
            </p>
          )}
        </div>
      </section>
      <div className="controls">
        <div className="toolbar">
          <div className="history" role="group" aria-label="Historique">
            <button type="button" className="icon" aria-label="Annuler" title="Annuler (Ctrl+Z)" onClick={undo} disabled={!game.history.canUndo}>
              <span aria-hidden="true">↶</span>
              <span className="badge" aria-hidden="true">
                {undoCount}
              </span>
            </button>
            <button type="button" className="icon" aria-label="Rétablir" title="Rétablir (Ctrl+Y)" onClick={redo} disabled={!game.history.canRedo}>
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
          <button type="button" className="hint-button" onClick={askHint}>
            <span aria-hidden="true">💡</span> Indice ?
          </button>
        </div>
        <Keypad onDigit={enter} onErase={erase} activeDigit={mode === 'candidate' ? activeDigit : undefined} />
        <div className="solving" role="group" aria-label="Aides à la résolution">
          <button type="button" className="magic" aria-label="Touche magique" title="Touche magique" onClick={magic}>
            <span aria-hidden="true">🪄✨</span>
          </button>
          <select
            aria-label="Technique"
            value={technique}
            onChange={(event) => {
              setTechnique(event.target.value as TechniqueId)
              quiet()
            }}
          >
            {TECHNIQUES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="techniques" role="group" aria-label="Chercher une technique">
          <button type="button" className="primary" onClick={() => search()}>
            Chercher
          </button>
          <button type="button" className={`apply-hint${hint !== null ? ' success' : ''}`} disabled={hint === null} onClick={validateHint}>
            Valider le coup
          </button>
        </div>
      </div>
    </main>
  )
}
