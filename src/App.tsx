import { useState } from 'react'
import { ValueError } from './engine/errors'
import { readAutosave, writeAutosave } from './session/autosave'
import { Game } from './session/game'
import './App.css'
import { GameScreen } from './ui/GameScreen'
import { HomeScreen } from './ui/HomeScreen'
import { SetupScreen } from './ui/SetupScreen'

type Screen = { name: 'home' } | { name: 'setup' } | { name: 'play' }

function openFailure(error: unknown): string {
  if (error instanceof SyntaxError) return 'Ce fichier n’est pas une sauvegarde : le JSON est mal formé.'
  if (error instanceof ValueError) return `Ce fichier n’est pas une sauvegarde valide : ${error.message}`
  return 'Ce fichier n’a pas pu être ouvert.'
}

export default function App() {
  // La partie enregistrée dans le navigateur reprend d'elle-même ; « Nouvelle grille » ramène à l'accueil.
  const [game, setGame] = useState<Game | null>(() => readAutosave())
  const [gameKey, setGameKey] = useState(0)
  const [screen, setScreen] = useState<Screen>(() => (game ? { name: 'play' } : { name: 'home' }))
  const [notice, setNotice] = useState<string | null>(null)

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
    />
  )
}
