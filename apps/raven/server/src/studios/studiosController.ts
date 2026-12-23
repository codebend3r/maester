import { Controller, Get, Inject, NotFoundException, Param, ParseIntPipe } from '@nestjs/common'
import { type Studio, type StudioTitles, matchTypeFor } from '@raven/core'
import { LibraryById } from '@/libraries/libraryById'
import { type LibraryRecord, LibrariesRepository } from '@/libraries/librariesRepository'
import { LIBRARY_ROUTES } from '@/libraries/libraryRoutes'
import { HiddenLibraries } from '@/lock/hiddenLibrariesParam'
import { PrivateBy, Public } from '@/lock/lockGuard'
import { PRIVACIES } from '@/lock/lockService'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { ViewingAccount } from '@/media/viewingAccountParam'
import { ROUTE_PARAMS } from '@/requestParts'
import { StudioListings } from '@/studios/studioListings'

// Studios' own root, and what follows it or a library's.
const STUDIO_ROUTES = {
  root: 'api/studios',
  one: ':key',
  ofLibrary: ':id/studios',
  oneOfLibrary: ':id/studios/:key',
} as const

const found = (titles: StudioTitles | null): StudioTitles => {
  if (titles === null) throw new NotFoundException('No studio with a title here')
  return titles
}

/**
 * Studios cut across libraries, so they hang off their own root. A library locked to the caller
 * adds nothing to them until its PIN is entered: no studio, count or title. That is held back here,
 * so the routes themselves are public.
 */
@Controller(STUDIO_ROUTES.root)
@Public()
export class StudiosController {
  constructor(
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(StudioListings) private readonly studios: StudioListings,
  ) {}

  private seen(hidden: readonly number[]): number[] {
    return this.libraries
      .list()
      .filter(({ id, settings }) => matchTypeFor(settings.kind) != null && !hidden.includes(id))
      .map(({ id }) => id)
  }

  @Get()
  list(@HiddenLibraries() hidden: readonly number[]): Studio[] {
    return this.studios.list(this.seen(hidden))
  }

  @Get(STUDIO_ROUTES.one)
  titles(
    @Param(ROUTE_PARAMS.key) key: string,
    @ViewingAccount() account: AccountKey,
    @HiddenLibraries() hidden: readonly number[],
  ): StudioTitles {
    return found(this.studios.titles({ key, libraryIds: this.seen(hidden), account }))
  }
}

// One library's studios: the same answers, from its titles alone.
@Controller(LIBRARY_ROUTES)
@PrivateBy(PRIVACIES.library)
export class LibraryStudiosController {
  constructor(@Inject(StudioListings) private readonly studios: StudioListings) {}

  @Get(STUDIO_ROUTES.ofLibrary)
  list(@Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord): Studio[] {
    return this.studios.list([library.id])
  }

  @Get(STUDIO_ROUTES.oneOfLibrary)
  titles(
    @Param(ROUTE_PARAMS.id, ParseIntPipe, LibraryById) library: LibraryRecord,
    @Param(ROUTE_PARAMS.key) key: string,
    @ViewingAccount() account: AccountKey,
  ): StudioTitles {
    return found(this.studios.titles({ key, libraryIds: [library.id], account }))
  }
}
