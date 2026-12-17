import { Inject, Injectable } from '@nestjs/common'
import {
  ALBUM_TYPES,
  type AlbumType,
  isAlbumType,
  isNumber,
  isRecord,
  isString,
  releaseDateOf,
  releaseYearOf,
} from '@raven/core'
import { OUTBOUND_FETCH, type OutboundFetch } from '@/outboundFetch'
import { serviceRequest } from '@/music/serviceJson'
import { listAt, numberOf, recordAt, recordOf, recordsOf, stringOf } from '@/externalJson'
import { type RateLimit, createRateLimit } from '@/work/concurrency'
import { messageOf, sleep } from '@shared/server'

const API = 'https://musicbrainz.org/ws/2'

// How often a 503 is waited out before the call gives up.
const RETRIES = 3

// How many releases a search asks for.
const SEARCH_LIMIT = 10

// How many of a release group's releases one browse asks for, the most MusicBrainz gives at once.
const BROWSE_LIMIT = 100

export const MUSICBRAINZ_ERROR_KINDS = {
  notFound: 'not-found',
  unavailable: 'unavailable',
} as const

export type MusicBrainzErrorKind =
  (typeof MUSICBRAINZ_ERROR_KINDS)[keyof typeof MUSICBRAINZ_ERROR_KINDS]

type MusicBrainzErrorProps = { kind: MusicBrainzErrorKind; message: string }

// 404 is an id MusicBrainz does not have; anything else is MusicBrainz being away.
export class MusicBrainzError extends Error {
  readonly kind: MusicBrainzErrorKind

  constructor({ kind, message }: MusicBrainzErrorProps) {
    super(message)
    this.name = 'MusicBrainzError'
    this.kind = kind
  }
}

/**
 * A release as a search or a lookup describes it. A search gives every
 * field here, so a sure result needs no lookup after it.
 */
export type Release = {
  mbid: string
  title: string
  // The credited artists joined as MusicBrainz writes them: "A feat. B".
  artist: string
  // The credited artists' names and ids, in order.
  artists: { name: string; mbid: string }[]
  // Every name the credited artists go by: as the credit writes each, "Conway", and as MusicBrainz names them, "Conway the Machine".
  artistNames: string[]
  year: number | null
  releaseDate: string | null
  trackCount: number | null
  type: AlbumType
  country: string | null
  releaseGroupMbid: string | null
  label: string | null
  // Whether MusicBrainz lists it as an official release, rather than a bootleg or a promo.
  isOfficial: boolean
  // MusicBrainz's own relevance for a search's result, 0 to 100; 100 for a lookup.
  score: number
}

const MB_FIELDS = {
  releases: 'releases',
  id: 'id',
  title: 'title',
  score: 'score',
  status: 'status',
  date: 'date',
  country: 'country',
  trackCount: 'track-count',
  releaseGroup: 'release-group',
  primaryType: 'primary-type',
  secondaryTypes: 'secondary-types',
  artistCredit: 'artist-credit',
  name: 'name',
  artist: 'artist',
  joinPhrase: 'joinphrase',
  labelInfo: 'label-info',
  label: 'label',
  media: 'media',
  coverArtArchive: 'cover-art-archive',
  front: 'front',
} as const

const MB_STATUSES = { official: 'Official' } as const
const MB_RELATION_TYPES = { wikidata: 'wikidata' } as const

// The year a MusicBrainz date opens with: `1997-05-21`, `1997`, or nothing.
const yearOf = (date: unknown): number | null => {
  const match = /^(\d{4})/.exec(stringOf(date) ?? '')
  return match?.[1] === undefined ? null : releaseYearOf(Number(match[1]))
}

/**
 * What a release is, from its group's primary and secondary types as
 * MusicBrainz capitalises them; the secondary word wins, as a live
 * soundtrack is listed as a soundtrack.
 */
const typeOf = (group: Record<string, unknown>): AlbumType => {
  const words = [
    ...listAt({ record: group, key: MB_FIELDS.secondaryTypes }),
    group[MB_FIELDS.primaryType],
  ].flatMap((word) => (isString(word) ? [word.toLowerCase()] : []))
  return words.find(isAlbumType) ?? ALBUM_TYPES.album
}

// A credit's names as one line, and each named artist.
type CreditNames = { names: string; list: Release['artists']; known: Release['artistNames'] }

