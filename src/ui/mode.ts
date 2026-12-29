/** Mode de saisie : poser un chiffre, annoter un candidat, ou évaluer un chiffre (cycle candidats et singles). */
export type Mode = 'digit' | 'note' | 'candidate'

/** Mode suivant dans l'ordre Chiffre, Annotation, Candidat. */
export const nextMode = (mode: Mode): Mode => (mode === 'digit' ? 'note' : mode === 'note' ? 'candidate' : 'digit')
