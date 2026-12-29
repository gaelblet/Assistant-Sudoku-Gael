// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SetupScreen } from '../../src/ui/SetupScreen'

const cell = (label: string) => screen.getByRole('gridcell', { name: new RegExp(`^${label},`) })
const type = (label: string, digit: string) => {
  fireEvent.click(cell(label))
  fireEvent.click(within(screen.getByRole('group', { name: 'Chiffres' })).getByRole('button', { name: digit }))
}
const start = () => fireEvent.click(screen.getByRole('button', { name: 'Commencer la partie' }))

// Feature: Saisie d'une nouvelle grille (REQ-WEB-006)
describe('REQ-WEB-006 : saisie d’une grille', () => {
  // Scenario REQ-WEB-006-S15 : saisir puis valider une grille
  it('transmet les chiffres saisis comme énoncé', () => {
    const onStart = vi.fn()
    render(<SetupScreen onStart={onStart} onCancel={() => {}} />)
    type('L1C1', '5')
    type('L2C3', '7')
    start()
    expect(onStart).toHaveBeenCalledOnce()
    const givens = onStart.mock.calls[0]![0] as (number | null)[]
    expect(givens[0]).toBe(5)
    expect(givens[11]).toBe(7)
    expect(givens.filter((v) => v !== null)).toHaveLength(2)
  })

  // Scenario REQ-WEB-006-S16 : grille avec un conflit refusée
  it('refuse une grille avec deux 5 dans une ligne et nomme le conflit', () => {
    const onStart = vi.fn()
    render(<SetupScreen onStart={onStart} onCancel={() => {}} />)
    type('L1C1', '5')
    type('L1C5', '5')
    start()
    expect(onStart).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Conflit : deux 5 dans la ligne 1 (L1C1, L1C5).')
    expect(cell('L1C1')).toHaveAttribute('data-conflict', 'true')
  })

  it('refuse une grille vide', () => {
    const onStart = vi.fn()
    render(<SetupScreen onStart={onStart} onCancel={() => {}} />)
    start()
    expect(onStart).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('La grille est vide')
  })

  it('efface une case et saisit au clavier', () => {
    const onStart = vi.fn()
    render(<SetupScreen initial={[3, ...Array.from({ length: 80 }, () => null)]} onStart={onStart} onCancel={() => {}} />)
    fireEvent.click(cell('L1C1'))
    fireEvent.keyDown(window, { key: '0' })
    expect(cell('L1C1')).toHaveAccessibleName('L1C1, vide')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: '8' })
    expect(cell('L1C2')).toHaveAccessibleName('L1C2, 8, énoncé')
  })

  it('annonce le verdict du solveur', () => {
    render(<SetupScreen initial={[3, ...Array.from({ length: 80 }, () => null)]} onStart={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('plusieurs solutions')
  })
})
