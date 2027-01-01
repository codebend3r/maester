import { describe, expect, it, spyOn } from 'bun:test'
import {
  ACCESS_REFUSALS,
  ACCOUNT_TICKET_SECONDS,
  APP_CLIENT_CALLS,
  AUDIO_BITRATES,
  AUDIO_BITRATE_PARAM,
  AUTH_HEADERS,
  DEVICE_DOWNLOAD_WAIT,
  HLS_PARAMS,
  HLS_PATHS,
  MEDIA_ORIGIN_KINDS,
  MEDIA_PURPOSE_PARAM,
  MEDIA_TICKET_PARAM,
  TICKET_RENEW_MS,
  MAX_HEIGHTS,
  type MaxHeight,
  PLAYBACK_MODES,
  SERVER_COOKIES,
  STREAM_PURPOSES,
  type StreamQuality,
  WARM_CLAIM_MS,
  toQueryString,
} from '@raven/core'

import type { ServerCookies } from '@/servers/cookieJar'
import {
  DOWNLOAD_SOURCES,
  mediaAccessFor,
  type SourceOutcome,
  type SourceRequest,
} from '@/servers/mediaAccess'
import { ACCOUNT_ACCESS_MESSAGES, MEDIA_ACCESS_MESSAGES } from '@/servers/mediaRefusals'
import { STATUSES, pathWithId } from '@/test/fixtureFetch'
import {
  LAN,
  NAS,
  NAS_COOKIES,
  PUBLIC,
  TICKETS,
  fakeNetwork,
  mediaServer,
  probesOf,
} from '@/test/mediaServer'

// The token of the account signed in; the tests never read what it says.
const ACCOUNT_TOKEN = 'token.signed-in'

const BUSBOYS = { id: 20 }
const READ_AT = 1_000_000
// The sizes a cap asks a transcode for, typed so a name `STREAM_QUALITIES` lacks fails the check.
const LOW_1080: StreamQuality = 'low1080'
const LOW_720: StreamQuality = 'low720'
const MEDIUM_720: StreamQuality = 'medium720'

const QUICK_LAN = { [LAN.url]: 20, [PUBLIC.url]: 200 }

type SetUpProps = {
  server?: ReturnType<typeof mediaServer>
  elapsedMs?: Readonly<Record<string, number>>
  cookies?: ServerCookies
  // The signed-in account's token; null for a server without accounts.
  accessToken?: string | null
}

const setUp = ({
  server = mediaServer({}),
  elapsedMs = QUICK_LAN,
  cookies = NAS_COOKIES,
  accessToken = null,
}: SetUpProps = {}) => {
  const clock = { now: READ_AT }
  const away: { maxHeight: MaxHeight } = { maxHeight: MAX_HEIGHTS.fullHd }
  const probes = probesOf({ elapsedMs })
  const network = fakeNetwork()
  const opened: string[] = []
  const media = mediaAccessFor({
    api: server.api,
    server: NAS,
    now: () => clock.now,
    probe: probes.probe,
    readCookies: async () => cookies,
    readAccessToken: () => accessToken,
    watchNetwork: network.watchNetwork,
    awayMaxHeight: () => away.maxHeight,
    openMaster: async ({ uri }) => {
      opened.push(uri)
    },
    warmKey: () => WARM_KEY,
  })
  return { api: server.api, media, clock, away, probes, network, opened, heard: server.heard }
}

const sourceOf = (outcome: SourceOutcome) => {
  if (!outcome.ok) throw new Error(`Expected a source, got ${outcome.reason}`)
  return outcome.source
}

type TicketedProps = { origin: string; path: string; ticket: string }

const ticketed = ({ origin, path, ticket }: TicketedProps) =>
  `${origin}${path}?${toQueryString({ [MEDIA_TICKET_PARAM]: ticket })}`

const DOWNLOAD_QUERY = toQueryString({ [MEDIA_PURPOSE_PARAM]: STREAM_PURPOSES.download })

// A ticketed address on a picked origin as a download asks for it: its purpose after its ticket.
const downloaded = (props: TicketedProps) => `${ticketed(props)}&${DOWNLOAD_QUERY}`

