import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { ItemPictureFiles } from '@/items/itemPictureFiles'
import { ItemsController } from '@/items/itemsController'
import { MatchController } from '@/items/matchController'
import { PeopleController } from '@/items/peopleController'
import { PicturesController } from '@/items/picturesController'
import { ReviewsController } from '@/items/reviewsController'
import { MediaModule } from '@/media/mediaModule'
import { MetadataModule } from '@/metadata/metadataModule'
import { SourcesModule } from '@/metadata/sourcesModule'
import { MusicModule } from '@/music/musicModule'
import { Filmographies } from '@/people/filmographies'

// The routes ItemsModule answers.
export const ITEMS_CONTROLLERS = [
  ItemsController,
  MatchController,
  PeopleController,
  PicturesController,
  ReviewsController,
] as const

// Items: a movie's or show's details, matches, people, pictures and reviews.
@Module({
  imports: [AccessModule, CatalogModule, MediaModule, MetadataModule, MusicModule, SourcesModule],
  controllers: [...ITEMS_CONTROLLERS],
  providers: [ItemPictureFiles, Filmographies],
})
export class ItemsModule {}
