// AIC et AIC groupée (REQ-SOL-017, REQ-SOL-022, REQ-WEB-026), portées de AICStrategy et GroupedAICStrategy de Python v2.5.
import { type SudokuBoard } from './board'
import type { Hint, HintLink } from './techniques'
import { CELLS, HOUSES, type House, PEERS, boxOf, cellLabel, colOf, rowOf } from './topology'

const MAX_LINKS = 10
const MIN_LINKS = 3

const housesOf = (cell: number): House[] => HOUSES.filter((house) => house.cells.includes(cell))
const houseRef = (house: House | null): HintLink['house'] => (house === null ? null : { kind: house.kind, index: house.index })
const candId = (cell: number, digit: number): number => cell * 9 + digit - 1
const reason = (count: number, many: string, one: string): string => (count === 1 ? one : many)

// ---------------------------------------------------------------------------------------------------------------------------
// AIC sur des candidats (case, chiffre)

interface Cand {
  cell: number
  digit: number
}
interface Edge {
  kind: 'strong' | 'weak'
  target: Cand
  house: House | null
}

const candLabel = (c: Cand): string => `${c.digit}@${cellLabel(c.cell)}`
const byCell = (a: Cand, b: Cand): number => a.cell - b.cell || a.digit - b.digit

/** Liens forts partant d'un candidat : maison où le chiffre n'a que deux places, ou case à deux candidats. */
function strongNeighbors(board: SudokuBoard, node: Cand): Edge[] {
  if (!board.hasCandidate(node.cell, node.digit)) return []
  const byTarget = new Map<number, Edge>()
  for (const house of housesOf(node.cell)) {
    const places = house.cells.filter((cell) => board.hasCandidate(cell, node.digit))
    if (places.length !== 2 || !places.includes(node.cell)) continue
    const other = places[0] === node.cell ? places[1]! : places[0]!
    const id = candId(other, node.digit)
    if (!byTarget.has(id)) byTarget.set(id, { kind: 'strong', target: { cell: other, digit: node.digit }, house })
  }
  const digits = board.candidates(node.cell)
  if (digits.length === 2) {
    const otherDigit = digits.find((d) => d !== node.digit)!
    byTarget.set(candId(node.cell, otherDigit), { kind: 'strong', target: { cell: node.cell, digit: otherDigit }, house: null })
  }
  return [...byTarget.values()].sort((a, b) => byCell(a.target, b.target))
}

/** Liens faibles partant d'un candidat : même chiffre dans une case voisine, ou autre chiffre de la même case. */
function weakNeighbors(board: SudokuBoard, node: Cand): Edge[] {
  if (!board.hasCandidate(node.cell, node.digit)) return []
  const edges: Edge[] = PEERS[node.cell]!.filter((peer) => board.hasCandidate(peer, node.digit)).map((peer) => ({
    kind: 'weak',
    target: { cell: peer, digit: node.digit },
    house: null,
  }))
  for (const digit of board.candidates(node.cell)) {
    if (digit !== node.digit) edges.push({ kind: 'weak', target: { cell: node.cell, digit }, house: null })
  }
  return edges.sort((a, b) => byCell(a.target, b.target))
}

const toLink = (source: Cand, edge: Edge): HintLink => ({
  kind: edge.kind,
  digit: source.digit,
  source: { cell: source.cell, digit: source.digit },
  target: { cell: edge.target.cell, digit: edge.target.digit },
  house: houseRef(edge.house),
})

interface Step {
  node: Cand
  next: 'strong' | 'weak'
  path: Cand[]
  links: HintLink[]
}

/**
 * AIC : chaîne qui alterne liens forts et faibles, commence et finit par un lien fort et ne repasse pas par un candidat. Si ses
 * extrémités sont A et Z, l'une est vraie : tout candidat relié par un lien faible à A et à Z est éliminé. Le chiffre imposé est ignoré.
 */
