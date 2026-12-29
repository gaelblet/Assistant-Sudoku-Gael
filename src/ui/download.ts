/** Propose un texte en téléchargement sous le nom donné. */
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Nom de fichier de partie : `sudoku-2026-12-23-1542.json`. */
export function timestampedName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `sudoku-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.json`
}
