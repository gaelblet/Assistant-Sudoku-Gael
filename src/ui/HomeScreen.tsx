import { useRef } from 'react'
import { GUIDE_URL } from './links'

export interface HomeScreenProps {
  hasSavedGame: boolean
  notice: string | null
  onResume: () => void
  onSetup: () => void
  onOpenText: (text: string) => void
  onPhoto: (file: File) => void
}

/** Écran d'accueil : nouvelle grille, ouverture d'un fichier, reprise de la partie en cours. */
export function HomeScreen({ hasSavedGame, notice, onResume, onSetup, onOpenText, onPhoto }: HomeScreenProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  return (
    <main className="screen home">
      <div className="hero">
        <img className="hero-logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="96" height="96" />
        <h1>Assistant Sudoku</h1>
        <p className="tagline">Résolvez vos grilles pas à pas : lecture par photo, indices, explications des techniques. Fonctionne hors ligne.</p>
      </div>
      {notice !== null && (
        <p className="warning" role="alert">
          {notice}
        </p>
      )}
      <div className="menu">
        {hasSavedGame && (
          <button type="button" className="primary big" onClick={onResume}>
            <span aria-hidden="true">▶</span> Reprendre la partie en cours
          </button>
        )}
        {/* « capture » ouvre directement l'appareil photo arrière ; sans lui, le système ouvre la galerie. */}
        <button type="button" className={hasSavedGame ? 'choice' : 'primary big'} onClick={() => cameraInput.current?.click()}>
          <span aria-hidden="true">📷</span> Photographier une grille
        </button>
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label="Photo de la grille"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) onPhoto(file)
          }}
        />
        <div className="choices">
          <button type="button" className="choice" onClick={() => galleryInput.current?.click()}>
            <span aria-hidden="true">🖼️</span> Choisir une image
          </button>
          <input
            ref={galleryInput}
            type="file"
            accept="image/*"
            hidden
            aria-label="Image de la grille"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onPhoto(file)
            }}
          />
          <button type="button" className="choice" onClick={onSetup}>
            <span aria-hidden="true">✏️</span> Saisir une grille
          </button>
          <button type="button" className="choice" onClick={() => fileInput.current?.click()}>
            <span aria-hidden="true">📂</span> Ouvrir une sauvegarde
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
      </div>
      <footer className="home-footer">
        <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer" title="Ouvre le guide dans un nouvel onglet (connexion nécessaire)">
          <span aria-hidden="true">📖</span> Guide d’utilisation
        </a>
        <span className="version">v{__APP_VERSION__}</span>
      </footer>
    </main>
  )
}
