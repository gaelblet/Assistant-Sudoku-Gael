import { useRef } from 'react'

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
  const photoInput = useRef<HTMLInputElement>(null)
  return (
    <main className="screen home">
      <h1>Assistant Sudoku</h1>
      <p className="version">v{__APP_VERSION__}</p>
      {notice !== null && (
        <p className="warning" role="alert">
          {notice}
        </p>
      )}
      <div className="menu">
        {hasSavedGame && (
          <button type="button" className="primary" onClick={onResume}>
            Reprendre la partie en cours
          </button>
        )}
        <button type="button" className={hasSavedGame ? undefined : 'primary'} onClick={() => photoInput.current?.click()}>
          Photographier une grille
        </button>
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          hidden
          aria-label="Photo de la grille"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) onPhoto(file)
          }}
        />
        <button type="button" onClick={onSetup}>
          Saisir une grille
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          Ouvrir une sauvegarde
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
    </main>
  )
}
