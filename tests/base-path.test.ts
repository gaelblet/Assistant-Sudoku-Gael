import { describe, expect, it } from 'vitest'
import { DEFAULT_BASE, resolveBase } from '../config/base'

// Feature: Application web statique publiée sur GitHub Pages (REQ-WEB-001)
//   Rule: la construction produit des adresses relatives au sous-chemin du dépôt
describe('REQ-WEB-001 : sous-chemin de publication', () => {
  // Scenario: Construction de production
  //   Given le projet publié sur GitHub Pages à l'adresse d'un dépôt nommé Assistant-Sudoku-Gael
  //   When je construis l'application
  //   Then les adresses commencent par /Assistant-Sudoku-Gael/
  it('utilise /Assistant-Sudoku-Gael/ par défaut en production', () => {
    expect(DEFAULT_BASE).toBe('/Assistant-Sudoku-Gael/')
    expect(resolveBase('build', {})).toBe('/Assistant-Sudoku-Gael/')
  })

  // Scenario: Serveur de développement à la racine
  it('sert à la racine en développement, même si BASE_PATH est défini', () => {
    expect(resolveBase('serve', {})).toBe('/')
    expect(resolveBase('serve', { BASE_PATH: '/Autre-Nom/' })).toBe('/')
  })

  // Scenario: Aperçu local de la construction (régression : « vite preview » passe aussi par la commande serve)
  it('sert l’aperçu de la construction sous le sous-chemin, comme GitHub Pages', () => {
    expect(resolveBase('serve', {}, true)).toBe('/Assistant-Sudoku-Gael/')
    expect(resolveBase('serve', { BASE_PATH: '/Autre-Nom/' }, true)).toBe('/Autre-Nom/')
  })

  // Scenario: Dépôt renommé ou copié
  it('prend BASE_PATH en production', () => {
    expect(resolveBase('build', { BASE_PATH: '/Autre-Nom/' })).toBe('/Autre-Nom/')
  })

  // Scenario: BASE_PATH sans barres obligatoires est normalisé
  it('ajoute les barres manquantes autour de BASE_PATH', () => {
    expect(resolveBase('build', { BASE_PATH: 'Autre-Nom' })).toBe('/Autre-Nom/')
    expect(resolveBase('build', { BASE_PATH: '/Autre-Nom' })).toBe('/Autre-Nom/')
    expect(resolveBase('build', { BASE_PATH: 'Autre-Nom/' })).toBe('/Autre-Nom/')
  })

  it('traite BASE_PATH vide ou « / » comme la racine, et ignore les espaces', () => {
    expect(resolveBase('build', { BASE_PATH: '' })).toBe('/Assistant-Sudoku-Gael/')
    expect(resolveBase('build', { BASE_PATH: '/' })).toBe('/')
    expect(resolveBase('build', { BASE_PATH: '  /Autre-Nom/  ' })).toBe('/Autre-Nom/')
  })
})
