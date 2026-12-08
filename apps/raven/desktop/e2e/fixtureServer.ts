import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  type Account,
  isMediaTracks,
  MEDIA_PURPOSE_PARAM,
  MEDIA_TICKET_PARAM,
  MEDIA_TICKET_SECONDS,
  type MediaTracks,
  MEMBER_STATUSES,
  pathFor,
  ROUTES,
  SERVER_METHODS,
  STREAM_PURPOSES,
  SUBTITLE_SOURCES,
} from '@raven/core'
import {
  createFixtureAuth,
  FIXTURE_ACCOUNT_KINDS,
  type FixtureAccounts,
  TICKET_CHECKS,
  type WaitingDevice,
} from '@/e2e/fixtureAuth'
import { createFixtureBrowsing } from '@/e2e/fixtureBrowsing'
import { createFileSender, sendPing, sendSidecar } from '@/e2e/fixtureFiles'
import { byId, partsOf, sendEmpty, sendJson, sendMissing } from '@/e2e/fixtureHttp'
import { FIXTURE_MEDIA, markersOf, nextOf } from '@/e2e/fixtureLibrary'
import { createListener, createStalls, listen, type Serve, shut } from '@/e2e/fixtureListeners'
import { createFixtureLock, FIXTURE_ADMIN_KINDS, type FixtureAdmin } from '@/e2e/fixtureLock'
import type { FixtureRequest } from '@/e2e/fixtureRequests'
import { type FixtureClips, loadTitles } from '@/e2e/fixtureTitles'
import { API_PATHS } from '@/main/servers/allowlist'
import { HEADERS } from '@shared/http'

// The one sidecar a fixture title has.
const SIDECAR_TRACK = 'external-0'

// The path of one of a title's routes, as a request to the server carries it.
export const MEDIA_PATHS = {
  item: byId(ROUTES.getMedia.path),
  file: byId(ROUTES.file.path),
  download: (mediaId: number) =>
    `${byId(ROUTES.file.path)(mediaId)}?${MEDIA_PURPOSE_PARAM}=${STREAM_PURPOSES.download}`,
  sidecar: (mediaId: number) =>
    pathFor({ path: ROUTES.subtitles.path, params: { id: mediaId, trackId: SIDECAR_TRACK } }),
  ticket: byId(ROUTES.getMediaTicket.path),
  progress: byId(ROUTES.saveProgress.path),
  plays: byId(ROUTES.recordPlay.path),
  accountTicket: byId(ROUTES.getAccountMediaTicket.path),
} as const

// `METHOD rest` for a title's routes, `rest` being what follows `/api/media/<id>`.
const MEDIA_ROUTES = {
  item: `${SERVER_METHODS.get} `,
  tracks: `${SERVER_METHODS.get} /tracks`,
  sidecar: `${SERVER_METHODS.get} /subtitles/${SIDECAR_TRACK}`,
  file: `${SERVER_METHODS.get} /file`,
  ticket: `${SERVER_METHODS.get} /ticket`,
  progress: `${SERVER_METHODS.put} /progress`,
  favourite: `${SERVER_METHODS.put} /favourite`,
  plays: `${SERVER_METHODS.post} /plays`,
  next: `${SERVER_METHODS.get} /next`,
  markers: `${SERVER_METHODS.get} /markers`,
} as const

/**
 * `accounts` left out is a server with accounts off. `isViewingKept` left out is a server that
 * forgets what is watched: every saved spot, favourite and watched mark is taken and dropped, so a
 * title always starts from its beginning. With it the server keeps them as raven does, and
 * answers them back on every title, on Home's Continue watching and on Favourites.
 */
export type FixtureMode = {
  pin: string
  isLocked: boolean
  admin: FixtureAdmin
  accounts?: FixtureAccounts
  isViewingKept?: boolean
}

type ThrottleProps = { byte: number | null }

type StallProps = { path: RegExp }

