import {
  type Account,
  AUTH_CONFIG_STATES,
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  type ApiClient,
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_PLAYBACK_SETTINGS,
  DEFAULT_REMOTE_ACCESS_SETTINGS,
  ENCODER_KINDS,
  MEMBER_STATUSES,
  type PlaybackSettingsState,
  REMOTE_ACCESS_STATES,
  type RemoteAccessState,
  type Library,
  SCROBBLE_SERVICES,
  SCROBBLING_PATHS,
  type ScrobbleStatus,
  createApiClient,
  isPlaybackSettingsChange,
  isRemoteAccessChange,
} from '@raven/core'
import type { AppServer } from '@raven/native/headless'
import {
  type HeardRequest,
  NOT_FOUND,
  STATUSES,
  pathWithId,
  responseOf,
} from '@raven/native/testing'

import { FILMS, NAS, SERIES } from '@/test/homeServer'

// The account signed in on the device in these tests.
export const SIGNED_IN = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: Date.now() + 3_600_000,
  userId: '6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  email: 'owner@raven.test',
}

// The owner, as `GET /api/me` names the signed-in account.
export const OWNER: Account = {
  id: SIGNED_IN.userId,
  email: SIGNED_IN.email,
  status: MEMBER_STATUSES.approved,
  isOwner: true,
}

// A member waiting for the owner's approval.
export const WAITING: Account = {
  id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
  email: 'friend@raven.test',
  status: MEMBER_STATUSES.pending,
  isOwner: false,
}

// When `WAITING` signed up, as the owner's list says.
export const WAITING_SIGNED_UP_AT = '2026-11-28T14:04:00+00:00'

// The server's playback settings as a fresh install has them.
export const PLAYBACK: PlaybackSettingsState = {
  settings: DEFAULT_PLAYBACK_SETTINGS,
  effective: { encoder: ENCODER_KINDS.software, tonemapAvailable: true },
}

// Remote access as a server has it before its owner turns it on.
export const REMOTE_ACCESS: RemoteAccessState = {
  settings: DEFAULT_REMOTE_ACCESS_SETTINGS,
  privateAddress: '192.168.1.20',
  publicOrigin: null,
  status: { state: REMOTE_ACCESS_STATES.disabled },
}

const { get, put, post, delete: remove } = HTTP_METHODS

// The services as an account that linked none has them, Last.fm's keys missing.
export const UNLINKED: ScrobbleStatus[] = [
  { service: SCROBBLE_SERVICES.listenBrainz, isAvailable: true, username: null },
  { service: SCROBBLE_SERVICES.lastFm, isAvailable: false, username: null },
]

// The same once ListenBrainz is linked.
export const LISTEN_BRAINZ_LINKED: ScrobbleStatus[] = UNLINKED.map((status) =>
  status.service === SCROBBLE_SERVICES.listenBrainz ? { ...status, username: 'ada_99' } : status,
)

// Last.fm's sign-in page, as the server names it.
export const LAST_FM_PAGE = 'https://www.last.fm/api/auth?token=test'

// What the test server holds, read at each request, so a test can change it as it goes.
export type AdminServerState = {
  // Who `GET /api/me` says is signed in.
  account: Account
  playback: PlaybackSettingsState
  // Every request the server heard, in order.
  heard: HeardRequest[]
  // Remote access as the server holds it; left out, off.
  remoteAccess?: RemoteAccessState
  // The libraries and what runs over them; left out, Films and Series at rest.
  libraries?: Library[]
  // The services the account scrobbles to; left out, none linked.
  scrobbling?: ScrobbleStatus[]
  // The address `GET /api/auth/config` names for a suspended account; left out, as an older server does.
  adminEmail?: string
}

const bodyOf = (body: string | undefined): unknown =>
  body === undefined ? undefined : JSON.parse(body)

/**
 * A client for `NAS` as its owner's settings answer: the account, the server's playback and
 * display settings, Remote Access, scrobbling, the two libraries and the members, with a playback or
 * Remote Access change answered as the server would.
 */
export const adminApi =
  (state: AdminServerState) =>
  (server: AppServer = NAS): ApiClient =>
    createApiClient({
      baseUrl: server.origin,
      fetch: async (url, init = {}) => {
        const method = init.method ?? get
        const path = url.replace(server.origin, '')
        const body = bodyOf(init.body)
        state.heard.push({ method, path, body })
        const isPlaybackSave = method === put && path === APP_CLIENT_CALLS.setPlaybackSettings.path
        if (isPlaybackSave && isPlaybackSettingsChange(body))
          state.playback = {
            ...state.playback,
            settings: { ...state.playback.settings, ...body },
          }
        const isRemoteSave = method === put && path === APP_CLIENT_CALLS.setRemoteAccess.path
        const remoteAccess = state.remoteAccess ?? REMOTE_ACCESS
        if (isRemoteSave && isRemoteAccessChange(body))
          state.remoteAccess = {
            ...remoteAccess,
            settings: { ...remoteAccess.settings, ...body },
          }
        const answers: Record<string, unknown> = {
          [`${get} ${APP_CLIENT_CALLS.getMe.path}`]: state.account,
          [`${get} ${APP_CLIENT_CALLS.getAuthConfig.path}`]: {
            state: AUTH_CONFIG_STATES.off,
            adminEmail: state.adminEmail,
          },
          [`${get} ${APP_CLIENT_CALLS.getPlaybackSettings.path}`]: state.playback,
          [`${put} ${APP_CLIENT_CALLS.setPlaybackSettings.path}`]: state.playback,
          [`${get} ${APP_CLIENT_CALLS.getDisplaySettings.path}`]: DEFAULT_DISPLAY_SETTINGS,
          [`${put} ${APP_CLIENT_CALLS.setDisplaySettings.path}`]: DEFAULT_DISPLAY_SETTINGS,
          [`${get} ${APP_CLIENT_CALLS.getRemoteAccess.path}`]: state.remoteAccess ?? REMOTE_ACCESS,
          [`${put} ${APP_CLIENT_CALLS.setRemoteAccess.path}`]: state.remoteAccess,
          [`${get} ${APP_CLIENT_CALLS.listLibraries.path}`]: state.libraries ?? [FILMS, SERIES],
          [`${get} ${APP_CLIENT_CALLS.getScrobbling.path}`]: state.scrobbling ?? UNLINKED,
          [`${put} ${APP_CLIENT_CALLS.linkListenBrainz.path}`]: LISTEN_BRAINZ_LINKED,
          [`${remove} ${SCROBBLING_PATHS.root}/${SCROBBLE_SERVICES.listenBrainz}`]: UNLINKED,
          [`${post} ${APP_CLIENT_CALLS.startLastFm.path}`]: { url: LAST_FM_PAGE },
          [`${post} ${pathWithId({ path: APP_CLIENT_CALLS.quickScanLibrary.path, id: FILMS.id })}`]:
            FILMS,
          [`${get} ${APP_CLIENT_CALLS.listMembers.path}?pageSize=100&pageOffset=0`]: [
            OWNER,
            { ...WAITING, signedUpAt: WAITING_SIGNED_UP_AT },
          ],
        }
        const answer = answers[`${method} ${path}`]
        return responseOf(answer === undefined ? NOT_FOUND : { status: STATUSES.ok, body: answer })
      },
    })
