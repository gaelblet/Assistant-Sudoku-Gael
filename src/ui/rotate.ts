/** Case d'arrivée d'une case après un quart de tour dans le sens des aiguilles d'une montre. */
export function rotatedCell(cell: number, quarterTurns = 1): number {
  let current = cell
  for (let i = 0; i < ((quarterTurns % 4) + 4) % 4; i++) {
    const row = Math.floor(current / 9)
    const col = current % 9
    current = col * 9 + (8 - row)
  }
  return current
}

/** Grille de 81 valeurs tournée de `quarterTurns` quarts de tour dans le sens des aiguilles d'une montre. */
export function rotateValues<T>(values: readonly T[], quarterTurns = 1): T[] {
  const out = [...values]
  values.forEach((value, cell) => {
    out[rotatedCell(cell, quarterTurns)] = value
  })
  return out
}
