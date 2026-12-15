import { Module } from '@nestjs/common'
import { BrowseController } from '@/fs/browseController'

// The routes BrowseModule answers.
export const BROWSE_CONTROLLERS = [BrowseController] as const

// Browsing the folders a library can be made from.
@Module({
  controllers: [...BROWSE_CONTROLLERS],
})
export class BrowseModule {}
