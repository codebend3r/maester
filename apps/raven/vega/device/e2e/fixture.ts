import { createApiClient, HOME_SHELF_TYPES, ITEM_TYPES, type MediaItem } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'

import { E2E_CONFIG } from '@e2e/e2eConfig'

// The fixture's API, which a flow reads to check what the app told it.
export const fixture = createApiClient({
  baseUrl: E2E_CONFIG.fixtureOrigin,
  fetch: (url, init) => fetch(url, init),
})

type EpisodeProps = { title: string }

// The fixture series' episode called `title`, found the way the app finds it.
export const episodeMedia = async ({ title }: EpisodeProps): Promise<MediaItem> => {
  const { shelves } = await fixture.getHome()
  const show = shelves
    .flatMap((shelf) => (shelf.type === HOME_SHELF_TYPES.shows ? shelf.shows : []))
    .find((entry) => entry.show.title === FIXTURE_SERVER.show.title)
  if (show === undefined) throw new Error('The fixture has no series')
  const seasons = (await fixture.getItem(show.show.id)).children
  const episodes = await Promise.all(
    seasons.map(async ({ id }) => (await fixture.getItem(id)).children),
  )
  const episode = episodes
    .flat()
    .find((child) => child.type === ITEM_TYPES.episode && child.title === title)
  if (episode === undefined || episode.type !== ITEM_TYPES.episode || episode.primary === null) {
    throw new Error(`The fixture has no episode called ${title}`)
  }
  return episode.primary
}

// The fixture's film, as Home's shelf of films lists it.
export const movieMedia = async (): Promise<MediaItem> => {
  const { shelves } = await fixture.getHome()
  const movie = shelves
    .flatMap((shelf) => (shelf.type === HOME_SHELF_TYPES.media ? shelf.media : []))
    .find((media) => media.item?.title === FIXTURE_SERVER.movie.title)
  if (movie === undefined) throw new Error('The fixture has no film')
  return movie
}

type SpotProps = { id: number }

// Where the server has the video stopped, in seconds: 0 for one Home does not list as in progress.
export const savedSpot = async ({ id }: SpotProps): Promise<number> => {
  const { inProgress } = await fixture.getHome()
  return inProgress.find(({ media }) => media.id === id)?.media.position ?? 0
}

// Takes the video's saved spot away, as the fixture starts.
export const clearSpot = ({ id }: SpotProps): Promise<void> =>
  fixture.saveProgress({ id, position: 0, audio: null })
