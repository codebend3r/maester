import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Req,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common'
import {
  IMAGE_SOURCES,
  CHOOSABLE_KINDS_OF,
  ITEM_QUERY_PARAMS,
  ITEM_TYPES,
  isFavouriteChange,
  isPictureItemType,
  isUserRatingChange,
  isItemImageKind,
  isLibraryImageChoice,
  isItemMetadataChange,
  isMatchItemType,
  isShowMatchChoice,
  type ItemDetails,
  type ItemImageKind,
  type ItemImageOptions,
  type ItemMetadataState,
  type MediaItem,
} from '@raven/core'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { AdminOnly, ForViewers } from '@/admin/adminGuard'
import { isChoosableImageKind } from '@/items/imageKinds'
import { imageOptionsOf, NO_TMDB_IMAGES } from '@/items/imageOptions'
import { itemChildren } from '@/items/itemChildren'
import { ItemPictureFiles, pictureWidth } from '@/items/itemPictureFiles'
import { sendImage } from '@/items/sendImage'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { PrivateBy } from '@/lock/lockGuard'
import { LockService, type Viewer } from '@/lock/lockService'
import { favouriteAnswered } from '@/media/favouriteOutcomes'
import { MediaRepository } from '@/media/mediaRepository'
import { TitleFavourites } from '@/media/titleFavourites'
import { UserRatings } from '@/media/userRatings'
import { ViewingAccounts } from '@/media/viewingAccounts'
import { type CardPlace, cardOfKind } from '@/metadata/cardImages'
import { IMAGE_WIDTHS, type ImageWidth, ImageCache } from '@/metadata/imageCache'
import { ItemImagesRepository, STORED_IMAGE_SOURCES } from '@/metadata/itemImagesRepository'
import { ItemOverrides } from '@/metadata/itemOverrides'
import { ItemRefresher } from '@/metadata/itemRefresher'
import { isLocal } from '@/metadata/localItems'
import { MetadataRepository, type StoredItem } from '@/metadata/metadataRepository'
import { MetadataService } from '@/metadata/metadataService'
import { TmdbClient } from '@/metadata/tmdbClient'
import { requireTmdb, tmdbUnavailable } from '@/metadata/tmdbGate'
import { TMDB_IMAGE_PATH, type TmdbImages } from '@/metadata/tmdbShapes'
import { ROUTE_PARAMS } from '@/requestParts'
import { StudioListings } from '@/studios/studioListings'
import { WatchNext } from '@/media/watchNext'
import { QUERY_PARAMS, queryText } from '@/queryValues'
import { PRIVACIES } from '@/lock/lockService'
import { ViewingAccount } from '@/media/viewingAccountParam'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { HTTP_STATUSES } from '@shared/server'

type ItemsControllerDetailsProps = { id: number; request: FastifyRequest }

// A title asked for by one caller, and the library its page was opened from, when it names one.
type ItemsControllerViewerInProps = ItemsControllerDetailsProps & { library: number | undefined }

type ItemsControllerRequireHolderProps = { id: number; libraryId: number | undefined }

type ItemsControllerCardLocalPathProps = {
  id: number
  kind: ItemImageKind
  file: number | undefined
  width: ImageWidth
}

type ItemsControllerTitleLocalPathProps = Omit<ItemsControllerCardLocalPathProps, 'file'>

type ItemsControllerCardOfProps = { id: number; libraryId: number; file: number | undefined }

// Movies, shows, seasons and episodes: their pages, their pictures, and fetching them again.
@Controller('api/items')
@PrivateBy(PRIVACIES.item)
export class ItemsController {
  constructor(
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(WatchNext) private readonly watchNext: WatchNext,
    @Inject(MetadataService) private readonly service: MetadataService,
    @Inject(ItemRefresher) private readonly refresher: ItemRefresher,
    @Inject(ItemOverrides) private readonly overrides: ItemOverrides,
    @Inject(ImageCache) private readonly images: ImageCache,
    @Inject(ItemImagesRepository) private readonly stored: ItemImagesRepository,
    @Inject(TmdbClient) private readonly tmdb: TmdbClient,
    @Inject(LockService) private readonly lock: LockService,
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(TitleFavourites) private readonly titleFavourites: TitleFavourites,
    @Inject(UserRatings) private readonly userRatings: UserRatings,
    @Inject(ViewingAccounts) private readonly accounts: ViewingAccounts,
    @Inject(ItemPictureFiles) private readonly pictureFiles: ItemPictureFiles,
    @Inject(StudioListings) private readonly studios: StudioListings,
  ) {}

  private requireItem(id: number): void {
    if (!this.metadata.get(id)) throw new NotFoundException(`No item ${id}`)
  }

