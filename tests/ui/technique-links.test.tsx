// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SudokuBoard } from '../../src/engine/board'
import { runFullEvaluation } from '../../src/engine/evaluation'
import { TECHNIQUES, findNextStep } from '../../src/engine/techniques'
import { advise } from '../../src/session/advice'
import { Game } from '../../src/session/game'
import { GameScreen } from '../../src/ui/GameScreen'
import { POINTING_LINK, TECHNIQUE_LINKS } from '../../src/ui/technique-links'
import { decodeBoard, gridFixture } from '../engine/helpers'
import { type EncodedBoard, type PositionFixture, readFixture } from '../parity/format'

const positions = readFixture<PositionFixture[]>('positions.json')
const noError = { cell: null, message: 'Aucune erreur détectée dans la partie en cours.', found: false }
const link = () => screen.getByRole('status').querySelector('a')
const magic = () => fireEvent.click(screen.getByRole('button', { name: 'Touche magique' }))
const askHint = () => fireEvent.click(screen.getByRole('button', { name: 'Indice ?' }))

function show(game: Game) {
  render(<GameScreen game={game} onNewGrid={() => {}} onOpenText={() => {}} />)
  return game
}
const gameOn = (board: SudokuBoard): Game => {
  const game = Game.fromGivens(Array.from({ length: 81 }, () => null))
  game.board.restore(board.snapshot())
  return game
}

/** Position de la fixture que la Touche magique laisse telle quelle, avec la technique suivante voulue. */
function stableGame(wanted: (step: string) => boolean): { game: Game; step: string } {
  for (const p of positions) {
    const board = decodeBoard(p.board as EncodedBoard)
    const step = findNextStep(board)
    if (step === null || !wanted(step)) continue
    const evaluated = decodeBoard(p.board as EncodedBoard)
    runFullEvaluation(evaluated)
    if (JSON.stringify(evaluated.snapshot()) !== JSON.stringify(board.snapshot())) continue
    return { game: gameOn(board), step }
  }
  throw new Error('Aucune position ne convient')
}

