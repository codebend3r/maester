import { describe, expect, it } from 'bun:test'
import {
  ITEM_TYPES,
  type LiveDownload,
  type LiveStream,
  PLAYBACK_MODES,
  STREAM_PURPOSES,
} from '@/contract'
import {
  STREAMING_COPY,
  asDownloadUrl,
  streamCardsOf,
  streamingPeopleIn,
  streamsLineOf,
  watcherWordsOf,
} from '@/streaming'
import { itemSummary, mediaItem } from '@/test/fixtures'

type LivePlay = Extract<LiveStream, { purpose: typeof STREAM_PURPOSES.play }>

const play = (overrides: Partial<LivePlay> = {}): LivePlay => ({
  id: 'one',
  purpose: STREAM_PURPOSES.play,
  media: mediaItem(),
  libraryName: 'Films',
  mode: PLAYBACK_MODES.direct,
  browser: 'Safari',
  device: 'iPhone',
  address: '203.0.113.9',
  startedAt: '2026-12-24T18:00:00.000Z',
  lastSeenAt: '2026-12-24T18:10:00.000Z',
  position: 30,
  viewer: 'mara@example.com',
  audio: null,
  sendRate: null,
  quality: null,
  ...overrides,
})

const download = (overrides: Partial<LiveDownload> = {}): LiveDownload => ({
  ...play(),
  purpose: STREAM_PURPOSES.download,
  received: 250_000,
  ...overrides,
})

describe('streamingPeopleIn', () => {
  it('counts nobody while nothing is sent', () => {
    expect(streamingPeopleIn([])).toBe(0)
  })

  it('counts people, not screens: an account on two devices is one', () => {
    expect(
      streamingPeopleIn([
        play(),
        play({ id: 'two', device: 'Apple TV', browser: 'Raven' }),
        play({ id: 'three', viewer: 'theo@example.com' }),
      ]),
    ).toBe(2)
  })

  it('leaves out whoever only downloads, and still counts one who also plays', () => {
    expect(streamingPeopleIn([download()])).toBe(0)
    expect(streamingPeopleIn([download(), play({ id: 'two' })])).toBe(1)
  })

  it('counts a stream with no account by the client that asks for it', () => {
    const nobody = play({ viewer: null })
    expect(streamingPeopleIn([nobody, { ...nobody, id: 'two' }])).toBe(1)
    expect(streamingPeopleIn([nobody, { ...nobody, id: 'two', device: 'Mac' }])).toBe(2)
    expect(streamingPeopleIn([nobody, { ...nobody, id: 'two', address: '203.0.113.10' }])).toBe(2)
    expect(streamingPeopleIn([nobody, play({ id: 'two' })])).toBe(2)
  })
})

describe('STREAMING_COPY', () => {
  it('says one person and several people', () => {
    expect(STREAMING_COPY.streaming(1)).toBe('1 streaming')
    expect(STREAMING_COPY.people(1)).toBe('1 person streaming')
    expect(STREAMING_COPY.openStreams(3)).toBe('3 people streaming. Open Streams')
  })
})

describe('watcherWordsOf', () => {
  it('names the account and its device, or the client without accounts', () => {
    expect(watcherWordsOf(play())).toBe('mara@example.com on iPhone')
    expect(watcherWordsOf(play({ viewer: null }))).toBe('iPhone, Safari')
  })
})

describe('streamCardsOf', () => {
  it("draws an episode under its show's name, with its place and how far along it is", () => {
    const media = mediaItem({
      width: 3840,
      height: 2160,
      item: itemSummary({
        type: ITEM_TYPES.episode,
        title: 'Chicanery',
        show: { id: 4, title: 'Better Call Saul' },
        season: 3,
        episode: 5,
      }),
    })
    expect(streamCardsOf([play({ media })])).toEqual([
      {
        id: 'one',
        media,
        title: 'Better Call Saul',
        place: 'S3.E5 Chicanery',
        watcher: 'mara@example.com on iPhone',
        share: 0.25,
        tags: ['Direct play', '4K'],
        stopLabel: 'Stop Better Call Saul on iPhone, Safari',
      },
    ])
  })

  it('draws a film with its year and length, and one nothing is known of by its name alone', () => {
    const film = mediaItem({ item: itemSummary(), duration: 8_160 })
    const unknown = mediaItem({ title: 'Clip', duration: null, width: null, height: null })
    const [known, bare] = streamCardsOf([
      play({ media: film }),
      play({ id: 'two', media: unknown, position: null }),
    ])
    expect(known).toMatchObject({ title: 'The Matrix', place: '1999 · 2h 16m' })
    expect(bare).toMatchObject({ title: 'Clip', place: null, share: 0, tags: ['Direct play'] })
  })

  it('puts the downloads after the plays, each with how much has come', () => {
    const cards = streamCardsOf([download({ id: 'copy' }), play()])
    expect(cards.map(({ id }) => id)).toEqual(['one', 'copy'])
    expect(cards[1]).toMatchObject({
      share: 0.25,
      tags: ['Downloading', '1080p'],
      stopLabel: 'Stop downloading Sample to iPhone',
    })
  })
})

describe('streamsLineOf', () => {
  it('counts the people watching, and leaves out whoever only downloads', () => {
    expect(streamsLineOf([play(), download({ viewer: 'theo@example.com' })])).toBe(
      STREAMING_COPY.people(1),
    )
  })

  it('says nothing while only downloads run, or nothing at all', () => {
    expect(streamsLineOf([download()])).toBeNull()
    expect(streamsLineOf([])).toBeNull()
  })
})

describe("a download's address", () => {
  it('names its purpose after whatever query it has', () => {
    expect(asDownloadUrl('https://raven.test/api/media/7/file')).toBe(
      'https://raven.test/api/media/7/file?purpose=download',
    )
    expect(asDownloadUrl('https://raven.test/api/media/7/file?t=ticket')).toBe(
      'https://raven.test/api/media/7/file?t=ticket&purpose=download',
    )
  })
})