export type FixtureServer = {
  origin: string
  /**
   * Every request in order. `body` holds what was sent, PINs and passwords included: read
   * the fields a test needs, never print the log whole.
   */
  requests: FixtureRequest[]
  /**
   * A second listener the redirecting title points at, with its own log. With the media plane
   * on, it is the media origin the server lists, serving files and sidecars for a ticket alone.
   */
  elsewhere: { origin: string; requests: FixtureRequest[] }
  // Every cookie value it has handed out, unlock and admin, kept past a relock.
  issued: () => readonly string[]
  // Every access token, refresh token and account ticket it has handed out, in order.
  issuedTokens: () => readonly string[]
  // Forgets every unlock, as a server restart does.
  relock: () => void
  // Changes the status of the `ready` account from now on; the fixture throws when accounts are not `ready`.
  setStatus: (status: Account['status']) => void
  /**
   * A TV starts a sign-in: from now on the stand-in Auth names `deviceName` for `code`, and takes
   * one approval of it from a signed-in account.
   */
  showDeviceCode: (device: WaitingDevice) => void
  // The codes signed-in accounts have approved, in order.
  approvedDeviceCodes: () => readonly string[]
  /**
   * Slows every file answer that reaches byte `byte` to a trickle from there, as a slow
   * link does; an answer that starts past it goes out at full speed. `null` sends the
   * rest of each slowed answer at once and slows nothing more.
   */
  throttle: (input: ThrottleProps) => void
  // Holds every answer whose path matches `path` until the returned release is called.
  stall: (input: StallProps) => () => void
  /**
   * Listens again at the same two addresses after `close`, keeping all it knew (sessions,
   * unlocks, the request logs), as a server back from an outage does.
   */
  reopen: () => Promise<void>
  // Cuts every open connection on both listeners, as a restart or a dropped link does.
  disconnect: () => void
  /**
   * Stops sending anything while keeping every connection open, as a server that hangs
   * does: slowed answers stop where they are and new requests wait until `close`.
   */
  hang: () => void
  /**
   * From now on every file answer sends its headers and then nothing, keeping the
   * connection open, as a server that hangs mid-answer does.
   */
  stallFiles: () => void
  close: () => Promise<void>
}

const FIXTURE_TRACKS = {
  audio: [
    { index: 0, codec: 'aac', channels: 1, language: 'en', title: null, default: true },
    { index: 1, codec: 'aac', channels: 1, language: 'fr', title: null, default: false },
  ],
  subtitles: [
    {
      id: 'embedded-0',
      source: SUBTITLE_SOURCES.embedded,
      codec: 'subrip',
      language: 'en',
      title: null,
      default: false,
      forced: false,
      hearingImpaired: false,
      supported: true,
    },
    {
      id: 'external-0',
      source: SUBTITLE_SOURCES.external,
      codec: 'subrip',
      language: 'en',
      title: null,
      default: false,
      forced: false,
      hearingImpaired: false,
      supported: true,
    },
  ],
  defaultAudio: 0,
  frameRate: 24,
} as const satisfies MediaTracks

const FIXTURE_PAGE = '<!doctype html><html><head><title>Sign in</title></head><body></body></html>'

const MEDIA_ROUTE = /^\/api\/media\/(\d+)(\/.*)?$/u
const PING_PATH = ROUTES.ping.path
// What a media origin serves for a ticket: a title's file and its sidecar.
const MEDIA_PLANE_ROUTE = /^\/api\/media\/(\d+)\/(file|subtitles\/external-0)$/u

// What `MEDIA_PLANE_ROUTE` captures for a title's file; anything else it matches is the sidecar.
const MEDIA_PLANE_FILE = 'file'

const fileOf = byId(ROUTES.file.path)

// The ticket the fixture issues for a title, and the only one its media origin takes for it.
const ticketFor = (mediaId: number) => `fixture-ticket-${mediaId}`

type StartFixtureServerProps = {
  clips: FixtureClips
  mode: FixtureMode
  now?: () => number
  hasMediaPlane?: boolean
  port?: number
}

/**
 * A stand-in raven server on `127.0.0.1`, shaped like `apps/raven/server` (Ruling 1): the
 * PIN and admin locks with their cookies, titles behind the lock, their track list, a
 * sidecar and byte ranges, and a library holding a show, its season and a saga. Each title
 * reports its file's real size, as a download checks the bytes against it. Its logs say
 * which cookies a request carried, never their values, and whether it carried a ticket,
 * never the ticket. `now` is the clock the wrong-try wait and the tickets read.
 *
 * With `hasMediaPlane` on (Ruling 15), the server lists `elsewhere` as its `lan` media origin,
 * answers the probe, and issues tickets behind the lock, timed in epoch milliseconds as the
 * server's `MediaTickets` times them. `port` keeps an earlier fixture's address, as a server
 * that restarts does; 0 takes any free one.
 *
 * Given a `music` clip it also holds a music library: one album whose one track is that file.
 */
