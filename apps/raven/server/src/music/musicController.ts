import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Put,
  Query,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  type AlbumDetails,
  type AlbumMatchCandidate,
  type AlbumMatchDiagnosis,
  type AlbumSummary,
  type Artist,
  type ArtistAbout as About,
  type ArtistBackgrounds,
  type ArtistDetails,
  type Lyrics,
  type MusicListParams,
  type TrackPage,
  isAlbumMatchChoice,
  isArtistBackgroundChoice,
  isFavouriteChange,
  isRecord,
  isString,
  musicListQuery,
} from '@raven/core'
import type { FastifyRequest } from 'fastify'
import { AdminOnly, ForViewers } from '@/admin/adminGuard'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { PrivateBy, Public } from '@/lock/lockGuard'
import { LockService, PRIVACIES } from '@/lock/lockService'
import { favouriteAnswered } from '@/media/favouriteOutcomes'
import { ViewingAccounts } from '@/media/viewingAccounts'
import { AlbumDiagnoses } from '@/music/albumDiagnoses'
import { AlbumMatching } from '@/music/albumMatching'
import { ArtistAbout } from '@/music/artistAbout'
import { ArtistBackgroundOptions, BACKGROUND_CHOICES } from '@/music/artistBackgroundOptions'
import { MUSICBRAINZ_ERROR_KINDS, MusicBrainzError } from '@/music/musicBrainzClient'
import { MusicFavourites } from '@/music/musicFavourites'
import { MusicMatchStore } from '@/music/musicMatchStore'
import { MusicRepository } from '@/music/musicRepository'
import { TrackLyrics } from '@/music/trackLyrics'
import { ROUTE_PARAMS } from '@/requestParts'
import { QUERY_PARAMS } from '@/queryValues'
import { ViewingAccount } from '@/media/viewingAccountParam'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { LIBRARY_ROUTES } from '@/libraries/libraryRoutes'

// A MusicBrainz failure as a route answers it: 404 for an id it does not have, 503 when it is away.
const musicBrainzFailed = (error: unknown): never => {
  if (error instanceof MusicBrainzError) {
    if (error.kind === MUSICBRAINZ_ERROR_KINDS.notFound) throw new NotFoundException(error.message)
    throw new ServiceUnavailableException(error.message)
  }
  throw error
}

// A listing's search, sort and page, read as the client's `musicListQuery.encode` wrote them.
const listParams = (query: unknown): MusicListParams =>
  musicListQuery.decode(isRecord(query) ? query : {})

// A music library's artists, albums and tracks; each route is held by the library's lock.
@Controller(LIBRARY_ROUTES)
@PrivateBy(PRIVACIES.library)
export class LibraryMusicController {
  constructor(
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(MusicRepository) private readonly music: MusicRepository,
  ) {}

  private find(id: number): void {
    if (!this.libraries.get(id)) throw new NotFoundException(`No library ${id}`)
  }

  // The artists credited in the library, by name.
  @Get(':id/artists')
  listArtists(@Param(ROUTE_PARAMS.id, ParseIntPipe) id: number, @Query() query: unknown): Artist[] {
    this.find(id)
    return this.music.listArtists({ libraryId: id, ...listParams(query) })
  }

  // The library's albums in the order asked; search matches titles and artists.
  @Get(':id/albums')
  listAlbums(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): AlbumSummary[] {
    this.find(id)
    const { limit, ...params } = listParams(query)
    // Tracks always page, albums only when the client asks: a recent albums shelf wants its first few, not every one.
    const isLimited = isRecord(query) && query.limit !== undefined
    return this.music.listAlbums({
      libraryId: id,
      ...params,
      account,
      ...(isLimited ? { limit } : {}),
    })
  }

  // One page of the library's tracks, since a music library holds tens of thousands.
  @Get(':id/tracks')
  listTracks(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query() query: unknown,
    @ViewingAccount() account: AccountKey,
  ): TrackPage {
    this.find(id)
    return this.music.listTracks({
      libraryId: id,
      ...listParams(query),
      account,
    })
  }
}

type AlbumsControllerFindProps = { id: number; request: FastifyRequest }

// An album's page, its favourite mark and its Fix match, held by the lock of the library it is in.
@Controller('api/albums')
@PrivateBy(PRIVACIES.album)
export class AlbumsController {
  constructor(
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(MusicMatchStore) private readonly matches: MusicMatchStore,
    @Inject(AlbumMatching) private readonly matching: AlbumMatching,
    @Inject(AlbumDiagnoses) private readonly diagnoses: AlbumDiagnoses,
    @Inject(MusicFavourites) private readonly favourites: MusicFavourites,
    @Inject(ViewingAccounts) private readonly accounts: ViewingAccounts,
  ) {}

  // The album's page, with whether the caller's account marked it a favourite.
  private find({ id, request }: AlbumsControllerFindProps): AlbumDetails {
    const account = this.accounts.keyOf({ request })
    const album = this.music.album({ id, account })
    if (!album) throw new NotFoundException(`No album ${id}`)
    return { ...album, isFavourite: this.favourites.isAlbum({ albumId: id, account }) }
  }

  @Get(':id')
  get(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
  ): AlbumDetails {
    return this.find({ id, request })
  }

  // Marks the album the account's favourite, or not; a locked library's album cannot be one.
  @ForViewers()
  @Put(':id/favourite')
  setFavourite(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): AlbumDetails {
    if (!isFavouriteChange(body)) throw new BadRequestException('favourite must be true or false')
    favouriteAnswered({
      outcome: this.favourites.setAlbum({
        albumId: id,
        favourite: body.favourite,
        account,
      }),
      missing: `No album ${id}`,
      locked: 'A locked library’s albums cannot be favourites.',
    })
    return this.find({ id, request })
  }

