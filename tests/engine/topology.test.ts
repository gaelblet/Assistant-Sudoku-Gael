import { describe, expect, it } from 'vitest'
import { boxOf, cellLabel, CELLS, HOUSES, PEERS } from '../../src/engine/topology'
import { readFixture } from '../parity/format'

interface TopologyFixture {
  houses: { kind: string; index: number; label: string; cells: number[] }[]
  labels: string[]
  boxes: number[]
  peers: number[][]
}
const fixture = readFixture<TopologyFixture>('topology.json')

// Feature: Topologie fixe d'une grille 9×9 (REQ-DOM-001, repris par REQ-WEB-004)
describe('REQ-DOM-001 : topologie', () => {
  // Scenario: La grille contient 81 cases réparties en 27 maisons
  it('compte 81 cases et 27 maisons (9 lignes, 9 colonnes, 9 blocs)', () => {
    expect(CELLS).toBe(81)
    expect(HOUSES).toHaveLength(27)
    for (const kind of ['row', 'col', 'box']) expect(HOUSES.filter((h) => h.kind === kind)).toHaveLength(9)
  })
  // Scenario: Chaque case centrale possède 20 voisins distincts
  it('donne 20 voisines à chaque case, sans elle-même', () => {
    for (let cell = 0; cell < CELLS; cell++) {
      expect(PEERS[cell]).toHaveLength(20)
      expect(PEERS[cell]).not.toContain(cell)
    }
  })
  // Parité avec la fixture exportée depuis Python
  it('reproduit les libellés, blocs, voisines et maisons de Python', () => {
    expect(Array.from({ length: 81 }, (_, i) => cellLabel(i))).toEqual(fixture.labels)
    expect(Array.from({ length: 81 }, (_, i) => boxOf(i))).toEqual(fixture.boxes)
    expect(PEERS.map((p) => [...p])).toEqual(fixture.peers.map((p) => [...p].sort((a, b) => a - b)))
    expect(HOUSES.map((h) => ({ kind: h.kind, index: h.index, cells: [...h.cells] }))).toEqual(
      fixture.houses.map((h) => ({ kind: h.kind, index: h.index, cells: h.cells })),
    )
  })
})
