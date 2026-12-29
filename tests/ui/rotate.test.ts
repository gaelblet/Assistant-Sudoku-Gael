import { describe, expect, it } from 'vitest'
import { rotatedCell, rotateValues } from '../../src/ui/rotate'

// Feature: Pivoter la grille lue sur une photo (REQ-CAM-005)
describe('REQ-CAM-005 : pivotement', () => {
  it('envoie le coin haut gauche en haut à droite, puis en bas à droite, en bas à gauche et de nouveau en haut à gauche', () => {
    expect([0, 1, 2, 3].map((n) => rotatedCell(0, n))).toEqual([0, 8, 80, 72])
    expect(rotatedCell(0, 4)).toBe(0)
  })
  it('revient à la grille d’origine après quatre quarts de tour', () => {
    const grid = Array.from({ length: 81 }, (_, i) => (i * 7) % 10)
    const once = rotateValues(grid)
    expect(once).not.toEqual(grid)
    expect(rotateValues(rotateValues(rotateValues(once)))).toEqual(grid)
    expect(rotateValues(grid, 2)).toEqual(rotateValues(rotateValues(grid)))
  })
  it('déplace chaque case comme le calcul des cases', () => {
    const grid = Array.from({ length: 81 }, (_, i) => i)
    const turned = rotateValues(grid)
    for (let cell = 0; cell < 81; cell++) expect(turned[rotatedCell(cell)]).toBe(cell)
  })
})
