import {
  KEYS,
  THEMES,
  THEME_MODES,
  THEME_TONES,
  type ThemeChoice,
  type ThemeId,
  type ThemeTone,
  isMatchingDevice,
  themeFor,
  themeOf,
} from '@raven/core'
import { Icon, classNames } from '@raven/ui'
import { THEME_CHOICE_COPY, themePickerLabelOf } from '@raven/ui/headless'
import { type FocusEvent, type KeyboardEvent, useId, useState } from 'react'
import { RadioRow } from '@/components/ThemePicker/RadioRow'
import { THEME_PICKER_COPY } from '@/components/ThemePicker/copy'
import { useSystemTone } from '@/lib/systemTone'
import { useMenu } from '@/lib/useMenu'
import { useTheme } from '@/stores/theme'
import styles from '@/components/ThemePicker/ThemePicker.module.scss'

type PreviewProps = { theme: ThemeId }

/**
 * A theme in miniature, in its own colours: the ground, a poster, a line of
 * title and one of meta, and the bar Play wears.
 */
const Preview = ({ theme }: PreviewProps) => (
  <span className={styles.preview} data-theme={theme} aria-hidden="true">
    <span className={styles.poster} />
    <span className={styles.title} />
    <span className={styles.meta} />
    <span className={styles.play} />
  </span>
)

const MODE_CHOICES = Object.values(THEME_MODES).map((key) => ({
  key,
  label: THEME_CHOICE_COPY.modes[key],
}))

const SLOTS = [THEME_TONES.light, THEME_TONES.dark] as const

const MODE_CLASSES = { group: styles.modes, choice: styles.mode, radio: styles.radio } as const
const SLOT_CLASSES = { group: styles.slots, choice: styles.slot, radio: styles.radio } as const

type SlotProps = {
  choice: ThemeChoice
  slot: ThemeTone
  // Whether the device's scheme is this slot's, so its theme is the one showing.
  isShowing: boolean
}

// A slot of the Match device mode: its scheme, its theme in that theme's own colours, and whether it shows now.
const Slot = ({ choice, slot, isShowing }: SlotProps) => {
  const theme = themeFor({ choice, tone: slot })
  return (
    <>
      <span className={styles.when}>{THEME_PICKER_COPY.slotNames[slot]}</span>
      <span className={styles.slotTheme}>
        <span className={styles.dot} data-theme={theme} aria-hidden="true" />
        <span>{themeOf(theme).name}</span>
      </span>
      {isShowing && <span className={styles.now}>{THEME_PICKER_COPY.showingNow}</span>}
    </>
  )
}

type SlotLabelProps = Pick<SlotProps, 'choice' | 'slot'>

// What a slot is called aloud: its scheme and the theme it wears.
const slotLabelOf = ({ choice, slot }: SlotLabelProps): string =>
  `${THEME_PICKER_COPY.slotNames[slot]}: ${themeOf(themeFor({ choice, tone: slot })).name}`

type ThemePickerProps = { className?: string }

/**
 * The round button in a page's corner, its swatch the current theme's play,
 * text and moss, and the popover it opens. Raven matches the device, wearing
 * one theme while it is light and another while it is dark, or wears one
 * theme whatever the device says. The list holds every theme with a preview,
 * its name and note, and a check on the one picked: for the slot chosen above
 * it in the first mode, which starts on the slot showing, and as the one
 * theme in the second. A pick is worn at once and kept on this device, and
 * closes the popover when there is only the one theme to pick. Escape, a
 * click elsewhere or the focus leaving closes it too.
 */
export const ThemePicker = ({ className }: ThemePickerProps) => {
  const id = useId()
  const { isOpen, toggle, close, root, trigger, list, onKeyDown } = useMenu()
  const choice = useTheme((state) => state.choice)
  const pick = useTheme((state) => state.pick)
  const setMode = useTheme((state) => state.setMode)
  const system = useSystemTone()
  const [slot, setSlot] = useState<ThemeTone>(system)
  const isMatching = isMatchingDevice(choice)
  const picked = themeFor({ choice, tone: slot })
  const listLabel = themePickerLabelOf({ choice, tone: slot })

  // Tab moves through the popover's controls, where the menu's own Tab would close it.
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== KEYS.tab) onKeyDown(event)
  }

  // A click on the popover's own ground takes the focus nowhere, and is not a way out.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const { relatedTarget } = event
    if (relatedTarget === null || event.currentTarget.contains(relatedTarget)) return
    close({ refocus: false })
  }

  const closeToTrigger = () => close({ refocus: true })

  const onPick = (theme: ThemeId) => {
    pick({ theme, tone: slot })
    if (!isMatching) closeToTrigger()
  }

  return (
    <div ref={root} className={classNames([styles.picker, className])} onBlur={onBlur}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={THEME_CHOICE_COPY.theme}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={id}
        title={THEME_CHOICE_COPY.theme}
        onClick={toggle}
      >
        <span className={styles.swatch} />
      </button>
      {isOpen && (
        <section className={styles.popover} aria-labelledby={`${id}-heading`}>
          <header className={styles.head}>
            <h2 id={`${id}-heading`} className={styles.heading}>
              {THEME_CHOICE_COPY.theme}
            </h2>
            <p className={styles.saved}>{THEME_PICKER_COPY.saved}</p>
          </header>
          <RadioRow
            label={THEME_CHOICE_COPY.mode}
            choices={MODE_CHOICES}
            selected={choice.themeMode}
            onSelect={setMode}
            onEscape={closeToTrigger}
            classes={MODE_CLASSES}
          />
          <p className={styles.modeNote}>{THEME_CHOICE_COPY.modeNotes[choice.themeMode]}</p>
          {isMatching && (
            <RadioRow
              label={THEME_PICKER_COPY.slots}
              choices={SLOTS.map((key) => ({
                key,
                label: slotLabelOf({ choice, slot: key }),
                content: <Slot choice={choice} slot={key} isShowing={key === system} />,
              }))}
              selected={slot}
              onSelect={setSlot}
              onEscape={closeToTrigger}
              classes={SLOT_CLASSES}
            />
          )}
          {isMatching && <h3 className={styles.listHeading}>{listLabel}</h3>}
          <ul
            ref={list}
            id={id}
            role="menu"
            aria-label={listLabel}
            className={styles.list}
            onKeyDown={onListKey}
          >
            {THEMES.map((option) => (
              <li key={option.id} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={option.id === picked}
                  className={styles.option}
                  onClick={() => onPick(option.id)}
                >
                  <Preview theme={option.id} />
                  <span className={styles.name}>{option.name}</span>
                  <span className={styles.note}>{option.note}</span>
                  {option.id === picked && (
                    <span className={styles.check}>
                      <Icon name="check" size={18} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
