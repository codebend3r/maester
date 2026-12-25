import {
  PLAYER_ACTIONS,
  PLAYER_SOURCE_KINDS,
  SEEK_EDGES,
  nextPlayRepeat,
  playingAudio,
} from '@raven/core'
import { type ReactNode, type SyntheticEvent, useRef, useState } from 'react'
import { BarCardView, barCardOf, skipActionOf } from '@/player/BarCard'
import { Bezel, HOLD_LOOKS, HoldMark } from '@/player/Bezel'
import { Controls } from '@/player/Controls'
import {
  ENGINE_KINDS,
  type EngineHandle,
  type PlaybackFile,
  useSkipIntro,
  classNames,
  usePlayerPrefs,
  useHostServices,
} from '@raven/ui/headless'
import { type EngineOf, Icon } from '@raven/ui'
import { PLAYER_ACTIONS_COPY } from '@/player/copy'
import { type MenuSection, isMenuSection } from '@/player/menus'
import {
  audioPillLabel,
  playingChannels,
  endsAtLabel,
  qualityLabel,
  subtitlePillLabel,
} from '@/player/playbackFacts'
import styles from '@/player/Player.module.scss'
import { PlaybackInfo } from '@/player/PlaybackInfo'
import { PlayerHeader } from '@/player/PlayerHeader'
import type { Handoff } from '@raven/ui/headless'
import type { PlayChoices } from '@/player/playChoices'
import { Preloader } from '@/player/Preloader'
import type { Rendition } from '@/player/rendition'
import { PLAY_REPEAT_ICONS } from '@/lib/playRepeat'
import { SettingsMenu } from '@/player/SettingsMenu'
import { ShortcutsDialog } from '@/player/ShortcutsDialog'
import { ShortcutsTip } from '@/player/ShortcutsTip'
import { useHostChromeSync } from '@/player/useHostChromeSync'
import { useHtmlEngine } from '@/player/useHtmlEngine'
import type { PlaybackFailure, StepDown } from '@/player/usePlaybackLadder'
import { OVERLAYS, type Overlay, usePlayerActions } from '@/player/usePlayerActions'
import { useRepeat, useRepeatCountdown } from '@/player/useRepeat'
import { useResumeNotice } from '@/player/useResumeNotice'
import { useShortcutsTip } from '@/player/useShortcutsTip'
import { type Fullscreen, useBezel, useFullscreen, useIdle, useNow } from '@/player/useStageChrome'
import { useQueueMoves } from '@/player/useQueueMoves'
import { useStageKeys } from '@/player/useStageKeys'
import { useTouchGestures } from '@/player/useTouchGestures'
import type { TrackSelection } from '@raven/ui'
import { useUpNext } from '@/player/useUpNext'
import { useWatchProgress } from '@/player/useWatchProgress'
import type { Delivery } from '@/player/streamSource'

// "Ends at" names a minute, so a step of 15 seconds keeps it true.
const ENDS_AT_STEP_MS = 15_000

// The play mark over a paused picture.
const PAUSED_ICON_SIZE = 40

export type StageProps = {
  engine: EngineOf<typeof ENGINE_KINDS.html>
  onBack: () => void
  rendition: Rendition
  selection: TrackSelection
  onFailure: (failure: PlaybackFailure) => void
  // The connection cannot carry the converted stream as fast as it plays; null where nothing converts.
  onSlow: ((delivery: Delivery) => void) | null
  steppedDown: StepDown | null
  choices: PlayChoices | null
  // What the picture needs said over it as it plays.
  notice: ReactNode
}

export const Stage = ({
  engine,
  onBack,
  rendition,
  selection,
  onFailure,
  onSlow,
  steppedDown,
  choices,
  notice,
}: StageProps) => {
  const fullscreen = useFullscreen()
  const html = useHtmlEngine({
    source: engine.source,
    rendition,
    selection,
    onFailure,
    onSlow,
    toggleFullscreen: fullscreen.toggle,
  })
  const source = engine.source
  return (
    <PlayerChrome
      engine={html}
      onBack={onBack}
      rendition={rendition}
      fullscreen={fullscreen}
      file={source.kind === PLAYER_SOURCE_KINDS.server ? source : null}
      steppedDown={steppedDown}
      choices={choices}
      notice={notice}
    />
  )
}

