import { Module } from '@nestjs/common'
import { CatalogModule } from '@/catalogModule'
import { MarkersModule } from '@/markers/markersModule'
import { ItemPictures } from '@/metadata/itemPictures'
import { ItemRefresher } from '@/metadata/itemRefresher'
import { MetadataService } from '@/metadata/metadataService'
import { ScoreSweep } from '@/metadata/scoreSweep'
import { Scores } from '@/metadata/scores'
import { SourcesModule } from '@/metadata/sourcesModule'
import { MusicModule } from '@/music/musicModule'

// Matching files to movies, shows and albums, their scores and pictures, and fetching items again.
@Module({
  imports: [CatalogModule, MarkersModule, MusicModule, SourcesModule],
  providers: [MetadataService, Scores, ScoreSweep, ItemPictures, ItemRefresher],
  exports: [ItemPictures, ItemRefresher, MetadataService, ScoreSweep],
})
export class MetadataModule {}