// One on the server's own address, whose ticket is the last of its query.
const downloadedAtHome = ({ origin, path, ticket }: TicketedProps) =>
  `${origin}${path}?${DOWNLOAD_QUERY}&${toQueryString({ [MEDIA_TICKET_PARAM]: ticket })}`

const filePath = pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS.id })
const transcodePath = pathWithId({ path: APP_CLIENT_CALLS.transcode.path, id: BUSBOYS.id })
const copyPath = pathWithId({ path: APP_CLIENT_CALLS.deviceDownloadFile.path, id: BUSBOYS.id })
const masterPath = pathWithId({ path: HLS_PATHS.master, id: BUSBOYS.id })
const ticketPath = pathWithId({ path: APP_CLIENT_CALLS.getMediaTicket.path, id: BUSBOYS.id })

const direct: SourceRequest = {
  media: BUSBOYS,
  mode: PLAYBACK_MODES.direct,
  audio: null,
  burn: null,
}
const remux: SourceRequest = { media: BUSBOYS, mode: PLAYBACK_MODES.remux, audio: 1, burn: null }
const transcode: SourceRequest = {
  media: BUSBOYS,
  mode: PLAYBACK_MODES.transcode,
  audio: 0,
  burn: null,
}

// Only the public origin answers: the device is away from home.
const AWAY = { [PUBLIC.url]: 40 }

// The quality the HLS master playlist of `source` asks for, or null for none.
const qualityOf = (outcome: SourceOutcome): string | null => {
  const query = sourceOf(outcome).uri.split('?')[1] ?? ''
  const pair = query.split('&').find((part) => part.startsWith(`${HLS_PARAMS.quality}=`))
  return pair === undefined ? null : pair.slice(HLS_PARAMS.quality.length + 1)
}

const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const

const cookieHeader = {
  [AUTH_HEADERS.cookie]: `${SERVER_COOKIES.unlock}=${NAS_COOKIES[SERVER_COOKIES.unlock]}`,
}

const WARM_KEY = 'warm-key-0123456789'

