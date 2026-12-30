// Pages qui expliquent chaque technique (REQ-WEB-034). Sudoku Megastar (sudoku.megastar.fr) d'abord ; un autre site français pour ce qu'il n'explique pas.
import type { TechniqueId } from '../engine/techniques'

export interface TechniqueLink {
  /** Adresse de la page d'explication. */
  url: string
  /** Nom du site, pour l'infobulle. */
  site: string
}

const MEGASTAR = 'Sudoku Megastar'
const megastar = (page: string): TechniqueLink => ({ url: `https://sudoku.megastar.fr/${page}/`, site: MEGASTAR })

/** Page du XY-Wing de Sudoku Megastar : elle présente aussi le XYZ-Wing (l'« aigle » à trois valeurs). */
const XY_WING = megastar('laigle-et-sa-proie-xy-wing')
/** Page de l'AIC de Sudoku Megastar : la chaîne groupée en est une extension, sans page propre sur ce site. */
const AIC = megastar('lapproche-du-tigre-aic')

export const TECHNIQUE_LINKS: Record<TechniqueId, TechniqueLink> = {
  hidden_single: megastar('candidat-isole-hidden-single'),
  // Sudoku Megastar n'a pas de page Sudoku pour le Naked Single (celle de « naked-single » est pour le Tectonic).
  naked_single: { url: 'https://sudoku-online-puzzles.com/fr/blog/naked-singles-sudoku/', site: 'Sudoku Online Puzzles' },
  naked_pair: megastar('la-paire-isolee-naked-pair'),
  hidden_pair: megastar('paires-cachees-hidden-pairs'),
  naked_triple: megastar('triplets-isoles-naked-triples'),
  hidden_triple: megastar('triplet-cache-hidden-triples'),
  x_wing: megastar('x-wing'),
  xy_wing: XY_WING,
  xyz_wing: XY_WING,
  x_chain: megastar('empreinte-du-tigre-x-chain'),
  swordfish: megastar('swordfish'),
  sashimi_x_wing: megastar('finned-et-sashimi-x-wing'),
  unique_rectangle: megastar('le-rectangle-unique-unique-rectangle'),
  hidden_rectangle: megastar('sudoku-les-espions-caches-hidden-rectangle'),
  bug_plus_one: megastar('la-danse-des-espions-bug-1'),
  sue_de_coq: megastar('larme-et-la-soie-sue-de-coq'),
  als_xz: megastar('lattaque-du-cobras-als'),
  als_xy_wing: megastar('laigle-et-le-cobra-als-xy-wing'),
  aic: AIC,
  grouped_aic: AIC,
}

/** Page « Réductions (locked candidate) » de Sudoku Megastar, qui explique le pointage. */
export const POINTING_LINK: TechniqueLink = megastar('reduction-locked-candidate')