/** Position dont le conseil de « Indice ? » est du type voulu. */
function adviceGame(kind: string, wanted: (technique?: string) => boolean = () => true): { game: Game; technique?: string } {
  for (const p of positions) {
    const board = decodeBoard(p.board as EncodedBoard)
    const advice = advise(board, noError)
    if (advice.kind !== kind) continue
    const technique = advice.kind === 'technique' ? advice.technique : undefined
    if (wanted(technique)) return { game: gameOn(board), technique }
  }
  throw new Error(`Aucune position de conseil « ${kind} »`)
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// Feature: Explication d'une technique proposée (REQ-WEB-034)
describe('REQ-WEB-034 : pages d’explication', () => {
  // Scenario REQ-WEB-034-S01
  it('donne une page https à chaque technique de la liste, presque toutes sur sudoku.megastar.fr', () => {
    for (const t of TECHNIQUES) expect(TECHNIQUE_LINKS[t.id].url, t.id).toMatch(/^https:\/\/[a-z.-]+\/[a-z0-9\-/]+\/$/)
    const outside = TECHNIQUES.filter((t) => !TECHNIQUE_LINKS[t.id].url.startsWith('https://sudoku.megastar.fr/')).map((t) => t.id)
    expect(outside).toEqual(['naked_single'])
  })

  // Scenario REQ-WEB-034-S02
  it('pointe vers les pages de Sudoku Megastar', () => {
    const page = (id: keyof typeof TECHNIQUE_LINKS) => TECHNIQUE_LINKS[id].url.replace('https://sudoku.megastar.fr/', '')
    expect(page('hidden_single')).toBe('candidat-isole-hidden-single/')
    expect(page('naked_pair')).toBe('la-paire-isolee-naked-pair/')
    expect(page('hidden_pair')).toBe('paires-cachees-hidden-pairs/')
    expect(page('naked_triple')).toBe('triplets-isoles-naked-triples/')
    expect(page('hidden_triple')).toBe('triplet-cache-hidden-triples/')
    expect(page('x_wing')).toBe('x-wing/')
    expect(page('xy_wing')).toBe('laigle-et-sa-proie-xy-wing/')
    expect(page('x_chain')).toBe('empreinte-du-tigre-x-chain/')
    expect(page('swordfish')).toBe('swordfish/')
    expect(page('sashimi_x_wing')).toBe('finned-et-sashimi-x-wing/')
    expect(page('unique_rectangle')).toBe('le-rectangle-unique-unique-rectangle/')
    expect(page('hidden_rectangle')).toBe('sudoku-les-espions-caches-hidden-rectangle/')
    expect(page('bug_plus_one')).toBe('la-danse-des-espions-bug-1/')
    expect(page('sue_de_coq')).toBe('larme-et-la-soie-sue-de-coq/')
    expect(page('als_xz')).toBe('lattaque-du-cobras-als/')
    expect(page('als_xy_wing')).toBe('laigle-et-le-cobra-als-xy-wing/')
    expect(page('aic')).toBe('lapproche-du-tigre-aic/')
    expect(POINTING_LINK.url).toBe('https://sudoku.megastar.fr/reduction-locked-candidate/')
  })

  // Scenario REQ-WEB-034-S03
  it('renvoie XYZ-Wing et AIC groupée à la page de la technique voisine, et Naked Single à un autre site', () => {
    expect(TECHNIQUE_LINKS.xyz_wing).toEqual(TECHNIQUE_LINKS.xy_wing)
    expect(TECHNIQUE_LINKS.grouped_aic).toEqual(TECHNIQUE_LINKS.aic)
    expect(TECHNIQUE_LINKS.naked_single.site).not.toBe('Sudoku Megastar')
    expect(TECHNIQUE_LINKS.naked_single.url).toContain('naked-singles')
  })
})

describe('REQ-WEB-034 : liens dans les messages', () => {
  // Scenarios REQ-WEB-034-S04 et S09
  it('la Touche magique fait du nom de la technique suggérée un lien sûr dans un nouvel onglet', () => {
    const { game, step } = stableGame((s) => s !== 'hidden_single' && s !== 'naked_single')
    show(game)
    magic()
    const a = link()!
    expect(a).not.toBeNull()
    expect(a.textContent).toBe(TECHNIQUES.find((t) => t.id === step)!.name)
    expect(a).toHaveAttribute('href', TECHNIQUE_LINKS[step as keyof typeof TECHNIQUE_LINKS].url)
    expect(a).toHaveAttribute('target', '_blank')
    expect(a.getAttribute('rel')).toContain('noopener')
    expect(a.getAttribute('rel')).toContain('noreferrer')
    expect(a.getAttribute('title')).toContain(TECHNIQUE_LINKS[step as keyof typeof TECHNIQUE_LINKS].site)
    expect(screen.getByRole('status')).toHaveTextContent(`Technique suggérée : ${a.textContent}`)
  })

  // Scenario REQ-WEB-034-S05
  it('« Indice ? » fait du nom de la technique conseillée un lien', () => {
    const { game, technique } = adviceGame('technique', (t) => t !== 'hidden_single')
    show(game)
    askHint()
    expect(link()).toHaveAttribute('href', TECHNIQUE_LINKS[technique as keyof typeof TECHNIQUE_LINKS].url)
    expect(link()).toHaveAttribute('target', '_blank')
  })

  it('le Naked Single mène à une page d’un autre site', () => {
    const { game } = adviceGame('technique', (t) => t === 'naked_single')
    show(game)
    askHint()
    expect(link()).toHaveAttribute('href', TECHNIQUE_LINKS.naked_single.url)
  })

  // Scenario REQ-WEB-034-S06
  it('« Indice ? » fait du mot « pointage » un lien vers la page des réductions', () => {
    const { game } = adviceGame('pointing')
    show(game)
    askHint()
    expect(link()!.textContent).toBe('pointage')
    expect(link()).toHaveAttribute('href', POINTING_LINK.url)
  })

  // Scenario REQ-WEB-034-S07
  it('ne met aucun lien dans les messages sans technique', () => {
    // candidats manquants
    show(Game.fromGivens(gridFixture('Maestro-45').givens))
    askHint()
    expect(screen.getByRole('status')).toHaveTextContent('il manque des candidats')
    expect(link()).toBeNull()
  })

  it('ne met aucun lien dans le message d’une erreur', () => {
    const solution = gridFixture('Maestro-45').solution!
    const game = Game.fromGivens(gridFixture('Maestro-45').givens)
    game.magic()
    const cell = Array.from({ length: 81 }, (_, i) => i).find((i) => game.board.value(i) === null)!
    game.placeDigit(cell, (solution[cell]! % 9) + 1)
    show(game)
    askHint()
    expect(screen.getByRole('status')).toHaveTextContent('Première erreur')
    expect(link()).toBeNull()
  })

  it('ne met aucun lien quand aucune technique n’avance', () => {
    const board = new SudokuBoard()
    for (let d = 1; d <= 9; d++) board.populateCandidatesForDigit(d)
    show(gameOn(board))
    askHint()
    expect(screen.getByRole('status')).toHaveTextContent('aucune technique disponible')
    expect(link()).toBeNull()
  })

  // Scenario REQ-WEB-034-S08
  it('le lien disparaît quand on cherche la technique', () => {
    const { game } = adviceGame('technique', (t) => t !== 'hidden_single')
    show(game)
    askHint()
    expect(link()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Chercher' }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(link()).toBeNull()
  })

  it('le lien du message suivant remplace celui du précédent', () => {
    const { game } = adviceGame('technique', (t) => t !== 'hidden_single')
    show(game)
    askHint()
    const first = link()!.getAttribute('href')
    askHint()
    expect(link()!.getAttribute('href')).toBe(first)
    expect(screen.getByRole('status').querySelectorAll('a')).toHaveLength(1)
  })

  it('compte exactement une page par technique de la liste (pas de lien orphelin)', () => {
    expect(Object.keys(TECHNIQUE_LINKS).sort()).toEqual(TECHNIQUES.map((t) => t.id).sort())
  })
})
