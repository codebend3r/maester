import {
  CAPTION_COLOURS,
  CAPTION_COLOUR_VALUES,
  CAPTION_SIZES,
  CAPTION_SIZE_SCALES,
  type CaptionStyle,
  VIDEO_QUALITIES,
  oneOf,
} from '@raven/core'
import { classNames } from '@raven/ui'
import { CAPTION_COLOUR_NAMES, CAPTION_SIZE_NAMES, VIDEO_QUALITY_NAMES } from '@raven/ui/headless'
import { useEffect, useId, useRef } from 'react'
import { type WelcomeChoices, audioNameOf } from '@/components/WelcomeDialog/choices'
import {
  QUALITY_SEGMENTS,
  SIZE_SEGMENTS,
  WELCOME_COPY as COPY,
} from '@/components/WelcomeDialog/copy'
import styles from '@/components/WelcomeDialog/WelcomePanels.module.scss'
import { languageOptionsWith } from '@/lib/languages'

// The value of a language picker's first option, which names no language.
const NO_LANGUAGE = ''

// The languages offered as rows of their own; the rest are in the picker under them.
const COMMON_LANGUAGES = ['en', 'es', 'fr', 'ja'] as const

const isCommonLanguage = oneOf(COMMON_LANGUAGES)

const SUBTITLE_STATES = { off: 'off', on: 'on' } as const

type SubtitleState = (typeof SUBTITLE_STATES)[keyof typeof SUBTITLE_STATES]

const SUBTITLE_STATE_NAMES = {
  [SUBTITLE_STATES.off]: COPY.subtitlesOff,
  [SUBTITLE_STATES.on]: COPY.subtitlesOn,
} as const satisfies Record<SubtitleState, string>

type HintProps = { id: string; children: string }

// What a panel's choice means, under it; the group names it as its description.
const Hint = ({ id, children }: HintProps) => (
  <p id={id} className={styles.hint}>
    {children}
  </p>
)

type LanguageOptionsProps = { languages: ReturnType<typeof languageOptionsWith> }

// The languages a picker lists, under the first option it writes itself.
const LanguageOptions = ({ languages }: LanguageOptionsProps) =>
  languages.map(({ tag, name }) => (
    <option key={tag} value={tag}>
      {name}
    </option>
  ))

type SegmentsProps<V extends string> = {
  legend: string
  values: readonly V[]
  // What each segment shows, and the name it is read aloud by.
  labels: Record<V, string>
  names: Record<V, string>
  value: V
  onChange: (value: V) => void
  describedBy?: string
}

