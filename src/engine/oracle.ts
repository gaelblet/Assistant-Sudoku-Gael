/**
 * Oracle de validation fondé sur la solution complète d'une grille (REQ-SOL-016). Inactif quand la grille n'a pas
 * exactement une solution : tous les contrôles acceptent alors.
 */
export class ValidationOracle {
  readonly solution: readonly number[] | null

  constructor(solution: readonly number[] | null) {
    this.solution = solution
  }

  isActive(): boolean {
    return this.solution !== null
  }

  /** Vrai si `digit` est le chiffre solution de la case. */
  checkPlacement(cell: number, digit: number): boolean {
    return this.solution === null || this.solution[cell] === digit
  }

  /** Vrai si retirer `digit` de la case ne retire pas son chiffre solution. */
  checkElimination(cell: number, digit: number): boolean {
    return this.solution === null || this.solution[cell] !== digit
  }
}
