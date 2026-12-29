import { describe, expect, it } from 'vitest'
import {
  boardHash,
  listFixtures,
  readFixture,
  type EncodedBoard,
  type EncodedHint,
  type Manifest,
  type PositionFixture,
} from './format'

// Feature: Fixtures de parité exportées depuis Python v2.5 (REQ-WEB-003)
//   Ces tests vérifient que les fixtures versionnées sont cohérentes et lisibles côté TypeScript.
//   La comparaison avec le moteur TypeScript viendra avec le portage.

const manifest = readFixture<Manifest>('manifest.json')
const positions = readFixture<PositionFixture[]>('positions.json')

function validHint(hint: EncodedHint, sid: string): void {
  expect(hint.strategy_id).toBe(sid)
  expect(hint.title.length).toBeGreaterThan(0)
  expect(hint.explanation.length).toBeGreaterThan(0)
  const cells = [
    ...hint.focus,
    ...hint.placements.map(([c]) => c),
    ...hint.eliminations.map(([c]) => c),
    ...hint.links.flatMap((l) => [l.source[0], l.target[0]]),
  ]
  for (const c of cells) expect(c >= 0 && c < 81).toBe(true)
  expect(hint.placements.length + hint.eliminations.length).toBeGreaterThan(0)
}

describe('REQ-WEB-003 : manifeste', () => {
  // Scenario: Dépôt Python conforme (le manifeste enregistre le tag et le commit)
  it('enregistre le tag v2.5, le commit et les 19 techniques dans l’ordre du moteur', () => {
    expect(manifest.python_tag).toBe('v2.5')
    expect(manifest.python_commit).toMatch(/^[0-9a-f]{40}$/)
    expect(manifest.strategy_order).toHaveLength(19)
    expect(manifest.strategy_order[0]).toBe('hidden_single')
    expect(manifest.strategy_order.at(-1)).toBe('grouped_aic')
  })

  // Scenario: Couverture des techniques
  it('annonce au moins une position productive par technique', () => {
    for (const sid of manifest.strategy_order) {
      expect(manifest.hint_coverage[sid], sid).toBeGreaterThan(0)
    }
  })

  // Scenario: Sortie déterministe (sans date ni chemin local)
  it('ne contient ni date ni chemin local', () => {
    const text = JSON.stringify(manifest)
    expect(text).not.toMatch(/\/home\//)
    expect(text).not.toMatch(/\b20\d\d-\d\d-\d\d\b/)
  })
})

describe('REQ-WEB-003 : positions et indices', () => {
  // Scenario: Aller-retour d'une position (empreinte recalculée côté TypeScript)
  it('recalcule en TypeScript l’empreinte de chaque position', () => {
    expect(positions).toHaveLength(manifest.counts.positions)
    for (const p of positions) expect(boardHash(p.board), p.source).toBe(p.hash)
  })

  it('porte des masques de candidats valides et aucun candidat sur une case posée', () => {
    for (const p of positions) {
      for (let i = 0; i < 81; i++) {
        expect(p.board.cands[i]).toBeGreaterThanOrEqual(0)
        expect(p.board.cands[i]).toBeLessThan(512)
        if (p.board.values[i] !== null) expect(p.board.cands[i], p.source).toBe(0)
      }
    }
  })

  // Scenario: Indice de chaque technique
  it('donne pour chaque position un indice ou null pour chacune des 19 techniques', () => {
    for (const p of positions) {
      expect(Object.keys(p.hints)).toEqual(manifest.strategy_order)
      for (const [sid, hint] of Object.entries(p.hints)) if (hint) validHint(hint, sid)
    }
  })

  // Scenario: Filtre par chiffre
  it('contient des variantes filtrées par chiffre', () => {
    const filtered = positions.filter((p) => Object.keys(p.filtered).length > 0)
    expect(filtered.length).toBeGreaterThan(0)
    for (const p of filtered) {
      for (const [digit, hints] of Object.entries(p.filtered)) {
        expect(Number(digit)).toBeGreaterThanOrEqual(1)
        expect(Object.keys(hints)).toEqual(manifest.strategy_order)
      }
    }
  })

  it('contient les positions synthétiques de BUG+1', () => {
    const bug = positions.filter((p) => p.source.startsWith('synthetique/rectangle-mortel'))
    expect(bug).toHaveLength(2)
    expect(bug.some((p) => p.hints.bug_plus_one !== null)).toBe(true)
  })
})

interface Run {
  grid: string
  config: string
  status: string
  final_hash: string
  steps: { phase: string; hash: string }[]
}

describe('REQ-WEB-003 : résolutions pas à pas', () => {
  const runs = readFixture<Run[]>('engine-runs.json')

  // Scenario: Résolution pas à pas
  it('couvre 8 grilles dans 4 configurations, chaque étape portant une empreinte', () => {
    expect(runs).toHaveLength(32)
    for (const r of runs) {
      expect(r.steps.at(-1)?.hash, `${r.grid}/${r.config}`).toBe(r.final_hash)
      for (const s of r.steps) expect(s.hash).toMatch(/^[0-9a-f]{16}$/)
    }
  })

  // Scenario: Grille bloquée sans technique
  it('résout Maestro-45 avec et sans AIC (ALS-XZ et AIC groupée la remplacent depuis v2.5) et bloque la configuration verrouillée', () => {
    const status = (grid: string, config: string) =>
      runs.find((r) => r.grid === grid && r.config === config)?.status
    expect(status('Maestro-45', 'no_aic')).toBe('solved')
    expect(status('Maestro-45', 'default')).toBe('solved')
    expect(status('Maestro-45', 'locked')).toBe('blocked')
  })
})

describe('REQ-WEB-003 : verrouillage, domaine, historique', () => {
  // Scenario: Techniques complexes verrouillées
  it('enregistre l’erreur de permission de chaque technique complexe', () => {
    const locks = readFixture<{
      complex_ids: string[]
      find_by_strategy_locked: Record<string, { error: { type: string; message: string } | null }>
    }>('locks.json')
    for (const sid of manifest.strategy_order) {
      const entry = locks.find_by_strategy_locked[sid]
      if (locks.complex_ids.includes(sid)) {
        expect(entry.error?.type, sid).toBe('PermissionError')
        expect(entry.error?.message).toContain(sid)
      } else {
        expect(entry.error, sid).toBeNull()
      }
    }
  })

  // Scenario: Opérations du domaine
  it('fournit des opérations de grille avec empreinte à chaque étape', () => {
    const scenarios = readFixture<{ ops: { op: string; hash: string }[] }[]>('board-ops.json')
    expect(scenarios.length).toBeGreaterThanOrEqual(5)
    const kinds = new Set(scenarios.flatMap((s) => s.ops.map((o) => o.op)))
    for (const k of ['set_value', 'add_candidate', 'remove_candidate', 'populate', 'restore']) {
      expect(kinds.has(k), k).toBe(true)
    }
  })

  it('fournit des séquences Undo/Redo', () => {
    const scenarios = readFixture<{ ops: { op: string }[] }[]>('history-ops.json')
    const kinds = new Set(scenarios.flatMap((s) => s.ops.map((o) => o.op)))
    expect([...kinds].sort()).toEqual(['execute', 'redo', 'undo'])
  })
})

describe('REQ-WEB-003 : grilles, solutions et stockage', () => {
  interface Grid {
    name: string
    case: string
    givens: (number | null)[]
    solution: number[] | null
    oracle_active: boolean
  }
  const grids = readFixture<Grid[]>('grids.json')

  // Scenario: Solutions du backtracking
  it('donne une solution complète et cohérente avec l’énoncé pour chaque grille valide', () => {
    for (const g of grids) {
      expect(g.oracle_active).toBe(g.solution !== null)
      if (!g.solution) continue
      g.givens.forEach((v, i) => {
        if (v !== null) expect(g.solution?.[i], g.name).toBe(v)
      })
      for (let h = 0; h < 9; h++) {
        const row = g.solution.slice(h * 9, h * 9 + 9)
        const col = Array.from({ length: 9 }, (_, r) => g.solution?.[r * 9 + h])
        expect(new Set(row).size).toBe(9)
        expect(new Set(col).size).toBe(9)
      }
    }
  })

  it('couvre grille vide, conflit, solutions multiples et absence de solution', () => {
    const cases = new Set(grids.map((g) => g.case))
    for (const c of ['empty', 'conflict', 'multiple', 'no_solution', 'complete', 'data']) {
      expect(cases.has(c), c).toBe(true)
    }
    for (const g of grids.filter((x) => ['empty', 'conflict', 'multiple', 'no_solution'].includes(x.case))) {
      expect(g.solution, g.name).toBeNull()
    }
  })

  // Scenario: Sauvegarde et chargement
  it('copie les 9 fichiers de data/ et leur résultat de chargement', () => {
    const files = listFixtures('saves')
    expect(files).toHaveLength(9)
    const loads = readFixture<Record<string, { ok: boolean; board: EncodedBoard; hash: string }>>('storage-load.json')
    for (const f of files) {
      const entry = loads[f.replace('.json', '')]
      expect(entry.ok, f).toBe(true)
      expect(boardHash(entry.board), f).toBe(entry.hash)
    }
  })

  // Scenario: Fichiers invalides
  it('enregistre type et message de chaque fichier invalide', () => {
    const cases = readFixture<{ name: string; expected: { ok: boolean; error?: { type: string; message: string | null } } }[]>(
      'storage-invalid.json',
    )
    const failures = cases.filter((c) => !c.expected.ok)
    expect(failures.length).toBeGreaterThanOrEqual(10)
    for (const c of failures) expect(c.expected.error?.type, c.name).toBeTruthy()
    expect(cases.filter((c) => c.expected.ok).length).toBeGreaterThanOrEqual(4)
  })

  it('enregistre des annotations d’erreur dans les sauvegardes avec oracle', () => {
    const saves = readFixture<{ errors: number; without_oracle_is_stripped: boolean }[]>('storage-save.json')
    expect(saves.some((s) => s.errors > 0)).toBe(true)
    expect(saves.every((s) => s.without_oracle_is_stripped)).toBe(true)
  })
})
