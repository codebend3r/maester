import {
  type Account,
  type ApiClient,
  type LiveStream,
  MEMBER_STATUSES,
  PLAYBACK_MODES,
  STREAM_PURPOSES,
  STREAMING_COPY,
} from '@raven/core'

import { BUSBOYS, NIGHT_TRAIN } from '@/test/homeServer'

type StreamOfProps = Pick<LiveStream, 'id' | 'viewer' | 'device' | 'media'>

const streamOf = (told: StreamOfProps): LiveStream => ({
  ...told,
  purpose: STREAM_PURPOSES.play,
  libraryName: 'Films',
  mode: PLAYBACK_MODES.direct,
  browser: 'Raven',
  address: '203.0.113.9',
  startedAt: '2026-12-24T18:00:00.000Z',
  lastSeenAt: '2026-12-24T18:10:00.000Z',
  position: 30,
  audio: null,
  sendRate: null,
  quality: null,
})

// Two people on three screens: Mara on two, Theo on one.
export const MARAS_TV = streamOf({
  id: 'maras-tv',
  viewer: 'mara@example.com',
  device: 'Apple TV',
  media: NIGHT_TRAIN,
})
export const MARAS_PHONE = streamOf({
  id: 'maras-phone',
  viewer: 'mara@example.com',
  device: 'iPhone',
  media: BUSBOYS,
})
export const THEOS_IPAD = streamOf({
  id: 'theos-ipad',
  viewer: 'theo@example.com',
  device: 'iPad',
  media: NIGHT_TRAIN,
})

type StopNameOfProps = Pick<LiveStream, 'media' | 'device' | 'browser'>

// What a stream's Stop is called aloud.
export const stopNameOf = ({ media, device, browser }: StopNameOfProps): string =>
  STREAMING_COPY.stopStream({ title: media.item?.title ?? media.title, device, browser })

type StreamsServerProps = { isOwner: boolean; streams: readonly LiveStream[] }

type StreamsServer = {
  // What it answers with now, for a test to change.
  streams: readonly LiveStream[]
  // How often it was asked who is streaming, and what it was asked to stop.
  asked: number
  stopped: readonly string[]
  // Why it will not stop a stream, if it will not.
  refusal: string | null
  calls: Pick<ApiClient, 'getMe' | 'listLiveStreams' | 'stopStream'>
}

// A server with streams on it, and the signed-in account as its owner or as a member, for a test's `homeApi` to answer with.
export const streamsServer = ({ isOwner, streams }: StreamsServerProps): StreamsServer => {
  const account: Account = {
    id: '11111111-2222-4333-8444-555555555555',
    email: 'viewer@example.com',
    status: MEMBER_STATUSES.approved,
    isOwner,
  }
  const server: StreamsServer = {
    streams,
    asked: 0,
    stopped: [],
    refusal: null,
    calls: {
      getMe: async () => account,
      listLiveStreams: async () => {
        server.asked += 1
        return [...server.streams]
      },
      stopStream: async (id) => {
        if (server.refusal !== null) throw new Error(server.refusal)
        server.stopped = [...server.stopped, id]
        server.streams = server.streams.filter((stream) => stream.id !== id)
      },
    },
  }
  return server
}

type CallsNowProps = { serverNow: () => StreamsServer }

/**
 * The calls of whichever server a test has set by the time each is made: the app keeps one client
 * a server, so a test's own server would otherwise go on answering the tests after it.
 */
export const callsNowOf = ({ serverNow }: CallsNowProps): StreamsServer['calls'] => ({
  getMe: () => serverNow().calls.getMe(),
  listLiveStreams: () => serverNow().calls.listLiveStreams(),
  stopStream: (id) => serverNow().calls.stopStream(id),
})
