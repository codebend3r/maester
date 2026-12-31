import { dirname, join } from 'node:path'
import { Inject, Injectable } from '@nestjs/common'
import {
  ITEM_IMAGE_KINDS,
  ITEM_IMAGE_WIDTHS,
  ITEM_TYPES,
  type ItemImageKind,
  isItemImageKind,
  parseEpisodeName,
} from '@raven/core'
import type { CardPicture, CardPlace } from '@/metadata/cardImages'
import { FolderReader } from '@/metadata/folderReader'
import { IMAGE_WIDTHS, ImageCache } from '@/metadata/imageCache'
import { ItemImagesRepository, STORED_IMAGE_SOURCES } from '@/metadata/itemImagesRepository'
import {
  episodeStill,
  movieAssets,
  moviePoster,
  seasonPoster,
  showAssets,
} from '@/metadata/localAssets'
import { type MatchFile, MatchFiles } from '@/metadata/matchFiles'
import { MetadataRepository, type StoredItem } from '@/metadata/metadataRepository'
import type { TmdbImages } from '@/metadata/tmdbShapes'
import { MusicCoverStore } from '@/music/musicCoverStore'
import { showDirOf, stemOf } from '@/metadata/places'
import { STUDIO_LOGO_PATHS } from '@/studios/studioIdentity'
import { groupBy } from '@/groupBy'

// The kinds Edit images chooses between, each kept at the width its option is shown at.
const CHOOSABLE_KINDS = [
  ITEM_IMAGE_KINDS.poster,
  ITEM_IMAGE_KINDS.backdrop,
  ITEM_IMAGE_KINDS.logo,
] as const

type LocalImages = Partial<Record<ItemImageKind, string>>

type FoundProps = { kind: ItemImageKind; dir: string; name: string | null }

const found = ({ kind, dir, name }: FoundProps) => (name == null ? {} : { [kind]: join(dir, name) })

// For each kind, the first file's picture that has one: the best file's folder wins.
const firstOfEach = (pictures: readonly LocalImages[]): LocalImages =>
  Object.fromEntries(
    isItemImageKind.values.flatMap((kind) => {
      const ref = pictures.find((picture) => picture[kind] != null)?.[kind]
      return ref == null ? [] : [[kind, ref]]
    }),
  )

type ItemPicturesSyncLocalProps = {
  itemIds: readonly number[]
  folders: FolderReader
}

type ItemPicturesSyncOneProps = { itemId: number; folders: FolderReader }

/**
 * A file of an item, the split card it sits on (null on its title's own),
 * and whether its folder holds that card's files alone, so the folder's own
 * poster is the card's too.
 */
type FilePlace = { file: MatchFile; card: CardPlace | null; isCardFolder: boolean }

type PlacesOfProps = { files: readonly MatchFile[]; cards: ReadonlyMap<number, CardPlace> }

// Each file with its card, and whether every file of the item in its folder shares that card.
const placesOf = ({ files, cards }: PlacesOfProps): FilePlace[] => {
  const inFolder = groupBy({ items: files, key: (file) => dirname(file.path) })
  return files.map((file) => {
    const card = cards.get(file.id) ?? null
    const beside = inFolder.get(dirname(file.path)) ?? []
    return {
      file,
      card,
      isCardFolder:
        card != null && beside.every((other) => cards.get(other.id)?.card === card.card),
    }
  })
}

// What one file has beside it: its title's pictures, and its split card's own poster.
type Beside = { images: LocalImages; card: CardPicture | null }

// A file's pictures that are its title's alone, as every file's but a split movie's are.
const titleOnly = (images: LocalImages): Beside => ({ images, card: null })

type ItemPicturesBesideProps = {
  item: StoredItem
  place: FilePlace
  folders: FolderReader
}

type ItemPicturesMovieBesideProps = Omit<ItemPicturesBesideProps, 'item'>

/**
 * Item pictures Raven looks after itself: the ones kept beside the media,
 * read from every file under an item so one folder never wipes what another
 * gives, the poster cache warmed for an item just matched, and the cache
 * swept of pictures nothing shows.
 */
@Injectable()
export class ItemPictures {
  // The read of each item's pictures still running, so two for one item take turns.
  private readonly syncing = new Map<number, Promise<void>>()

  constructor(
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
    @Inject(MatchFiles) private readonly files: MatchFiles,
    @Inject(ImageCache) private readonly images: ImageCache,
    @Inject(ItemImagesRepository) private readonly stored: ItemImagesRepository,
    @Inject(MusicCoverStore) private readonly covers: Pick<MusicCoverStore, 'keptCovers'>,
  ) {}

  /**
   * Reads again the pictures beside the media for each item, from every file
   * linked to it or under it. Two reads for one item run one after the other,
   * so the later, which sees every file linked by then, is what stays.
   */
  async syncLocal({ itemIds, folders }: ItemPicturesSyncLocalProps): Promise<void> {
    await Promise.all(
      [...new Set(itemIds)].map((itemId) => {
        const previous = this.syncing.get(itemId) ?? Promise.resolve()
        const next = previous.then(() => this.syncOne({ itemId, folders }))
        this.syncing.set(itemId, next)
        return next.finally(() => {
          if (this.syncing.get(itemId) === next) this.syncing.delete(itemId)
        })
      }),
    )
  }

  // Reads again the pictures beside an item's files now, as a split or a join changes whose poster is whose.
  reread(itemId: number): Promise<void> {
    return this.syncLocal({ itemIds: [itemId], folders: new FolderReader(this.files) })
  }

