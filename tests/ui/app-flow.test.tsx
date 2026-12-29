// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { AUTOSAVE_KEY, writeAutosave } from '../../src/session/autosave'
import { Game } from '../../src/session/game'
import { loadGame } from '../../src/session/storage'
import { FIXTURES_DIR } from '../parity/format'

const pythonFile = (name: string) => readFileSync(join(FIXTURES_DIR, 'saves', `${name}.json`), 'utf8')
const cell = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })
const pad = (name: string) => within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name })
const fileInput = () => screen.getByLabelText('Fichier de partie') as HTMLInputElement

async function choose(text: string, name = 'partie.json') {
  const file = new File([text], name, { type: 'application/json' })
  await act(async () => {
    fireEvent.change(fileInput(), { target: { files: [file] } })
  })
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

function game(): Game {
  const givens = Array.from({ length: 81 }, () => null as number | null)
  givens[0] = 9
  return Game.fromGivens(givens)
}

describe('REQ-WEB-007 : fichier de partie', () => {
  // Scenario REQ-WEB-007-S01 : exporter la partie
  it('propose le téléchargement d’un fichier JSON de schéma 3 avec la grille et les deux piles', async () => {
    writeAutosave(game())
    render(<App />)
    fireEvent.click(cell('L1C2'))
    fireEvent.click(pad('4'))
    fireEvent.click(cell('L1C3'))
    fireEvent.click(pad('6'))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))

    let blob: Blob | null = null
    vi.stubGlobal('URL', { createObjectURL: (b: Blob) => ((blob = b), 'blob:test'), revokeObjectURL: () => {} })
    const clicked: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(clicked).toHaveLength(1)
    expect(clicked[0]!.download).toMatch(/^sudoku-\d{4}-\d\d-\d\d-\d{4}\.json$/)
    const saved = JSON.parse(await blob!.text())
    expect(saved.schema_version).toBe(3)
    expect(saved.board).toHaveLength(81)
    expect(saved.history.undo).toHaveLength(1)
    expect(saved.history.redo).toHaveLength(1)
    const reloaded = loadGame(JSON.stringify(saved))
    expect(reloaded.history.undoCount()).toBe(1)
    vi.unstubAllGlobals()
  })

  // Scenario REQ-WEB-007-S02 : importer un fichier de la version Python
  it('ouvre un fichier enregistré par la version Python, historique compris', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Assistant Sudoku' })).toBeInTheDocument()
    await choose(pythonFile('Grille98'))
    await waitFor(() => expect(screen.getAllByRole('gridcell')).toHaveLength(81))
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeEnabled()
    const before = screen.getAllByRole('gridcell').map((c) => c.getAttribute('aria-label'))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    const after = screen.getAllByRole('gridcell').map((c) => c.getAttribute('aria-label'))
    expect(after).not.toEqual(before)
    fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }))
    expect(screen.getAllByRole('gridcell').map((c) => c.getAttribute('aria-label'))).toEqual(before)
  })

  // Scenario REQ-WEB-007-S03 : fichier invalide → message, partie en cours intacte
  it('affiche un message et garde la partie en cours quand le fichier n’est pas une sauvegarde', async () => {
    writeAutosave(game())
    render(<App />)
    fireEvent.click(cell('L1C2'))
    fireEvent.click(pad('4'))
    await choose('{pas du json')
    expect(await screen.findByRole('alert')).toHaveTextContent('le JSON est mal formé')
    expect(cell('L1C2')).toHaveAccessibleName('L1C2, 4')
    await choose(JSON.stringify({ schema_version: 9, board: [] }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Version de schéma non prise en charge : 9'))
    expect(cell('L1C2')).toHaveAccessibleName('L1C2, 4')
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('REQ-WEB-007 : reprise automatique', () => {
  // Scenario REQ-WEB-007-S04 : reprise après rechargement
  it('rétablit la partie et ses piles Undo et Redo après un rechargement', () => {
    writeAutosave(game())
    const first = render(<App />)
    fireEvent.click(cell('L1C2'))
    fireEvent.click(pad('4'))
    fireEvent.click(cell('L1C3'))
    fireEvent.click(pad('6'))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    first.unmount()

    render(<App />)
    expect(cell('L1C2')).toHaveAccessibleName('L1C2, 4')
    expect(cell('L1C3')).toHaveAccessibleName('L1C3, vide')
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Rétablir' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }))
    expect(cell('L1C3')).toHaveAccessibleName('L1C3, 6')
  })

  // Scenario REQ-WEB-007-S05 : stockage plein ou refusé → la partie continue
  it('joue le coup et avertit quand le navigateur refuse l’écriture', () => {
    writeAutosave(game())
    render(<App />)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    fireEvent.click(cell('L1C2'))
    fireEvent.click(pad('4'))
    expect(cell('L1C2')).toHaveAccessibleName('L1C2, 4')
    expect(screen.getByRole('alert')).toHaveTextContent('reprise automatique est indisponible')
  })

  // Scenario REQ-WEB-007-S06 : contenu local illisible → ignoré
  it('ouvre l’accueil quand le contenu enregistré est illisible', () => {
    localStorage.setItem(AUTOSAVE_KEY, '{ceci n’est pas une partie')
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Assistant Sudoku' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reprendre la partie en cours' })).not.toBeInTheDocument()
  })
})

describe('REQ-WEB-006 : parcours complet', () => {
  // Scenario REQ-WEB-006-S15 (de bout en bout) : saisir une grille, commencer, la partie démarre sans historique
  it('mène de l’accueil à une partie dont l’énoncé est verrouillé', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Saisir une grille' }))
    fireEvent.click(cell('L1C1'))
    fireEvent.click(pad('5'))
    fireEvent.click(screen.getByRole('button', { name: 'Commencer la partie' }))
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 5, énoncé')
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled()
    fireEvent.click(cell('L1C1'))
    fireEvent.click(pad('Effacer'))
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 5, énoncé')
    expect(localStorage.getItem(AUTOSAVE_KEY)).not.toBeNull()
  })

  it('revient à l’accueil avec « Nouvelle grille » et propose de reprendre la partie', () => {
    writeAutosave(game())
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle grille' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre la partie en cours' }))
    expect(screen.getByRole('grid')).toBeInTheDocument()
  })
})