const artistsOf = (release: Record<string, unknown>): CreditNames => {
  const parts = recordsOf(release[MB_FIELDS.artistCredit])
  const list = parts.flatMap((part) => {
    const artist = recordAt({ record: part, key: MB_FIELDS.artist })
    const name = stringOf(part[MB_FIELDS.name]) ?? stringOf(artist[MB_FIELDS.name])
    const mbid = stringOf(artist[MB_FIELDS.id])
    return name === null || mbid === null ? [] : [{ name, mbid }]
  })
  const known = parts
    .flatMap((part) => [
      part[MB_FIELDS.name],
      recordAt({ record: part, key: MB_FIELDS.artist })[MB_FIELDS.name],
    ])
    .filter(isString)
    .filter((name, at, all) => all.indexOf(name) === at)
  const names = parts
    .map((part) => {
      const name = stringOf(part[MB_FIELDS.name]) ?? ''
      const join = stringOf(part[MB_FIELDS.joinPhrase]) ?? ''
      return `${name}${join}`
    })
    .join('')
  return { names, list, known }
}

// The tracks across a lookup's media, which a search gives as `track-count` outright.
const trackCountOf = (release: Record<string, unknown>): number | null => {
  const outright = release[MB_FIELDS.trackCount]
  if (isNumber(outright)) return outright
  const counts = listAt({ record: release, key: MB_FIELDS.media }).flatMap((medium) => {
    const count = numberOf(recordOf(medium)[MB_FIELDS.trackCount])
    return count === null ? [] : [count]
  })
  return counts.length === 0 ? null : counts.reduce((sum, count) => sum + count, 0)
}

// A release as MusicBrainz's JSON describes it, or null when the record cannot be read.
export const toRelease = (value: unknown): Release | null => {
  if (!isRecord(value)) return null
  const mbid = value[MB_FIELDS.id]
  const title = value[MB_FIELDS.title]
  if (!isString(mbid) || !isString(title)) return null
  const group = recordAt({ record: value, key: MB_FIELDS.releaseGroup })
  const { names, list, known } = artistsOf(value)
  const [label] = listAt({ record: value, key: MB_FIELDS.labelInfo }).flatMap((info) => {
    const name = stringOf(
      recordAt({ record: recordOf(info), key: MB_FIELDS.label })[MB_FIELDS.name],
    )
    return name === null ? [] : [name]
  })
  return {
    mbid,
    title,
    artist: names,
    artists: list,
    artistNames: known,
    year: yearOf(value[MB_FIELDS.date]),
    releaseDate: releaseDateOf(value[MB_FIELDS.date]),
    trackCount: trackCountOf(value),
    type: typeOf(group),
    country: stringOf(value[MB_FIELDS.country]),
    releaseGroupMbid: stringOf(group[MB_FIELDS.id]),
    label: label ?? null,
    isOfficial: value[MB_FIELDS.status] === MB_STATUSES.official,
    score: numberOf(value[MB_FIELDS.score]) ?? 100,
  }
}

// A release of a release group, as a browse lists it: its id, and whether the Cover Art Archive holds a front for it.
export type GroupRelease = { mbid: string; hasFront: boolean; isOfficial: boolean }

const toGroupRelease = (value: unknown): GroupRelease | null => {
  const release = recordOf(value)
  const mbid = stringOf(release[MB_FIELDS.id])
  if (mbid === null) return null
  const art = recordAt({ record: release, key: MB_FIELDS.coverArtArchive })
  return {
    mbid,
    hasFront: !!art[MB_FIELDS.front],
    isOfficial: release[MB_FIELDS.status] === MB_STATUSES.official,
  }
}

const wikidataIdOf = (value: unknown): string | null => {
  if (!isRecord(value)) return null
  const resource = recordsOf(value.relations).flatMap((relation) => {
    if (relation.type !== MB_RELATION_TYPES.wikidata) return []
    const url = stringOf(recordAt({ record: relation, key: 'url' }).resource)
    return url === null ? [] : [url]
  })[0]
  const match = resource === undefined ? null : /\/wiki\/(Q\d+)$/.exec(resource)
  return match?.[1] ?? null
}

/**
 * The search fields an artist is asked for in: the name as a release
 * credits it, and the artist's own. MusicBrainz credits Conway the
 * Machine's "LULU" to "Conway & The Alchemist", so the credit alone finds
 * nothing for the name the tags carry.
 */
const MB_SEARCH_FIELDS = ['artist', 'artistname'] as const

// A Lucene term with its quotes and operators escaped, so a title is searched for as words.
const quoted = (text: string): string => `"${text.replace(/["\\]/g, (char) => `\\${char}`)}"`

/**
 * A title as words any of which may match, for one MusicBrainz writes another way ("MiClub: The
 * Curriculum" for "Mic Club The Curriculum"). Only letters and digits are kept, lowercased, so
 * nothing in it reads as a Lucene operator, `AND`, `OR` and `NOT` included.
 */
const anyWordOf = (text: string): string =>
  `(${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()})`

