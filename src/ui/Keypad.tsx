export interface KeypadProps {
  onDigit: (digit: number) => void
  onErase: () => void
  /** Chiffre évalué en dernier (mode Candidat), mis en évidence sur le pavé. */
  activeDigit?: number | null
}

/** Pavé de saisie tactile : chiffres 1 à 9 et effacement. Le mode (chiffre ou annotation) se choisit ailleurs. */
export function Keypad({ onDigit, onErase, activeDigit }: KeypadProps) {
  return (
    <div className="keypad">
      <div className="digits" role="group" aria-label="Chiffres">
        {Array.from({ length: 9 }, (_, i) => (
          <button
            type="button"
            key={i + 1}
            aria-pressed={activeDigit === undefined ? undefined : activeDigit === i + 1}
            onClick={() => onDigit(i + 1)}
          >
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
