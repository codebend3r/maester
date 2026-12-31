import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { HeroModule } from '@/hero/heroModule'
import { BingeController } from '@/media/bingeController'
import { BingeShows } from '@/media/bingeShows'
import { DeviceDownloadCache } from '@/media/deviceDownloadCache'
import { DolbyVisionTitles } from '@/media/dolbyVisionTitles'
import { FavouritesController } from '@/media/favouritesController'
import { HomeController } from '@/media/homeController'
import { ListingFactsReader } from '@/media/listingFacts'
import { ListingFilterer } from '@/media/listingFilterer'
import { ListingPages } from '@/media/listingPages'
import { MediaController } from '@/media/mediaController'
import { MediaOriginsController } from '@/media/mediaOriginsController'
import { MovieSplits } from '@/media/movieSplits'
import { SeasonListings } from '@/media/seasonListings'
import { TitleFavourites } from '@/media/titleFavourites'
import { UserRatings } from '@/media/userRatings'
import { ViewingRepository } from '@/media/viewingRepository'
import { WatchNext } from '@/media/watchNext'
import { WatchedCards } from '@/media/watchedCards'
import { WatchedController } from '@/media/watchedController'
import { WatchedRepository } from '@/media/watchedRepository'
import { MusicModule } from '@/music/musicModule'
import { PlaybackModule } from '@/playback/playbackModule'
import { ScannerModule } from '@/scanner/scannerModule'
import { ScrobblingModule } from '@/scrobbling/scrobblingModule'
import { ThumbnailsModule } from '@/thumbnails/thumbnailsModule'

// The routes MediaModule answers.
export const MEDIA_CONTROLLERS = [
  MediaController,
  MediaOriginsController,
  BingeController,
  FavouritesController,
  WatchedController,
  HomeController,
] as const

// The media routes: files, home, favourites, watched and binge state, and the listings they read.
@Module({
  imports: [
    AccessModule,
    CatalogModule,
    FfmpegModule,
    HeroModule,
    MusicModule,
    PlaybackModule,
    ScannerModule,
    ScrobblingModule,
    ThumbnailsModule,
  ],
  controllers: [...MEDIA_CONTROLLERS],
  providers: [
    ListingFactsReader,
    ListingFilterer,
    ListingPages,
    SeasonListings,
    WatchNext,
    MovieSplits,
    DolbyVisionTitles,
    ViewingRepository,
    TitleFavourites,
    UserRatings,
    BingeShows,
    WatchedCards,
    WatchedRepository,
    DeviceDownloadCache,
  ],
  exports: [
    DolbyVisionTitles,
    ListingFilterer,
    ListingPages,
    MovieSplits,
    TitleFavourites,
    UserRatings,
    ViewingRepository,
    WatchNext,
  ],
})
export class MediaModule {}
