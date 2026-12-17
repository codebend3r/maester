import { CONTENT_TYPES, HEADERS } from '@shared/server'
import { ARCHIVE_EXTENSIONS, ARCHIVE_TYPES, type ArchiveImageRef } from '@/music/coverArtArchive'
import type { OutboundFetch } from '@/outboundFetch'
import { FAKE_JPEG } from '@/test/fakeTmdb'

// The hosts the fake answers for.
const HOSTS = { musicBrainz: 'musicbrainz.org', coverArt: 'coverartarchive.org' } as const

// A picture the fake archive lists for a release.
type FakeImage = {
  id: string
  // What MusicBrainz files it under; the front alone when left out.
  types?: string[]
  comment?: string
  // The file served for it, as uploaded and as its thumbnail; the fake's one cover when left out.
  file?: Buffer
  extension?: ArchiveImageRef['extension']
}

type FakeRelease = {
  mbid: string
  title: string
  artist: string
  artistMbid?: string
  // `YYYY-MM-DD` or `YYYY`.
  date?: string
  trackCount?: number
  // MusicBrainz's primary type, `Album` when not given, and its secondary types.
  primaryType?: string
  secondaryTypes?: string[]
  status?: string
  country?: string
  label?: string
  releaseGroupMbid?: string
  // Whether the Cover Art Archive has a front cover for it.
  hasCover?: boolean
  // The pictures the archive lists for it; one plain front when it has a cover and none are given.
  images?: FakeImage[]
}

const DEFAULT_IMAGES: FakeImage[] = [{ id: '1' }]

const imagesOf = (release: FakeRelease): FakeImage[] =>
  release.images ?? (release.hasCover ? DEFAULT_IMAGES : [])

// The archive's listing of a release's pictures, the first front its main one.
const listingOf = (release: FakeRelease): Record<string, unknown> => ({
  release: `https://musicbrainz.org/release/${release.mbid}`,
  images: imagesOf(release).map((image, at) => {
    const types = image.types ?? [ARCHIVE_TYPES.front]
    const file = `http://coverartarchive.org/release/${release.mbid}/${image.id}`
    return {
      id: image.id,
      types,
      front: at === 0 && types.includes(ARCHIVE_TYPES.front),
      back: false,
      comment: image.comment ?? '',
      approved: true,
      image: `${file}.${image.extension ?? ARCHIVE_EXTENSIONS.jpg}`,
      thumbnails: { 250: `${file}-250.jpg`, 500: `${file}-500.jpg`, 1200: `${file}-1200.jpg` },
    }
  }),
})

// A release as MusicBrainz's JSON lists it in a search (with `score` and `track-count`) and a lookup (with `media`).
type ReleaseBodyProps = { release: FakeRelease; score: number }

const releaseBody = ({ release, score }: ReleaseBodyProps): Record<string, unknown> => ({
  id: release.mbid,
  title: release.title,
  score,
  status: release.status ?? 'Official',
  date: release.date,
  country: release.country,
  'track-count': release.trackCount ?? 10,
  media: [{ 'track-count': release.trackCount ?? 10 }],
  'release-group': {
    id: release.releaseGroupMbid ?? `rg-${release.mbid}`,
    'primary-type': release.primaryType ?? 'Album',
    'secondary-types': release.secondaryTypes ?? [],
  },
  'artist-credit': [
    {
      name: release.artist,
      joinphrase: '',
      artist: { id: release.artistMbid ?? `artist-${release.artist}`, name: release.artist },
    },
  ],
  'label-info': release.label === undefined ? [] : [{ label: { name: release.label } }],
  'cover-art-archive': {
    artwork: imagesOf(release).length > 0,
    front: imagesOf(release).length > 0,
  },
})

type JsonProps = { body: unknown; status?: number }

const json = ({ body, status = 200 }: JsonProps): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { [HEADERS.contentType]: CONTENT_TYPES.json },
  })

// The words of a Lucene field, `release:"OK Computer"`, lowercased.
type TermOfProps = { query: string; field: string }

