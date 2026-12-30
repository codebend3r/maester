import type { DatabaseService } from '@/db/database'
import { ListingFactsReader } from '@/media/listingFacts'
import { ListingFilterer } from '@/media/listingFilterer'
import { ListingOrders } from '@/media/listingOrders'
import { ListingPages } from '@/media/listingPages'
import { MediaRepository } from '@/media/mediaRepository'
import { SagaBackdrops } from '@/media/sagaBackdrops'
import { SeasonListings } from '@/media/seasonListings'
import { type AccountKey, VIEWING_ACCOUNTS } from '@/media/viewingAccountKeys'
import type { AdoptedCounts } from '@/media/viewingAdoption'
import { ItemImagesRepository } from '@/metadata/itemImagesRepository'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { PictureVersions } from '@/metadata/pictureVersions'
import { ReviewsRepository } from '@/metadata/reviewsRepository'
import { MusicRepository } from '@/music/musicRepository'
import { ScoresRepository } from '@/metadata/scoresRepository'
import { PeopleRepository } from '@/people/peopleRepository'
import { ItemStudios } from '@/studios/itemStudios'
import { SettingsRepository } from '@/settings/settingsRepository'

// Two accounts a repository test views as: the one a server without accounts keeps, and another.
export const TEST_ACCOUNTS = {
  a: VIEWING_ACCOUNTS.local,
  b: '30000000-0000-4000-8000-000000000002',
} as const

// The keyed picture versions over `database`'s own secret, as the app makes them.
export const pictureVersionsOf = (database: DatabaseService): PictureVersions =>
  new PictureVersions(new SettingsRepository(database))

// The people store over `database`, wired as the app wires it.
export const peopleRepositoryOf = (database: DatabaseService): PeopleRepository =>
  repositories(database).people

// The stores a test reads items and videos through, over one database, wired as the app wires them.
export const repositories = (database: DatabaseService) => {
  const pictureVersions = pictureVersionsOf(database)
  const images = new ItemImagesRepository(database, pictureVersions)
  const scores = new ScoresRepository(database)
  const people = new PeopleRepository(database, pictureVersions)
  const studios = new ItemStudios(database)
  const metadata = new MetadataRepository(
    database,
    images,
    pictureVersions,
    scores,
    new ReviewsRepository(database, pictureVersions),
    people,
    studios,
  )
  const sagaBackdrops = new SagaBackdrops(database)
  const orders = new ListingOrders(database)
  const media = new MediaRepository(
    database,
    metadata,
    images,
    sagaBackdrops,
    new MusicRepository(database, pictureVersions),
    orders,
  )
  const facts = new ListingFactsReader(database, studios)
  return {
    filterer: new ListingFilterer(facts, orders, media),
    images,
    scores,
    metadata,
    people,
    studios,
    sagaBackdrops,
    orders,
    media,
    seasons: new SeasonListings(database, metadata, media),
  }
}

// A library's listing read in pages over `database`, wired as the app wires it.
export const listingPagesOf = (database: DatabaseService): ListingPages => {
  const { media, orders, seasons, filterer } = repositories(database)
  return new ListingPages(database, media, orders, seasons, filterer)
}

type ViewingCountsOfProps = {
  database: DatabaseService
  account: AccountKey
}

// How many spots, plays, favourites of each kind and playlists `account` holds.
export const viewingCountsOf = ({
  database,
  account,
}: ViewingCountsOfProps): AdoptedCounts | undefined =>
  database.db
    .prepare<{ account: AccountKey }, AdoptedCounts>(
      `SELECT
         (SELECT COUNT(*) FROM playback_progress WHERE account_id = @account) AS spots,
         (SELECT COUNT(*) FROM plays WHERE account_id = @account) AS plays,
         (SELECT COUNT(*) FROM play_history WHERE account_id = @account) AS history,
         (SELECT COUNT(*) FROM favourites WHERE account_id = @account) AS favourites,
         (SELECT COUNT(*) FROM item_favourites WHERE account_id = @account) AS titleFavourites,
         (SELECT COUNT(*) FROM album_favourites WHERE account_id = @account) AS albumFavourites,
         (SELECT COUNT(*) FROM artist_favourites WHERE account_id = @account) AS artistFavourites,
         (SELECT COUNT(*) FROM playlists WHERE account_id = @account) AS playlists`,
    )
    .get({ account })