type PlayerChromeProps = {
  engine: EngineHandle
  onBack: () => void
  rendition: Rendition
  fullscreen: Fullscreen
  // The library file playing, for the line under the title and Playback info; null for a local file.
  file: PlaybackFile | null
  // Why the picture dropped to a transcode, when the connection is the reason.
  steppedDown: StepDown | null
  // The ways to play this file and the viewer's pick among them; null where there is one.
  choices: PlayChoices | null
  // What the engine's host needs said over the picture as it plays, beside the keyboard tip.
  notice: ReactNode
}

/**
 * Shared controls consume only the engine handle, never the picture's DOM:
 * the top bar with the way back, the title and what is playing, the bar at
 * the bottom, and the menus and dialogs over the picture.
 */
export const PlayerChrome = ({
  engine,
  onBack,
  rendition,
  fullscreen,
  file,
  steppedDown,
  choices,
  notice,
}: PlayerChromeProps) => {
  const { mode, quality } = rendition
  const resumeAt = useHostServices((services) => services.title.resumeAt)
  const markers = useHostServices((services) => services.title.markers)
  const hostActions = useHostServices((services) => services.hostActions)
  const chrome = useHostServices((services) => services.chrome)
  const isVolumeFixed = useHostServices((services) => services.isVolumeFixed)
  const handoff = useHostServices((services) => services.handoff)
  const media = file?.media ?? null
  const { state, duration, actions, selection } = engine
  const seek = actions.seek
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDialogElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const volume = usePlayerPrefs((prefs) => prefs.volume)
  const isMuted = usePlayerPrefs((prefs) => prefs.muted)
  useWatchProgress({
    state,
    position: engine.position,
    duration,
    audio: selection.audio ?? selection.tracks?.defaultAudio ?? null,
  })
  const { bezel, isFlashing, flash } = useBezel()
  const { repeat, setRepeat, isRepeating } = useRepeat({
    hasEnded: state.ended,
    restart: actions.restart,
    onRestarted: (setting) =>
      flash({ icon: PLAY_REPEAT_ICONS[setting], text: PLAYER_ACTIONS_COPY.playingAgain }),
  })
  const upNext = useUpNext({
    hasEnded: state.ended,
    isRepeating,
    time: state.time,
    duration,
    credits: markers?.credits ?? null,
    seek,
  })
  const moves = useQueueMoves()
  const intro = useSkipIntro({ time: state.time, intro: markers?.intro ?? null, seek })
  const skipAction = skipActionOf({
    undo: intro.undo,
    skipIntro: intro.isInside ? intro.skip : null,
    skipCredits: upNext.skipCredits,
  })
  const barCard = barCardOf({ isCardShown: upNext.isCardShown, next: upNext.next, skipAction })
  const setAutoplay = usePlayerPrefs((prefs) => prefs.setAutoplay)
  const now = useNow(ENDS_AT_STEP_MS)
  // Nothing holds the controls past this: not a pause, an open menu or a focused button.
  const lingerSeconds = usePlayerPrefs((prefs) => prefs.controlsLingerSeconds)
  const idle = useIdle(lingerSeconds * 1_000)
  const [overlay, setOverlay] = useState<Overlay>(OVERLAYS.none)
  // Apart from the overlay: it stays open over the video, menus and all.
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const resume = useResumeNotice(resumeAt)

  const shortcutsTip = useShortcutsTip({
    isPlaying: !state.paused,
    isListOpen: overlay === OVERLAYS.shortcuts,
  })

  const closeMenu = () => {
    setOverlay(OVERLAYS.none)
    menuButton.current?.focus()
  }

  const toggleMenu = (section: MenuSection) =>
    overlay === section ? closeMenu() : setOverlay(section)

  const showInfo = () => {
    closeMenu()
    // The panel opens where the resume notice sits, over its Start over.
    resume.dismiss()
    setIsInfoOpen(true)
  }

  const closeInfo = () => {
    setIsInfoOpen(false)
    engine.focusSurface()
  }

  const controls = usePlayerActions({
    engine,
    flash,
    toggleFullscreen: fullscreen.toggle,
    overlay,
    setOverlay,
    closeMenu,
    closeInfo: isInfoOpen ? closeInfo : null,
    leave: onBack,
    repeat,
    setRepeat,
  })

  // A finger's taps climb the same ladder as the keys and the buttons: all three are `act`'s skip.
  const gestures = useTouchGestures({
    engine,
    onSkip: (direction) => controls.act({ type: PLAYER_ACTIONS.skip, direction }),
    onTap: controls.togglePlay,
  })

  useStageKeys({
    root,
    overlay,
    canShowStats: actions.toggleStats !== null,
    hostActions,
    wake: idle.wake,
    act: controls.act,
  })

  // A press outside the open menu closes it, as a popover should.
  const onStagePointerDown = (event: SyntheticEvent) => {
    idle.wake()
    const target = event.target
    if (!isMenuSection(overlay) || !(target instanceof Node)) return
    const isInMenu = menu.current?.contains(target) ?? false
    if (isInMenu || (menuButton.current?.contains(target) ?? false)) return
    setOverlay(OVERLAYS.none)
  }

  const handOff = (to: Handoff) => {
    actions.pause()
    to.run(engine.position.current)
    closeMenu()
  }

  const startOver = () => {
    actions.restart()
    resume.dismiss()
    engine.focusSurface()
  }

  /**
   * The up next card keeps the controls up, so it and the ring it fills can be
   * seen, and so does an intro's first seconds, so Skip intro is.
   */
  const isChromeShown = idle.isActive || upNext.isCardShown || intro.isPrompting
  const chapterStarts = markers?.chapters.map(({ start }) => start) ?? []
  const audioPlaying = {
    mode,
    tracks: selection.tracks,
    audio: selection.audio,
    shouldPlayPickedAudio: selection.shouldPlayPickedAudio,
  }

  /**
   * The scrubber and the clock keep what they showed while the controls are
   * hidden, so a quiet page changes nothing in the DOM. Adjusting state during
   * render is React's way to derive this from the previous render.
   */
  const [held, setHeld] = useState({ time: state.time, buffered: state.buffered })
  if (isChromeShown && (held.time !== state.time || held.buffered !== state.buffered)) {
    setHeld({ time: state.time, buffered: state.buffered })
  }

  // Off the held clock, so the ring too stands still while the controls are hidden.
  const repeatCountdown = useRepeatCountdown({ isRepeating, time: held.time, duration })

  useHostChromeSync({ chrome, isShown: isChromeShown, repeat })

  return (
    <div
      ref={root}
      className={classNames([styles.stage, !isChromeShown && styles.idle])}
      {...gestures.handlers}
      onPointerMove={(event) => {
        idle.wake()
        gestures.onPointerMove(event)
      }}
      onPointerDown={(event) => {
        onStagePointerDown(event)
        gestures.onPointerDown(event)
      }}
    >
      {engine.surface}
      {engine.subtitles.overlay?.(isChromeShown) ?? null}
      {/* A skip waits for data while its flash shows: one thing at a time in the middle. */}
      {state.waiting && !isFlashing && <Preloader />}
      {state.paused && !state.waiting && isChromeShown && gestures.hold === null && (
        // The picture under it takes the click; this only says a click will play.
        <span className={styles.paused} aria-hidden="true">
          <Icon name="play" size={PAUSED_ICON_SIZE} />
        </span>
      )}
      {!!bezel && isFlashing && <Bezel key={bezel.id} bezel={bezel} />}
      {gestures.hold !== null && <HoldMark side={gestures.hold} />}
      <p className="visually-hidden" aria-live="polite">
        {gestures.hold === null ? (bezel?.text ?? null) : HOLD_LOOKS[gestures.hold].label}
      </p>
      <PlayerHeader
        isShown={isChromeShown}
        media={media}
        rendition={rendition}
        channels={playingChannels(audioPlaying)}
        duration={duration}
        resumedAt={resume.resumedAt}
        onBack={onBack}
        onStartOver={startOver}
      />
      <Controls
        isShown={isChromeShown}
        isPaused={state.paused}
        time={held.time}
        duration={duration}
        buffered={held.buffered}
        chapters={chapterStarts}
        volume={volume}
        isMuted={isMuted}
        isVolumeFixed={isVolumeFixed}
        isFullscreen={fullscreen.isFullscreen}
        hasSubtitlesOn={selection.subtitle != null}
        menuValues={{
          subtitles: subtitlePillLabel(selection.subtitle),
          audio: audioPillLabel(audioPlaying),
          playback: qualityLabel({ media, mode, quality }),
        }}
        menuOpen={isMenuSection(overlay) ? overlay : false}
        settingsButton={menuButton}
        previous={moves.previous?.label ?? null}
        hasQueue={moves.queue !== null}
        upNext={upNext.next?.label ?? null}
        countdown={upNext.countdown}
        repeat={repeat}
        repeatCountdown={repeatCountdown}
        card={
          barCard && (
            <BarCardView card={barCard} upNext={upNext} focusSurface={engine.focusSurface} />
          )
        }
        endsAt={endsAtLabel({ now, time: held.time, duration, rate: state.rate })}
        onRestart={() => controls.act({ type: PLAYER_ACTIONS.seekToEdge, edge: SEEK_EDGES.start })}
        onPrevious={moves.playPrevious}
        onNext={upNext.playNext}
        onTogglePlay={controls.togglePlay}
        onSeek={seek}
        onSkip={(direction) => controls.act({ type: PLAYER_ACTIONS.skip, direction })}
        onVolume={controls.changeVolume}
        onToggleMute={controls.toggleMute}
        onToggleMenu={toggleMenu}
        onRepeat={() => setRepeat(nextPlayRepeat(repeat))}
        onToggleFullscreen={fullscreen.toggle}
      />
      {isInfoOpen && (
        <PlaybackInfo
          readStats={engine.readStats}
          mode={mode}
          steppedDown={steppedDown}
          file={file}
          tracks={selection.tracks}
          audio={playingAudio(audioPlaying)}
          onClose={closeInfo}
        />
      )}
      {isMenuSection(overlay) && (
        <SettingsMenu
          // A menu of its own for each pill, so switching puts the keyboard in the new one.
          key={overlay}
          section={overlay}
          menuRef={menu}
          selection={{
            ...selection,
            pickAudio: actions.setAudio,
            pickSubtitle: actions.setSubtitle,
          }}
          subtitleStatus={engine.subtitles.status}
          rate={state.rate}
          mode={mode}
          steppedDown={steppedDown}
          choices={choices}
          captionStyle={engine.captionStyle}
          onPickCaption={actions.setCaptionStyle}
          onPickRate={controls.changeRate}
          isAutoplayOn={upNext.autoplay}
          onPickAutoplay={setAutoplay}
          onShowInfo={showInfo}
          onClose={closeMenu}
          queue={moves.queue}
          onPlayEntry={moves.play}
          {...(handoff && { onHandoff: () => handOff(handoff), handoffLabel: handoff.label })}
        />
      )}
      {notice}
      {shortcutsTip.isShown && <ShortcutsTip onDismiss={shortcutsTip.dismiss} />}
      {overlay === OVERLAYS.shortcuts && (
        <ShortcutsDialog
          canShowStats={actions.toggleStats !== null}
          onClose={() => setOverlay(OVERLAYS.none)}
        />
      )}
    </div>
  )
}
