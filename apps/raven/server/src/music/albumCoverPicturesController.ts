import { Controller, Get, Inject, Param, ParseIntPipe, Res } from '@nestjs/common'
import { PICTURE_PARAMS, PICTURE_PATHS } from '@raven/core'
import type { FastifyReply } from 'fastify'
import { OpenToAnyone } from '@/auth/accountGuard'
import { IMAGE_AUDIENCES, sendImage } from '@/items/sendImage'
import { Public } from '@/lock/lockGuard'
import { AlbumCoverOptions } from '@/music/albumCoverOptions'

/**
 * The options an owner may set as an album's cover, each by its key, as
 * `PicturesController` serves an artist's background options: the key is
 * handed only to the owner who listed the options, and names a picture for
 * as long as that list is remembered, so the address is the permission.
 */
@Controller()
@Public()
export class AlbumCoverPicturesController {
  constructor(@Inject(AlbumCoverOptions) private readonly options: AlbumCoverOptions) {}

  @OpenToAnyone()
  @Get(PICTURE_PATHS.albumCoverOption)
  async option(
    @Param(PICTURE_PARAMS.id, ParseIntPipe) id: number,
    @Param(PICTURE_PARAMS.key) key: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const path = await this.options.previewPath({ albumId: id, key })
    await sendImage({ reply, path, version: key, audience: IMAGE_AUDIENCES.everyone })
  }
}
