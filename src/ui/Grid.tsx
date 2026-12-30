import type { SudokuBoard } from '../engine/board'
import type { Hint, HintLink } from '../engine/techniques'
import type { GridChange } from '../session/changes'
import { boxOf, cellLabel, colOf, rowOf } from '../engine/topology'

export interface GridProps {
  board: SudokuBoard
  selected: number | null
  onSelect: (cell: number) => void
  /** Cases en conflit (même chiffre posé deux fois dans une maison). */
  conflicts?: ReadonlySet<number>
  /** Chiffre dont les candidats sont mis en évidence (dernier chiffre évalué en mode Candidat). */
  activeDigit?: number | null
  /** Chiffres posés faux d'après la solution de référence, signalés en mode de validation immédiate. */
  wrong?: ReadonlySet<number>
  /** Cases dont la reconnaissance est incertaine (écran de vérification d'une photo). */
  uncertain?: ReadonlySet<number>
  /** Indice affiché : cases de l'indice en jaune, cases touchées en vert, candidats éliminés cerclés de rouge. */
  hint?: Hint | null
  /** Modifications de la dernière Touche magique, mises en valeur à partir de sa deuxième utilisation. */
  change?: GridChange | null
}

/** Centre du candidat `digit` de la case, en unités de case (la grille fait 9 × 9). */
function anchor(cell: number, digit: number): [number, number] {
  return [colOf(cell) + ((digit - 1) % 3 + 0.5) / 3, rowOf(cell) + (Math.floor((digit - 1) / 3) + 0.5) / 3]
}

/** Points d'ancrage d'un nœud : un par case (un seul pour un candidat simple, plusieurs pour un groupe). */
function nodePoints(cells: readonly number[], digit: number): [number, number][] {
  return cells.map((cell) => anchor(cell, digit))
}

const middle = (points: readonly [number, number][]): [number, number] => [
  points.reduce((sum, p) => sum + p[0], 0) / points.length,
  points.reduce((sum, p) => sum + p[1], 0) / points.length,
]

/**
 * Liens de l'indice tracés sur la grille : trait plein rouge pour un lien fort, pointillé bleu pour un lien faible, un anneau sur
 * chaque case des extrémités. Un nœud de groupe est relié par son milieu ; ses cases sont reliées entre elles par un trait fin.
 */
function HintLinks({ links }: { links: readonly HintLink[] }) {
  const ends = links.map((link) => ({
    link,
    source: nodePoints(link.sourceCells ?? [link.source.cell], link.source.digit),
    target: nodePoints(link.targetCells ?? [link.target.cell], link.target.digit),
  }))
  return (
    <svg className="hint-links" viewBox="0 0 9 9" preserveAspectRatio="none" aria-hidden="true" data-testid="hint-links">
      {ends.map(({ link, source, target }, i) => {
        const [x1, y1] = middle(source)
        const [x2, y2] = middle(target)
        return <line key={i} className={`hint-link ${link.kind}`} data-kind={link.kind} x1={x1} y1={y1} x2={x2} y2={y2} />
      })}
      {ends.flatMap(({ link, source, target }, i) =>
        [source, target].flatMap((points, j) => [
          ...(points.length > 1
            ? [
                <line
                  key={`${i}-${j}-group`}
                  className={`hint-group-link ${link.kind}`}
                  data-kind={link.kind}
                  x1={points[0]![0]}
                  y1={points[0]![1]}
                  x2={points[points.length - 1]![0]}
                  y2={points[points.length - 1]![1]}
                />,
              ]
            : []),
          ...points.map(([x, y], k) => <circle key={`${i}-${j}-${k}`} className={`hint-ring ${link.kind}`} data-kind={link.kind} cx={x} cy={y} r={0.15} />),
        ]),
      )}
    </svg>
  )
}

function describe(board: SudokuBoard, cell: number, isWrong: boolean): string {
  const value = board.value(cell)
  if (value !== null) return `${cellLabel(cell)}, ${value}${board.isGiven(cell) ? ', énoncé' : ''}${isWrong ? ', erreur' : ''}`
  const candidates = board.candidates(cell)
  return candidates.length === 0
    ? `${cellLabel(cell)}, vide`
    : `${cellLabel(cell)}, vide, candidats ${candidates.join(' ')}`
}