// One of a few, side by side in one well; the chosen one is filled.
const Segments = <V extends string>({
  legend,
  values,
  labels,
  names,
  value,
  onChange,
  describedBy,
}: SegmentsProps<V>) => {
  const group = useId()
  return (
    <fieldset className={styles.choice} aria-describedby={describedBy}>
      <legend className="visually-hidden">{legend}</legend>
      <div className={styles.segments}>
        {values.map((option) => (
          <label key={option} className={styles.segment}>
            <input
              type="radio"
              className="visually-hidden"
              name={group}
              aria-label={names[option]}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {labels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export type PanelProps = {
  choices: WelcomeChoices
  onChange: (changed: Partial<WelcomeChoices>) => void
}

export const AudioPanel = ({ choices: { audioLanguage }, onChange }: PanelProps) => {
  const group = useId()
  const hintId = useId()
  const isOther = audioLanguage !== null && !isCommonLanguage(audioLanguage)
  return (
    <fieldset className={styles.choice} aria-describedby={hintId}>
      <legend className="visually-hidden">{COPY.audioLanguage}</legend>
      <div className={styles.options}>
        {[null, ...COMMON_LANGUAGES].map((tag) => (
          <label key={tag} className={styles.option}>
            <input
              type="radio"
              name={group}
              checked={audioLanguage === tag}
              onChange={() => onChange({ audioLanguage: tag })}
            />
            {audioNameOf(tag)}
          </label>
        ))}
      </div>
      <select
        className={classNames([styles.select, isOther && styles.chosen])}
        aria-label={COPY.audioOtherLabel}
        value={isOther ? audioLanguage : NO_LANGUAGE}
        onChange={(event) => onChange({ audioLanguage: event.target.value })}
      >
        <option value={NO_LANGUAGE} disabled>
          {COPY.audioOther}
        </option>
        <LanguageOptions
          languages={languageOptionsWith(audioLanguage).filter(({ tag }) => !isCommonLanguage(tag))}
        />
      </select>
      <Hint id={hintId}>{COPY.audioHint}</Hint>
    </fieldset>
  )
}

export const QualityPanel = ({ choices: { videoQuality }, onChange }: PanelProps) => {
  const hintId = useId()
  return (
    <>
      <Segments
        legend={COPY.videoQuality}
        values={Object.values(VIDEO_QUALITIES)}
        labels={QUALITY_SEGMENTS}
        names={VIDEO_QUALITY_NAMES}
        value={videoQuality}
        onChange={(quality) => onChange({ videoQuality: quality })}
        describedBy={hintId}
      />
      <Hint id={hintId}>{COPY.qualityHint}</Hint>
    </>
  )
}

export const SubtitlesPanel = ({ choices: { subtitles }, onChange }: PanelProps) => {
  const hintId = useId()
  return (
    <>
      <div className={styles.subtitles}>
        <Segments
          legend={COPY.subtitles}
          values={Object.values(SUBTITLE_STATES)}
          labels={SUBTITLE_STATE_NAMES}
          names={SUBTITLE_STATE_NAMES}
          value={subtitles.on ? SUBTITLE_STATES.on : SUBTITLE_STATES.off}
          onChange={(state) =>
            onChange({ subtitles: { ...subtitles, on: state === SUBTITLE_STATES.on } })
          }
          describedBy={hintId}
        />
        {subtitles.on && (
          <select
            className={styles.select}
            aria-label={COPY.subtitleLanguage}
            value={subtitles.language ?? NO_LANGUAGE}
            onChange={({ target: { value } }) =>
              onChange({
                subtitles: { ...subtitles, language: value === NO_LANGUAGE ? null : value },
              })
            }
          >
            <option value={NO_LANGUAGE}>{COPY.subtitleLanguageAny}</option>
            <LanguageOptions languages={languageOptionsWith(subtitles.language)} />
          </select>
        )}
      </div>
      <Hint id={hintId}>{subtitles.on ? COPY.subtitlesOnHint : COPY.subtitlesOffHint}</Hint>
    </>
  )
}

type CaptionPreviewProps = { look: CaptionStyle }

// A strip of a little screen with one subtitle on it, drawn in the size and colour picked, as the player draws them.
const CaptionPreview = ({ look }: CaptionPreviewProps) => {
  const screen = useRef<HTMLElement>(null)
  useEffect(() => {
    screen.current?.style.setProperty('--caption-scale', String(CAPTION_SIZE_SCALES[look.size]))
    screen.current?.style.setProperty('--caption-colour', CAPTION_COLOUR_VALUES[look.colour])
  }, [look])
  return (
    <figure ref={screen} className={styles.preview} aria-label={COPY.preview}>
      <p className={styles.cue}>{COPY.previewLine}</p>
    </figure>
  )
}

export const LookPanel = ({ choices: { captionStyle }, onChange }: PanelProps) => {
  const group = useId()
  return (
    <>
      <div className={styles.look}>
        <Segments
          legend={COPY.size}
          values={Object.values(CAPTION_SIZES)}
          labels={SIZE_SEGMENTS}
          names={CAPTION_SIZE_NAMES}
          value={captionStyle.size}
          onChange={(size) => onChange({ captionStyle: { ...captionStyle, size } })}
        />
        <fieldset className={styles.choice}>
          <legend className="visually-hidden">{COPY.colour}</legend>
          <div className={styles.swatches}>
            {Object.values(CAPTION_COLOURS).map((colour) => (
              <label key={colour} className={styles.swatch} title={CAPTION_COLOUR_NAMES[colour]}>
                <input
                  type="radio"
                  className="visually-hidden"
                  name={group}
                  aria-label={CAPTION_COLOUR_NAMES[colour]}
                  checked={colour === captionStyle.colour}
                  onChange={() => onChange({ captionStyle: { ...captionStyle, colour } })}
                />
                <span
                  className={styles.dot}
                  style={{ background: CAPTION_COLOUR_VALUES[colour] }}
                  aria-hidden="true"
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <CaptionPreview look={captionStyle} />
    </>
  )
}
