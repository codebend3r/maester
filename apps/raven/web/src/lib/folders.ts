export type FolderGroup = { parent: string; names: string[] }

/**
 * A library's folders grouped by the folder that holds them, in the order
 * each parent first appears, so seven paths on four drives read as four lines.
 * A path straight under the root has `/` for its parent.
 */
export const foldersByParent = (paths: readonly string[]): FolderGroup[] => {
  const placed = paths.map((path) => {
    const cut = path.lastIndexOf('/')
    return { parent: path.slice(0, cut) || '/', name: path.slice(cut + 1) }
  })
  return [...new Set(placed.map(({ parent }) => parent))].map((parent) => ({
    parent,
    names: placed.filter((place) => place.parent === parent).map(({ name }) => name),
  }))
}