/** Grille 9×9 : valeurs, énoncés et candidats en 3×3 dans chaque case vide. */
export function Grid({ board, selected, onSelect, conflicts, wrong, uncertain, activeDigit, hint, change }: GridProps) {
  const selectedValue = selected === null ? null : board.value(selected)
  const focus = new Set(hint?.focus ?? [])
  const placedNow = new Set(change?.placed ?? [])
  const addedNow = new Set(change?.added.map((c) => c.cell * 10 + c.digit) ?? [])
  const removedNow = new Set(change?.removed.map((c) => c.cell * 10 + c.digit) ?? [])
  const links = [...(hint?.links ?? []), ...(hint?.visualLinks ?? [])]
  const placed = new Set(hint?.placements.map((p) => p.cell * 10 + p.digit) ?? [])
  const places = new Set(hint?.placements.map((p) => p.cell) ?? [])
  const targets = new Set(hint?.eliminations.map((e) => e.cell) ?? [])
  const eliminated = new Set(hint?.eliminations.map((e) => e.cell * 10 + e.digit) ?? [])
  return (
    <div className="grid" role="grid" aria-label="Grille de Sudoku">
      {Array.from({ length: 9 }, (_, row) => (
        <div className="grid-row" role="row" key={row}>
          {Array.from({ length: 9 }, (_, col) => {
            const cell = row * 9 + col
            const value = board.value(cell)
            const classes = ['cell']
            if (value !== null) classes.push(board.isGiven(cell) ? 'given' : 'placed')
            if (cell === selected) classes.push('selected')
            else if (
              selected !== null &&
              (rowOf(selected) === row || colOf(selected) === col || boxOf(selected) === boxOf(cell))
            ) {
              classes.push('peer')
            }
            if (selectedValue !== null && value === selectedValue && cell !== selected) classes.push('same')
            if (conflicts?.has(cell)) classes.push('conflict')
            if (wrong?.has(cell)) classes.push('wrong')
            if (uncertain?.has(cell)) classes.push('uncertain')
            if (placedNow.has(cell)) classes.push('magic-placed')
            if (places.has(cell) || (targets.has(cell) && !focus.has(cell))) classes.push('hint-target')
            else if (focus.has(cell)) classes.push('hint-focus')
            if (col % 3 === 2 && col !== 8) classes.push('box-right')
            if (row % 3 === 2 && row !== 8) classes.push('box-bottom')
            return (
              <button
                type="button"
                role="gridcell"
                key={cell}
                className={classes.join(' ')}
                aria-selected={cell === selected}
                aria-label={describe(board, cell, wrong?.has(cell) ?? false)}
                data-cell={cell}
                data-conflict={conflicts?.has(cell) ? 'true' : undefined}
                data-wrong={wrong?.has(cell) ? 'true' : undefined}
                data-uncertain={uncertain?.has(cell) ? 'true' : undefined}
                data-magic={placedNow.has(cell) ? 'placed' : undefined}
                data-hint={places.has(cell) || (targets.has(cell) && !focus.has(cell)) ? 'target' : focus.has(cell) ? 'focus' : undefined}
                onClick={() => onSelect(cell)}
              >
                {value !== null ? (
                  <span className="value" aria-hidden="true">
                    {value}
                  </span>
                ) : (
                  <span className="candidates" aria-hidden="true">
                    {Array.from({ length: 9 }, (_, i) => {
                      const digit = i + 1
                      const key = cell * 10 + digit
                      const has = board.hasCandidate(cell, digit)
                      const ghost = !has && removedNow.has(key)
                      const className = placed.has(key)
                        ? 'hint-place'
                        : eliminated.has(key)
                          ? 'hint-elim'
                          : hint?.digit === digit && focus.has(cell)
                            ? 'hint-digit'
                            : ghost
                              ? 'magic-removed'
                              : has && addedNow.has(key)
                                ? 'magic-added'
                                : has && activeDigit === digit
                                  ? 'active-digit'
                                  : undefined
                      return (
                        <span key={i} data-digit={digit} className={className}>
                          {has || ghost ? digit : ''}
                        </span>
                      )
                    })}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      ))}
      {links.length > 0 && <HintLinks links={links} />}
    </div>
  )
}
