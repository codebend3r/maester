import { useRef } from 'react'
import type { BezelState } from '@/player/Bezel'
import { CAPTION_SIZE_NAMES, useHostServices, usePlayerPrefs } from '@raven/ui/headless'
import { PLAYER_ACTIONS_COPY } from '@/player/copy'
import type { EngineHandle } from '@raven/ui/headless'
import type { MenuSection } from '@/player/menus'
import {
  preferredSubtitle,
  type HostAction,
  PLAYER_ACTIONS,
  PLAYER_ANSWERS,
  type PlayerAction,
  type PlayerAnswer,
  type SkipStep,
  type PlayRepeat,
  languageName,
  nextPlayRepeat,
  playerVolumeOf,
  resolvePlayerAction,
  skipLabelOf,
  stepCaptionSize,
  stepSpeed,
} from '@raven/core'
import { FIXED_VOLUME_NOTE } from '@/player/fixedVolume'
import { PLAY_REPEAT_ICONS } from '@/lib/playRepeat'

// Frames per second to step by when the file does not say.
const FALLBACK_FRAME_RATE = 24

export const OVERLAYS = { none: 'none', shortcuts: 'shortcuts' } as const

// What sits over the picture besides the controls: one pill's menu or the shortcuts, never both.
export type Overlay = (typeof OVERLAYS)[keyof typeof OVERLAYS] | MenuSection

type UsePlayerActionsProps = {
  engine: EngineHandle
  flash: (next: Omit<BezelState, 'id'>) => void
  toggleFullscreen: () => void
  overlay: Overlay
  setOverlay: (change: (current: Overlay) => Overlay) => void
  closeMenu: () => void
  // Puts Playback info away; null while it is not open.
  closeInfo: (() => void) | null
  // Back to where the viewer came from.
  leave: () => void
  repeat: PlayRepeat
  setRepeat: (repeat: PlayRepeat) => void
}

/**
 * What the player does, for the keys and the buttons alike: `act` answers a
 * shortcut, flashing what it did in the middle of the picture; the buttons
 * call the rest directly, the play button without the flash.
 */
