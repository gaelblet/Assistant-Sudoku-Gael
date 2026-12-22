/** Sous-chemin de publication sur GitHub Pages : https://<compte>.github.io/Assistant-Sudoku-Gael/ */
export const DEFAULT_BASE = '/Assistant-Sudoku-Gael/'

type Env = Record<string, string | undefined>

/**
 * Adresse de base de l'application.
 * - serveur de développement : la racine, quoi que dise BASE_PATH ;
 * - construction et aperçu de la construction (`vite preview`, qui passe lui aussi par la commande « serve ») :
 *   BASE_PATH s'il est défini (normalisé en /nom/), sinon le sous-chemin par défaut.
 *   Le workflow de déploiement renseigne BASE_PATH avec le nom réel du dépôt.
 */
export function resolveBase(command: 'build' | 'serve', env: Env, isPreview = false): string {
  if (command === 'serve' && !isPreview) return '/'
  const raw = env.BASE_PATH?.trim()
  if (!raw) return DEFAULT_BASE
  const inner = raw.replace(/^\/+|\/+$/g, '')
  return inner === '' ? '/' : `/${inner}/`
}