export const startFixtureServer = async ({
  clips,
  mode,
  now = Date.now,
  hasMediaPlane = false,
  port = 0,
}: StartFixtureServerProps): Promise<FixtureServer> => {
  if (!isMediaTracks(FIXTURE_TRACKS)) throw new Error('The fixture track list is not a MediaTracks')
  const { titles, media, hasMusic } = await loadTitles({ clips })
  const files = createFileSender()
  const stalls = createStalls()
  const lock = createFixtureLock({
    pin: mode.pin,
    isLocked: mode.isLocked,
    admin: mode.admin,
    now,
  })
  const browsing = createFixtureBrowsing({
    media,
    hasMusic,
    isViewingKept: !!mode.isViewingKept,
    lock,
  })
  const auth = createFixtureAuth({
    accounts: mode.accounts ?? { kind: FIXTURE_ACCOUNT_KINDS.off },
    origin: () => origin,
    now,
    hasTitle: (mediaId) => titles.has(mediaId),
    isHeldBack: lock.isHeldBack,
  })

  type AnswerMediaProps = {
    request: IncomingMessage
    response: ServerResponse
    mediaId: number
    rest: string
    body: string | null
  }

  const answerMedia = ({ request, response, mediaId, rest, body }: AnswerMediaProps) => {
    const title = titles.get(mediaId)
    const missing = `No media ${mediaId}`
    if (title === undefined) return sendJson({ response, status: 404, body: { message: missing } })
    const route = `${request.method ?? ''} ${rest}`
    const isTicketRoute = route === MEDIA_ROUTES.file || route === MEDIA_ROUTES.sidecar
    const ticket = isTicketRoute
      ? auth.checkTicket({ request, response, mediaId })
      : TICKET_CHECKS.none
    if (ticket === TICKET_CHECKS.refused) return
    // An account ticket passes the PIN lock, as the server's media plane lets it.
    if (ticket === TICKET_CHECKS.none && lock.isHeldBack({ request, response, missing })) return
    switch (route) {
      case MEDIA_ROUTES.item:
        return sendJson({ response, status: 200, body: browsing.seen().get(mediaId) })
      case MEDIA_ROUTES.tracks:
        return sendJson({ response, status: 200, body: FIXTURE_TRACKS })
      case MEDIA_ROUTES.sidecar:
        return sendSidecar(response)
      case MEDIA_ROUTES.ticket:
        if (!hasMediaPlane) return sendMissing(response)
        return sendJson({
          response,
          status: 200,
          body: {
            ticket: ticketFor(mediaId),
            expiresAt: now() + MEDIA_TICKET_SECONDS * 1000,
          },
        })
      case MEDIA_ROUTES.file:
        if (mediaId === FIXTURE_MEDIA.redirecting) {
          response.writeHead(302, { location: `${elsewhere.origin}${fileOf(mediaId)}` })
          response.end()
          return
        }
        if (mediaId === FIXTURE_MEDIA.page) {
          response.writeHead(200, { [HEADERS.contentType]: 'text/html; charset=utf-8' })
          response.end(FIXTURE_PAGE)
          return
        }
        return files.send({ request, response, path: title.path, bytes: title.bytes })
      case MEDIA_ROUTES.progress:
        return browsing.answerProgress({ response, mediaId, body })
      case MEDIA_ROUTES.plays:
        return sendEmpty({ response, status: 204 })
      case MEDIA_ROUTES.favourite:
        return browsing.answerFavourite({ response, mediaId, body })
      case MEDIA_ROUTES.markers:
        return sendJson({ response, status: 200, body: markersOf(mediaId) })
      case MEDIA_ROUTES.next:
        return sendJson({
          response,
          status: 200,
          body: nextOf({ media: browsing.seen(), mediaId }),
        })
      default:
        return sendMissing(response)
    }
  }

  type AnswerMediaPlaneProps = {
    request: IncomingMessage
    response: ServerResponse
  }

  /**
   * The media origin: a title's file and sidecar for that title's ticket alone. A browser
   * sends no cookie to another origin, so a cookie here opens nothing.
   */
  const answerMediaPlane = ({ request, response }: AnswerMediaPlaneProps) => {
    if (!hasMediaPlane || request.method !== SERVER_METHODS.get) return sendMissing(response)
    const { pathname, query } = partsOf(request.url ?? '')
    if (pathname === PING_PATH) return sendPing({ response, query })
    const route = MEDIA_PLANE_ROUTE.exec(pathname)
    const mediaId = Number(route?.[1] ?? 0)
    const title = titles.get(mediaId)
    if (route === null || title === undefined) return sendMissing(response)
    // An account ticket opens the title here too, as on the server's own address.
    const ticket =
      query.get(MEDIA_TICKET_PARAM) === ticketFor(mediaId)
        ? TICKET_CHECKS.passed
        : auth.checkTicket({ request, response, mediaId })
    if (ticket === TICKET_CHECKS.refused) return
    if (ticket === TICKET_CHECKS.none) {
      return sendJson({ response, status: 401, body: { message: 'That ticket is not valid.' } })
    }
    if (route[2] !== MEDIA_PLANE_FILE) return sendSidecar(response)
    return files.send({ request, response, path: title.path, bytes: title.bytes })
  }

  type AnswerPlaneListingProps = { request: IncomingMessage; response: ServerResponse }

  // The server's own answers about its media plane: the origins it lists and the probe.
  const answerPlaneListing = ({ request, response }: AnswerPlaneListingProps): boolean => {
    if (request.method !== SERVER_METHODS.get) return false
    const { pathname, query } = partsOf(request.url ?? '')
    if (pathname === API_PATHS.mediaOrigins) {
      const origins = hasMediaPlane ? [{ kind: 'lan', url: elsewhere.origin }] : []
      sendJson({ response, status: 200, body: { origins } })
      return true
    }
    if (pathname !== PING_PATH) return false
    if (!hasMediaPlane) {
      sendMissing(response)
      return true
    }
    sendPing({ response, query })
    return true
  }

  const answer: Serve = ({ request, response, body }) => {
    if (lock.answer({ request, response, body })) return
    if (auth.answerAccounts({ request, response, body })) return
    if (answerPlaneListing({ request, response })) return
    if (browsing.answer({ request, response, body })) return
    const mediaRoute = MEDIA_ROUTE.exec(partsOf(request.url ?? '').pathname)
    if (mediaRoute === null) return sendMissing(response)
    return answerMedia({
      request,
      response,
      mediaId: Number(mediaRoute[1]),
      rest: mediaRoute[2] ?? '',
      body,
    })
  }

  const home = createListener({ serve: answer, stalls })
  const away = createListener({
    stalls,
    serve: ({ request, response }) => {
      const redirected = titles.get(FIXTURE_MEDIA.redirecting)
      if (
        redirected !== undefined &&
        request.method === SERVER_METHODS.get &&
        request.url === fileOf(FIXTURE_MEDIA.redirecting)
      ) {
        return files.send({ request, response, path: redirected.path, bytes: redirected.bytes })
      }
      return answerMediaPlane({ request, response })
    },
  })

  /**
   * Home first: a stored `port` is free again only since the last fixture closed, and a
   * listener taking any free port first could be handed that very one.
   */
  const origin = await listen({ server: home.server, port })
  const elsewhere = {
    origin: await listen({ server: away.server, port: 0 }).catch(async (error: unknown) => {
      await shut(home.server)
      throw error
    }),
    requests: away.requests,
  }

  const disconnect = () => {
    files.stopSlowed()
    home.server.closeAllConnections()
    away.server.closeAllConnections()
  }

  return {
    origin,
    requests: home.requests,
    elsewhere,
    issued: lock.issued,
    issuedTokens: auth.issuedTokens,
    relock: lock.relock,
    setStatus: auth.setStatus,
    showDeviceCode: auth.showDeviceCode,
    approvedDeviceCodes: auth.approvedDeviceCodes,
    throttle: files.throttle,
    stall: stalls.stall,
    disconnect,
    stallFiles: files.stall,
    hang: () => {
      files.stopSlowed()
      stalls.stall({ path: /^/u })
    },
    close: async () => {
      stalls.releaseAll()
      files.unthrottle()
      disconnect()
      await Promise.all([shut(home.server), shut(away.server)])
    },
    reopen: async () => {
      await listen({ server: home.server, port: Number(new URL(origin).port) })
      await listen({ server: away.server, port: Number(new URL(elsewhere.origin).port) })
    },
  }
}