  private async syncOne({ itemId, folders }: ItemPicturesSyncOneProps) {
    const item = this.metadata.get(itemId)
    if (!item) return
    const places = placesOf({
      files: this.files.under(itemId),
      cards: this.stored.cards.placesOf(itemId),
    })
    const beside = await Promise.all(places.map((place) => this.beside({ item, place, folders })))
    // The files come best first, and the first poster found for a card is the one kept.
    this.stored.replaceBeside({
      itemId,
      images: firstOfEach(beside.map(({ images }) => images)),
      cards: beside.flatMap(({ card }) => card ?? []),
    })
  }

  /**
   * A movie file's pictures. On a split card, the poster tied to the file
   * is the card's own, and so is the folder's when the folder holds that
   * card alone; the title then takes only a shared folder's poster.
   */
  private async movieBeside({
    place: { file, card, isCardFolder },
    folders,
  }: ItemPicturesMovieBesideProps): Promise<Beside> {
    const dir = dirname(file.path)
    const names = await folders.names(dir)
    const stem = stemOf(file.fileName)
    const ownFolder = folders.ownFolder({ libraryId: file.libraryId, folder: file.folder })
    const assets = movieAssets({ names, stem, ownFolder })
    const backdrop = found({ kind: ITEM_IMAGE_KINDS.backdrop, dir, name: assets.backdrop })
    if (card == null) {
      return titleOnly({
        ...found({ kind: ITEM_IMAGE_KINDS.poster, dir, name: assets.poster }),
        ...backdrop,
      })
    }
    const title = moviePoster({ names, stem: null, isOwnFolder: ownFolder && !isCardFolder })
    const own = moviePoster({ names, stem, isOwnFolder: ownFolder && isCardFolder })
    return {
      images: { ...found({ kind: ITEM_IMAGE_KINDS.poster, dir, name: title }), ...backdrop },
      card:
        own == null ? null : { libraryId: card.libraryId, card: card.card, ref: join(dir, own) },
    }
  }

  // The pictures one file has beside it for `item`.
  private async beside({ item, place, folders }: ItemPicturesBesideProps): Promise<Beside> {
    const { file } = place
    const dir = dirname(file.path)
    switch (item.type) {
      case ITEM_TYPES.movie:
        return this.movieBeside({ place, folders })
      case ITEM_TYPES.show: {
        const showDir = showDirOf(file)
        const assets = showAssets(await folders.names(showDir))
        return titleOnly({
          ...found({ kind: ITEM_IMAGE_KINDS.poster, dir: showDir, name: assets.poster }),
          ...found({ kind: ITEM_IMAGE_KINDS.backdrop, dir: showDir, name: assets.backdrop }),
        })
      }
      case ITEM_TYPES.season: {
        if (item.number == null) return titleOnly({})
        // A season poster sits in the show's folder, or in the season's own.
        const showDir = showDirOf(file)
        const inShowFolder = seasonPoster({
          names: await folders.names(showDir),
          number: item.number,
        })
        if (inShowFolder != null)
          return titleOnly(
            found({ kind: ITEM_IMAGE_KINDS.poster, dir: showDir, name: inShowFolder }),
          )
        return titleOnly(
          found({
            kind: ITEM_IMAGE_KINDS.poster,
            dir,
            name: seasonPoster({ names: await folders.names(dir), number: item.number }),
          }),
        )
      }
      case ITEM_TYPES.episode: {
        // A file of two episodes keeps its still for the first.
        const [first] = parseEpisodeName(file).episodes
        if (item.number == null || first !== item.number) return titleOnly({})
        return titleOnly(
          found({
            kind: ITEM_IMAGE_KINDS.still,
            dir,
            name: episodeStill({ names: await folders.names(dir), stem: stemOf(file.fileName) }),
          }),
        )
      }
      default: {
        const unknown: never = item.type
        throw new Error(`No pictures for an item of type ${String(unknown)}`)
      }
    }
  }

  /**
   * Fetches an item's poster into the cache as soon as it is matched, at
   * every width a card may ask for, so a library's first visit is quick
   * whatever the screen.
   */
  warmPoster(itemId: number): void {
    const image = this.stored.image({ itemId, kind: ITEM_IMAGE_KINDS.poster, libraryId: null })
    if (!image) return
    ITEM_IMAGE_WIDTHS[ITEM_IMAGE_KINDS.poster].forEach((width) => {
      const made =
        image.source === STORED_IMAGE_SOURCES.local
          ? this.images.local({ itemId, kind: ITEM_IMAGE_KINDS.poster, source: image.ref, width })
          : this.images.tmdb({ path: image.ref, width })
      void made.catch(() => null)
    })
  }

  /**
   * Fetches every poster, backdrop and logo TMDB offers a title into the
   * cache, at the width Edit images shows each, so its choices open at once.
   * Not waited on; the ones no title shows go with the next sweep.
   */
  warmOptions(images: TmdbImages): void {
    CHOOSABLE_KINDS.forEach((kind) =>
      images[kind].forEach(({ path }) => {
        void this.images.tmdb({ path, width: IMAGE_WIDTHS[kind] }).catch(() => null)
      }),
    )
  }

  // Removes items and people nothing uses any more, then the pictures only they showed; an album's cover stays while it does, and a studio's logo always.
  async clearUp(): Promise<void> {
    const { tmdbPaths, itemIds } = this.metadata.clearUp()
    await this.images.sweep({
      tmdbPaths: new Set([...tmdbPaths, ...STUDIO_LOGO_PATHS]),
      itemIds,
      ...this.covers.keptCovers(),
    })
  }
}
