import { Module } from '@nestjs/common'
import { AdminService } from '@/admin/adminService'
import { AccessRechecks } from '@/auth/accessRechecks'
import { AccountTickets } from '@/auth/accountTickets'
import { AuthBackend } from '@/auth/authBackend'
import { AuthController } from '@/auth/authController'
import { AuthSessions } from '@/auth/authSessions'
import { Management } from '@/auth/management'
import { MembershipLookups } from '@/auth/membershipLookups'
import { TicketAccesses } from '@/auth/ticketAccesses'
import { CatalogModule } from '@/catalogModule'
import { DownloadPermits } from '@/lock/downloadPermits'
import { DownloadPermitsController } from '@/lock/downloadPermitsController'
import { LockController } from '@/lock/lockController'
import { LockService } from '@/lock/lockService'
import { MediaTickets } from '@/media/mediaTickets'
import { ViewingAccounts } from '@/media/viewingAccounts'
import { ViewingAdoption } from '@/media/viewingAdoption'

// The routes AccessModule answers.
export const ACCESS_CONTROLLERS = [
  AuthController,
  DownloadPermitsController,
  LockController,
] as const

// Who is asking and what they may do: accounts, the PIN lock, the admin lock and the passes media requests carry.
@Module({
  imports: [CatalogModule],
  controllers: [...ACCESS_CONTROLLERS],
  providers: [
    AdminService,
    AuthBackend,
    MembershipLookups,
    AuthSessions,
    Management,
    LockService,
    DownloadPermits,
    AccountTickets,
    AccessRechecks,
    TicketAccesses,
    ViewingAdoption,
    ViewingAccounts,
    MediaTickets,
  ],
  exports: [
    AccessRechecks,
    AccountTickets,
    AdminService,
    AuthSessions,
    DownloadPermits,
    LockService,
    Management,
    MediaTickets,
    TicketAccesses,
    ViewingAccounts,
  ],
})
export class AccessModule {}
