import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { build } from 'vite'

// Construction de production réelle dans un dossier temporaire, avec le sous-chemin par défaut.
let outDir = ''
const read = (name: string) => readFileSync(join(outDir, name), 'utf8')

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'sudoku-build-'))
  delete process.env.BASE_PATH
  await build({ logLevel: 'silent', build: { outDir, emptyOutDir: true } })
}, 120_000)

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true })
})

// Feature: Application web statique publiée sur GitHub Pages (REQ-WEB-001)
describe('REQ-WEB-001 : sortie de construction', () => {
  // Scenario: Construction de production
  it('référence les scripts et les styles sous /Assistant-Sudoku-Gael/assets/', () => {
    const html = read('index.html')
    expect(html).toMatch(/src="\/Assistant-Sudoku-Gael\/assets\/[^"]+\.js"/)
    expect(html).toMatch(/href="\/Assistant-Sudoku-Gael\/assets\/[^"]+\.css"/)
  })

  it('référence les icônes sous le sous-chemin', () => {
    expect(read('index.html')).toContain('/Assistant-Sudoku-Gael/icons/apple-touch-icon.png')
  })
})

// Feature: Application web progressive (REQ-WEB-002)
describe('REQ-WEB-002 : manifeste et service worker générés', () => {
  // Scenario: Contenu du manifeste
  it('produit un manifest.webmanifest conforme', () => {
    const generated = JSON.parse(read('manifest.webmanifest')) as Record<string, unknown>
    expect(generated.name).toBe('Assistant Sudoku')
    expect(generated.short_name).toBe('Sudoku')
    expect(generated.lang).toBe('fr')
    expect(generated.display).toBe('standalone')
    expect(generated.start_url).toBe('./')
    expect(generated.scope).toBe('./')
    expect((generated.icons as unknown[]).length).toBe(3)
  })

  it('lie le manifeste depuis index.html', () => {
    expect(read('index.html')).toMatch(/<link[^>]*rel="manifest"[^>]*manifest\.webmanifest/)
  })

  // Scenario: Pré-cache de la construction
  it('génère un service worker qui pré-charge page, scripts, styles et icônes', () => {
    expect(existsSync(join(outDir, 'sw.js'))).toBe(true)
    const sw = read('sw.js')
    expect(sw).toContain('index.html')
    expect(sw).toMatch(/assets\/[^"']+\.js/)
    expect(sw).toMatch(/assets\/[^"']+\.css/)
    for (const icon of ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']) {
      expect(sw, icon).toContain(icon)
    }
  })

  it('enregistre le service worker depuis la page', () => {
    const entry = read('index.html').match(/src="([^"]+\.js)"/)?.[1] ?? ''
    const code = readFileSync(join(outDir, entry.replace('/Assistant-Sudoku-Gael/', '')), 'utf8')
    expect(code).toContain('serviceWorker')
  })
})
