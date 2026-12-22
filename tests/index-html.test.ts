import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')

// Feature: Application web progressive (REQ-WEB-002)
//   Rule: la page porte les métadonnées mobiles
describe('REQ-WEB-002 : en-tête de index.html', () => {
  // Scenario: En-tête de la page
  it('déclare la langue française et un titre', () => {
    expect(html).toMatch(/<html[^>]*lang="fr"/)
    expect(html).toMatch(/<title>Assistant Sudoku<\/title>/)
  })

  it('déclare un viewport adapté aux encoches', () => {
    expect(html).toMatch(/<meta[^>]*name="viewport"[^>]*viewport-fit=cover/)
  })

  it('déclare theme-color, l’icône Apple et l’indication d’application web', () => {
    expect(html).toMatch(/<meta[^>]*name="theme-color"/)
    expect(html).toMatch(/<link[^>]*rel="apple-touch-icon"[^>]*href="[^"]*icons\/apple-touch-icon\.png"/)
    expect(html).toMatch(/<meta[^>]*name="mobile-web-app-capable"/)
    expect(html).toMatch(/<meta[^>]*name="apple-mobile-web-app-title"/)
  })

  it('référence les fichiers publics avec %BASE_URL% et non par une adresse figée', () => {
    expect(html).toContain('href="%BASE_URL%icons/apple-touch-icon.png"')
    expect(html).toContain('href="%BASE_URL%favicon.svg"')
    // seule l'entrée /src/main.tsx garde un chemin absolu : Vite le traite lui-même
    expect(html.match(/(?:href|src)="\/(?!src\/main\.tsx")/)).toBeNull()
  })
})
