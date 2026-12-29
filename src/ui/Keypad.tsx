export type Mode = 'digit' | 'note'

export interface KeypadProps {
  mode: Mode
  onMode?: (mode: Mode) => void
  onDigit: (digit: number) => void
  onErase: () => void
}

/** Pavé de saisie tactile : mode chiffre ou annotation, chiffres 1 à 9 et effacement. */
export function Keypad({ mode, onMode, onDigit, onErase }: KeypadProps) {
  return (
    <div className="keypad">
      {onMode && (
        <div className="modes" role="group" aria-label="Mode de saisie">
          <button type="button" aria-pressed={mode === 'digit'} onClick={() => onMode('digit')}>
            Chiffre
          </button>
          <button type="button" aria-pressed={mode === 'note'} onClick={() => onMode('note')}>
            Annotation
          </button>
        </div>
      )}
      <div className="digits" role="group" aria-label="Chiffres">
        {Array.from({ length: 9 }, (_, i) => (
          <button type="button" key={i + 1} onClick={() => onDigit(i + 1)}>
            {i + 1}
          </button>
        ))}
        <button type="button" className="erase" onClick={onErase}>
          Effacer
        </button>
      </div>
    </div>
  )
}
