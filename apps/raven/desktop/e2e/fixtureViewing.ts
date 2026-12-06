import type { MediaItem } from '@raven/core'

type SaveSpotProps = { mediaId: number; position: number }

type SetFavouriteProps = { mediaId: number; isFavourite: boolean }

type SetWatchedProps = { mediaIds: readonly number[]; isWatched: boolean }

// What one account has watched, as the server keeps it: each title's spot, heart and watched mark.
export type FixtureViewing = {
  // The titles as this account sees them: each with its spot, its heart and its mark.
  seen: (media: ReadonlyMap<number, MediaItem>) => ReadonlyMap<number, MediaItem>
  // The titles with a saved spot, the most recently watched first.
  inProgress: () => readonly number[]
  // The favourite titles, the most recently marked first.
  favourites: () => readonly number[]
  saveSpot: (input: SaveSpotProps) => void
  setFavourite: (input: SetFavouriteProps) => void
  // Marks titles watched or not; either way their saved spots go, as the server clears them.
  setWatched: (input: SetWatchedProps) => void
}

type WithoutProps = { ids: readonly number[]; gone: readonly number[] }

const without = ({ ids, gone }: WithoutProps): number[] => ids.filter((id) => !gone.includes(id))

// The fixture's viewing data for its one account, kept in memory.
export const createFixtureViewing = (): FixtureViewing => {
  let spots: ReadonlyMap<number, number> = new Map()
  let inProgress: readonly number[] = []
  let favourites: readonly number[] = []
  let watched: ReadonlySet<number> = new Set()

  return {
    seen: (media) =>
      new Map(
        [...media].map(([mediaId, item]): [number, MediaItem] => [
          mediaId,
          {
            ...item,
            position: spots.get(mediaId) ?? 0,
            favourite: favourites.includes(mediaId),
            watched: watched.has(mediaId),
          },
        ]),
      ),
    inProgress: () => inProgress,
    favourites: () => favourites,
    saveSpot: ({ mediaId, position }) => {
      spots = new Map([...spots, [mediaId, position]])
      const others = without({ ids: inProgress, gone: [mediaId] })
      inProgress = position > 0 ? [mediaId, ...others] : others
    },
    setFavourite: ({ mediaId, isFavourite }) => {
      const others = without({ ids: favourites, gone: [mediaId] })
      favourites = isFavourite ? [mediaId, ...others] : others
    },
    setWatched: ({ mediaIds, isWatched }) => {
      const others = without({ ids: [...watched], gone: mediaIds })
      watched = new Set(isWatched ? [...others, ...mediaIds] : others)
      spots = new Map([...spots].filter(([mediaId]) => !mediaIds.includes(mediaId)))
      inProgress = without({ ids: inProgress, gone: mediaIds })
    },
  }
}
