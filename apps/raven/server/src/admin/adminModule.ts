import { Module } from '@nestjs/common'
import { AdminController } from '@/admin/adminController'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { LibrariesModule } from '@/libraries/librariesModule'

// The routes AdminModule answers.
export const ADMIN_CONTROLLERS = [AdminController] as const

// The admin's own routes: the admin lock and the maintenance it starts.
@Module({
  imports: [AccessModule, CatalogModule, LibrariesModule],
  controllers: [...ADMIN_CONTROLLERS],
})
export class AdminModule {}
