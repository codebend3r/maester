import { Module } from '@nestjs/common'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaIndex } from '@/media/mediaIndex'
import { ListingOrders } from '@/media/listingOrders'
import { MediaRepository } from '@/media/mediaRepository'
import { SagaBackdrops } from '@/media/sagaBackdrops'
import { AiDecisions } from '@/metadata/aiDecisions'
import { ItemImagesRepository } from '@/metadata/itemImagesRepository'
import { ItemOverrides } from '@/metadata/itemOverrides'
import { MatchFiles } from '@/metadata/matchFiles'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { PictureVersions } from '@/metadata/pictureVersions'
import { ReviewsRepository } from '@/metadata/reviewsRepository'
import { ScoresRepository } from '@/metadata/scoresRepository'
import { MusicCoverStore } from '@/music/musicCoverStore'
import { MusicMatchStore } from '@/music/musicMatchStore'
import { MusicRepository } from '@/music/musicRepository'
import { PeopleRepository } from '@/people/peopleRepository'
import { ItemStudios } from '@/studios/itemStudios'
import { StudioListings } from '@/studios/studioListings'

// The stored library: what scans and passes write of libraries, files, items, people and albums, and what every listing reads.
@Module({
  providers: [
    LibrariesRepository,
    MediaIndex,
    PictureVersions,
    ItemImagesRepository,
    ScoresRepository,
    ReviewsRepository,
    PeopleRepository,
    MetadataRepository,
    ItemOverrides,
    SagaBackdrops,
    MusicRepository,
    MusicCoverStore,
    MusicMatchStore,
    ListingOrders,
    MediaRepository,
    AiDecisions,
    MatchFiles,
    ItemStudios,
    StudioListings,
  ],
  exports: [
    AiDecisions,
    ItemImagesRepository,
    ItemOverrides,
    ItemStudios,
    LibrariesRepository,
    ListingOrders,
    MatchFiles,
    MediaIndex,
    MediaRepository,
    MetadataRepository,
    MusicCoverStore,
    MusicMatchStore,
    MusicRepository,
    PeopleRepository,
    PictureVersions,
    ReviewsRepository,
    SagaBackdrops,
    ScoresRepository,
    StudioListings,
  ],
})
export class CatalogModule {}
