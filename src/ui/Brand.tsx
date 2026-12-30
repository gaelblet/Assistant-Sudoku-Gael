/**
 * Logo et titre de l'écran, dans la barre d'application. Le logo est décoratif : le titre suffit aux lecteurs d'écran. Sans `title`, c'est le nom de
 * l'application (masqué à l'écran sur un téléphone étroit, où le logo suffit) ; avec `title`, c'est le titre de l'écran, toujours visible.
 */
export function Brand({ title }: { title?: string }) {
  return (
    <div className="brand">
      <img className="brand-logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="32" height="32" />
      <h1 className={title === undefined ? 'brand-name' : 'brand-name screen-title'}>{title ?? 'Assistant Sudoku'}</h1>
    </div>
  )
}
