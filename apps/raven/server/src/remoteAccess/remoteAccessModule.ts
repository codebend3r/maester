import { Module } from '@nestjs/common'
import { Reachability } from '@/remoteAccess/reachability'
import { RemoteAccessController } from '@/remoteAccess/remoteAccessController'

// The routes RemoteAccessModule answers.
export const REMOTE_ACCESS_CONTROLLERS = [RemoteAccessController] as const

// Whether the server can be reached from outside, and how.
@Module({
  controllers: [...REMOTE_ACCESS_CONTROLLERS],
  providers: [Reachability],
})
export class RemoteAccessModule {}
