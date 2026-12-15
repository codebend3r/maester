import {
  CAPTION_COLOURS,
  CAPTION_COLOUR_VALUES,
  CAPTION_SIZES,
  CAPTION_SIZE_SCALES,
  type CaptionStyle,
  VIDEO_QUALITIES,
} from '@raven/core'
import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import {
  CAPTION_COLOUR_NAMES,
  CAPTION_SIZE_NAMES,
  VIDEO_QUALITY_NAMES,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { WELCOME_COPY } from '@/components/WelcomeDialog/copy'
import styles from '@/components/WelcomeDialog/WelcomeDialog.module.scss'
import { languageOptionsWith } from '@/lib/languages'
import { ModalFrame } from '@/components/Modal/Modal'
import { useModal } from '@/lib/useModal'
import { isWelcomeOwed, useWelcome } from '@/stores/welcome'

// The value of a language picker's first option, which names no language.
const NO_LANGUAGE = ''

// The two cards subtitles are turned off or on by, each saying what it means.
const SUBTITLE_CARDS = [
  { on: false, label: WELCOME_COPY.subtitlesOff, hint: WELCOME_COPY.subtitlesOffHint },
  { on: true, label: WELCOME_COPY.subtitlesOn, hint: WELCOME_COPY.subtitlesOnHint },
] as const

type HintProps = { id: string; children: string }

// What a field means, under it; the field names it as its description.
const Hint = ({ id, children }: HintProps) => (
  <p id={id} className={styles.hint}>
    {children}
  </p>
)

type LanguageFieldProps = {
  label: string
  // What the first option says, for no language of the viewer's own.
  none: string
  value: string | null
  onChange: (language: string | null) => void
  hint?: string
}

// A language picked from a list, its first option naming none.
const LanguageField = ({ label, none, value, onChange, hint }: LanguageFieldProps) => {
  const id = useId()
  const hintId = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <select
        id={id}
        value={value ?? NO_LANGUAGE}
        aria-describedby={hint === undefined ? undefined : hintId}
        onChange={(event) =>
          onChange(event.target.value === NO_LANGUAGE ? null : event.target.value)
        }
      >
        <option value={NO_LANGUAGE}>{none}</option>
        {languageOptionsWith(value).map(({ tag, name }) => (
          <option key={tag} value={tag}>
            {name}
          </option>
        ))}
      </select>
      {hint !== undefined && <Hint id={hintId}>{hint}</Hint>}
    </div>
  )
}

type PickProps<V extends string> = {
  legend: string
  values: readonly V[]
  value: V
  onChange: (value: V) => void
  // What the pick means, under its pills.
  hint?: string
  // Whether the options' names need wider pills.
  isWide?: boolean
  // What each option shows: its name, or a swatch beside it.
  children: (value: V) => ReactNode
}

// One of a few, as a row of pills that wraps; the chosen one is filled.
const Pick = <V extends string>({
  legend,
  values,
  value,
  onChange,
  hint,
  isWide = false,
  children,
}: PickProps<V>) => {
  const name = useId()
  const hintId = useId()
  return (
    <fieldset className={styles.pick} aria-describedby={hint === undefined ? undefined : hintId}>
      <legend className={styles.label}>{legend}</legend>
      <div className={classNames([styles.pills, isWide && styles.widePills])}>
        {values.map((choice) => (
          <label key={choice} className={styles.pill}>
            <input
              type="radio"
              className="visually-hidden"
              name={name}
              checked={choice === value}
              onChange={() => onChange(choice)}
            />
            {children(choice)}
          </label>
        ))}
      </div>
      {hint !== undefined && <Hint id={hintId}>{hint}</Hint>}
    </fieldset>
  )
}

type CaptionPreviewProps = { look: CaptionStyle }

// A little screen with one subtitle on it, drawn in the size and colour picked, as the player draws them.
const CaptionPreview = ({ look }: CaptionPreviewProps) => {
  const screen = useRef<HTMLElement>(null)
  useEffect(() => {
    screen.current?.style.setProperty('--caption-scale', String(CAPTION_SIZE_SCALES[look.size]))
    screen.current?.style.setProperty('--caption-colour', CAPTION_COLOUR_VALUES[look.colour])
  }, [look])
  return (
    <figure ref={screen} className={styles.preview} aria-label={WELCOME_COPY.preview}>
      <p className={styles.cue}>{WELCOME_COPY.previewLine}</p>
    </figure>
  )
}

type WelcomeDialogProps = { onClose: () => void }

/**
 * What a device asks once, after its viewer first signs in: the language to listen in, which
 * every video plays when it has it and its own when it does not, the most picture a video plays
 * at, and whether subtitles show, with a preview of them in the size and colour picked. Save
 * keeps the choices in the player's prefs, where Settings and the player's menu change them
 * later; Not now keeps what was there.
 */
