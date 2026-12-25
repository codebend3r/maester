import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Res,
} from '@nestjs/common'
import type { VideoFrames } from '@raven/core'
import { CACHE_POLICIES, CONTENT_TYPES, HEADERS } from '@shared/server'
import type { FastifyReply } from 'fastify'
import { FramesService } from '@/frames/framesService'
import { RAVEN_CACHE_POLICIES } from '@/http'
import { PrivateBy } from '@/lock/lockGuard'
import { PRIVACIES } from '@/lock/lockService'
import { MediaIndex } from '@/media/mediaIndex'
import { MEDIA_ROUTES } from '@/media/mediaRoutes'
import { ROUTE_PARAMS } from '@/requestParts'

// The small frames of a video a TV shows as left or right is held.
@Controller(MEDIA_ROUTES)
@PrivateBy(PRIVACIES.media)
export class FramesController {
  constructor(
    @Inject(MediaIndex) private readonly index: MediaIndex,
    @Inject(FramesService) private readonly frames: FramesService,
  ) {}

  // Which frames are ready. Asking is what has them made, so a TV asks as it plays, and again until they are done.
  @Header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
  @Get(':id/frames')
  framesOf(@Param(ROUTE_PARAMS.id, ParseIntPipe) id: number): Promise<VideoFrames> {
    return this.frames.framesOf(this.index.requireFile(id))
  }

  // Its address names the file it is of, and only the device that asked may keep it, as with a thumbnail.
  @Get(':id/frames/:index')
  async frame(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Param(ROUTE_PARAMS.index, ParseIntPipe) index: number,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const frame = await this.frames.frame({ file: this.index.requireFile(id), index })
    if (!frame) throw new NotFoundException('No frame')
    await reply
      .header(HEADERS.contentType, CONTENT_TYPES.jpeg)
      .header(HEADERS.cacheControl, RAVEN_CACHE_POLICIES.privateImmutable)
      .send(frame)
  }
}