export function findAic(board: SudokuBoard): Hint | null {
  const nodes: Cand[] = []
  for (let cell = 0; cell < CELLS; cell++) {
    if (board.value(cell) !== null) continue
    for (const digit of board.candidates(cell)) nodes.push({ cell, digit })
  }
  const strongAdj = new Map<number, Edge[]>()
  const weakAdj = new Map<number, Edge[]>()
  const weakTargets = new Map<number, Set<number>>()
  for (const node of nodes) {
    const id = candId(node.cell, node.digit)
    strongAdj.set(id, strongNeighbors(board, node))
    const weak = weakNeighbors(board, node)
    weakAdj.set(id, weak)
    weakTargets.set(id, new Set(weak.map((e) => candId(e.target.cell, e.target.digit))))
  }
  let best: { length: number; negTargets: number; path: Cand[]; links: HintLink[]; targets: Cand[] } | null = null
  for (const start of nodes) {
    const startId = candId(start.cell, start.digit)
    if (strongAdj.get(startId)!.length === 0) continue
    const queue: Step[] = []
    const visited = new Set<number>()
    const mark = (cand: Cand, kind: 'strong' | 'weak') => visited.add(candId(cand.cell, cand.digit) * 2 + (kind === 'strong' ? 1 : 0))
    const seen = (cand: Cand, kind: 'strong' | 'weak') => visited.has(candId(cand.cell, cand.digit) * 2 + (kind === 'strong' ? 1 : 0))
    for (const edge of strongAdj.get(startId)!) {
      queue.push({ node: edge.target, next: 'weak', path: [start, edge.target], links: [toLink(start, edge)] })
      mark(edge.target, 'weak')
    }
    for (let head = 0; head < queue.length; head++) {
      const { node: curr, next, path, links } = queue[head]!
      if (best !== null && links.length > best.length) break
      const currId = candId(curr.cell, curr.digit)
      if (next === 'weak' && links.length >= MIN_LINKS) {
        const inPath = new Set(path.map((c) => candId(c.cell, c.digit)))
        const startTargets = weakTargets.get(startId)!
        const targetIds = [...weakTargets.get(currId)!].filter((id) => startTargets.has(id) && !inPath.has(id))
        if (targetIds.length > 0) {
          const negTargets = -targetIds.length
          if (best === null || links.length < best.length || (links.length === best.length && negTargets < best.negTargets)) {
            const targets = targetIds
              .map((id) => ({ cell: Math.floor(id / 9), digit: (id % 9) + 1 }))
              .sort(byCell)
            best = { length: links.length, negTargets, path, links, targets }
          }
          continue
        }
      }
      if (links.length >= MAX_LINKS) continue
      const edges = next === 'weak' ? weakAdj.get(currId)! : strongAdj.get(currId)!
      const following = next === 'weak' ? 'strong' : 'weak'
      for (const edge of edges) {
        const nxt = edge.target
        if (path.some((c) => c.cell === nxt.cell && c.digit === nxt.digit) || seen(nxt, following)) continue
        mark(nxt, following)
        queue.push({ node: nxt, next: following, path: [...path, nxt], links: [...links, toLink(curr, edge)] })
      }
    }
  }
  if (best === null) return null
  const { path, links, targets } = best
  const chain = links.reduce((text, link) => `${text}${link.kind === 'strong' ? ' = ' : ' - '}${link.target.digit}@${cellLabel(link.target.cell)}`, candLabel(path[0]!))
  const focus: number[] = []
  for (const node of path) if (!focus.includes(node.cell)) focus.push(node.cell)
  return {
    strategyId: 'aic',
    title: `AIC (${links.length} liens)`,
    explanation: `AIC : ${chain} → éliminer ${targets.map(candLabel).join(', ')}, car ${reason(targets.length, 'ces candidats voient les deux extrémités de la chaîne', 'ce candidat voit les deux extrémités de la chaîne')}.`,
    focus,
    placements: [],
    eliminations: targets.map((t) => ({ cell: t.cell, digit: t.digit })),
    links,
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// AIC groupée : les nœuds peuvent être des groupes de deux ou trois cases alignées d'un bloc

interface GNode {
  id: number
  digit: number
  cells: number[]
}
interface GEdge {
  kind: 'strong' | 'weak'
  target: GNode
  house: House | null
}

class GroupGraph {
  private readonly board: SudokuBoard
  private readonly interned = new Map<string, GNode>()
  constructor(board: SudokuBoard) {
    this.board = board
  }

  node(digit: number, cells: readonly number[]): GNode {
    const sorted = [...cells].sort((a, b) => a - b)
    const key = `${digit}:${sorted.join(',')}`
    let node = this.interned.get(key)
    if (node === undefined) {
      node = { id: this.interned.size, digit, cells: sorted }
      this.interned.set(key, node)
    }
    return node
  }

  /** Chaque case candidate, puis chaque segment de bloc (ligne ou colonne d'un bloc) qui compte au moins deux cases candidates. */
  groupNodes(digit: number): GNode[] {
    const nodes: GNode[] = []
    for (let cell = 0; cell < CELLS; cell++) if (this.board.hasCandidate(cell, digit)) nodes.push(this.node(digit, [cell]))
    for (let box = 0; box < 9; box++) {
      const house = HOUSES.find((h) => h.kind === 'box' && h.index === box)!
      for (const lineOf of [rowOf, colOf]) {
        for (let offset = 0; offset < 3; offset++) {
          const cells = house.cells.filter((cell) => lineOf(cell) % 3 === offset && this.board.hasCandidate(cell, digit))
          if (cells.length >= 2) nodes.push(this.node(digit, cells))
        }
      }
    }
    return nodes
  }

  /** Liens forts d'une maison entre deux nœuds qui se partagent toutes les places du chiffre. */
  private strongLinksInHouse(house: House, digit: number): { a: GNode; b: GNode }[] {
    const positions = house.cells.filter((cell) => this.board.hasCandidate(cell, digit))
    if (positions.length < 2) return []
    const splits: [number[], number[]][] = []
    if (positions.length === 2) splits.push([[positions[0]!], [positions[1]!]])
    const keys = house.kind === 'box' ? [rowOf, colOf] : [boxOf]
    for (const key of keys) {
      const parts = new Map<number, number[]>()
      for (const cell of positions) {
        const k = key(cell)
        if (!parts.has(k)) parts.set(k, [])
        parts.get(k)!.push(cell)
      }
      if (parts.size === 2) {
        const [first, second] = [...parts.values()] as [number[], number[]]
        splits.push([first, second])
      }
    }
    const links = new Map<string, { a: GNode; b: GNode }>()
    for (const [first, second] of splits) {
      let a = this.node(digit, first)
      let b = this.node(digit, second)
      if (a.cells[0]! > b.cells[0]!) [a, b] = [b, a]
      const key = [a.id, b.id].sort((x, y) => x - y).join('|')
      if (!links.has(key)) links.set(key, { a, b })
    }
    return [...links.values()].sort((p, q) => p.a.cells[0]! - q.a.cells[0]! || p.b.cells[0]! - q.b.cells[0]!)
  }

  private hasAll(node: GNode): boolean {
    return node.cells.every((cell) => this.board.hasCandidate(cell, node.digit))
  }

  private static sortKey(edge: GEdge): [number, number, number] {
    return [edge.target.cells[0]!, edge.target.cells.length, edge.target.digit]
  }

  private static compare(p: GEdge, q: GEdge): number {
    const a = GroupGraph.sortKey(p)
    const b = GroupGraph.sortKey(q)
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
  }

  strongNeighbors(node: GNode): GEdge[] {
    if (!this.hasAll(node)) return []
    const byTarget = new Map<number, GEdge>()
    for (const house of housesOf(node.cells[0]!)) {
      if (!node.cells.every((cell) => house.cells.includes(cell))) continue
      for (const { a, b } of this.strongLinksInHouse(house, node.digit)) {
        const other = a.id === node.id ? b : b.id === node.id ? a : null
        if (other !== null && !byTarget.has(other.id)) byTarget.set(other.id, { kind: 'strong', target: other, house })
      }
    }
    if (node.cells.length === 1) {
      const digits = this.board.candidates(node.cells[0]!)
      if (digits.length === 2) {
        const other = this.node(digits.find((d) => d !== node.digit)!, node.cells)
        byTarget.set(other.id, { kind: 'strong', target: other, house: null })
      }
    }
    return [...byTarget.values()].sort(GroupGraph.compare)
  }

  weakNeighbors(node: GNode, universe: readonly GNode[]): GEdge[] {
    if (!this.hasAll(node)) return []
    const edges: GEdge[] = []
    for (const other of universe) {
      if (other.cells.some((cell) => node.cells.includes(cell))) continue
      if (node.cells.every((x) => other.cells.every((y) => PEERS[x]!.includes(y)))) edges.push({ kind: 'weak', target: other, house: null })
    }
    if (node.cells.length === 1) {
      for (const digit of this.board.candidates(node.cells[0]!)) {
        if (digit !== node.digit) edges.push({ kind: 'weak', target: this.node(digit, node.cells), house: null })
      }
    }
    return edges.sort(GroupGraph.compare)
  }
}

interface GStep {
  node: GNode
  next: 'strong' | 'weak'
  path: GNode[]
  links: HintLink[]
  hasGroup: boolean
}

const groupLabel = (node: GNode): string => `${node.digit}@${node.cells.map(cellLabel).join('+')}`

function toGroupLink(source: GNode, edge: GEdge): HintLink {
  const link: HintLink = {
    kind: edge.kind,
    digit: source.digit,
    source: { cell: source.cells[0]!, digit: source.digit },
    target: { cell: edge.target.cells[0]!, digit: edge.target.digit },
    house: houseRef(edge.house),
  }
  if (source.cells.length > 1) link.sourceCells = [...source.cells]
  if (edge.target.cells.length > 1) link.targetCells = [...edge.target.cells]
  return link
}

/**
 * AIC groupée : comme l'AIC, avec des nœuds qui peuvent être des groupes, et au moins un groupe dans la chaîne. Tout candidat hors
 * chaîne qui voit toutes les cases des deux extrémités, ou qui partage la case d'une extrémité simple, est éliminé. Le chiffre imposé
 * est ignoré.
 */
export function findGroupedAic(board: SudokuBoard): Hint | null {
  const graph = new GroupGraph(board)
  const universe = new Map<number, GNode[]>()
  for (let d = 1; d <= 9; d++) universe.set(d, graph.groupNodes(d))
  const strongAdj = new Map<number, GEdge[]>()
  const strongNodes: GNode[] = []
  for (let d = 1; d <= 9; d++) {
    for (const node of universe.get(d)!) {
      const edges = graph.strongNeighbors(node)
      if (edges.length > 0) {
        strongAdj.set(node.id, edges)
        strongNodes.push(node)
      }
    }
  }
  if (strongNodes.length === 0) return null
  const weakAdj = new Map<number, GEdge[]>()
  for (const node of strongNodes) {
    weakAdj.set(node.id, graph.weakNeighbors(node, universe.get(node.digit)!).filter((edge) => strongAdj.has(edge.target.id)))
  }
  const weakCache = new Map<number, Set<number>>()
  const weakCandidates = (node: GNode): Set<number> => {
    let found = weakCache.get(node.id)
    if (found === undefined) {
      found = new Set<number>()
      for (let cell = 0; cell < CELLS; cell++) {
        for (const d of board.candidates(cell)) {
          if (d === node.digit) {
            if (!node.cells.includes(cell) && node.cells.every((y) => PEERS[y]!.includes(cell))) found.add(candId(cell, d))
          } else if (node.cells.length === 1 && cell === node.cells[0]) {
            found.add(candId(cell, d))
          }
        }
      }
      weakCache.set(node.id, found)
    }
    return found
  }
  const overlaps = (node: GNode, path: readonly GNode[]): boolean =>
    path.some((other) => other.digit === node.digit && other.cells.some((cell) => node.cells.includes(cell)))
  let best: { length: number; negTargets: number; path: GNode[]; links: HintLink[]; targets: Cand[] } | null = null
  for (const start of strongNodes) {
    const queue: GStep[] = []
    const visited = new Set<number>()
    const key = (node: GNode, kind: 'strong' | 'weak', group: boolean) => node.id * 4 + (kind === 'strong' ? 2 : 0) + (group ? 1 : 0)
    for (const edge of strongAdj.get(start.id)!) {
      const hasGroup = start.cells.length > 1 || edge.target.cells.length > 1
      queue.push({ node: edge.target, next: 'weak', path: [start, edge.target], links: [toGroupLink(start, edge)], hasGroup })
      visited.add(key(edge.target, 'weak', hasGroup))
    }
    for (let head = 0; head < queue.length; head++) {
      const { node: curr, next, path, links, hasGroup } = queue[head]!
      if (best !== null && links.length > best.length) break
      if (next === 'weak' && links.length >= MIN_LINKS && hasGroup) {
        const inChain = new Set<number>()
        for (const n of path) for (const cell of n.cells) inChain.add(candId(cell, n.digit))
        const startSet = weakCandidates(start)
        const ids = [...weakCandidates(curr)].filter((id) => startSet.has(id) && !inChain.has(id))
        if (ids.length > 0) {
          const negTargets = -ids.length
          if (best === null || links.length < best.length || (links.length === best.length && negTargets < best.negTargets)) {
            best = { length: links.length, negTargets, path, links, targets: ids.map((id) => ({ cell: Math.floor(id / 9), digit: (id % 9) + 1 })).sort(byCell) }
          }
          continue
        }
      }
      if (links.length >= MAX_LINKS) continue
      const edges = next === 'weak' ? weakAdj.get(curr.id)! : strongAdj.get(curr.id)!
      const following = next === 'weak' ? 'strong' : 'weak'
      for (const edge of edges) {
        const nxt = edge.target
        if (path.some((n) => n.id === nxt.id) || overlaps(nxt, path)) continue
        const nxtGroup = hasGroup || nxt.cells.length > 1
        const k = key(nxt, following, nxtGroup)
        if (visited.has(k)) continue
        visited.add(k)
        queue.push({ node: nxt, next: following, path: [...path, nxt], links: [...links, toGroupLink(curr, edge)], hasGroup: nxtGroup })
      }
    }
  }
  if (best === null) return null
  const { path, links, targets } = best
  const chain = links.reduce((text, link, i) => `${text}${link.kind === 'strong' ? ' = ' : ' - '}${groupLabel(path[i + 1]!)}`, groupLabel(path[0]!))
  const focus: number[] = []
  for (const node of path) for (const cell of node.cells) if (!focus.includes(cell)) focus.push(cell)
  return {
    strategyId: 'grouped_aic',
    title: `AIC groupée (${links.length} liens)`,
    explanation: `AIC groupée : ${chain} → éliminer ${targets.map(candLabel).join(', ')}, car ${reason(targets.length, 'ces candidats voient toutes les cases des deux extrémités de la chaîne', 'ce candidat voit toutes les cases des deux extrémités de la chaîne')}.`,
    focus,
    placements: [],
    eliminations: targets.map((t) => ({ cell: t.cell, digit: t.digit })),
    links,
  }
}
