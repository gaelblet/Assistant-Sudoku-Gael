import { ValueError } from './errors'
import { CELLS, PEERS } from './topology'

/** Masque de bits d'un chiffre : bit `d-1`. */
export const digitBit = (digit: number): number => 1 << (digit - 1)

/** Chiffres 1 à 9 présents dans un masque, par ordre croissant. */
export function digitsOf(mask: number): number[] {
  const out: number[] = []
  for (let d = 1; d <= 9; d++) if (mask & digitBit(d)) out.push(d)
  return out
}

/** État immuable d'une case : valeur, énoncé, candidats et exclusions (masques de bits). */
export interface CellSnapshot {
  readonly value: number | null
  readonly given: boolean
  readonly cands: number
  readonly excl: number
}

/** Photographie immuable d'une grille de 81 cases, pour l'historique. */
export type BoardSnapshot = readonly CellSnapshot[]

export function sameSnapshot(a: BoardSnapshot, b: BoardSnapshot): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!
    const y = b[i]!
    if (x.value !== y.value || x.given !== y.given || x.cands !== y.cands || x.excl !== y.excl) return false
  }
  return true
}

function checkDigit(digit: number): void {
  if (!Number.isInteger(digit) || digit < 1 || digit > 9) throw new ValueError(`Chiffre invalide : ${digit}`)
}

export interface SetValueOptions {
  given?: boolean
  cleanupPeers?: boolean
}
export interface AddCandidateOptions {
  force?: boolean
  ignoreExclusion?: boolean
}
export interface RemoveCandidateOptions {
  recordExclusion?: boolean
}

/** État complet d'une grille de Sudoku 9×9 orienté contraintes et candidats (REQ-DOM-002, REQ-DOM-003). */
export class SudokuBoard {
  private readonly values: (number | null)[] = Array.from({ length: CELLS }, () => null)
  private readonly givens: boolean[] = Array.from({ length: CELLS }, () => false)
  private readonly cands: number[] = Array.from({ length: CELLS }, () => 0)
  private readonly excls: number[] = Array.from({ length: CELLS }, () => 0)

  value(cell: number): number | null {
    return this.values[cell]!
  }

  isGiven(cell: number): boolean {
    return this.givens[cell]!
  }

  /** Masque des candidats actifs (vide si la case est résolue). */
  candidateMask(cell: number): number {
    return this.values[cell] === null ? this.cands[cell]! : 0
  }

  /** Candidats actifs, par ordre croissant (vide si la case est résolue). */
  candidates(cell: number): number[] {
    return digitsOf(this.candidateMask(cell))
  }

  excludedMask(cell: number): number {
    return this.excls[cell]!
  }

  hasCandidate(cell: number, digit: number): boolean {
    return this.values[cell] === null && (this.cands[cell]! & digitBit(digit)) !== 0
  }

  /** Chiffres que les voisines déjà posées autorisent encore dans la case (vide si elle est résolue). */
  allowedDigits(cell: number): number[] {
    if (this.values[cell] !== null) return []
    let used = 0
    for (const peer of PEERS[cell]!) {
      const v = this.values[peer]
      if (v !== null && v !== undefined) used |= digitBit(v)
    }
    return digitsOf(~used & 0x1ff)
  }

  /** Pose ou efface une valeur. Retourne true si l'état change. */
  setValue(cell: number, digit: number | null, options: SetValueOptions = {}): boolean {
    const given = options.given ?? false
    const cleanupPeers = options.cleanupPeers ?? true
    if (digit !== null) checkDigit(digit)
    if (this.values[cell] === digit && this.givens[cell] === given) return false
    if (digit === null) {
      this.values[cell] = null
      this.givens[cell] = false
      return true
    }
    this.values[cell] = digit
    this.givens[cell] = given
    this.cands[cell] = 0
    this.excls[cell] = 0
    if (cleanupPeers) {
      const bit = digitBit(digit)
      for (const peer of PEERS[cell]!) this.cands[peer] = this.cands[peer]! & ~bit
    }
    return true
  }

  /**
   * Ajoute un candidat actif si la case est vide, si le chiffre est permis par les voisines et s'il n'est pas
   * exclu (sauf `force`). `ignoreExclusion` lève l'exclusion mémorisée mais garde le contrôle de légalité :
   * c'est le cas d'une action manuelle, alors que les remplissages automatiques respectent les exclusions.
   */
  addCandidate(cell: number, digit: number, options: AddCandidateOptions = {}): boolean {
    checkDigit(digit)
    const bit = digitBit(digit)
    if (this.values[cell] !== null || this.cands[cell]! & bit) return false
    if (!(options.force ?? false)) {
      if (this.excls[cell]! & bit && !(options.ignoreExclusion ?? false)) return false
      if (!this.allowedDigits(cell).includes(digit)) return false
    }
    this.excls[cell] = this.excls[cell]! & ~bit
    this.cands[cell] = this.cands[cell]! | bit
    return true
  }

  /** Retire un candidat actif et enregistre éventuellement l'exclusion. */
  removeCandidate(cell: number, digit: number, options: RemoveCandidateOptions = {}): boolean {
    checkDigit(digit)
    const bit = digitBit(digit)
    const removed = (this.cands[cell]! & bit) !== 0
    if (removed) this.cands[cell] = this.cands[cell]! & ~bit
    if ((options.recordExclusion ?? true) && this.values[cell] === null && !(this.excls[cell]! & bit)) {
      this.excls[cell] = this.excls[cell]! | bit
      return true
    }
    return removed
  }

  /** Remplit le candidat `digit` dans les cases vides où il est permis et non exclu. Retourne le nombre ajouté. */
  populateCandidatesForDigit(digit: number): number {
    checkDigit(digit)
    let added = 0
    for (let cell = 0; cell < CELLS; cell++) if (this.addCandidate(cell, digit)) added++
    return added
  }

  /** Réinitialise la partie aux seuls énoncés. */
  clearNonGivenValuesAndKeepGivens(): void {
    for (let cell = 0; cell < CELLS; cell++) {
      if (!this.givens[cell]) {
        this.values[cell] = null
        this.givens[cell] = false
      }
      this.cands[cell] = 0
      this.excls[cell] = 0
    }
  }

  snapshot(): BoardSnapshot {
    return Array.from({ length: CELLS }, (_, cell) =>
      Object.freeze({
        value: this.values[cell]!,
        given: this.givens[cell]!,
        cands: this.cands[cell]!,
        excl: this.excls[cell]!,
      }),
    )
  }

  restore(snapshot: BoardSnapshot): void {
    if (snapshot.length !== CELLS) throw new ValueError('Snapshot invalide : 81 cases attendues.')
    snapshot.forEach((cell, i) => {
      this.values[i] = cell.value
      this.givens[i] = cell.given
      this.cands[i] = cell.cands
      this.excls[i] = cell.excl
    })
  }
}
