import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { HeroController } from '@/hero/heroController'
import { HeroRepository } from '@/hero/heroRepository'
import { HeroSelection } from '@/hero/heroSelection'

// The routes HeroModule answers.
export const HERO_CONTROLLERS = [HeroController] as const

// Home's hero: the titles it picks from and the ones it shows.
@Module({
  imports: [AccessModule, CatalogModule],
  controllers: [...HERO_CONTROLLERS],
  providers: [HeroRepository, HeroSelection],
  exports: [HeroSelection],
})
export class HeroModule {}
