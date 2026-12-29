/** Erreur de valeur, du même nom que `ValueError` côté Python (les fixtures de parité comparent ce nom). */
export class ValueError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValueError'
  }
}
