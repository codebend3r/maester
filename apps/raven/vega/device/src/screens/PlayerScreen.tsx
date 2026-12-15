import {
  type HandedSource,
  type MediaItem,
  type PlaybackPlan,
  SESSION_EVENTS,
  SESSION_PHASES,
  initialSession,
  modeOf,
  resumeAtFor,
  sessionReducer,
} from '@raven/core'
import { KeplerVideoSurfaceView, VideoPlayer } from '@amazon-devices/react-native-w3cmedia'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useReducer, useRef } from 'react'
import { StyleSheet, useTVEventHandler, View } from 'react-native'

import { QueryBody } from '@/components/QueryBody'
import { Message } from '@/components/StatusViews'
import { VEGA_COPY } from '@/copy'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { planFor } from '@/playback/plan'
import { PROGRESS_EVERY_MS, remoteAnswerOf } from '@/player/remote'
import { sourceFor } from '@/player/sources'
import { usePlaybackSettings } from '@/queries/queries'
import { type Api, api } from '@/server/server'
import { COLOURS } from '@/theme/tokens'

type SurfaceProps = { media: MediaItem; plan: PlaybackPlan }

type SaveProgressProps = { media: MediaItem; position: number }

const saveProgress = ({ media, position }: SaveProgressProps): Promise<void> =>
  api.saveProgress({ id: media.id, position, audio: null }).catch(() => undefined)

// The `VideoPlayer` events the player listens for.
const VIDEO_EVENTS = {
  loadedMetadata: 'loadedmetadata',
  error: 'error',
  playing: 'playing',
  pause: 'pause',
} as const

/**
 * The video on Vega's own surface: `VideoPlayer` decodes, `KeplerVideoSurfaceView` shows it.
 * Each way on the plan's ladder gets a player of its own; one that fails hands over to the next
 * way down, and the last one's failure says so. Playback starts where the video last stopped.
 * As the device app's player does, nothing is saved until frames flow, so a way that never
 * played leaves the resume spot alone; then the play is counted once, and the spot is saved
 * every ten seconds, on a pause and as the screen closes, after which every answer is read again.
 */
const PlayerSurface = ({ media, plan }: SurfaceProps) => {
  const player = useRef<VideoPlayer | null>(null)
  const surface = useRef<string | null>(null)
  // The way being tried, as a step down the plan's ladder, core's as every Raven walks it.
  const [session, dispatch] = useReducer(
    sessionReducer<HandedSource>,
    { modes: plan.modes, at: 0, audio: null, problems: [] },
    initialSession<HandedSource>,
  )
  const hasNoWay = session.phase === SESSION_PHASES.failed
  const attempt = hasNoWay ? null : session.attempt
  const mode = modeOf(session)
  const isPlayCounted = useRef(false)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (mode === null || attempt === null) return undefined
    const video = new VideoPlayer()
    const start = resumeAtFor({ at: 0, media })
    // An error event and a failed start may both come; the ladder takes one step for this attempt.
    const stepDown = () => dispatch({ type: SESSION_EVENTS.failed, attempt, at: 0 })
    video.addEventListener(VIDEO_EVENTS.loadedMetadata, () => {
      if (start > 0) video.currentTime = start
    })
    video.addEventListener(VIDEO_EVENTS.error, stepDown)
    let hasPlayed = false
    const save = () =>
      hasPlayed ? saveProgress({ media, position: video.currentTime }) : Promise.resolve()
    video.addEventListener(VIDEO_EVENTS.playing, () => {
      hasPlayed = true
      dispatch({ type: SESSION_EVENTS.loaded, attempt })
      if (isPlayCounted.current) return
      isPlayCounted.current = true
      void api.recordPlay(media.id).catch(() => undefined)
    })
    video.addEventListener(VIDEO_EVENTS.pause, () => void save())
    player.current = video
    const opened = video
      .initialize()
      .then(() => {
        if (surface.current !== null) video.setSurfaceHandle(surface.current)
        video.src = sourceFor({ api, media, mode })
        dispatch({ type: SESSION_EVENTS.sourced, attempt, outcome: { ok: true } })
        return video.play()
      })
      .catch(stepDown)
    const progress = setInterval(() => void save(), PROGRESS_EVERY_MS)
    return () => {
      clearInterval(progress)
      player.current = null
      void opened
        .then(save)
        .then(() => queryClient.invalidateQueries())
        .then(() => video.deinitialize())
        .catch(() => undefined)
    }
  }, [media, queryClient, mode, attempt])

  useTVEventHandler(({ eventType, eventKeyAction }) => {
    const video = player.current
    // A press reports going down and coming up; only the release acts.
    if (video === null || eventKeyAction === 0) return
    remoteAnswerOf(eventType)(video)
  })

  return (
    <View style={styles.root}>
      <KeplerVideoSurfaceView
        style={styles.surface}
        scalingmode="fit"
        onSurfaceViewCreated={(handle) => {
          surface.current = handle
          player.current?.setSurfaceHandle(handle)
        }}
        onSurfaceViewDestroyed={(handle) => {
          surface.current = null
          player.current?.clearSurfaceHandle(handle)
        }}
      />
      {hasNoWay && (
        <Message
          message={plan.modes.length > 0 ? VEGA_COPY.playbackFailed : VEGA_COPY.noWayToPlay}
        />
      )}
    </View>
  )
}

type PlayerReadyProps = {
  media: MediaItem
  settings: Awaited<ReturnType<Api['getPlaybackSettings']>>
}

// The plan is made once per answer, since the player starts over whenever its ladder changes.
const PlayerReady = ({ media, settings }: PlayerReadyProps) => {
  const plan = useMemo(() => planFor({ media, policy: settings.settings }), [media, settings])
  return <PlayerSurface media={media} plan={plan} />
}

type PlayerScreenProps = { screen: Screen<typeof SCREEN_KINDS.player> }

// The player, once the server's playback policy says which ways it allows.
export const PlayerScreen = ({ screen }: PlayerScreenProps) => {
  const settings = usePlaybackSettings()
  return (
    <QueryBody query={settings}>
      {settings.data !== undefined && <PlayerReady media={screen.media} settings={settings.data} />}
    </QueryBody>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLOURS.black },
  surface: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
})
