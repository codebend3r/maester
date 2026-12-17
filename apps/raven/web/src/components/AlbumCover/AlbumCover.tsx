import type { AlbumSummary } from '@raven/core'
import { api } from '@/lib/api'
import type { PosterSizes } from '@/lib/posters'
import { Picture } from '@/components/PosterImage/PosterImage'

type AlbumCoverProps = {
  album: Pick<AlbumSummary, 'id' | 'title' | 'coverVersion'>
  // How wide the list holding the cover shows it, as `posterSources` reads sizes.
  sizes: PosterSizes
  // Whether the cover is shown large, on the album's page or Now Playing, and so listed up to its large width.
  isLarge?: boolean
}

type CoverSourcesProps = AlbumCoverProps

type SourceOfProps = Required<CoverSourcesProps>

// One source for the cover, with its widths when the server scales it; null when it has no cover.
const sourceOf = ({ album, sizes, isLarge }: SourceOfProps) => {
  const cover = { albumId: album.id, coverVersion: album.coverVersion, isLarge }
  const src = api.albumCoverUrl(cover)
  const srcSet = api.albumCoverSrcSet(cover)
  if (src === null) return null
  return srcSet === null ? { src } : { src, srcSet, sizes }
}

/**
 * The cover's sources, in the order `Picture` tries them; none when it has no cover. A large
 * cover is followed by the standard one, which takes its place when the large one fails to
 * load: a server too old to scale the large width refuses it. Each has an address of its own,
 * so each is tried once.
 */
export const coverSources = ({ album, sizes, isLarge = false }: CoverSourcesProps) =>
  [
    ...(isLarge ? [sourceOf({ album, sizes, isLarge })] : []),
    sourceOf({ album, sizes, isLarge: false }),
  ].filter((source) => source !== null)

// An album's cover at the width it shows, else the album's initial; the frame is the container's.
export const AlbumCover = ({ album, sizes, isLarge = false }: AlbumCoverProps) => (
  <Picture sources={coverSources({ album, sizes, isLarge })} initial={album.title.slice(0, 1)} />
)
