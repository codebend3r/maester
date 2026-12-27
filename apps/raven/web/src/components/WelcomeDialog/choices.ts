import { usePlayerPrefs } from '@raven/ui/headless'
import { shallow } from 'zustand/shallow'
import { WELCOME_COPY } from '@/components/WelcomeDialog/copy'
import { languageNameOf } from '@/lib/languages'

type PlayerPrefs = ReturnType<typeof usePlayerPrefs.getState>

// What the welcome asks, as the player's prefs hold it.
export type WelcomeChoices = Pick<
  PlayerPrefs,
  'audioLanguage' | 'videoQuality' | 'subtitles' | 'captionStyle'
>

// What this device plays with now, which the welcome opens on.
export const choicesNow = (): WelcomeChoices => {
  const { audioLanguage, videoQuality, subtitles, captionStyle } = usePlayerPrefs.getState()
  return { audioLanguage, videoQuality, subtitles, captionStyle }
}

// Keeps the choices in the player's prefs, where Settings and the player's menu change them later.
export const keepChoices = (choices: WelcomeChoices) => usePlayerPrefs.setState(choices)

// Whether the choices are still Raven's own picks, none changed by the viewer.
export const areRavensPicks = ({
  audioLanguage,
  videoQuality,
  subtitles,
  captionStyle,
}: WelcomeChoices): boolean => {
  const picks = usePlayerPrefs.getInitialState()
  return (
    audioLanguage === picks.audioLanguage &&
    videoQuality === picks.videoQuality &&
    shallow(subtitles, picks.subtitles) &&
    shallow(captionStyle, picks.captionStyle)
  )
}

// An audio choice by its name, as its row and its option both say it.
export const audioNameOf = (language: WelcomeChoices['audioLanguage']): string =>
  language === null ? WELCOME_COPY.audioDefault : languageNameOf(language)
