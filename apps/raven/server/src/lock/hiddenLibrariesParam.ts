import { Inject, Injectable, type PipeTransform } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { LockService } from '@/lock/lockService'
import { requestOf } from '@/requestParam'

// Reads the libraries locked to the caller off the request, as `LockService.hiddenLibraries` does.
@Injectable()
class HiddenLibrariesOf implements PipeTransform<FastifyRequest, readonly number[]> {
  constructor(@Inject(LockService) private readonly lock: LockService) {}

  transform(request: FastifyRequest): readonly number[] {
    return this.lock.hiddenLibraries({ request })
  }
}

// The libraries locked to the caller, whose favourites and tracks a route leaves out.
export const HiddenLibraries = (): ParameterDecorator => requestOf(HiddenLibrariesOf)