  // MusicBrainz's releases for Fix match, scored against the album, best first; `q` searches for other words.
  @AdminOnly()
  @Get(':id/match/search')
  async searchMatches(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query(QUERY_PARAMS.query) query: unknown,
  ): Promise<AlbumMatchCandidate[]> {
    const album = this.matches.albumToMatch(id)
    if (!album) throw new NotFoundException(`No album ${id}`)
    const typed = isString(query) ? query.trim() : ''
    return this.matching
      .search({ album, query: typed === '' ? undefined : typed })
      .catch(musicBrainzFailed)
  }

  // Why the album is unmatched: the closest release found now, each fact weighed against it and Claude's summary.
  @AdminOnly()
  @Get(':id/match/diagnosis')
  async diagnoseMatch(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
  ): Promise<AlbumMatchDiagnosis> {
    const album = this.matches.albumToMatch(id)
    if (!album) throw new NotFoundException(`No album ${id}`)
    return this.diagnoses.diagnose(album).catch(musicBrainzFailed)
  }

  // Saves a Fix match: `{ mbid }` says which release the album is, `{ mbid: null }` that it is none MusicBrainz lists.
  @AdminOnly()
  @Put(':id/match')
  async setMatch(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ): Promise<AlbumDetails> {
    if (!isAlbumMatchChoice(body)) {
      throw new BadRequestException('mbid must be a MusicBrainz release id or null')
    }
    const isFound = await this.matching.fix({ id, mbid: body.mbid }).catch(musicBrainzFailed)
    if (!isFound) throw new NotFoundException(`No album ${id}`)
    return this.find({ id, request })
  }
}

type ArtistsControllerFindProps = { id: number; request: FastifyRequest }

// Artists are in no library; an artist's page hides the albums in libraries this caller may not see.
@Controller('api/artists')
@Public()
export class ArtistsController {
  constructor(
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(LockService) private readonly lock: LockService,
    @Inject(MusicFavourites) private readonly favourites: MusicFavourites,
    @Inject(ViewingAccounts) private readonly accounts: ViewingAccounts,
    @Inject(ArtistBackgroundOptions) private readonly backgrounds: ArtistBackgroundOptions,
    @Inject(ArtistAbout) private readonly about: ArtistAbout,
  ) {}

  // The artist's page as this caller may see it, with whether its account marked them a favourite.
  private find({ id, request }: ArtistsControllerFindProps): ArtistDetails {
    const { seesLibrary } = this.lock.viewer({ request })
    const account = this.accounts.keyOf({ request })
    const artist = this.music.artist({ id, seesLibrary, account })
    if (!artist) throw new NotFoundException(`No artist ${id}`)
    return { ...artist, isFavourite: this.favourites.isArtist({ artistId: id, account }) }
  }

  @Get(':id')
  get(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
  ): ArtistDetails {
    return this.find({ id, request })
  }

  // Who the artist is: a short bio, their birth name and day, and their awards.
  @Get(':id/about')
  async getAbout(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
  ): Promise<About> {
    const { artist } = this.find({ id, request })
    return this.about.of({ artistId: id, mbid: artist.mbid })
  }

  // The pictures an owner may set as the artist's background, and the key of the one worn.
  @AdminOnly()
  @Get(':id/backgrounds')
  async listBackgrounds(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
  ): Promise<ArtistBackgrounds> {
    const backgrounds = await this.backgrounds.list(id)
    if (backgrounds === null) throw new NotFoundException(`No artist ${id}`)
    return backgrounds
  }

  // Sets the artist's background to an option by its key, or back to the default photo with `{ key: null }`.
  @AdminOnly()
  @Put(':id/background')
  async setBackground(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ): Promise<ArtistDetails> {
    if (!isArtistBackgroundChoice(body)) {
      throw new BadRequestException('key must be an option key or null')
    }
    const outcome = await this.backgrounds.choose({ artistId: id, key: body.key })
    if (outcome === BACKGROUND_CHOICES.noArtist) throw new NotFoundException(`No artist ${id}`)
    if (outcome === BACKGROUND_CHOICES.noOption) {
      throw new NotFoundException(`No background ${body.key ?? ''} for artist ${id}`)
    }
    return this.find({ id, request })
  }

  // Marks the artist the account's favourite, or not; one only locked libraries credit cannot be one.
  @ForViewers()
  @Put(':id/favourite')
  setFavourite(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): ArtistDetails {
    if (!isFavouriteChange(body)) throw new BadRequestException('favourite must be true or false')
    favouriteAnswered({
      outcome: this.favourites.setArtist({
        artistId: id,
        favourite: body.favourite,
        account,
      }),
      missing: `No artist ${id}`,
      locked: 'An artist only locked libraries hold cannot be a favourite.',
    })
    return this.find({ id, request })
  }
}

// A track by its media id: what is kept of it beyond the file, held by the lock of its library.
@Controller('api/tracks')
@PrivateBy(PRIVACIES.media)
export class TracksController {
  constructor(@Inject(TrackLyrics) private readonly lyrics: TrackLyrics) {}

  // The track's lyrics: from its tags, a sidecar `.lrc`, or LRCLIB, else none.
  @Get(':id/lyrics')
  async getLyrics(@Param(ROUTE_PARAMS.id, ParseIntPipe) id: number): Promise<Lyrics> {
    const lyrics = await this.lyrics.of(id)
    if (lyrics === null) throw new NotFoundException(`No track ${id}`)
    return lyrics
  }
}
