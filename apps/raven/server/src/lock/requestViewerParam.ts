import { Inject, Injectable, type PipeTransform } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { LockService, type Viewer } from '@/lock/lockService'
import { requestOf } from '@/requestParam'

// Reads what the caller may see of the locked libraries off the request, as `LockService.viewer` does.
@Injectable()
class RequestViewerOf implements PipeTransform<FastifyRequest, Viewer> {
  constructor(@Inject(LockService) private readonly lock: LockService) {}

  transform(request: FastifyRequest): Viewer {
    return this.lock.viewer({ request })
  }
}

// What the caller may see of the locked libraries, for a route that says which titles they hold.
export const RequestViewer = (): ParameterDecorator => requestOf(RequestViewerOf)
