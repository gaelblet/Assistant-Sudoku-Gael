import { useRef, useState } from 'react'
import { ValueError } from './engine/errors'
import { readAutosave, writeAutosave } from './session/autosave'
import { Game } from './session/game'
import './App.css'
import { GameScreen } from './ui/GameScreen'
import { HomeScreen } from './ui/HomeScreen'
import { PhotoScreen } from './ui/PhotoScreen'
import { SetupScreen } from './ui/SetupScreen'
import type { AnalyzePhoto, PhotoResult } from './vision/analyze'

/** Une grille à solution unique compte au moins 17 chiffres donnés. */
const MIN_CLUES = 17

type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'play' }
  | { name: 'analysing' }
  | { name: 'verify'; result: PhotoResult }

/** Analyse de photo chargée à la demande : le moteur de reconnaissance n'alourdit pas le premier chargement. */
const lazyAnalyze: AnalyzePhoto = async (file, onProgress) => (await import('./vision/analyze')).analyzePhoto(file, onProgress)

function photoFailure(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  if (name === 'GridNotFoundError') {
    return 'Aucune grille trouvée : cadrez toute la grille, bien à plat et bien éclairée, puis reprenez la photo.'
  }
  if (name === 'ImageDecodeError') return 'Ce fichier n’est pas une image : choisissez une photo ou une capture d’écran.'
  return 'L’analyse de la photo a échoué : reprenez la photo ou saisissez la grille à la main.'
}


function openFailure(error: unknown): string {
  if (error instanceof SyntaxError) return 'Ce fichier n’est pas une sauvegarde : le JSON est mal formé.'
  if (error instanceof ValueError) return `Ce fichier n’est pas une sauvegarde valide : ${error.message}`
  return 'Ce fichier n’a pas pu être ouvert.'
}

export interface AppProps {
  /** Analyse d'une photo ; remplaçable dans les tests. */
  analyze?: AnalyzePhoto
}

export default function App({ analyze = lazyAnalyze }: AppProps = {}) {
  // La partie enregistrée dans le navigateur reprend d'elle-même ; « Nouvelle grille » ramène à l'accueil.
  const [game, setGame] = useState<Game | null>(() => readAutosave())
  const [gameKey, setGameKey] = useState(0)
  const [screen, setScreen] = useState<Screen>(() => (game ? { name: 'play' } : { name: 'home' }))
  const [notice, setNotice] = useState<string | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const analysisId = useRef(0)

  const play = (next: Game) => {
    writeAutosave(next)
    setGame(next)
    setGameKey((k) => k + 1)
    setNotice(null)
    setScreen({ name: 'play' })
  }

  /** Ouvre un fichier de partie ; en cas d'échec, la partie en cours reste inchangée. */
  const openText = (text: string) => {
    try {
      play(Game.fromText(text))
    } catch (error) {
      setNotice(openFailure(error))
    }
  }

  /** Lit une photo ; une analyse annulée ou dépassée par une autre est ignorée. */
  const startPhoto = async (file: File) => {
    const id = ++analysisId.current
    setProgress({ done: 0, total: 0 })
    setNotice(null)
    setScreen({ name: 'analysing' })
    try {
      const result = await analyze(file, (done, total) => {
        if (id === analysisId.current) setProgress({ done, total })
      })
      if (id === analysisId.current) setScreen({ name: 'verify', result })
    } catch (error) {
      if (id !== analysisId.current) return
      setNotice(photoFailure(error))
      setScreen({ name: 'home' })
    }
  }

  if (screen.name === 'analysing') {
    return (
      <PhotoScreen
        done={progress.done}
        total={progress.total}
        onCancel={() => {
          analysisId.current++
          setScreen({ name: 'home' })
        }}
      />
    )
  }
  if (screen.name === 'verify') {
    const { result } = screen
    const read = result.givens.filter((d) => d !== null).length
    return (
      <SetupScreen
        initial={result.givens}
        uncertain={new Set(result.uncertain)}
        rotatable
        header={(turns) => (
          <figure className="photo">
            <img
              src={result.squareUrl}
              alt="Grille redressée à partir de la photo"
              style={{ transform: `rotate(${turns * 90}deg)` }}
            />
            <figcaption>
              {read < MIN_CLUES
                ? `Seulement ${read} chiffre${read > 1 ? 's' : ''} lu${read > 1 ? 's' : ''} : une grille en compte au moins ${MIN_CLUES}. Reprenez la photo, bien à plat et bien cadrée, ou complétez la grille à la main.`
                : result.uncertain.length > 0
                  ? `Vérifiez les ${result.uncertain.length} case${result.uncertain.length > 1 ? 's' : ''} surlignée${result.uncertain.length > 1 ? 's' : ''} en jaune, puis comparez le reste avec la photo. Si la grille est tournée, utilisez « Pivoter la grille ».`
                  : 'Comparez la grille lue avec la photo, corrigez au besoin, puis commencez.'}
            </figcaption>
          </figure>
        )}
        onStart={(givens) => play(Game.fromGivens(givens))}
        onCancel={() => setScreen({ name: 'home' })}
      />
    )
  }
  if (screen.name === 'play' && game) {
    return (
      <>
        {notice !== null && (
          <p className="warning banner" role="alert">
            {notice}{' '}
            <button type="button" onClick={() => setNotice(null)}>
              Fermer
            </button>
          </p>
        )}
        <GameScreen
          key={gameKey}
          game={game}
          onNewGrid={() => setScreen({ name: 'home' })}
          onOpenText={openText}
        />
      </>
    )
  }
  if (screen.name === 'setup') {
    return (
      <SetupScreen
        onStart={(givens) => play(Game.fromGivens(givens))}
        onCancel={() => setScreen({ name: 'home' })}
      />
    )
  }
  return (
    <HomeScreen
      hasSavedGame={game !== null}
      notice={notice}
      onResume={() => setScreen({ name: 'play' })}
      onSetup={() => setScreen({ name: 'setup' })}
      onOpenText={openText}
      onPhoto={startPhoto}
    />
  )
}