  // The library whose pictures Edit images works on, which must hold the item.
  private requireHolder({ id, libraryId }: ItemsControllerRequireHolderProps): number {
    if (libraryId == null || !this.metadata.librariesHolding(id).includes(libraryId)) {
      throw new BadRequestException('Name a library that holds this title.')
    }
    return libraryId
  }

  /**
   * The split card Edit images works on, named by a file on it: null with no
   * file, or for a file on its movie's own card, which shows the title's
   * pictures. A file that is not this title's in `libraryId` is refused.
   */
  private cardOf({ id, libraryId, file }: ItemsControllerCardOfProps): CardPlace | null {
    if (file == null) return null
    const card = this.stored.cards.placeOf({ itemId: id, mediaId: file })
    const isHeld =
      card == null ? this.metadata.mediaUnder(id).includes(file) : card.libraryId === libraryId
    if (!isHeld) throw new BadRequestException('Name a file of this title in that library.')
    return card
  }

  /**
   * What the caller may see, kept to `library` when it names one holding the
   * title: a show opened from one library plays that library's files only,
   * never another's that holds it too.
   */
  private viewerIn({ id, request, library }: ItemsControllerViewerInProps): Viewer {
    const viewer = this.lock.viewer({ request })
    if (library == null || !this.metadata.librariesHolding(id).includes(library)) return viewer
    return {
      ...viewer,
      seesLibrary: (libraryId) => libraryId === library && viewer.seesLibrary(libraryId),
    }
  }

  // The item's page, with only the files, children and AI note this caller may see.
  private details({ id, request }: ItemsControllerDetailsProps): ItemDetails {
    const details = this.metadata.details(id)
    if (!details) throw new NotFoundException(`No item ${id}`)
    const viewer = this.lock.viewer({ request })
    const account = this.accounts.keyOf({ request })
    return {
      ...details,
      libraryPictures: this.metadata.libraryPictures({
        id,
        libraryIds: this.metadata
          .librariesHolding(id)
          .filter((libraryId) => viewer.seesLibrary(libraryId)),
      }),
      aiMatch: this.service.aiMatchFor({
        id,
        type: details.type,
        tmdbId: details.tmdbId,
        sees: (libraryId) => viewer.seesLibrary(libraryId),
      }),
      favourite: this.titleFavourites.favouriteOf({ itemId: id, account }),
      userRating: this.userRatings.ratingOf({ itemId: id, account }),
      studios: this.studios.marksOf(id),
      versions: this.media
        .forItem({ itemId: id, account })
        .filter((item) => viewer.seesLibrary(item.libraryId)),
      children: itemChildren({
        parentId: id,
        viewer,
        metadata: this.metadata,
        media: this.media,
        account,
      }),
    }
  }

  /**
   * Fix match for a show: every file under it moves to the show with
   * `tmdbId`, keeping its season and episode numbers, and the choice is
   * kept by folder. Answers with the show the files moved to.
   */
  @AdminOnly()
  @Put(':id/match')
  async setMatch(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ): Promise<ItemDetails> {
    const item = this.metadata.get(id)
    if (!item) throw new NotFoundException(`No item ${id}`)
    if (item.type !== ITEM_TYPES.show) {
      throw new BadRequestException('Only a show can be re-pointed here.')
    }
    if (!isShowMatchChoice(body)) throw new BadRequestException('tmdbId must be a TMDB id')
    requireTmdb({ tmdb: this.tmdb, toDo: 'search TMDB' })
    const moved = await this.service
      .fixShowMatch({ showId: id, tmdbId: body.tmdbId })
      .catch(tmdbUnavailable)
    if (moved == null) throw new NotFoundException('TMDB has no show with that id.')
    return this.details({ id: moved, request })
  }

  // Marks a show or season a favourite, or not; a movie's or episode's files are favourites instead.
  @ForViewers()
  @Put(':id/favourite')
  setFavourite(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): ItemDetails {
    if (!isFavouriteChange(body)) throw new BadRequestException('favourite must be true or false')
    favouriteAnswered({
      outcome: this.titleFavourites.set({ itemId: id, favourite: body.favourite, account }),
      missing: `No show or season ${id}`,
    })
    return this.details({ id, request })
  }

  // Gives a title the account's own mark from 0 to 100, or takes it back.
  @ForViewers()
  @Put(':id/rating')
  setRating(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): ItemDetails {
    if (!isUserRatingChange(body)) {
      throw new BadRequestException('rating must be a whole number from 0 to 100, or null')
    }
    favouriteAnswered({
      outcome: this.userRatings.set({ itemId: id, rating: body.rating, account }),
      missing: `No item ${id}`,
    })
    return this.details({ id, request })
  }

  @Get(':id')
  get(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
  ): ItemDetails {
    return this.details({ id, request })
  }

