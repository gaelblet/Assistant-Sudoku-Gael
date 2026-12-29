export type Mode = 'digit' | 'note'

export interface KeypadProps {
  onDigit: (digit: number) => void
  onErase: () => void
}

/** Pavé de saisie tactile : chiffres 1 à 9 et effacement. Le mode (chiffre ou annotation) se choisit ailleurs. */
export function Keypad({ onDigit, onErase }: KeypadProps) {
  return (
    <div className="keypad">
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