// The web fixture's PIN, which nothing asks for: it locks no library.
const WEB_PIN = '3001'
// A ticket's life on the web's fixture: the server's five minutes.
const WEB_TICKET_MS = 300_000
// An access token's life on the web's fixture, as Supabase's default hour.
const WEB_JWT_SECONDS = 3600

type StartWebFixtureProps = {
  clips: FixtureClips
  hasMediaPlane?: boolean
  // Whether it keeps what is watched (`FixtureMode.isViewingKept`); it forgets when left out.
  isViewingKept?: boolean
}

/**
 * The server Raven's web pages run against: accounts on, the fixture's account approved,
 * no library locked. With `hasMediaPlane` it lists its media origin too.
 */
export const startWebFixture = ({
  clips,
  hasMediaPlane = false,
  isViewingKept = false,
}: StartWebFixtureProps): Promise<FixtureServer> =>
  startFixtureServer({
    clips,
    mode: {
      pin: WEB_PIN,
      isLocked: false,
      admin: { kind: FIXTURE_ADMIN_KINDS.off },
      accounts: {
        kind: FIXTURE_ACCOUNT_KINDS.ready,
        status: MEMBER_STATUSES.approved,
        ticketMs: WEB_TICKET_MS,
        jwtSeconds: WEB_JWT_SECONDS,
      },
      isViewingKept,
    },
    hasMediaPlane,
  })
