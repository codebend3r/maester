import {
  Controller,
  Get,
  Req,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
  Res,
} from '@nestjs/common'
import { type PersonDetails, type PersonMatch, isString } from '@raven/core'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { sendImage } from '@/items/sendImage'
import { Public } from '@/lock/lockGuard'
import { LockService } from '@/lock/lockService'
import { IMAGE_WIDTHS, ImageCache } from '@/metadata/imageCache'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { Filmographies } from '@/people/filmographies'
import { type LocalCredit, PeopleRepository, type StoredPerson } from '@/people/peopleRepository'
import { titleIdsOf, workOf } from '@/people/personWork'
import { ROUTE_PARAMS } from '@/requestParts'
import { QUERY_PARAMS, queryText } from '@/queryValues'

// How many people a name search weighs before it drops those with no title the caller sees.
const SEARCH_CANDIDATES = 40

// How many people a name search answers with.
const SEARCH_RESULTS = 10

// How many titles each kind of a person's work names, the newest; their page lists them all.
const WORK_TITLES = 20

// A person with each credit's movie or show as a card shows it; a credit whose item has gone is left out.
type PersonOnDisk = Omit<StoredPerson, 'credits'> & { credits: LocalCredit[] }

// People are in no library; a person's credits hide the movies and shows this caller may not see.
@Controller('api/people')
@Public()
export class PeopleController {
  constructor(
    @Inject(ImageCache) private readonly images: ImageCache,
    @Inject(LockService) private readonly lock: LockService,
    @Inject(PeopleRepository) private readonly people: PeopleRepository,
    @Inject(Filmographies) private readonly filmographies: Filmographies,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
  ) {}

  // A person's page: the movies and shows on disk they are credited on, newest first.
  private personOnDisk(id: number): PersonOnDisk | null {
    const person = this.people.person(id)
    if (!person) return null
    const summaries = this.metadata.summaries({
      ids: person.credits.map((credit) => credit.item_id),
      libraryId: null,
    })
    return {
      ...person,
      credits: person.credits.flatMap((credit) => {
        const item = summaries.get(credit.item_id)
        return item
          ? [
              {
                item,
                job: credit.job,
                role: credit.role,
                tmdbId: credit.tmdb_id,
                released: credit.released,
              },
            ]
          : []
      }),
    }
  }

  /**
   * The people whose name holds every word of `?q=`, each with how many
   * movies and shows in Raven they are credited on that this caller sees,
   * and the newest of those they act in, direct or produce: one named
   * exactly that first, then the most credited. People on no such title stay
   * out, and a blank search finds no one.
   */
  @Get()
  search(@Query(QUERY_PARAMS.search) q: unknown, @Req() request: FastifyRequest): PersonMatch[] {
    const search = isString(q) ? q.trim() : ''
    if (!search) return []
    const viewer = this.lock.viewer({ request })
    const named = this.people.named({ search, limit: SEARCH_CANDIDATES })
    const seen = viewer.seenItems(named.flatMap(({ credits }) => titleIdsOf(credits)))
    const found = named
      .map(({ credits, ...person }) => {
        const shown = credits.filter(({ itemId }) => seen.has(itemId))
        return {
          ...person,
          titles: titleIdsOf(shown).length,
          work: workOf({ credits: shown, most: WORK_TITLES }),
        }
      })
      .filter((person) => person.titles > 0)
      .toSorted((a, b) => Number(b.isExact) - Number(a.isExact) || b.titles - a.titles)
      .slice(0, SEARCH_RESULTS)
    const summaries = this.metadata.summaries({
      ids: found.flatMap(({ work }) => work.flatMap(({ firstIds }) => firstIds)),
      libraryId: null,
    })
    return found.map(({ id, name, photoVersion, titles, work }) => ({
      id,
      name,
      photoVersion,
      titles,
      work: work.map(({ firstIds, ...kind }) => ({
        ...kind,
        items: firstIds.flatMap((itemId) => summaries.get(itemId) ?? []),
      })),
    }))
  }

  /**
   * A person, what TMDB says of them and everything it credits them on, and
   * the movies and shows in Raven they are credited on, but for locked ones.
   */
  @Get(':id')
  async get(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Req() request: FastifyRequest,
  ): Promise<PersonDetails> {
    const person = this.personOnDisk(id)
    if (!person) throw new NotFoundException(`No person ${id}`)
    const viewer = this.lock.viewer({ request })
    const seen = viewer.seenItems(person.credits.map(({ item }) => item.id))
    const credits = person.credits.filter(({ item }) => seen.has(item.id))
    /**
     * A person whose titles are all hidden from this caller is never looked
     * up, but one credited on no title on disk (known from Coming soon) is;
     * they share two lookups at a time, with 20 waiting.
     */
    const isLookedUp = credits.length > 0 || person.credits.length === 0
    const asked = isLookedUp ? await this.filmographies.ensure({ personId: id }) : null
    // Read again, for the name and photo a fetch just brought.
    const latest = this.people.profile(id) ?? { ...person, profile: null }
    return {
      ...person,
      name: latest.name,
      photoVersion: latest.photoVersion,
      profile: latest.profile,
      filmography: this.filmographies.read({
        personId: id,
        sees: viewer.seesLibrary,
        localCredits: credits,
        isTurnedAway: asked?.isTurnedAway ?? false,
      }),
      credits: credits.map(({ item, job, role }) => ({ item, job, role })),
    }
  }

  // A person's photo from TMDB, fetched and cached on first use.
  @Get(':id/photo')
  async photo(
    @Param(ROUTE_PARAMS.id, ParseIntPipe) id: number,
    @Query(QUERY_PARAMS.version) version: unknown,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const photo = this.people.photo(id)
    const path =
      photo == null ? null : await this.images.tmdb({ path: photo, width: IMAGE_WIDTHS.photo })
    await sendImage({
      reply,
      path,
      version: queryText({ value: version, name: QUERY_PARAMS.version }),
    })
  }
}