  /**
   * A show's first episode not yet watched in the libraries this caller may
   * see, or in `?library=` alone, for its Play button; null once every one is.
   */
  @Get(':id/next')
  next(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query(ITEM_QUERY_PARAMS.library, new ParseIntPipe({ optional: true }))
    library: number | undefined,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): MediaItem | null {
    this.requireItem(id)
    const viewer = this.viewerIn({ id, request, library })
    const libraryIds = this.libraries.ids().filter((libraryId) => viewer.seesLibrary(libraryId))
    return this.media.nextEpisode({
      showId: id,
      libraryIds,
      account,
    })
  }

  /**
   * The episodes of a show or a season in a random order, among the files in
   * the libraries this caller may see, for its Shuffle button to play one
   * after another; empty with none to play.
   */
  @Get(':id/shuffle')
  shuffle(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): MediaItem[] {
    this.requireItem(id)
    const viewer = this.lock.viewer({ request })
    const libraryIds = this.libraries.ids().filter((libraryId) => viewer.seesLibrary(libraryId))
    return this.watchNext.shuffledEpisodes({
      itemId: id,
      libraryIds,
      account,
    })
  }

  // Fetches the item from TMDB again now, every picture TMDB offers it included. One TMDB no longer has is gone after, so 404.
  @AdminOnly()
  @Post(':id/refresh')
  @HttpCode(HTTP_STATUSES.ok)
  async refresh(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
  ): Promise<ItemDetails> {
    this.requireItem(id)
    requireTmdb({ tmdb: this.tmdb, toDo: 'fetch details from TMDB' })
    const kept = await this.refresher.refreshWithPictures(id).catch(tmdbUnavailable)
    if (!kept) throw new NotFoundException('TMDB no longer has this; it will be matched again.')
    return this.details({ id, request })
  }

  // Edit metadata: what the page shows, what TMDB says, and which fields were written over.
  @AdminOnly()
  @Get(':id/metadata')
  getMetadata(@Param(ROUTE_PARAMS.id, ParseIntPipe) id: number): ItemMetadataState {
    const state = this.overrides.state(id)
    if (!state) throw new NotFoundException(`No item ${id}`)
    return state
  }

  /**
   * Edit metadata: each field given is written over TMDB's, or cleared back
   * to TMDB's with null. '' (0 for the year) shows nothing where TMDB has words.
   */
  @AdminOnly()
  @Put(':id/metadata')
  setMetadata(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ): ItemDetails {
    this.requireItem(id)
    if (!isItemMetadataChange(body)) {
      throw new BadRequestException(
        'title must be text, year a number, tagline, summary and contentRating text; null clears one, and "" (0 for the year) shows none',
      )
    }
    if (body.title != null && body.title.trim() === '') {
      throw new BadRequestException('A title cannot be blank; send null to go back to TMDB’s.')
    }
    this.overrides.write({
      itemId: id,
      change: { ...body, ...(body.title == null ? {} : { title: body.title.trim() }) },
    })
    return this.details({ id, request })
  }

  /**
   * Edit images: every poster, backdrop and logo a movie or show could show,
   * the one beside the media first, then TMDB's, with the one `?library=`
   * shows marked. `?file=`, a file on a split movie's card, asks for that
   * card's posters instead of the title's.
   */
  @AdminOnly()
  @Get(':id/images')
  async imageOptions(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query(ITEM_QUERY_PARAMS.library, new ParseIntPipe({ optional: true }))
    library: number | undefined,
    @Query(ITEM_QUERY_PARAMS.file, new ParseIntPipe({ optional: true }))
    file: number | undefined,
  ): Promise<ItemImageOptions> {
    const item = this.metadata.get(id)
    if (!item) throw new NotFoundException(`No item ${id}`)
    const libraryId = this.requireHolder({ id, libraryId: library })
    const card = this.cardOf({ id, libraryId, file })
    const fetched = await this.tmdbImagesOf(item)
    return imageOptionsOf({ itemId: id, libraryId, card, stored: this.stored, fetched })
  }

  // What TMDB offers Edit images for a movie or show, or a season's posters; none for a made-up title.
  private async tmdbImagesOf(item: StoredItem): Promise<TmdbImages> {
    if (item.type === ITEM_TYPES.season) return this.seasonImagesOf(item)
    const { type } = item
    if (!isMatchItemType(type)) {
      throw new BadRequestException('Only a movie, show or season has pictures to choose from.')
    }
    if (!this.tmdb.enabled || isLocal(item.tmdbId)) return NO_TMDB_IMAGES
    return this.tmdb.images({ type, tmdbId: item.tmdbId }).catch(tmdbUnavailable)
  }

  // A season's posters, which TMDB lists under its show by the season's number.
  private async seasonImagesOf(season: StoredItem): Promise<TmdbImages> {
    const show = season.parentId == null ? null : this.metadata.get(season.parentId)
    if (!this.tmdb.enabled || !show || isLocal(show.tmdbId) || season.number == null) {
      return NO_TMDB_IMAGES
    }
    return this.tmdb
      .seasonImages({ showTmdbId: show.tmdbId, number: season.number })
      .catch(tmdbUnavailable)
  }