const termOf = ({ query, field }: TermOfProps): string | null => {
  const match = new RegExp(`${field}:"((?:[^"\\\\]|\\\\.)*)"`).exec(query)
  return match?.[1]?.replace(/\\(.)/g, '$1').toLowerCase() ?? null
}

// The words of a Lucene group, `release:(mic club curriculum)`, any of which may match.
const wordsOf = ({ query, field }: TermOfProps): string[] | null =>
  new RegExp(`${field}:\\(([^)]*)\\)`).exec(query)?.[1]?.split(' ').filter(Boolean) ?? null

type FakeMusicBrainzProps = {
  releases: readonly FakeRelease[]
  // The JPEG the archive serves as every cover; a few bytes that only look like one when left out.
  cover?: Buffer
}

/**
 * MusicBrainz and the Cover Art Archive as a test's fetch: a search finds
 * the releases whose title contains the asked words, or any of them when
 * they are asked for as a group (and whose artist does, when one is asked), a lookup finds one by id, a browse lists
 * a release group's releases, and the archive lists a release's pictures and serves a JPEG for a release that has a
 * cover, or the file given for one of its pictures. Every request is remembered.
 */
export const fakeMusicBrainz = ({ releases, cover = FAKE_JPEG }: FakeMusicBrainzProps) => {
  const requests: { url: string; userAgent: string | null; range: string | null }[] = []
  const fetch: OutboundFetch = async ({ url, init }) => {
    const parsed = new URL(url)
    requests.push({
      url,
      userAgent: init.headers[HEADERS.userAgent] ?? null,
      range: init.headers[HEADERS.range] ?? null,
    })
    if (parsed.host === HOSTS.coverArt) {
      const [, , mbid, file] = parsed.pathname.split('/')
      const release = releases.find((each) => each.mbid === mbid)
      if (release !== undefined && file === undefined) {
        return imagesOf(release).length > 0
          ? json({ body: listingOf(release) })
          : json({ body: { error: 'No cover art found.' }, status: 404 })
      }
      const fileId = /^\d+/.exec(file ?? '')?.[0]
      const image = release?.images?.find((each) => each.id === fileId)
      if (image?.file !== undefined) {
        return new Response(new Uint8Array(image.file), {
          headers: { [HEADERS.contentType]: CONTENT_TYPES.jpeg },
        })
      }
      return release?.hasCover || image !== undefined
        ? new Response(new Uint8Array(cover), {
            headers: { [HEADERS.contentType]: CONTENT_TYPES.jpeg },
          })
        : json({ body: { error: 'No cover art found.' }, status: 404 })
    }
    if (parsed.host !== HOSTS.musicBrainz) return json({ body: { error: 'Not here' }, status: 404 })
    const [, , , entity, id] = parsed.pathname.split('/')
    if (entity !== 'release') return json({ body: { error: 'Not found' }, status: 404 })
    if (id !== undefined && id !== '') {
      const release = releases.find((each) => each.mbid === id)
      return release
        ? json({ body: releaseBody({ release, score: 100 }) })
        : json({ body: { error: 'Not Found' }, status: 404 })
    }
    const group = parsed.searchParams.get('release-group')
    if (group !== null) {
      const inGroup = releases.filter((release) => release.releaseGroupMbid === group)
      return json({
        body: {
          'release-count': inGroup.length,
          releases: inGroup.map((release) => releaseBody({ release, score: 100 })),
        },
      })
    }
    const query = parsed.searchParams.get('query') ?? ''
    const album = termOf({ query, field: 'release' })
    const words = wordsOf({ query, field: 'release' })
    const artist = termOf({ query, field: 'artist' })
    const found = releases.filter(
      (release) =>
        (album === null || release.title.toLowerCase().includes(album)) &&
        (words === null || words.some((word) => release.title.toLowerCase().includes(word))) &&
        (artist === null || release.artist.toLowerCase().includes(artist)),
    )
    return json({
      body: {
        count: found.length,
        releases: found.map((release, index) => releaseBody({ release, score: 100 - index * 10 })),
      },
    })
  }
  return { fetch, requests }
}
