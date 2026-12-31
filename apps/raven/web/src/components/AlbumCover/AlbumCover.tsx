import type { AlbumSummary } from '@raven/core'
import { api } from '@/lib/api'
import type { PosterSizes } from '@/lib/posters'
import { Picture } from '@/components/PosterImage/PosterImage'

type AlbumCoverProps = {
  album: Pick<AlbumSummary, 'id' | 'title' | 'coverVersion'>
  // How wide the list holding the cover shows it, as `posterSources` reads sizes.
  sizes: PosterSizes
}

type CoverSourcesProps = AlbumCoverProps

/**
 * The cover's sources, in the order `Picture` tries them; none when it has no cover. First every
 * width it comes in, its address the large one's, then the standard one alone, which takes its
 * place when the large one fails to load: a server too old to scale the large width refuses it.
 */
export const coverSources = ({ album, sizes }: CoverSourcesProps) => {
  const cover = { albumId: album.id, coverVersion: album.coverVersion }
  const large = api.albumCoverUrl({ ...cover, isLarge: true })
  const srcSet = api.albumCoverSrcSet(cover)
  const own = api.albumCoverUrl(cover)
  if (large === null || srcSet === null || own === null) return []
  return [{ src: large, srcSet, sizes }, { src: own }]
}

// An album's cover at the width it shows, else the album's initial; the frame is the container's.
export const AlbumCover = ({ album, sizes }: AlbumCoverProps) => (
  <Picture sources={coverSources({ album, sizes })} initial={album.title.slice(0, 1)} />
)