const WelcomeDialog = ({ onClose }: WelcomeDialogProps) => {
  const introId = useId()
  const subtitlesName = useId()
  const modal = useModal()
  // Read once as the dialog opens: it edits a copy, and writes it back only on Save.
  const [audioLanguage, setAudioLanguage] = useState(() => usePlayerPrefs.getState().audioLanguage)
  const [videoQuality, setVideoQuality] = useState(() => usePlayerPrefs.getState().videoQuality)
  const [subtitles, setSubtitles] = useState(() => usePlayerPrefs.getState().subtitles)
  const [look, setLook] = useState(() => usePlayerPrefs.getState().captionStyle)
  const save = () => {
    const prefs = usePlayerPrefs.getState()
    prefs.setAudioLanguage(audioLanguage)
    prefs.setVideoQuality(videoQuality)
    prefs.setSubtitles(subtitles)
    prefs.setCaptionStyle(look)
    modal.close()
  }
  return (
    <ModalFrame modal={modal} title={WELCOME_COPY.title} describedBy={introId} onClose={onClose}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>{WELCOME_COPY.eyebrow}</p>
        <p id={introId} className={styles.intro}>
          {WELCOME_COPY.intro}
        </p>
      </header>
      <form
        className={styles.body}
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <LanguageField
          label={WELCOME_COPY.audio}
          none={WELCOME_COPY.audioDefault}
          hint={WELCOME_COPY.audioHint}
          value={audioLanguage}
          onChange={setAudioLanguage}
        />
        <Pick
          legend={WELCOME_COPY.quality}
          hint={WELCOME_COPY.qualityHint}
          isWide
          values={Object.values(VIDEO_QUALITIES)}
          value={videoQuality}
          onChange={setVideoQuality}
        >
          {(quality) => <span className={styles.pillLabel}>{VIDEO_QUALITY_NAMES[quality]}</span>}
        </Pick>
        <fieldset className={styles.pick}>
          <legend className={styles.label}>{WELCOME_COPY.subtitles}</legend>
          <div className={styles.cards}>
            {SUBTITLE_CARDS.map(({ on, label, hint }) => (
              <label key={label} className={styles.card}>
                <input
                  type="radio"
                  name={subtitlesName}
                  checked={subtitles.on === on}
                  onChange={() => setSubtitles({ ...subtitles, on })}
                />
                <span className={styles.cardLabel}>{label}</span>
                <span className={styles.cardHint}>{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {subtitles.on && (
          <section className={styles.captions} aria-label={WELCOME_COPY.subtitles}>
            <CaptionPreview look={look} />
            <div className={styles.captionChoices}>
              <LanguageField
                label={WELCOME_COPY.subtitleLanguage}
                none={WELCOME_COPY.subtitleLanguageAny}
                value={subtitles.language}
                onChange={(language) => setSubtitles({ ...subtitles, language })}
              />
              <Pick
                legend={WELCOME_COPY.size}
                values={Object.values(CAPTION_SIZES)}
                value={look.size}
                onChange={(size) => setLook({ ...look, size })}
              >
                {(size) => <span className={styles.pillLabel}>{CAPTION_SIZE_NAMES[size]}</span>}
              </Pick>
              <Pick
                legend={WELCOME_COPY.colour}
                values={Object.values(CAPTION_COLOURS)}
                value={look.colour}
                onChange={(colour) => setLook({ ...look, colour })}
              >
                {(colour) => (
                  <span className={styles.pillLabel}>
                    <span
                      className={styles.swatch}
                      style={{ background: CAPTION_COLOUR_VALUES[colour] }}
                      aria-hidden="true"
                    />
                    {CAPTION_COLOUR_NAMES[colour]}
                  </span>
                )}
              </Pick>
            </div>
          </section>
        )}
        <footer className={styles.footer}>
          <p className={styles.note}>{WELCOME_COPY.note}</p>
          <Button type="button" tone={BUTTON_TONES.ghost} onClick={modal.close}>
            {WELCOME_COPY.later}
          </Button>
          <Button type="submit" tone={BUTTON_TONES.primary}>
            {WELCOME_COPY.save}
          </Button>
        </footer>
      </form>
    </ModalFrame>
  )
}

/**
 * The welcome, shown once per edition on a device: to a signed-in viewer who has not been shown
 * the one this build asks, so a welcome that gains a question asks everyone once more. It counts
 * as seen the moment it opens, not as it closes, so a reload, a closed tab or a page left with the
 * dialog still up never shows it again. Only a new edition or clearing the site's storage does. A
 * browser a script drives has no viewer to ask.
 */
export const Welcome = () => {
  const [isOpen, setIsOpen] = useState(() => isWelcomeOwed() && !navigator.webdriver)
  useEffect(() => {
    if (isOpen) useWelcome.getState().markSeen()
  }, [isOpen])
  return isOpen && <WelcomeDialog onClose={() => setIsOpen(false)} />
}