  /**
   * Edit images, for one library's cards of the title alone: `{ source:
   * 'tmdb', ref }` shows that picture of TMDB's there; `{ source: 'local' }`
   * goes back to the one beside the media, or TMDB's own. With `file`, a
   * file on a split movie's card, a poster is chosen for that card alone,
   * and `local` goes back to the one beside its own files, or its title's.
   */
  @AdminOnly()
  @Put(':id/images/:kind')
  async chooseImage(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Param(ROUTE_PARAMS.kind) kind: string,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ): Promise<ItemDetails> {
    if (!isChoosableImageKind(kind)) throw new NotFoundException(`No ${kind} pictures to choose`)
    const item = this.metadata.get(id)
    if (!item) throw new NotFoundException(`No item ${id}`)
    if (
      isPictureItemType(item.type) &&
      !CHOOSABLE_KINDS_OF[item.type].some((choosable) => choosable === kind)
    ) {
      throw new BadRequestException(`A ${item.type} has no ${kind} to choose.`)
    }
    if (!isLibraryImageChoice(body)) {
      throw new BadRequestException(
        'Send { libraryId, choice: { source: "tmdb", ref } } or { libraryId, choice: { source: "local" } }, with file for a split card',
      )
    }
    const { choice } = body
    if (choice.source === IMAGE_SOURCES.tmdb && !TMDB_IMAGE_PATH.test(choice.ref)) {
      throw new BadRequestException('ref must be a TMDB image path')
    }
    const libraryId = this.requireHolder({ id, libraryId: body.libraryId })
    const card = cardOfKind({ card: this.cardOf({ id, libraryId, file: body.file }), kind })
    const ref = choice.source === IMAGE_SOURCES.tmdb ? choice.ref : null
    if (card == null) this.stored.chooseImage({ itemId: id, kind, libraryId, ref })
    else this.stored.cards.choose({ ...card, ref })
    return this.details({ id, request })
  }

  /**
   * The picture beside the media, scaled, whatever the item shows: Edit
   * images previews it. `?file=`, a file on a split movie's card, asks for
   * the poster beside that card's own files, where it has one.
   */
  @Get(':id/images/:kind/local')
  async localImage(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Param(ROUTE_PARAMS.kind) kind: string,
    @Query(ITEM_QUERY_PARAMS.file, new ParseIntPipe({ optional: true }))
    file: number | undefined,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    if (!isItemImageKind(kind)) throw new NotFoundException(`No ${kind} pictures`)
    const width = IMAGE_WIDTHS[kind]
    const path =
      (await this.cardLocalPath({ id, kind, file, width })) ??
      (await this.titleLocalPath({ id, kind, width }))
    await sendImage({ reply, path, version: undefined })
  }

  // The scaled picture beside the title's media; null with none.
  private titleLocalPath({
    id,
    kind,
    width,
  }: ItemsControllerTitleLocalPathProps): Promise<string | null> {
    const source = this.stored.imageFrom({ itemId: id, kind, source: STORED_IMAGE_SOURCES.local })
    return source == null
      ? Promise.resolve(null)
      : this.images.local({ itemId: id, kind, source, width })
  }

  // The scaled poster beside the files of the split card `file` sits on; null with no file, card or poster.
  private async cardLocalPath({
    id,
    kind,
    file,
    width,
  }: ItemsControllerCardLocalPathProps): Promise<string | null> {
    const place = file == null ? null : this.stored.cards.placeOf({ itemId: id, mediaId: file })
    const card = cardOfKind({ card: place, kind })
    const source =
      card == null
        ? null
        : this.stored.cards.imageFrom({ ...card, source: STORED_IMAGE_SOURCES.card })
    return source == null ? null : this.images.card({ itemId: id, kind, source, width })
  }

  /**
   * A poster, backdrop or still: the chosen picture first, then one beside
   * the media, then TMDB's. A poster comes narrower when `w` asks, so a card
   * fetches one no wider than it shows.
   */
  @Get(':id/images/:kind')
  async image(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Param(ROUTE_PARAMS.kind) kind: string,
    @Query(QUERY_PARAMS.version) version: unknown,
    @Query(QUERY_PARAMS.width) asked: unknown,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    if (!isItemImageKind(kind)) throw new NotFoundException(`No ${kind} pictures`)
    const width = pictureWidth({ kind, asked })
    const path = await this.pictureFiles.pathOf({
      id,
      kind,
      width,
      image: this.stored.image({ itemId: id, kind, libraryId: null }),
    })
    await sendImage({
      reply,
      path,
      version: queryText({ value: version, name: QUERY_PARAMS.version }),
    })
  }
}
