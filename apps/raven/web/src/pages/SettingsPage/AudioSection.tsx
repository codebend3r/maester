import {
  CROSSFADE_SECONDS,
  EQ_BANDS,
  EQ_GAIN_DB,
  EQ_PRESETS,
  LEVELLING_MODES,
  VISUALIZER_ORDER,
} from '@raven/core'
import {
  EQ_CHOICE_NAMES,
  MUSIC_QUALITIES,
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { type ComponentType, useId } from 'react'
import { CoverVisualizer } from '@/components/CoverVisualizer/CoverVisualizer'
import { ChoiceRow, choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { RadioRow } from '@/components/SettingRows/RadioRow'
import { RowBlock } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SettingRow } from '@/components/SettingRows/SettingRow'
import { SliderRow } from '@/components/SettingRows/SliderRow'
import { type AudioConnection, useAudioConnection } from '@/desktop/audioConnection'
import { CONNECTION_STATUSES } from '@/desktop/portConnection'
import { SoundOutputGroup } from '@/desktop/settings/SoundOutputGroup'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/AudioSection.module.scss'
import { APP_HOSTS, type AppHostKind, useAppHost } from '@/stores/appHost'

const COPY = SETTINGS_COPY.sound
const MUSIC = SETTING_ROWS.music

const QUALITIES = choicesFrom({
  values: Object.values(MUSIC_QUALITIES),
  words: SETTING_CHOICES.musicQuality,
})

const LEVELLINGS = choicesFrom({
  values: Object.values(LEVELLING_MODES),
  words: SETTING_CHOICES.levelling,
})

const PRESETS = choicesFrom({
  values: Object.values(EQ_CHOICE_NAMES),
  words: SETTING_CHOICES.equalizer,
})

// Crossfade as a slider over its steps, off at the left.
const CrossfadeSlider = () => {
  const crossfade = usePlayerPrefs((prefs) => prefs.crossfade)
  const setCrossfade = usePlayerPrefs((prefs) => prefs.setCrossfade)
  return (
    <SliderRow
      label={MUSIC.crossfade}
      hint={MUSIC.crossfadeHint}
      min={0}
      max={CROSSFADE_SECONDS.length - 1}
      value={CROSSFADE_SECONDS.indexOf(crossfade)}
      words={MUSIC.crossfadeFor(crossfade)}
      onChange={(step) => {
        const seconds = CROSSFADE_SECONDS[step]
        if (seconds !== undefined) setCrossfade(seconds)
      }}
    />
  )
}

// Where Raven's mpv engine plays the music: it plays one file at a time, so it has no crossfade.
const NoCrossfade = () => <SettingRow label={MUSIC.crossfade} hint={COPY.noCrossfade} />

const RAVEN_CROSSFADES = {
  [CONNECTION_STATUSES.waiting]: CrossfadeSlider,
  [CONNECTION_STATUSES.native]: NoCrossfade,
  [CONNECTION_STATUSES.unavailable]: CrossfadeSlider,
  [CONNECTION_STATUSES.lost]: CrossfadeSlider,
} as const satisfies Record<AudioConnection['status'], ComponentType>

// Inside Raven, crossfade as its music engine allows: none through mpv, the slider through Chromium.
const RavenCrossfade = () => {
  const { status } = useAudioConnection()
  const View = RAVEN_CROSSFADES[status]
  return <View />
}

const CROSSFADES = {
  [APP_HOSTS.browser]: CrossfadeSlider,
  [APP_HOSTS.desktop]: RavenCrossfade,
} as const satisfies Record<AppHostKind, ComponentType>

// How music plays: from the file or converted, how its loudness is levelled, and how tracks join.
const MusicGroup = () => {
  const musicQuality = usePlayerPrefs((prefs) => prefs.musicQuality)
  const setMusicQuality = usePlayerPrefs((prefs) => prefs.setMusicQuality)
  const levelling = usePlayerPrefs((prefs) => prefs.levelling)
  const setLevelling = usePlayerPrefs((prefs) => prefs.setLevelling)
  const Crossfade = CROSSFADES[useAppHost().kind]
  return (
    <SettingGroup heading={MUSIC.heading} scope={SETTING_SCOPES.device}>
      <ChoiceRow
        label={MUSIC.quality}
        hint={SETTING_CHOICES.musicQuality[musicQuality].hint}
        choices={QUALITIES}
        value={musicQuality}
        onChange={setMusicQuality}
      />
      <SegmentRow
        label={MUSIC.levelling}
        hint={SETTING_CHOICES.levelling[levelling].hint}
        choices={LEVELLINGS}
        value={levelling}
        onChange={setLevelling}
      />
      <Crossfade />
    </SettingGroup>
  )
}

// The equalizer: a preset, or each of its ten bands set by hand, which makes it custom.
const EqualizerGroup = () => {
  const bandId = useId()
  const equalizer = usePlayerPrefs((prefs) => prefs.equalizer)
  const setEqualizer = usePlayerPrefs((prefs) => prefs.setEqualizer)
  return (
    <SettingGroup heading={COPY.equalizer} scope={SETTING_SCOPES.device}>
      <ChoiceRow
        label={COPY.preset}
        hint={COPY.presetHint}
        choices={PRESETS}
        value={equalizer.preset ?? EQ_CHOICE_NAMES.custom}
        onChange={(choice) =>
          setEqualizer(
            choice === EQ_CHOICE_NAMES.custom
              ? { preset: null, gains: equalizer.gains }
              : { preset: choice, gains: EQ_PRESETS[choice] },
          )
        }
      />
      <RowBlock>
        <ul className={styles.bands} aria-label={COPY.bands}>
          {EQ_BANDS.map((hz, index) => {
            const gain = equalizer.gains[index] ?? 0
            const id = `${bandId}-${hz}`
            return (
              <li key={hz} className={styles.band}>
                {/* The slider's own value text says it to a screen reader. */}
                <span className={styles.gain} aria-hidden="true">
                  {COPY.gain(gain)}
                </span>
                <input
                  id={id}
                  type="range"
                  className={styles.range}
                  min={EQ_GAIN_DB.min}
                  max={EQ_GAIN_DB.max}
                  step={1}
                  value={gain}
                  aria-label={COPY.bandName(hz)}
                  aria-valuetext={COPY.gainName(gain)}
                  onChange={(event) =>
                    setEqualizer({
                      preset: null,
                      gains: equalizer.gains.with(index, Number(event.target.value)),
                    })
                  }
                />
                <label htmlFor={id} className={styles.name}>
                  {COPY.band(hz)}
                </label>
              </li>
            )
          })}
        </ul>
      </RowBlock>
    </SettingGroup>
  )
}

const COVER_CLASSES = { group: styles.covers, choice: styles.cover, radio: styles.radio } as const

const COVERS = VISUALIZER_ORDER.map((visualizer) => ({
  key: visualizer,
  label: SETTING_CHOICES.visualizer[visualizer].label,
  content: (
    <>
      <span className={styles.picture}>
        <CoverVisualizer visualizer={visualizer} isPlaying={false} className={styles.bars} />
      </span>
      {SETTING_CHOICES.visualizer[visualizer].label}
    </>
  ),
}))

// How the equalizer over Now Playing's cover is drawn: one of five, each shown as it looks.
const NowPlayingGroup = () => {
  const visualizer = usePlayerPrefs((prefs) => prefs.visualizer)
  const setVisualizer = usePlayerPrefs((prefs) => prefs.setVisualizer)
  return (
    <SettingGroup
      heading={SETTING_ROWS.nowPlaying.heading}
      scope={SETTING_SCOPES.device}
      note={SETTING_ROWS.nowPlaying.coverHint}
    >
      <RowBlock>
        <RadioRow
          label={SETTING_ROWS.nowPlaying.cover}
          choices={COVERS}
          selected={visualizer}
          onSelect={setVisualizer}
          classes={COVER_CLASSES}
        />
      </RowBlock>
    </SettingGroup>
  )
}

const NoSoundOutput = () => null

// Where sound goes is Raven's to choose on a computer; a browser sends it where the system does.
const SOUND_OUTPUTS = {
  [APP_HOSTS.browser]: NoSoundOutput,
  [APP_HOSTS.desktop]: SoundOutputGroup,
} as const satisfies Record<AppHostKind, ComponentType>

// How sound plays here, kept by this browser or Raven for itself.
export const AudioSection = () => {
  const SoundOutput = SOUND_OUTPUTS[useAppHost().kind]
  return (
    <>
      <SoundOutput />
      <MusicGroup />
      <EqualizerGroup />
      <NowPlayingGroup />
    </>
  )
}
