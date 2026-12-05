import { Controller, Get, Inject } from '@nestjs/common'
import type { AlbumSummary, Artist, ItemSummary, PosterEntry } from '@raven/core'
import { HiddenLibraries } from '@/lock/hiddenLibrariesParam'
import { MediaRepository } from '@/media/mediaRepository'
import { TitleFavourites } from '@/media/titleFavourites'
import { MusicFavourites } from '@/music/musicFavourites'
import { ViewingAccount } from '@/media/viewingAccountParam'
import type { AccountKey } from '@/media/viewingAccountKeys'

/**
 * Favourites cut across libraries, so they hang off their own root rather
 * than a library's. A locked library's are left out until the caller enters
 * its PIN, so to anyone else it holds none.
 */
@Controller('api/favourites')
export class FavouritesController {
  constructor(
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(TitleFavourites) private readonly titles: TitleFavourites,
    @Inject(MusicFavourites) private readonly music: MusicFavourites,
  ) {}

  // Every favourite video, each with the poster its card shows.
  @Get()
  list(
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): PosterEntry[] {
    return this.media.withPosters(this.media.listFavourites({ account, hidden }))
  }

  // Every favourite show and season.
  @Get('titles')
  listTitles(
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): ItemSummary[] {
    return this.titles.list({ account, libraryId: null, hidden })
  }

  // Every favourite album, most recently marked first.
  @Get('albums')
  listAlbums(
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): AlbumSummary[] {
    return this.music.albums({ account, hidden })
  }

  // Every favourite artist, most recently marked first.
  @Get('artists')
  listArtists(
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): Artist[] {
    return this.music.artists({ account, hidden })
  }
}