describe('mediaAccessFor', () => {
  describe('a warm-up', () => {
    const resumed: SourceRequest = { ...remux, start: 1312 }

    it("opens a stream's master to hold its session, which the same source then claims once", async () => {
      const { media, opened } = setUp()
      await media.warm(resumed)

      expect(opened).toHaveLength(1)
      expect(opened[0]).toContain(`${HLS_PARAMS.prepare}=${WARM_KEY}`)
      expect(sourceOf(await media.source(resumed)).uri).toContain(
        `${HLS_PARAMS.prepared}=${WARM_KEY}`,
      )
      expect(sourceOf(await media.source(resumed)).uri).not.toContain(HLS_PARAMS.prepared)
    })

    it('claims nothing for another ask, or once its session may have ended', async () => {
      const { media, clock } = setUp()
      await media.warm(resumed)
      expect(sourceOf(await media.source(remux)).uri).not.toContain(HLS_PARAMS.prepared)
      await media.warm(resumed)
      clock.now += WARM_CLAIM_MS
      expect(sourceOf(await media.source(resumed)).uri).not.toContain(HLS_PARAMS.prepared)
    })

    it('claims a session warmed at the preferred size only for a play at that size', async () => {
      const { media } = setUp()
      const asked: SourceRequest = { ...transcode, preferred: LOW_720 }
      await media.warm(asked)
      expect(sourceOf(await media.source(transcode)).uri).not.toContain(HLS_PARAMS.prepared)
      await media.warm(asked)
      expect(sourceOf(await media.source(asked)).uri).toContain(HLS_PARAMS.prepared)
    })

    it('opens no master for a direct play, only reading its origin and ticket', async () => {
      const { media, opened, heard } = setUp()
      await media.warm(direct)
      expect(opened).toEqual([])
      expect(heard.some((path) => path.startsWith(ticketPath))).toBe(true)
    })
  })

  it("names a stream's start on its master playlist, and never a file's", async () => {
    const { media } = setUp()
    expect(sourceOf(await media.source({ ...remux, start: 1312.4 })).uri).toContain(
      `${HLS_PARAMS.start}=1312`,
    )
    expect(sourceOf(await media.source({ ...direct, start: 1312.4 })).uri).not.toContain(
      `${HLS_PARAMS.start}=`,
    )
  })

  it('plays from the LAN origin that answers fastest, by ticket and with no cookie', async () => {
    const { media, probes } = setUp()
    expect(sourceOf(await media.source(direct))).toEqual({
      uri: ticketed({ origin: LAN.url, path: filePath, ticket: TICKETS[0] }),
      headers: {},
    })
    expect(probes.probed.map((url) => url.split('/api/')[0])).toEqual([LAN.url, PUBLIC.url])
  })

  it('plays from the public origin when the LAN one is far slower or never answers', async () => {
    const slow = setUp({ elapsedMs: { [LAN.url]: 400, [PUBLIC.url]: 40 } })
    expect(sourceOf(await slow.media.source(direct)).uri.startsWith(`${PUBLIC.url}/`)).toBe(true)
    const away = setUp({ elapsedMs: { [PUBLIC.url]: 40 } })
    expect(sourceOf(await away.media.source(direct)).uri.startsWith(`${PUBLIC.url}/`)).toBe(true)
  })

  it("plays a track's file, or the AAC transcode at a bitrate, from the server's own address by ticket, probing no origin", async () => {
    const { media, probes, heard } = setUp({ accessToken: ACCOUNT_TOKEN })
    expect(sourceOf(await media.trackSource({ mediaId: BUSBOYS.id, kbps: null }))).toEqual({
      uri: ticketed({ origin: NAS.origin, path: filePath, ticket: TICKETS[0] }),
      headers: {},
    })
    const query = toQueryString({
      [AUDIO_BITRATE_PARAM]: String(AUDIO_BITRATES.standard),
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    expect(
      sourceOf(await media.trackSource({ mediaId: BUSBOYS.id, kbps: AUDIO_BITRATES.standard })),
    ).toEqual({ uri: `${NAS.origin}${transcodePath}?${query}`, headers: {} })
    expect(probes.probed).toEqual([])
    expect(heard.some((path) => path.startsWith(APP_CLIENT_CALLS.getMediaOrigins.path))).toBe(false)
  })

  it('downloads from where it plays, each time by a ticket of its own', async () => {
    const { api, media } = setUp()
    expect(sourceOf(await media.source(direct)).uri).toEndWith(TICKETS[0])
    const file = { kind: DOWNLOAD_SOURCES.file, mediaId: BUSBOYS.id }
    expect(sourceOf(await media.downloadSource({ ask: file, api }))).toEqual({
      uri: downloaded({ origin: LAN.url, path: filePath, ticket: TICKETS[1] }),
      headers: {},
    })
  })

  it("downloads by its ticket from a server without accounts, where the cookie's unlock may lapse", async () => {
    const { api, media } = setUp({ server: mediaServer({ origins: [] }) })
    const file = { kind: DOWNLOAD_SOURCES.file, mediaId: BUSBOYS.id }
    expect(sourceOf(await media.downloadSource({ ask: file, api }))).toEqual({
      uri: downloadedAtHome({ origin: NAS.origin, path: filePath, ticket: TICKETS[0] }),
      headers: {},
    })
    const ticketless = setUp({
      server: mediaServer({ origins: [], tickets: [STATUSES.unavailable] }),
    })
    expect(
      sourceOf(await ticketless.media.downloadSource({ ask: file, api: ticketless.api })),
    ).toEqual({ uri: `${NAS.origin}${filePath}?${DOWNLOAD_QUERY}`, headers: cookieHeader })
  })

  it("downloads the server's MP4 copy, asking it to hold for one still being made", async () => {
    const { api, media } = setUp()
    const copy = { kind: DOWNLOAD_SOURCES.copy, mediaId: BUSBOYS.id }
    expect(
      sourceOf(await media.downloadSource({ ask: { ...copy, shouldWait: false }, api })),
    ).toEqual({
      uri: downloaded({ origin: LAN.url, path: copyPath, ticket: TICKETS[0] }),
      headers: {},
    })
    const held = sourceOf(await media.downloadSource({ ask: { ...copy, shouldWait: true }, api }))
    expect(held.uri).toStartWith(`${LAN.url}${copyPath}?`)
    expect(held.uri).toContain(
      toQueryString({ [DEVICE_DOWNLOAD_WAIT.param]: DEVICE_DOWNLOAD_WAIT.value }),
    )
  })

  it("downloads a track from the server's own address, probing no origin", async () => {
    const { api, media, probes } = setUp({ accessToken: ACCOUNT_TOKEN })
    const track = { kind: DOWNLOAD_SOURCES.track, mediaId: BUSBOYS.id, kbps: null }
    expect(sourceOf(await media.downloadSource({ ask: track, api }))).toEqual({
      uri: downloadedAtHome({ origin: NAS.origin, path: filePath, ticket: TICKETS[0] }),
      headers: {},
    })
    expect(probes.probed).toEqual([])
  })

  it("plays a track's transcode from the server's own address by ticket, or by its cookie", async () => {
    const signedIn = setUp({ elapsedMs: {}, accessToken: ACCOUNT_TOKEN })
    const query = toQueryString({
      [AUDIO_BITRATE_PARAM]: String(AUDIO_BITRATES.low),
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    expect(
      sourceOf(await signedIn.media.trackSource({ mediaId: BUSBOYS.id, kbps: AUDIO_BITRATES.low })),
    ).toEqual({ uri: `${NAS.origin}${transcodePath}?${query}`, headers: {} })
    const cookie = setUp({ server: mediaServer({ tickets: [STATUSES.unavailable] }) })
    expect(
      sourceOf(await cookie.media.trackSource({ mediaId: BUSBOYS.id, kbps: AUDIO_BITRATES.low })),
    ).toEqual({
      uri: `${NAS.origin}${transcodePath}?${toQueryString({ [AUDIO_BITRATE_PARAM]: String(AUDIO_BITRATES.low) })}`,
      headers: cookieHeader,
    })
  })

  it('builds the HLS master playlist with its mode and audio, by ticket', async () => {
    const { media } = setUp()
    const query = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.transcode,
      [HLS_PARAMS.audio]: '0',
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    expect(sourceOf(await media.source(transcode))).toEqual({
      uri: `${LAN.url}${masterPath}?${query}`,
      headers: {},
    })
  })

  it("asks a transcode's master to burn the picture subtitle in, by its track id", async () => {
    const { media } = setUp()
    const query = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.transcode,
      [HLS_PARAMS.audio]: '0',
      [HLS_PARAMS.burn]: 'embedded-1',
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    expect(sourceOf(await media.source({ ...transcode, burn: 'embedded-1' })).uri).toBe(
      `${LAN.url}${masterPath}?${query}`,
    )
  })

  it('caps a transcode from the public origin at the height chosen for away from home', async () => {
    const { media, away } = setUp({ elapsedMs: AWAY })
    const query = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.transcode,
      [HLS_PARAMS.audio]: '0',
      [HLS_PARAMS.quality]: LOW_1080,
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    expect(sourceOf(await media.source(transcode))).toEqual({
      uri: `${PUBLIC.url}${masterPath}?${query}`,
      headers: {},
    })
    away.maxHeight = MAX_HEIGHTS.hd
    expect(qualityOf(await media.source(transcode))).toBe(LOW_720)
  })

  it("asks a transcode for the size the viewer picked, in place of the away cap's", async () => {
    const { media } = setUp({ elapsedMs: AWAY })
    const picked = await media.source({ ...transcode, quality: LOW_720 })
    expect(sourceOf(picked).uri.startsWith(`${PUBLIC.url}/`)).toBe(true)
    expect(qualityOf(picked)).toBe(LOW_720)
    const unpicked = await media.source({ ...transcode, quality: null })
    expect(qualityOf(unpicked)).toBe(LOW_1080)
  })

  it('asks the picked size at home too, and burns along with it', async () => {
    const { media } = setUp()
    const query = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.transcode,
      [HLS_PARAMS.audio]: '0',
      [HLS_PARAMS.quality]: LOW_720,
      [HLS_PARAMS.burn]: 'embedded-1',
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    const outcome = await media.source({ ...transcode, burn: 'embedded-1', quality: LOW_720 })
    expect(sourceOf(outcome).uri).toBe(`${LAN.url}${masterPath}?${query}`)
  })

  it('asks the preferred size where none was picked, and the away cap where that spends fewer bits', async () => {
    const preferred: SourceRequest = { ...transcode, preferred: MEDIUM_720 }
    const home = setUp()
    expect(qualityOf(await home.media.source(preferred))).toBe(MEDIUM_720)
    expect(qualityOf(await home.media.source({ ...preferred, quality: LOW_1080 }))).toBe(LOW_1080)
    expect(qualityOf(await home.media.source({ ...remux, preferred: MEDIUM_720 }))).toBeNull()
    const { media, away } = setUp({ elapsedMs: AWAY })
    expect(qualityOf(await media.source(preferred))).toBe(MEDIUM_720)
    away.maxHeight = MAX_HEIGHTS.hd
    expect(qualityOf(await media.source(preferred))).toBe(LOW_720)
    away.maxHeight = MAX_HEIGHTS.uhd
    expect(qualityOf(await media.source(preferred))).toBe(MEDIUM_720)
  })

  it('asks no picked size of a remux, which the server sizes not', async () => {
    const { media } = setUp()
    expect(qualityOf(await media.source({ ...remux, quality: LOW_720 }))).toBeNull()
  })

  it('asks no cap at 4K, which the server ladder has no size for', async () => {
    const { media, away } = setUp({ elapsedMs: AWAY })
    away.maxHeight = MAX_HEIGHTS.uhd
    expect(qualityOf(await media.source(transcode))).toBeNull()
  })

  it('asks no cap from a LAN origin, at home', async () => {
    const { media } = setUp()
    const outcome = await media.source(transcode)
    expect(sourceOf(outcome).uri.startsWith(`${LAN.url}/`)).toBe(true)
    expect(qualityOf(outcome)).toBeNull()
  })

  it('asks no cap of a remux, which copies the video and which the server sizes not', async () => {
    const { media } = setUp({ elapsedMs: AWAY })
    expect(qualityOf(await media.source(remux))).toBeNull()
  })

  it('asks only the away cap, never the remote limit, which the server applies itself', async () => {
    const remote = { limit: MEDIUM_720, isOutside: true }
    const away = setUp({ server: mediaServer({ remote }), elapsedMs: AWAY })
    expect(qualityOf(await away.media.source(transcode))).toBe(LOW_1080)
    const own = setUp({ server: mediaServer({ origins: [], remote }), accessToken: ACCOUNT_TOKEN })
    const outcome = await own.media.source(transcode)
    expect(sourceOf(outcome).uri.startsWith(`${NAS.origin}/`)).toBe(true)
    expect(qualityOf(outcome)).toBeNull()
  })

  it('tells the plan the kind of origin a video plays from and what the server said of remote play', async () => {
    const remote = { limit: MEDIUM_720, isOutside: true }
    const lan = setUp({ server: mediaServer({ remote }) })
    expect(await lan.media.networkFor(BUSBOYS.id)).toEqual({
      origin: { kind: MEDIA_ORIGIN_KINDS.lan },
      remote,
    })
    const away = setUp({ server: mediaServer({ remote }), elapsedMs: AWAY })
    expect(await away.media.networkFor(BUSBOYS.id)).toEqual({
      origin: { kind: MEDIA_ORIGIN_KINDS.public },
      remote,
    })
    const own = setUp({ server: mediaServer({ origins: [], remote }), accessToken: ACCOUNT_TOKEN })
    expect(await own.media.networkFor(BUSBOYS.id)).toEqual({ origin: null, remote })
  })

  it("tells the plan the server's own address, held to nothing, when it says nothing of remote play", async () => {
    const older = setUp()
    expect(await older.media.networkFor(BUSBOYS.id)).toEqual({
      origin: { kind: MEDIA_ORIGIN_KINDS.lan },
      remote: null,
    })
    const unread = setUp({ server: mediaServer({ originsStatus: STATUSES.failed }) })
    expect(await unread.media.networkFor(BUSBOYS.id)).toEqual({ origin: null, remote: null })
    const off = setUp({ server: mediaServer({ tickets: [STATUSES.unavailable] }) })
    expect(await off.media.networkFor(BUSBOYS.id)).toEqual({ origin: null, remote: null })
  })

  it('keeps a ticket until its renewal comes, then renews it before building the source', async () => {
    const { media, clock, heard } = setUp()
    expect(sourceOf(await media.source(direct)).uri).toContain(TICKETS[0])
    clock.now = READ_AT + TICKET_RENEW_MS - 1
    expect(sourceOf(await media.source(remux)).uri).toContain(TICKETS[0])
    expect(heard.filter((path) => path === ticketPath)).toHaveLength(1)
    clock.now = READ_AT + TICKET_RENEW_MS
    expect(sourceOf(await media.source(remux)).uri).toContain(TICKETS[1])
    expect(heard.filter((path) => path === ticketPath)).toHaveLength(2)
  })

  it('shares one probe and one ticket read between two sources asked for at once', async () => {
    const { media, probes, heard } = setUp()
    const [file, playlist] = await Promise.all([media.source(direct), media.source(remux)])
    expect(sourceOf(file).uri).toContain(TICKETS[0])
    expect(sourceOf(playlist).uri).toContain(TICKETS[0])
    expect(probes.probed).toHaveLength(2)
    expect(heard.filter((path) => path === ticketPath)).toHaveLength(1)
  })

  it('probes again when the network changes, and plays from the new pick', async () => {
    const { media, probes, network } = setUp()
    expect(sourceOf(await media.source(direct)).uri.startsWith(`${LAN.url}/`)).toBe(true)
    await media.source(direct)
    expect(probes.probed).toHaveLength(2)
    probes.retime({ [PUBLIC.url]: 60 })
    network.change()
    expect(sourceOf(await media.source(direct)).uri).toBe(
      ticketed({ origin: PUBLIC.url, path: filePath, ticket: TICKETS[0] }),
    )
    expect(probes.probed).toHaveLength(4)
  })

  it('probes again on the next source after a probe no origin answered, as one may come back', async () => {
    const { media, probes } = setUp({ elapsedMs: {} })
    expect(sourceOf(await media.source(direct)).uri.startsWith(`${NAS.origin}/`)).toBe(true)
    expect(probes.probed).toHaveLength(2)
    probes.retime(QUICK_LAN)
    expect(sourceOf(await media.source(direct)).uri.startsWith(`${LAN.url}/`)).toBe(true)
    expect(probes.probed).toHaveLength(4)
    await media.source(direct)
    expect(probes.probed).toHaveLength(4)
  })

  it('stops watching the network once closed', () => {
    const { media, network } = setUp()
    expect(network.watchers()).toBe(1)
    media.close()
    expect(network.watchers()).toBe(0)
  })

  it("sends the cookie to the server's own address, file and HLS alike, when it hands out no ticket", async () => {
    const { media } = setUp({ server: mediaServer({ tickets: [STATUSES.unavailable] }) })
    expect(sourceOf(await media.source(direct))).toEqual({
      uri: `${NAS.origin}${filePath}`,
      headers: cookieHeader,
    })
    const query = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.remux,
      [HLS_PARAMS.audio]: '1',
    })
    expect(sourceOf(await media.source(remux))).toEqual({
      uri: `${NAS.origin}${masterPath}?${query}`,
      headers: cookieHeader,
    })
  })

  it('sends the cookie when the server lists no origin, or none answers', async () => {
    const unlisted = setUp({
      server: mediaServer({ origins: [], tickets: [STATUSES.unavailable] }),
    })
    expect(sourceOf(await unlisted.media.source(direct))).toEqual({
      uri: `${NAS.origin}${filePath}`,
      headers: cookieHeader,
    })
    expect(unlisted.probes.probed).toEqual([])
    const silent = setUp({ elapsedMs: {} })
    expect(sourceOf(await silent.media.source(direct))).toEqual({
      uri: `${NAS.origin}${filePath}`,
      headers: cookieHeader,
    })
    const refused = setUp({ server: mediaServer({ originsStatus: STATUSES.failed }) })
    expect(sourceOf(await refused.media.source(direct)).headers).toEqual(cookieHeader)
  })

  it("plays a signed-in account from the server's own address by its ticket, with no cookie or Bearer", async () => {
    const { media } = setUp({
      server: mediaServer({ origins: [] }),
      accessToken: ACCOUNT_TOKEN,
    })
    expect(sourceOf(await media.source(direct))).toEqual({
      uri: ticketed({ origin: NAS.origin, path: filePath, ticket: TICKETS[0] }),
      headers: {},
    })
    const query = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.remux,
      [HLS_PARAMS.audio]: '1',
      [MEDIA_TICKET_PARAM]: TICKETS[0],
    })
    expect(sourceOf(await media.source(remux))).toEqual({
      uri: `${NAS.origin}${masterPath}?${query}`,
      headers: {},
    })
  })

  it('hands subtitles the picked origin and the ticket, as the picture plays by', async () => {
    const { media } = setUp()
    expect(await media.subtitleAccess(BUSBOYS.id)).toEqual({ origin: LAN, ticket: TICKETS[0] })
  })

  it("addresses a file's sidecars whole, by the picked origin and the ticket, and has none to address when asked for none", async () => {
    const { media } = setUp()
    expect(await media.sidecars({ mediaId: BUSBOYS.id, trackIds: ['external-0'] })).toEqual([
      {
        trackId: 'external-0',
        uri: `${LAN.url}/api/media/${BUSBOYS.id}/subtitles/external-0?t=${TICKETS[0]}`,
      },
    ])
    expect(await media.sidecars({ mediaId: BUSBOYS.id, trackIds: [] })).toEqual([])
  })

  it("hands subtitles a fresh ticket once an account ticket's five minutes are up, as subtitles turned on mid-film need", async () => {
    const { media, clock } = setUp()
    expect(await media.subtitleAccess(BUSBOYS.id)).toEqual({ origin: LAN, ticket: TICKETS[0] })
    // An account ticket dies ACCOUNT_TICKET_SECONDS after it is read; one held past that is refused.
    clock.now = READ_AT + ACCOUNT_TICKET_SECONDS * 1000
    expect(await media.subtitleAccess(BUSBOYS.id)).toEqual({ origin: LAN, ticket: TICKETS[1] })
  })

  it("hands subtitles the server's own address with no origin, and the cookie without a ticket or an account", async () => {
    const own = setUp({ server: mediaServer({ origins: [] }), accessToken: ACCOUNT_TOKEN })
    expect(await own.media.subtitleAccess(BUSBOYS.id)).toEqual({
      origin: { url: NAS.origin },
      ticket: TICKETS[0],
    })
    const signedOut = setUp({ server: mediaServer({ origins: [] }) })
    expect(await signedOut.media.subtitleAccess(BUSBOYS.id)).toBeNull()
    const off = setUp({ server: mediaServer({ tickets: [STATUSES.unavailable] }) })
    expect(await off.media.subtitleAccess(BUSBOYS.id)).toBeNull()
  })

  it('sends no cookie header when the jar holds none', async () => {
    const { media } = setUp({ server: mediaServer({ origins: [] }), cookies: {} })
    expect(sourceOf(await media.source(direct))).toEqual({
      uri: `${NAS.origin}${filePath}`,
      headers: {},
    })
  })

  it('never probes an origin that is not a plain http or https address', async () => {
    const odd = { kind: MEDIA_ORIGIN_KINDS.lan, url: 'file:///etc' }
    const { media, probes } = setUp({ server: mediaServer({ origins: [odd, PUBLIC] }) })
    expect(sourceOf(await media.source(direct)).uri.startsWith(`${PUBLIC.url}/`)).toBe(true)
    expect(probes.probed.every((url) => url.startsWith(`${PUBLIC.url}/`))).toBe(true)
  })

  it('refuses, never rejects, when the jar cannot be read', async () => {
    const server = mediaServer({ tickets: [STATUSES.unavailable] })
    const media = mediaAccessFor({
      api: server.api,
      server: NAS,
      now: () => READ_AT,
      probe: probesOf({ elapsedMs: QUICK_LAN }).probe,
      readCookies: async () => {
        throw new Error('The keychain is locked')
      },
      watchNetwork: fakeNetwork().watchNetwork,
      awayMaxHeight: () => MAX_HEIGHTS.fullHd,
    })
    expect(await media.source(direct)).toEqual({
      ok: false,
      reason: ACCESS_REFUSALS.unreachable,
      message: MEDIA_ACCESS_MESSAGES.unreachable(NAS.name),
    })
  })

  it('refuses a video in a locked library', async () => {
    const { media } = setUp({ server: mediaServer({ tickets: [STATUSES.locked] }) })
    expect(await media.source(direct)).toEqual({
      ok: false,
      reason: ACCESS_REFUSALS.locked,
      message: MEDIA_ACCESS_MESSAGES.locked(NAS.name),
    })
  })

  it("refuses a ticket the server withholds from the account, in raven player's words", async () => {
    const signedOut = setUp({
      server: mediaServer({ tickets: [STATUSES.unauthorized] }),
      accessToken: ACCOUNT_TOKEN,
    })
    expect(await signedOut.media.source(direct)).toEqual({
      ok: false,
      reason: ACCESS_REFUSALS.account,
      message: ACCOUNT_ACCESS_MESSAGES.signInAgain(NAS.name),
    })
    const removed = setUp({
      server: mediaServer({ tickets: [STATUSES.forbidden] }),
      accessToken: ACCOUNT_TOKEN,
    })
    expect(await removed.media.source(direct)).toEqual({
      ok: false,
      reason: ACCESS_REFUSALS.account,
      message: ACCOUNT_ACCESS_MESSAGES.removed(NAS.name),
    })
  })

  it('refuses a video the server no longer has, or a server that fails, and asks again after', async () => {
    const { media } = setUp({
      server: mediaServer({ tickets: [STATUSES.notFound, STATUSES.failed, STATUSES.ok] }),
    })
    expect(await media.source(direct)).toEqual({
      ok: false,
      reason: ACCESS_REFUSALS.gone,
      message: MEDIA_ACCESS_MESSAGES.gone(NAS.name),
    })
    expect(await media.source(direct)).toEqual({
      ok: false,
      reason: ACCESS_REFUSALS.unreachable,
      message: MEDIA_ACCESS_MESSAGES.unreachable(NAS.name),
    })
    expect(sourceOf(await media.source(direct)).uri).toContain(TICKETS[0])
  })

  it('never puts a ticket in a log line or a refusal, whatever the server answers', async () => {
    const spies = CONSOLE_METHODS.map((method) =>
      spyOn(console, method).mockImplementation(() => undefined),
    )
    try {
      const issued = setUp()
      await issued.media.source(direct)
      issued.clock.now = READ_AT + TICKET_RENEW_MS
      await issued.media.source(transcode)
      issued.network.change()
      await issued.media.source(remux)
      const refusing = setUp({
        server: mediaServer({
          tickets: [STATUSES.locked, STATUSES.unavailable, STATUSES.notFound],
        }),
      })
      const outcomes = [
        await refusing.media.source(direct),
        await refusing.media.source(direct),
        await refusing.media.source(direct),
      ]
      const logged = spies.flatMap((spy) => spy.mock.calls.flat()).map(String)
      const messages = outcomes.flatMap((outcome) => (outcome.ok ? [] : [outcome.message]))
      expect(
        [...logged, ...messages].filter((line) => TICKETS.some((ticket) => line.includes(ticket))),
      ).toEqual([])
    } finally {
      spies.forEach((spy) => spy.mockRestore())
    }
  })
})
