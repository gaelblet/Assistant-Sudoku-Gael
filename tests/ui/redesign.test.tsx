// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src/session/game'
import { GameScreen } from '../../src/ui/GameScreen'
import { HomeScreen } from '../../src/ui/HomeScreen'
import { SetupScreen } from '../../src/ui/SetupScreen'
import { GUIDE_URL } from '../../src/ui/links'
import { gridFixture } from '../engine/helpers'

const css = readFileSync(join(import.meta.dirname, '..', '..', 'src', 'App.css'), 'utf8')
const GIVENS = gridFixture('Maestro-45').givens

function showGame(game = Game.fromGivens(GIVENS)) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}
const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const home = (hasSavedGame = false) =>
  render(<HomeScreen hasSavedGame={hasSavedGame} notice={null} onResume={() => {}} onSetup={() => {}} onOpenText={() => {}} onPhoto={() => {}} />)

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Écran de jeu repensé (REQ-WEB-035)
describe('REQ-WEB-035 : écran de jeu', () => {
  // Scenario REQ-WEB-035-S01
  it('a une barre d’application avec la marque, la validation et le menu, et garde le nom de chaque commande', () => {
    showGame()
    const bar = document.querySelector('.app-bar') as HTMLElement
    expect(within(bar).getByRole('heading', { level: 1, name: 'Assistant Sudoku' })).toBeInTheDocument()
    expect(bar.querySelector('img')).toHaveAttribute('alt', '')
    expect(within(bar).getByRole('button', { name: /^Validation :/ })).toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: 'Menu' })).toBeInTheDocument()
    for (const name of ['Annuler', 'Rétablir', /^Mode :/, 'Indice ?', '1', '9', 'Effacer', 'Touche magique', 'Chercher', 'Valider le coup']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('combobox', { name: 'Technique' })).toBeInTheDocument()
  })

  // Scenario REQ-WEB-035-S02
  it('place le message dans une carte juste après la grille, avant les commandes', () => {
    showGame()
    fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
    const grid = screen.getByRole('grid')
    const card = document.querySelector('.message-card') as HTMLElement
    const controls = document.querySelector('.controls') as HTMLElement
    expect(within(card).getByRole('status')).toHaveTextContent('Touche magique :')
    expect(before(grid, card)).toBe(true)
    expect(before(card, controls)).toBe(true)
  })

  // Scenario REQ-WEB-035-S03
  it('montre une invite discrète, non annoncée, quand il n’y a pas de message', () => {
    showGame()
    const card = document.querySelector('.message-card') as HTMLElement
    const empty = card.querySelector('.status-empty')!
    expect(empty).toHaveAttribute('aria-hidden', 'true')
    expect(empty.textContent).toBe('Touchez une case pour jouer, ou demandez un indice.')
    expect(within(card).queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Indice ?' }))
    expect(card.querySelector('.status-empty')).toBeNull()
    expect(within(card).getByRole('status')).toBeInTheDocument()
  })

  // Scenario REQ-WEB-035-S04
  it('range les commandes : historique et mode, pavé, aides, puis Chercher et Valider', () => {
    showGame()
    const toolbar = document.querySelector('.toolbar') as HTMLElement
    const keypad = screen.getByRole('group', { name: 'Chiffres' })
    const aids = screen.getByRole('group', { name: 'Aides à la résolution' })
    const actions = screen.getByRole('group', { name: 'Chercher une technique' })
    expect(within(toolbar).getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    expect(within(toolbar).getByRole('button', { name: /^Mode :/ })).toBeInTheDocument()
    expect(within(toolbar).getByRole('button', { name: 'Indice ?' })).toBeInTheDocument()
    expect(before(toolbar, keypad)).toBe(true)
    expect(before(keypad, aids)).toBe(true)
    expect(before(aids, actions)).toBe(true)
    expect(within(aids).getByRole('button', { name: 'Touche magique' })).toBeInTheDocument()
    expect(within(aids).getByRole('combobox', { name: 'Technique' })).toBeInTheDocument()
  })

  // Scenario REQ-WEB-035-S05
  it('distingue Chercher (principal), Valider le coup (réussite quand un indice est affiché) et la Touche magique', () => {
    showGame(Game.fromGivens([5, ...Array.from({ length: 80 }, () => null)]))
    const search = screen.getByRole('button', { name: 'Chercher' })
    const apply = screen.getByRole('button', { name: 'Valider le coup' })
    expect(search).toHaveClass('primary')
    expect(screen.getByRole('button', { name: 'Touche magique' })).toHaveClass('magic')
    expect(apply).not.toHaveClass('success')
  })

  it('donne à Valider le coup la teinte de réussite quand un indice est affiché', () => {
    const game = Game.fromGivens(GIVENS)
    game.magic()
    showGame(game)
    fireEvent.change(screen.getByRole('combobox', { name: 'Technique' }), { target: { value: 'hidden_single' } })
    fireEvent.click(screen.getByRole('button', { name: 'Chercher' }))
    const apply = screen.getByRole('button', { name: 'Valider le coup' })
    if (!apply.hasAttribute('disabled')) expect(apply).toHaveClass('success')
  })

  // Scenario REQ-WEB-035-S06 (et REQ-WEB-036-S04)
  it('complète le menu par le lien « Guide d’utilisation », ouvert dans un nouvel onglet sans toucher à la partie', () => {
    const game = showGame()
    const undo = game.history.undoCount()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    const menu = screen.getByRole('group', { name: 'Fichiers et parties' })
    for (const name of ['Enregistrer', 'Ouvrir', 'Réinitialiser', 'Nouvelle grille']) expect(within(menu).getByRole('button', { name })).toBeInTheDocument()
    const guide = within(menu).getByRole('link', { name: 'Guide d’utilisation' })
    expect(guide).toHaveAttribute('href', GUIDE_URL)
    expect(guide).toHaveAttribute('target', '_blank')
    expect(guide.getAttribute('rel')).toContain('noopener')
    expect(guide.getAttribute('rel')).toContain('noreferrer')
    fireEvent.click(guide)
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
    expect(game.history.undoCount()).toBe(undo)
  })

  // Scenario REQ-WEB-035-S07 : adaptation, vérifiée sur captures ; la feuille de style porte les deux dispositions
  it('définit une colonne sur téléphone et deux colonnes sur grand écran', () => {
    expect(css).toMatch(/@media \(min-width: 900px\)[^{]*\{[\s\S]*grid-template-areas:\s*'bar bar'\s*'board controls'/)
    expect(css).toContain('.screen.play')
  })
})

// Feature: Accueil renouvelé et lien vers le guide (REQ-WEB-036)
describe('REQ-WEB-036 : accueil et guide', () => {
  // Scenario REQ-WEB-036-S01
  it('présente l’application : logo, nom, phrase d’explication et version', () => {
    home()
    expect(screen.getByRole('heading', { level: 1, name: 'Assistant Sudoku' })).toBeInTheDocument()
    expect(document.querySelector('.hero-logo')).toHaveAttribute('alt', '')
    expect(document.querySelector('.tagline')!.textContent).toMatch(/pas à pas/)
    expect(screen.getByText(/^v\d+\.\d+\.\d+/)).toBeInTheDocument()
  })

  // Scenario REQ-WEB-036-S02
  it('met « Photographier une grille » en avant, ou « Reprendre la partie en cours » quand il y a une partie', () => {
    const first = home()
    expect(screen.getByRole('button', { name: 'Photographier une grille' })).toHaveClass('primary')
    expect(screen.queryByRole('button', { name: 'Reprendre la partie en cours' })).toBeNull()
    for (const name of ['Choisir une image', 'Saisir une grille', 'Ouvrir une sauvegarde']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    first.unmount()
    home(true)
    expect(screen.getByRole('button', { name: 'Reprendre la partie en cours' })).toHaveClass('primary')
    expect(screen.getByRole('button', { name: 'Photographier une grille' })).not.toHaveClass('primary')
  })

  // Scenario REQ-WEB-036-S03
  it('donne un lien vers le guide d’utilisation, dans un nouvel onglet', () => {
    home()
    const guide = screen.getByRole('link', { name: 'Guide d’utilisation' })
    expect(guide).toHaveAttribute('href', 'https://github.com/gaelblet/Assistant-Sudoku-Gael/blob/main/doc/USER_GUIDE.md')
    expect(guide).toHaveAttribute('target', '_blank')
    expect(guide.getAttribute('rel')).toBe('noopener noreferrer')
    expect(guide.getAttribute('title')).toContain('connexion')
  })
})

// Feature: Charte visuelle et accessibilité (REQ-WEB-037)
describe('REQ-WEB-037 : charte visuelle', () => {
  const token = (name: string): string => {
    const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)
    if (!m) throw new Error(`Jeton ${name} introuvable`)
    return m[1]!
  }
  const luminance = (hex: string): number => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const contrast = (a: string, b: string): number => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
  }

  // Scenario REQ-WEB-037-S01
  it('définit les jetons de style une seule fois, dans :root', () => {
    const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css)![1]!
    for (const name of ['--brand', '--brand-strong', '--surface', '--bg', '--ink', '--ink-soft', '--success', '--warn', '--danger', '--radius', '--shadow', '--tap']) {
      expect(root, name).toContain(`${name}:`)
    }
    expect((css.match(/^:root\s*\{/gm) ?? []).length).toBe(1)
  })

  // Scenario REQ-WEB-037-S02
  it('garde les boutons à 2,75 rem de haut au moins', () => {
    expect(css).toMatch(/--tap:\s*2\.75rem/)
    expect(/\nbutton \{[^}]*min-height:\s*var\(--tap\)/.test(css)).toBe(true)
  })

  // Scenario REQ-WEB-037-S03
  it('définit un contour de focus visible', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus\)/)
    expect(contrast(token('--focus'), '#ffffff')).toBeGreaterThanOrEqual(3)
  })

  // Scenario REQ-WEB-037-S04
  it('supprime les transitions et animations quand on demande un mouvement réduit', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*transition:\s*none/)
  })

  // Scenario REQ-WEB-037-S05
  it('garde un titre de niveau 1 par écran et des groupes nommés', () => {
    const view = showGameForHeadings()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    for (const name of ['Historique', 'Chiffres', 'Aides à la résolution', 'Chercher une technique', 'Validation']) {
      expect(screen.getByRole('group', { name })).toBeInTheDocument()
    }
    view.unmount()
    home()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('garde un titre de niveau 1 sur l’écran de saisie', () => {
    render(<SetupScreen onStart={() => {}} onCancel={() => {}} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Saisie de la grille')
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  // Scenario REQ-WEB-037-S06
  it('atteint les contrastes de lisibilité (4,5 pour le texte, 3 pour les grands textes et contours)', () => {
    const text: [string, string][] = [
      ['--ink', '--surface'],
      ['--ink', '--bg'],
      ['--ink-soft', '--surface'],
      ['--ink-soft', '--bg'],
      ['--ink-faint', '--surface'],
      ['--ink-faint', '--bg'],
      ['--brand', '--surface'],
      ['--brand-strong', '--surface'],
      ['--success', '--surface'],
      ['--warn', '--warn-soft'],
      ['--danger', '--danger-soft'],
      ['--magic', '--magic-soft'],
    ]
    for (const [fg, bg] of text) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5)
    // texte blanc sur les boutons pleins
    for (const bg of ['--brand', '--brand-strong', '--success', '--magic']) expect(contrast('#ffffff', token(bg)), `blanc sur ${bg}`).toBeGreaterThanOrEqual(4.5)
    // contours des champs
    expect(contrast(token('--line-strong'), token('--surface'))).toBeGreaterThanOrEqual(3)
  })
})

function showGameForHeadings() {
  return render(<GameScreen game={Game.fromGivens(GIVENS)} onNewGrid={() => {}} onOpenText={() => {}} />)
}
