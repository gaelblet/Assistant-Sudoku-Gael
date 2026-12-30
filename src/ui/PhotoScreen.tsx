export interface PhotoScreenProps {
  done: number
  total: number
  onCancel: () => void
}

/** Écran d'attente pendant l'analyse d'une photo. */
export function PhotoScreen({ done, total, onCancel }: PhotoScreenProps) {
  return (
    <main className="screen home analysing">
      <h1>Analyse de la photo</h1>
      <p role="status">
        {total === 0 ? 'Recherche de la grille…' : `Lecture des chiffres : ${done} sur ${total}`}
      </p>
      <progress value={total === 0 ? undefined : done} max={total || undefined} aria-label="Avancement de la lecture" />
      <p className="version">L’image reste sur votre appareil.</p>
      <button type="button" onClick={onCancel}>
        Annuler
      </button>
    </main>
  )
}
