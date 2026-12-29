import { colOf, rowOf } from '../engine/topology'

/** Case voisine dans la direction d'une flèche, avec rebouclage aux bords de la grille. */
export function moveSelection(cell: number, key: string): number | null {
  const delta: Record<string, [number, number]> = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
  }
  const step = delta[key]
  if (step === undefined) return null
  return ((rowOf(cell) + step[0] + 9) % 9) * 9 + ((colOf(cell) + step[1] + 9) % 9)
}

export type KeyAction =
  | { kind: 'digit'; digit: number }
  | { kind: 'erase' }
  | { kind: 'toggle-mode' }
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'move'; key: string }

/** Traduit un événement clavier en action de jeu, ou null s'il n'en a pas. */
export function keyAction(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey'>): KeyAction | null {
  const modifier = event.ctrlKey || event.metaKey
  if (modifier) {
    const key = event.key.toLowerCase()
    if (key === 'z') return event.shiftKey ? { kind: 'redo' } : { kind: 'undo' }
    if (key === 'y') return { kind: 'redo' }
    return null
  }
  if (/^[1-9]$/.test(event.key)) return { kind: 'digit', digit: Number(event.key) }
  if (event.key === '0' || event.key === 'Delete' || event.key === 'Backspace') return { kind: 'erase' }
  if (event.key === ' ' || event.key === 'Spacebar') return { kind: 'toggle-mode' }
  if (event.key.startsWith('Arrow')) return { kind: 'move', key: event.key }
  return null
}
