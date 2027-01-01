import {
  type MediaItem,
  type PlaybackSettings,
  SESSION_EVENTS,
  SESSION_PHASES,
  initialSession,
  modeOf,
  resumeAtFor,
  sessionReducer,
} from '@raven/core'
import { KeplerVideoSurfaceView, VideoPlayer } from '@amazon-devices/react-native-w3cmedia'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useReducer, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { PlayerOverlay } from '@/components/PlayerOverlay'
import { QueryBody } from '@/components/QueryBody'
import { Message } from '@/components/StatusViews'
import { VEGA_COPY } from '@/copy'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { type PlaybackPrefs, type VegaPlan, planFor, wayOf } from '@/playback/plan'
import { type GrantedAccess, readMediaAccess } from '@/player/mediaAccess'
import { PROGRESS_EVERY_MS } from '@/player/remote'
import { sourceFor } from '@/player/sources'
import { vegaWarmUps } from '@/player/warmUp'
import { usePlaybackPrefs } from '@/prefs/prefs'
import { usePlaybackSettings } from '@/queries/queries'
import { api } from '@/server/server'
import { COLOURS } from '@/theme/tokens'

type SurfaceProps = { media: MediaItem; settings: PlaybackSettings; prefs: PlaybackPrefs }

type SaveProgressProps = { media: MediaItem; position: number }

const saveProgress = ({ media, position }: SaveProgressProps): Promise<void> =>
  api.saveProgress({ id: media.id, position, audio: null }).catch(() => undefined)

// The `VideoPlayer` events the player listens for.
const VIDEO_EVENTS = {
  loadedMetadata: 'loadedmetadata',
  error: 'error',
  playing: 'playing',
  pause: 'pause',
  ended: 'ended',
} as const

// Why a plan with no way to play has none: this TV's own Settings, or what the TV and the server can do.
const noWayWordsOf = ({ isHeldBackHere }: VegaPlan): string =>
  isHeldBackHere ? VEGA_COPY.heldBackHere : VEGA_COPY.noWayToPlay

/**
 * The video on Vega's own surface: `VideoPlayer` decodes, `KeplerVideoSurfaceView` shows it.
 * Each way on the plan's ladder gets a player of its own; one that fails hands over to the next
 * way down, and the last one's failure says so. Playback starts where the video last stopped.
 * As the device app's player does, nothing is saved until frames flow, so a way that never
 * played leaves the resume spot alone; then the play is counted once, and the spot is saved
 * every ten seconds, on a pause and as the screen closes, after which every answer is read again.
 * What is drawn over the video, and the remote, are `PlayerOverlay`'s once the video has loaded.
 */
const PlayerSurface = ({ media, settings, prefs }: SurfaceProps) => {
  // Made once a video: another answer from the server while it plays must not start it over.
  const [plan] = useState(() => planFor({ media, settings, prefs }))
  const player = useRef<VideoPlayer | null>(null)
  // The same player once it has loaded and stands at its spot: a seek before then would lose the spot.
  const [loaded, setLoaded] = useState<VideoPlayer | null>(null)
  const surface = useRef<string | null>(null)
  // The way being tried, as a step down the plan's ladder, core's as every Raven walks it.
  const [session, dispatch] = useReducer(
    sessionReducer<GrantedAccess>,
    { modes: plan.modes, at: 0, audio: null, problems: [] },
    initialSession<GrantedAccess>,
  )
  const hasNoWay = session.phase === SESSION_PHASES.failed
  const attempt = hasNoWay ? null : session.attempt
  const mode = modeOf(session)
  const isPlayCounted = useRef(false)
  const queryClient = useQueryClient()
  const [hasEnded, setHasEnded] = useState(false)

  useEffect(() => {
    if (mode === null || attempt === null) return undefined
    const video = new VideoPlayer()
    const start = resumeAtFor({ at: 0, media })
    const way = wayOf({ plan, mode })
    // An error event and a failed start may both come; the ladder takes one step for this attempt.
    const stepDown = () => dispatch({ type: SESSION_EVENTS.failed, attempt, at: 0 })
    video.addEventListener(VIDEO_EVENTS.loadedMetadata, () => {
      if (start > 0) video.currentTime = start
      setLoaded(video)
    })
    video.addEventListener(VIDEO_EVENTS.error, stepDown)
    let hasPlayed = false
    let isClosed = false
    const save = () =>
      hasPlayed ? saveProgress({ media, position: video.currentTime }) : Promise.resolve()
    video.addEventListener(VIDEO_EVENTS.playing, () => {
      hasPlayed = true
      // A video that had ended plays again once the remote goes back in it.
      setHasEnded(false)
      dispatch({ type: SESSION_EVENTS.loaded, attempt })
      if (isPlayCounted.current) return
      isPlayCounted.current = true
      void api.recordPlay(media.id).catch(() => undefined)
    })
    video.addEventListener(VIDEO_EVENTS.pause, () => void save())
    video.addEventListener(VIDEO_EVENTS.ended, () => setHasEnded(true))
    player.current = video
    const opened = Promise.all([readMediaAccess(media.id), video.initialize()])
      .then(([read]) => {
        // Back may come before the ticket does, and a closed player never starts.
        if (isClosed) return undefined
        if (!read.ok) {
          dispatch({ type: SESSION_EVENTS.sourced, attempt, outcome: read })
          return undefined
        }
        if (surface.current !== null) video.setSurfaceHandle(surface.current)
        video.src = sourceFor({
          api,
          media,
          ...way,
          start,
          access: read.access,
          warm: vegaWarmUps.claimOf({ media, ...way, start }),
        })
        dispatch({ type: SESSION_EVENTS.sourced, attempt, outcome: read })
        return video.play()
      })
      .catch(stepDown)
    const progress = setInterval(() => void save(), PROGRESS_EVERY_MS)
    return () => {
      isClosed = true
      clearInterval(progress)
      player.current = null
      setLoaded(null)
      void opened
        .then(save)
        .then(() => queryClient.invalidateQueries())
        .then(() => video.deinitialize())
        .catch(() => undefined)
    }
  }, [media, plan, queryClient, mode, attempt])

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
      {loaded !== null && <PlayerOverlay hasEnded={hasEnded} media={media} video={loaded} />}
      {session.phase === SESSION_PHASES.refused && <Message message={session.refusal.message} />}
      {hasNoWay && (
        <Message message={plan.modes.length > 0 ? VEGA_COPY.playbackFailed : noWayWordsOf(plan)} />
      )}
    </View>
  )
}

type PlayerScreenProps = { screen: Screen<typeof SCREEN_KINDS.player> }

/**
 * The player, once the server's playback policy says which ways it allows. A next video in its
 * place gets a surface of its own, its ladder walked afresh.
 */
export const PlayerScreen = ({ screen: { media } }: PlayerScreenProps) => {
  const playback = usePlaybackSettings()
  const prefs = usePlaybackPrefs()
  return (
    <QueryBody query={playback}>
      {playback.data !== undefined && (
        <PlayerSurface
          key={media.id}
          media={media}
          settings={playback.data.settings}
          prefs={prefs}
        />
      )}
    </QueryBody>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLOURS.black },
  surface: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
})
