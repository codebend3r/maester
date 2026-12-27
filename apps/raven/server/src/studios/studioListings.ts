import { Inject, Injectable } from '@nestjs/common'
import {
  ITEM_TYPES,
  MEDIA_SORTS,
  type MediaItem,
  type ShowEntry,
  type Studio,
  type StudioMark,
  type StudioTitles,
} from '@raven/core'
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import { groupBy } from '@/groupBy'
import { MediaRepository } from '@/media/mediaRepository'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { PictureVersions } from '@/metadata/pictureVersions'
import { type HeldTitle, ItemStudios } from '@/studios/itemStudios'
import { type StudioIdentity, studiosOf } from '@/studios/studioIdentity'

// How many sets of libraries have their studios remembered: each one's own, and each account's all.
const GROUPS_KEPT = 24

type StudioListingsTitlesProps = {
  key: string
  libraryIds: readonly number[]
  account: AccountKey
}

type LibraryItems = { libraryId: number; ids: number[] }

type ReadByLibraryProps<Card> = {
  titles: readonly HeldTitle[]
  read: (held: LibraryItems) => Card[]
}

// What `read` answers for the titles of each library, one library at a time, as the listings read them.
const readByLibrary = <Card>({ titles, read }: ReadByLibraryProps<Card>): Card[] =>
  [...groupBy({ items: titles, key: (title) => title.libraryId })].flatMap(([libraryId, held]) =>
    read({ libraryId, ids: held.map((title) => title.id) }),
  )

type TitleOfStudio = { title: HeldTitle; studio: StudioIdentity }

type TitlesOfTypeProps = { type: HeldTitle['type']; titles: readonly TitleOfStudio[] }

// The titles of `type`, each once: one held by two libraries is in the first that lists it.
const titlesOfType = ({ type, titles }: TitlesOfTypeProps): HeldTitle[] => {
  const held = titles.map(({ title }) => title).filter((title) => title.type === type)
  return [...groupBy({ items: held, key: ({ id }) => id }).values()].flatMap((copies) =>
    copies.slice(0, 1),
  )
}

// The day a title came out, or its year alone; one with neither sorts last.
const releasedOf = (item: MediaItem['item'] | ShowEntry['show']): string =>
  item?.released ?? String(item?.year ?? '')

// The studios behind the movies and shows of the libraries a caller may see, and each one's titles.
@Injectable()
export class StudioListings {
  private readonly groups: CatalogMemo<ReadonlyMap<string, readonly TitleOfStudio[]>>

  constructor(
    @Inject(ItemStudios) private readonly stored: ItemStudios,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(PictureVersions) private readonly versions: PictureVersions,
    @Inject(DatabaseService) { catalog }: DatabaseService,
  ) {
    this.groups = new CatalogMemo({ catalog, maxEntries: GROUPS_KEPT })
  }

  private markOf({ key, name, wellKnown }: StudioIdentity): StudioMark {
    const logo = wellKnown?.logo ?? null
    return {
      key,
      name,
      tint: wellKnown?.tint ?? null,
      logo:
        logo === null
          ? null
          : { version: this.versions.studio({ key, logo: logo.path }), aspect: logo.aspect },
    }
  }

  // The titles of each studio in `libraryIds`, remembered, since it reads every file they hold.
  private grouped(libraryIds: readonly number[]): ReadonlyMap<string, readonly TitleOfStudio[]> {
    return this.groups.of({
      key: libraryIds.join(','),
      read: () =>
        groupBy({
          items: this.stored
            .held(libraryIds)
            .flatMap((title) => studiosOf(title.studios).map((studio) => ({ title, studio }))),
          key: ({ studio }) => studio.key,
        }),
    })
  }

  private studioFrom(titles: readonly TitleOfStudio[]): Studio | null {
    const first = titles[0]
    if (first === undefined) return null
    return {
      ...this.markOf(first.studio),
      shows: titlesOfType({ type: ITEM_TYPES.show, titles }).length,
      movies: titlesOfType({ type: ITEM_TYPES.movie, titles }).length,
    }
  }

  // Every studio with a title in `libraryIds`, by name.
  list(libraryIds: readonly number[]): Studio[] {
    return [...this.grouped(libraryIds).values()]
      .flatMap((titles) => this.studioFrom(titles) ?? [])
      .toSorted((a, b) => a.name.localeCompare(b.name))
  }

  count(libraryIds: readonly number[]): number {
    return this.grouped(libraryIds).size
  }

  // The studios an item belongs to, its main one first; none for a season or episode.
  marksOf(itemId: number): StudioMark[] {
    return studiosOf(this.stored.names([itemId]).get(itemId) ?? []).map((studio) =>
      this.markOf(studio),
    )
  }

  // A studio's titles in `libraryIds`, the newest first; null when they hold none of its.
  titles({ key, libraryIds, account }: StudioListingsTitlesProps): StudioTitles | null {
    const ofStudio = this.grouped(libraryIds).get(key) ?? []
    const studio = this.studioFrom(ofStudio)
    if (studio === null) return null
    const shows = readByLibrary({
      titles: titlesOfType({ type: ITEM_TYPES.show, titles: ofStudio }),
      read: ({ libraryId, ids }) =>
        this.media.pickedShows({ libraryId, showIds: ids, sort: MEDIA_SORTS.yearNew, account }),
    })
    const movies = readByLibrary({
      titles: titlesOfType({ type: ITEM_TYPES.movie, titles: ofStudio }),
      read: ({ libraryId, ids }) => this.media.listMovies({ libraryId, itemIds: ids, account }),
    })
    return {
      studio,
      shows: shows.toSorted((a, b) => releasedOf(b.show).localeCompare(releasedOf(a.show))),
      movies: movies.toSorted((a, b) => releasedOf(b.item).localeCompare(releasedOf(a.item))),
    }
  }
}