export const usePlayerActions = ({
  engine: { actions, state, position, duration, captionStyle, selection },
  flash,
  toggleFullscreen,
  overlay,
  setOverlay,
  closeMenu,
  closeInfo,
  leave,
  repeat,
  setRepeat,
}: UsePlayerActionsProps) => {
  const volume = usePlayerPrefs((prefs) => prefs.volume)
  const muted = usePlayerPrefs((prefs) => prefs.muted)
  const subtitles = usePlayerPrefs((prefs) => prefs.subtitles)
  const isVolumeFixed = useHostServices((services) => services.isVolumeFixed)
  const seek = actions.seek
  const lastSkip = useRef<SkipStep | null>(null)

  const togglePlay = () => {
    if (state.paused) actions.play()
    else actions.pause()
  }

  const flashFixedVolume = () => flash({ icon: 'volume', text: FIXED_VOLUME_NOTE })

  const changeVolume = (next: number) => {
    if (isVolumeFixed) {
      flashFixedVolume()
      return
    }
    const nextVolume = playerVolumeOf(next)
    const nextMuted = nextVolume === 0
    actions.setVolume({ volume: nextVolume, muted: nextMuted })
    flash({
      icon: nextMuted ? 'muted' : 'volume',
      text: PLAYER_ACTIONS_COPY.percent(Math.round(nextVolume * 100)),
    })
  }

  const toggleMute = () => {
    if (isVolumeFixed) {
      flashFixedVolume()
      return
    }
    actions.setVolume({ volume, muted: !muted })
    flash({
      icon: !muted ? 'muted' : 'volume',
      text: !muted ? PLAYER_ACTIONS_COPY.muted : PLAYER_ACTIONS_COPY.soundOn,
    })
  }

  const changeRate = (next: number) => {
    actions.setRate(next)
    flash({
      icon: 'forward',
      text: next === 1 ? PLAYER_ACTIONS_COPY.normalSpeed : PLAYER_ACTIONS_COPY.rate(next),
    })
  }

  const changeRepeat = (next: PlayRepeat) => {
    setRepeat(next)
    flash({ icon: PLAY_REPEAT_ICONS[next], text: PLAYER_ACTIONS_COPY.repeat[next] })
  }

  const toggleSubtitles = () => {
    const hasAny = selection.tracks?.subtitles.some((track) => track.supported) ?? false
    if (!hasAny && selection.subtitle == null) {
      flash({ icon: 'captions', text: PLAYER_ACTIONS_COPY.noSubtitles })
      return
    }
    const id =
      selection.subtitle != null
        ? null
        : (preferredSubtitle({
            tracks: selection.tracks,
            isOn: true,
            language: subtitles.language,
          }) ?? preferredSubtitle({ tracks: selection.tracks, isOn: true, language: null }))
    actions.setSubtitle(id)
    const landed = selection.tracks?.subtitles.find((track) => track.id === id) ?? null
    flash({
      icon: 'captions',
      text: landed
        ? PLAYER_ACTIONS_COPY.subtitles(
            languageName({ tag: landed.language }) ?? PLAYER_ACTIONS_COPY.subtitlesOn,
          )
        : PLAYER_ACTIONS_COPY.subtitlesOff,
    })
  }

  type FlashSeekProps = { action: PlayerAction; step: SkipStep | null }

  // What a seek says in the middle of the picture: a skip's seconds, a fraction's percent.
  const flashSeek = ({ action, step }: FlashSeekProps) => {
    if (action.type === PLAYER_ACTIONS.skip && step !== null) {
      flash({
        icon: step.direction < 0 ? 'rewind' : 'forward',
        figure: skipLabelOf(step),
        text: PLAYER_ACTIONS_COPY.skip({ isBack: step.direction < 0, seconds: step.seconds }),
      })
      return
    }
    if (action.type === PLAYER_ACTIONS.seekToFraction) {
      flash({
        icon: 'forward',
        text: PLAYER_ACTIONS_COPY.percent(Math.round(action.fraction * 100)),
      })
    }
  }

  // Escape closes what is open, innermost first, then full screen, then leaves.
  const escape = () => {
    if (overlay === OVERLAYS.shortcuts) {
      setOverlay(() => OVERLAYS.none)
      return
    }
    if (overlay !== OVERLAYS.none) {
      closeMenu()
      return
    }
    if (closeInfo) {
      closeInfo()
      return
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined)
      return
    }
    leave()
  }

  // What only this player does: its full screen, frames, speeds, menus and the way out.
  const actOnHost = (action: HostAction) => {
    switch (action.type) {
      case PLAYER_ACTIONS.toggleFullscreen:
        toggleFullscreen()
        return
      case PLAYER_ACTIONS.toggleSubtitles:
        toggleSubtitles()
        return
      case PLAYER_ACTIONS.stepFrame:
        if (!state.paused) actions.pause()
        seek(
          position.current +
            action.direction / (selection.tracks?.frameRate ?? FALLBACK_FRAME_RATE),
        )
        return
      case PLAYER_ACTIONS.stepSpeed:
        changeRate(stepSpeed({ current: state.rate, direction: action.direction }))
        return
      case PLAYER_ACTIONS.stepCaptionSize: {
        const size = stepCaptionSize({ current: captionStyle.size, direction: action.direction })
        actions.setCaptionStyle({ size })
        flash({
          icon: 'captions',
          text: PLAYER_ACTIONS_COPY.subtitleSize(CAPTION_SIZE_NAMES[size]),
        })
        return
      }
      case PLAYER_ACTIONS.cycleRepeat:
        changeRepeat(nextPlayRepeat(repeat))
        return
      case PLAYER_ACTIONS.setRepeat:
        changeRepeat(action.repeat)
        return
      case PLAYER_ACTIONS.toggleStats:
        actions.toggleStats?.()
        return
      case PLAYER_ACTIONS.showShortcuts:
        setOverlay((current) =>
          current === OVERLAYS.shortcuts ? OVERLAYS.none : OVERLAYS.shortcuts,
        )
        return
      case PLAYER_ACTIONS.escape:
        escape()
        return
      default: {
        const unknown: never = action
        return unknown
      }
    }
  }

  type AnswerProps = { action: PlayerAction; answer: PlayerAnswer; step: SkipStep | null }

  const carryOut = ({ action, answer, step }: AnswerProps) => {
    switch (answer.type) {
      case PLAYER_ANSWERS.togglePlay:
        flash({
          icon: state.paused ? 'play' : 'pause',
          text: state.paused ? PLAYER_ACTIONS_COPY.play : PLAYER_ACTIONS_COPY.pause,
        })
        togglePlay()
        return
      case PLAYER_ANSWERS.seek:
        seek(answer.to)
        flashSeek({ action, step })
        return
      case PLAYER_ANSWERS.volume:
        if (action.type === PLAYER_ACTIONS.toggleMute) toggleMute()
        else changeVolume(answer.volume)
        return
      case PLAYER_ANSWERS.host:
        actOnHost(answer.action)
        return
      default: {
        const unknown: never = answer
        return unknown
      }
    }
  }

  const act = (action: PlayerAction) => {
    const resolved = resolvePlayerAction({
      action,
      state: {
        position: position.current,
        duration,
        volume,
        isMuted: muted,
        lastSkip: lastSkip.current,
        now: performance.now(),
      },
    })
    const step = resolved.lastSkip === lastSkip.current ? null : resolved.lastSkip
    lastSkip.current = resolved.lastSkip
    if (resolved.answer === null) return
    carryOut({ action, answer: resolved.answer, step })
  }

  return { act, togglePlay, changeVolume, toggleMute, changeRate, toggleSubtitles }
}
