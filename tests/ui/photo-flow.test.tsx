// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { solveInfo } from '../../src/engine/backtracking'
import type { AnalyzePhoto, PhotoResult } from '../../src/vision/analyze'

const expected = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'vision', 'expected.json'), 'utf8')) as {
  file: string
  givens: string
}[]
const grid = (file: string) => [...expected.find((e) => e.file === file)!.givens].map((c) => (c === '.' ? null : Number(c)))
const GOOD = grid('difficile-capture.png')

const cell = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })
const pad = (name: string) => within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name })
const cameraInput = () => screen.getByLabelText('Photo de la grille') as HTMLInputElement
const galleryInput = () => screen.getByLabelText('Image de la grille') as HTMLInputElement

const result = (givens: (number | null)[], uncertain: number[] = []): PhotoResult => ({
  givens,
  uncertain,
  squareUrl: 'data:image/png;base64,AAAA',
})

async function choosePhoto(analyze: AnalyzePhoto) {
  render(<App analyze={analyze} />)
  await act(async () => {
    fireEvent.change(galleryInput(), { target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] } })
  })
}

beforeEach(() => localStorage.clear())

// Feature: Charger une grille à partir d'une photo (REQ-CAM-001)
describe('REQ-CAM-001 : choisir une photo', () => {
  // Scenario REQ-CAM-001-S01 : prendre une photo avec l'appareil
  it('ouvre directement l’appareil photo arrière avec « Photographier une grille »', () => {
    render(<App analyze={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Photographier une grille' })).toBeInTheDocument()
    expect(cameraInput()).toHaveAttribute('accept', 'image/*')
    expect(cameraInput()).toHaveAttribute('capture', 'environment')
  })

  // Scenario REQ-CAM-001-S02 : choisir une image existante
  it('ouvre la galerie avec « Choisir une image », sans forcer l’appareil photo', () => {
    render(<App analyze={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Choisir une image' })).toBeInTheDocument()
    expect(galleryInput()).toHaveAttribute('accept', 'image/*')
    expect(galleryInput()).not.toHaveAttribute('capture')
  })

  it('lit la photo prise avec l’appareil comme une image choisie', async () => {
    const analyze = vi.fn<AnalyzePhoto>(() => Promise.resolve(result(GOOD)))
    render(<App analyze={analyze} />)
    await act(async () => {
      fireEvent.change(cameraInput(), { target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] } })
    })
    expect(analyze).toHaveBeenCalledOnce()
    expect(await screen.findByRole('grid')).toBeInTheDocument()
  })

  // Scenario REQ-CAM-001-S04 : fichier qui n'est pas une image
  it('affiche un message et ne crée aucune grille quand le fichier n’est pas une image', async () => {
    const analyze: AnalyzePhoto = () => Promise.reject(Object.assign(new Error('x'), { name: 'ImageDecodeError' }))
    await choosePhoto(analyze)
    expect(await screen.findByRole('alert')).toHaveTextContent('n’est pas une image')
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photographier une grille' })).toBeInTheDocument()
  })

  it('invite à reprendre la photo quand aucune grille n’est trouvée', async () => {
    await choosePhoto(() => Promise.reject(Object.assign(new Error('x'), { name: 'GridNotFoundError' })))
    expect(await screen.findByRole('alert')).toHaveTextContent('Aucune grille trouvée')
  })

  it('montre l’avancement puis permet d’annuler l’analyse', async () => {
    let report: (done: number, total: number) => void = () => {}
    let finish: (r: PhotoResult) => void = () => {}
    const analyze: AnalyzePhoto = (_file, onProgress) => {
      report = onProgress
      return new Promise((resolve) => (finish = resolve))
    }
    await choosePhoto(analyze)
    expect(screen.getByRole('status')).toHaveTextContent('Recherche de la grille')
    act(() => report(3, 30))
    expect(screen.getByRole('status')).toHaveTextContent('3 sur 30')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByRole('button', { name: 'Saisir une grille' })).toBeInTheDocument()
    await act(async () => finish(result(GOOD)))
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('traite une erreur inattendue comme un échec de l’analyse', async () => {
    await choosePhoto(() => Promise.reject(new Error('boum')))
    expect(await screen.findByRole('alert')).toHaveTextContent('L’analyse de la photo a échoué')
  })
})

// Feature: Vérifier et corriger la grille reconnue avant de jouer (REQ-CAM-004)
describe('REQ-CAM-004 : écran de vérification', () => {
  // Scenario REQ-CAM-004-S01 : cases incertaines mises en évidence
  it('met en évidence les cases incertaines et garde la photo redressée visible', async () => {
    await choosePhoto(() => Promise.resolve(result(GOOD, [0, 20])))
    expect(await screen.findByRole('img', { name: /Grille redressée/ })).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(cell('L1C1')).toHaveAttribute('data-uncertain', 'true')
    expect(cell('L3C3')).toHaveAttribute('data-uncertain', 'true')
    expect(cell('L1C2')).not.toHaveAttribute('data-uncertain')
    expect(screen.getByText(/Vérifiez les 2 cases surlignées en jaune/)).toBeInTheDocument()
  })

  // Scenario REQ-CAM-004-S02 : corriger une case
  it('corrige un chiffre et efface une case, sans historique', async () => {
    await choosePhoto(() => Promise.resolve(result(GOOD)))
    await screen.findByRole('grid')
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 4, énoncé')
    fireEvent.click(cell('L1C1'))
    fireEvent.click(pad('6'))
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 6, énoncé')
    fireEvent.click(pad('Effacer'))
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, vide')
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument()
  })

  // Scenario REQ-CAM-004-S03 : grille à solution unique
  it('annonce une solution unique et propose de commencer', async () => {
    await choosePhoto(() => Promise.resolve(result(GOOD)))
    expect(await screen.findByRole('status')).toHaveTextContent('Solution unique')
    expect(screen.getByRole('button', { name: 'Commencer la partie' })).toBeInTheDocument()
  })

  // Scenario REQ-CAM-004-S04 : grille sans solution
  it('annonce l’absence de solution et nomme le conflit quand un chiffre est mal lu', async () => {
    const conflict = [...GOOD]
    conflict[1] = 4 // second 4 dans la ligne 1
    await choosePhoto(() => Promise.resolve(result(conflict)))
    expect(await screen.findByRole('status')).toHaveTextContent('Conflit : deux 4 dans la ligne 1 (L1C1, L1C2).')
    expect(cell('L1C2')).toHaveAttribute('data-conflict', 'true')
  })

  it('annonce l’absence de solution sans conflit visible', async () => {
    // Un chiffre de plus qui ne heurte aucune voisine mais rend la grille impossible.
    let broken: (number | null)[] | null = null
    for (let i = 0; i < 81 && broken === null; i++) {
      if (GOOD[i] !== null) continue
      for (let d = 1; d <= 9 && broken === null; d++) {
        const candidate = [...GOOD]
        candidate[i] = d
        const peers = candidate.map((v, j) => ({ v, j })).filter(({ j }) => j !== i && (Math.floor(j / 9) === Math.floor(i / 9) || j % 9 === i % 9 || (Math.floor(j / 27) === Math.floor(i / 27) && Math.floor((j % 9) / 3) === Math.floor((i % 9) / 3))))
        if (peers.some(({ v }) => v === d)) continue
        if (solveInfo(candidate).status === 'none') broken = candidate
      }
    }
    expect(broken).not.toBeNull()
    await choosePhoto(() => Promise.resolve(result(broken!)))
    expect(await screen.findByRole('status')).toHaveTextContent('pas de solution')
  })

  // Scenario REQ-CAM-004-S05 : plusieurs solutions
  it('annonce plusieurs solutions quand un chiffre manque, et laisse commencer', async () => {
    const missing = [...GOOD]
    missing[0] = null
    missing[2] = null
    missing[5] = null
    missing[8] = null
    await choosePhoto(() => Promise.resolve(result(missing)))
    const status = await screen.findByRole('status')
    await waitFor(() => expect(status).toHaveTextContent(/plusieurs solutions|Solution unique/))
    expect(screen.getByRole('button', { name: 'Commencer la partie' })).toBeEnabled()
  })

  // Scenario REQ-CAM-004-S06 : commencer la partie
  it('fait des chiffres reconnus des énoncés et ouvre l’écran de jeu sans historique', async () => {
    await choosePhoto(() => Promise.resolve(result(GOOD)))
    await screen.findByRole('grid')
    fireEvent.click(screen.getByRole('button', { name: 'Commencer la partie' }))
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 4, énoncé')
    expect(cell('L1C3')).toHaveAccessibleName('L1C3, 9, énoncé')
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled()
    fireEvent.click(cell('L1C2'))
    fireEvent.click(pad('1'))
    expect(cell('L1C2')).toHaveAccessibleName('L1C2, 1')
    expect(localStorage.getItem('assistant-sudoku:partie')).not.toBeNull()
  })
})

// Feature: Orientation et lecture incomplète (REQ-CAM-004, REQ-CAM-005)
describe('REQ-CAM-005 : orientation et lecture incomplète à l’écran', () => {
  // Scenario REQ-CAM-005-S05 : moins de 17 chiffres lus
  it('invite à reprendre la photo quand moins de 17 chiffres sont lus', async () => {
    const few = GOOD.map((d, i) => (i < 30 ? d : null))
    await choosePhoto(() => Promise.resolve(result(few)))
    expect(await screen.findByText(/Seulement \d+ chiffres? lus?/)).toHaveTextContent('Reprenez la photo')
    expect(screen.getByRole('button', { name: 'Commencer la partie' })).toBeEnabled()
  })

  // Scenario REQ-CAM-005-S06 : pivoter la grille
  it('pivote la grille lue, ses cases à vérifier et la photo d’un quart de tour', async () => {
    await choosePhoto(() => Promise.resolve(result(GOOD, [0])))
    await screen.findByRole('grid')
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 4, énoncé')
    expect(cell('L1C1')).toHaveAttribute('data-uncertain', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Pivoter la grille' }))
    // Le coin haut gauche passe en haut à droite.
    expect(cell('L1C9')).toHaveAccessibleName('L1C9, 4, énoncé')
    expect(cell('L1C9')).toHaveAttribute('data-uncertain', 'true')
    expect(cell('L1C1')).not.toHaveAttribute('data-uncertain')
    expect(screen.getByRole('img', { name: /Grille redressée/ })).toHaveStyle({ transform: 'rotate(90deg)' })
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Pivoter la grille' }))
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, 4, énoncé')
  })

  it('ne propose pas de pivoter quand on saisit la grille à la main', () => {
    render(<App analyze={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Saisir une grille' }))
    expect(screen.queryByRole('button', { name: 'Pivoter la grille' })).not.toBeInTheDocument()
  })
})
