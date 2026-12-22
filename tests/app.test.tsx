// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import pkg from '../package.json'
import App from '../src/App'

// Feature: Application web statique publiée sur GitHub Pages (REQ-WEB-001)
//   Rule: la page affiche le nom de l'application et sa version
describe('REQ-WEB-001 : page d’accueil', () => {
  // Scenario: Page d'accueil
  it('affiche le titre « Assistant Sudoku »', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Assistant Sudoku' })).toBeInTheDocument()
  })

  it('affiche le numéro de version du paquet', () => {
    render(<App />)
    expect(screen.getByText(`v${pkg.version}`)).toBeInTheDocument()
  })

  it('indique que la version web est en construction', () => {
    render(<App />)
    expect(screen.getByText(/en construction/i)).toBeInTheDocument()
  })
})
