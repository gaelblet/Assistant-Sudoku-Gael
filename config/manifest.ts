export interface ManifestIcon {
  src: string
  sizes: string
  type: string
  purpose?: 'any' | 'maskable'
}

/**
 * Manifeste de l'application web. `start_url` et `scope` sont relatifs à l'adresse du manifeste :
 * ils suivent donc le sous-chemin de publication, quel qu'il soit.
 */
export const manifest = {
  name: 'Assistant Sudoku',
  short_name: 'Sudoku',
  description: 'Aide à la résolution de Sudoku avec indices pas à pas',
  lang: 'fr',
  display: 'standalone' as const,
  start_url: './',
  scope: './',
  theme_color: '#1E3A8A',
  background_color: '#F4F6F9',
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ] satisfies ManifestIcon[],
}
