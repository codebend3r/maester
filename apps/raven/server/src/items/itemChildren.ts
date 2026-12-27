import { ITEM_TYPES, type ItemChild, type ItemSummary, primaryVersion } from '@raven/core'
import type { Viewer } from '@/lock/lockService'
import type { MediaRepository } from '@/media/mediaRepository'
import type { AccountKey } from '@/media/viewingAccountKeys'
import type { MetadataRepository } from '@/metadata/metadataRepository'

type OfTypeProps<T extends ItemSummary['type']> = {
  children: readonly ItemSummary[]
  type: T
}

const ofType = <T extends ItemSummary['type']>({ children, type }: OfTypeProps<T>): number[] =>
  children.flatMap((child) => (child.type === type ? [child.id] : []))

type ItemChildrenProps = {
  parentId: number
  viewer: Viewer
  metadata: MetadataRepository
  media: MediaRepository
  account: AccountKey
}

/**
 * A show's seasons or a season's episodes on disk, as its page lists them:
 * a season with how many of its episodes this caller may see, an episode
 * with its row's words and the file Play starts. Both count what `account`
 * watched in the libraries this caller may see only. Read a few queries for
 * the whole list, never one per child.
 */
export const itemChildren = ({
  parentId,
  viewer,
  metadata,
  media,
  account,
}: ItemChildrenProps): ItemChild[] => {
  const held = metadata.childrenOnDisk(parentId)
  const seenChildren = viewer.seenItems(held.map(({ id }) => id))
  const children = held.filter(({ id }) => seenChildren.has(id))
  const episodeIds = ofType({ children, type: ITEM_TYPES.episode })
  const seasonIds = ofType({ children, type: ITEM_TYPES.season })
  const onDisk = metadata.episodesOnDisk(seasonIds)
  const seenEpisodes = viewer.seenItems([...onDisk.values()].flat())
  const posters = metadata.libraryPosters({
    ids: seasonIds,
    sees: (libraryId) => viewer.seesLibrary(libraryId),
  })
  const rows = metadata.episodeRows(episodeIds)
  const runtimes = metadata.episodeRuntimes([...onDisk.values()].flat())
  const files = media.forItems({ itemIds: episodeIds, account })
  const watched = new Set(
    media
      .watchedEpisodes({ ids: [...episodeIds, ...[...onDisk.values()].flat()], account })
      .flatMap(({ episodeId, libraryId }) => (viewer.seesLibrary(libraryId) ? [episodeId] : [])),
  )
  return children.flatMap((child): ItemChild[] => {
    switch (child.type) {
      case ITEM_TYPES.season: {
        const shown = (onDisk.get(child.id) ?? []).filter((id) => seenEpisodes.has(id))
        const timed = shown.flatMap((id) => runtimes.get(id) ?? [])
        return [
          {
            ...child,
            type: ITEM_TYPES.season,
            episodeCount: shown.length,
            watchedCount: shown.filter((id) => watched.has(id)).length,
            runtime: timed.length > 0 ? timed.reduce((sum, minutes) => sum + minutes, 0) : null,
            libraryPosters: posters.get(child.id) ?? [],
          },
        ]
      }
      case ITEM_TYPES.episode: {
        const row = rows.get(child.id)
        const visible = (files.get(child.id) ?? []).filter((file) =>
          viewer.seesLibrary(file.libraryId),
        )
        return [
          {
            ...child,
            type: ITEM_TYPES.episode,
            summary: row?.summary ?? null,
            released: row?.released ?? null,
            runtime: row?.runtime ?? null,
            stillVersion: row?.stillVersion ?? null,
            watched: watched.has(child.id),
            primary: primaryVersion(visible) ?? null,
          },
        ]
      }
      // A movie or show is never a child.
      case ITEM_TYPES.movie:
      case ITEM_TYPES.show:
        return []
      default: {
        const unknown: never = child.type
        return unknown
      }
    }
  })
}
