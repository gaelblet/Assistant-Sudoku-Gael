import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// Grilles de référence pour la future capture par image : les fichiers existent et les énoncés attendus
// ont été validés avec le solveur Python (solution unique).
const dir = join(import.meta.dirname, '..', 'fixtures', 'vision')
const expected = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as {
  file: string
  kind: 'photo' | 'capture'
  givens: string
  rows: string[]
}[]

describe('fixtures de vision', () => {
  it('référence au moins 2 photos et 2 captures d’écran existantes', () => {
    expect(expected.filter((e) => e.kind === 'photo').length).toBeGreaterThanOrEqual(2)
    expect(expected.filter((e) => e.kind === 'capture').length).toBeGreaterThanOrEqual(2)
    for (const e of expected) expect(existsSync(join(dir, e.file)), e.file).toBe(true)
  })

  it('donne 81 caractères par grille, cohérents avec les 9 lignes', () => {
    for (const e of expected) {
      expect(e.givens).toMatch(/^[1-9.]{81}$/)
      expect(e.rows.join('')).toBe(e.givens)
    }
  })
})