const hasWords = (text: string): boolean => /[\p{L}\p{N}]/u.test(text)

type MusicBrainzClientGetProps = { path: string; params: Record<string, string> }

type MusicBrainzClientSearchReleasesProps = {
  album: string
  // The album artist; left out for a compilation or when the tags name none.
  artist: string | null
  // Whether any of the title's words may match, where the whole title in its order found nothing.
  isByWords?: boolean
}

/**
 * MusicBrainz's web service, which needs no key but holds every client to
 * one request a second and a `User-Agent` that names it, or answers 503
 * and may block the address. One rate limit for the whole server, a 503
 * waited out and the rate halved after one, and ten seconds per call.
 */
@Injectable()
export class MusicBrainzClient {
  private readonly limit: RateLimit = createRateLimit({ perSecond: 1, inFlight: 1 })
  constructor(@Inject(OUTBOUND_FETCH) private readonly fetch: OutboundFetch) {}

  private async get({ path, params }: MusicBrainzClientGetProps): Promise<unknown> {
    const query = new URLSearchParams({ ...params, fmt: 'json' })
    const url = `${API}${path}?${query.toString()}`
    const attempt = async (retriesLeft: number): Promise<unknown> => {
      const response = await this.limit
        .run(() => serviceRequest({ fetch: this.fetch, url }))
        .catch((error: unknown) => {
          throw new MusicBrainzError({
            kind: MUSICBRAINZ_ERROR_KINDS.unavailable,
            message: `MusicBrainz did not answer: ${messageOf(error)}`,
          })
        })
      if (response.status === 404) {
        throw new MusicBrainzError({
          kind: MUSICBRAINZ_ERROR_KINDS.notFound,
          message: 'MusicBrainz has no such release.',
        })
      }
      if (response.status === 503 || response.status === 429) {
        this.limit.slowDown()
        if (retriesLeft > 0) {
          await sleep(1000)
          return attempt(retriesLeft - 1)
        }
      }
      if (!response.ok) {
        throw new MusicBrainzError({
          kind: MUSICBRAINZ_ERROR_KINDS.unavailable,
          message: `MusicBrainz answered ${response.status}.`,
        })
      }
      return response.json()
    }
    return attempt(RETRIES)
  }

  // The id of the artist's Wikidata entity, through MusicBrainz's relation to it; null when it has none.
  async wikidataId(mbid: string): Promise<string | null> {
    const artist = await this.get({
      path: `/artist/${encodeURIComponent(mbid)}`,
      params: { inc: 'url-rels' },
    })
    return wikidataIdOf(artist)
  }

  // Releases matching an album's title and artist, MusicBrainz's best first.
  async searchReleases({
    album,
    artist,
    isByWords = false,
  }: MusicBrainzClientSearchReleasesProps): Promise<Release[]> {
    if (isByWords && !hasWords(album)) return []
    const terms = [
      `release:${isByWords ? anyWordOf(album) : quoted(album)}`,
      ...(artist === null
        ? []
        : [`(${MB_SEARCH_FIELDS.map((field) => `${field}:${quoted(artist)}`).join(' OR ')})`]),
    ]
    const body = await this.get({
      path: '/release/',
      params: { query: terms.join(' AND '), limit: String(SEARCH_LIMIT) },
    })
    const releases = listAt({ record: recordOf(body), key: MB_FIELDS.releases })
    return releases.flatMap((release) => {
      const read = toRelease(release)
      return read === null ? [] : [read]
    })
  }

  /**
   * The releases of a release group, every pressing and edition of one album, as far as one
   * browse lists them, the official ones first. Each says whether the Cover Art Archive holds a
   * front for it, so no release without one is asked of the archive.
   */
  async groupReleases(group: string): Promise<GroupRelease[]> {
    const body = await this.get({
      path: '/release',
      params: { 'release-group': group, limit: String(BROWSE_LIMIT) },
    })
    return listAt({ record: recordOf(body), key: MB_FIELDS.releases })
      .flatMap((release) => {
        const read = toGroupRelease(release)
        return read === null ? [] : [read]
      })
      .toSorted((a, b) => Number(b.isOfficial) - Number(a.isOfficial))
  }

  // One release by its id, with its artists, group and labels.
  async release(mbid: string): Promise<Release> {
    const body = await this.get({
      path: `/release/${encodeURIComponent(mbid)}`,
      params: { inc: 'artist-credits+release-groups+labels+media' },
    })
    const release = toRelease(body)
    if (release === null) {
      throw new MusicBrainzError({
        kind: MUSICBRAINZ_ERROR_KINDS.unavailable,
        message: 'MusicBrainz sent an unreadable release.',
      })
    }
    return release
  }
}
