import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { manifest } from '../config/manifest'

// Dimensions d'un PNG : l'en-tête IHDR commence à l'octet 16 (largeur puis hauteur, 4 octets chacune).
function pngSize(file: URL): { width: number; height: number } {
  const bytes = readFileSync(file)
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

// Feature: Application web progressive (REQ-WEB-002)
//   Rule: le manifeste déclare noms, langue, affichage, adresses relatives, couleurs et icônes
describe('REQ-WEB-002 : manifeste', () => {
  // Scenario: Contenu du manifeste
  it('déclare les noms, la langue et l’affichage autonome', () => {
    expect(manifest.name).toBe('Assistant Sudoku')
    expect(manifest.short_name).toBe('Sudoku')
    expect(manifest.lang).toBe('fr')
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i)
  })

  // Scenario: Adresses relatives
  it('utilise un start_url et un scope relatifs au manifeste', () => {
    expect(manifest.start_url).toBe('./')
    expect(manifest.scope).toBe('./')
  })

  it('déclare des icônes 192, 512 et 512 maskable', () => {
    const declared = manifest.icons.map((i) => `${i.sizes}|${i.purpose ?? 'any'}`).sort()
    expect(declared).toEqual(['192x192|any', '512x512|any', '512x512|maskable'])
  })

  // Scenario: Les icônes existent aux bonnes dimensions
  it('pointe vers des fichiers PNG qui ont les dimensions annoncées', () => {
    for (const icon of manifest.icons) {
      const [w, h] = icon.sizes.split('x').map(Number)
      const file = new URL(`../public/${icon.src}`, import.meta.url)
      expect(pngSize(file), icon.src).toEqual({ width: w, height: h })
      expect(icon.type).toBe('image/png')
    }
  })

  it('fournit une icône Apple de 180×180', () => {
    expect(pngSize(new URL('../public/icons/apple-touch-icon.png', import.meta.url))).toEqual({
      width: 180,
      height: 180,
    })
  })
})
