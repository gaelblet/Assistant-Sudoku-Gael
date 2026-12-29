import { Game } from './game'

/** Clé du stockage local où la partie en cours est enregistrée. */
export const AUTOSAVE_KEY = 'assistant-sudoku:partie'

export type AutosaveResult = { ok: true } | { ok: false; reason: string }

/** Enregistre la partie dans le stockage du navigateur. Ne lève jamais : le jeu continue si l'écriture échoue. */
export function writeAutosave(game: Game, storage: Storage = window.localStorage): AutosaveResult {
  try {
    storage.setItem(AUTOSAVE_KEY, game.autosaveText())
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

/** Partie enregistrée automatiquement, ou null si rien n'est enregistré ou si le contenu est illisible. */
export function readAutosave(storage: Storage = window.localStorage): Game | null {
  try {
    const text = storage.getItem(AUTOSAVE_KEY)
    return text === null ? null : Game.fromText(text)
  } catch {
    return null
  }
}

export function clearAutosave(storage: Storage = window.localStorage): void {
  try {
    storage.removeItem(AUTOSAVE_KEY)
  } catch {
    // Rien à faire : le stockage est indisponible.
  }
}
