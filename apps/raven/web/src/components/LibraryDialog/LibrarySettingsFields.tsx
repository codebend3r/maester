import { useQuery } from '@tanstack/react-query'
import {
  FOLDER_LAYOUTS,
  type LibraryPathLayout,
  type LibrarySettings,
  PATH_LAYOUTS,
  type PathLayout,
  isRatingSource,
  matchTypeFor,
} from '@raven/core'
import { type ComponentType, type ReactNode, useId } from 'react'
import { RATING_SOURCE_LABELS } from '@raven/ui/headless'
import { EnvNote, SERVICE_STATES, type ServiceState } from '@/components/LibraryDialog/EnvNote'
import { LIBRARY_DIALOG_COPY } from '@/components/LibraryDialog/copy'
import styles from '@/components/LibraryDialog/LibraryDialog.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { lockQuery } from '@/lib/queries'

type PathLayoutLabelProps = {
  layout: PathLayout | null
  groups: number
}

// What Edit library calls each way a path was read.
const pathLayoutLabel = ({ layout, groups }: PathLayoutLabelProps): string => {
  if (layout == null) return LIBRARY_DIALOG_COPY.notScanned
  if (layout === PATH_LAYOUTS.flat) return LIBRARY_DIALOG_COPY.oneFolderPerTitle
  return layout === PATH_LAYOUTS.lettered
    ? LIBRARY_DIALOG_COPY.letterFolders(groups)
    : LIBRARY_DIALOG_COPY.groupFolders(groups)
}

const LOCK_HINTS = {
  [SERVICE_STATES.on]: () => LIBRARY_DIALOG_COPY.lockHint,
  [SERVICE_STATES.off]: () => (
    <EnvNote name={LIBRARY_DIALOG_COPY.libraryPin}>{LIBRARY_DIALOG_COPY.lockOff}</EnvNote>
  ),
} as const satisfies Record<ServiceState, ComponentType>

// Where a setting's hint sits: alone, or beside what follows it.
const HINT_LAYOUTS = {
  alone: 'alone',
  withExtra: 'withExtra',
} as const

type HintLayout = (typeof HINT_LAYOUTS)[keyof typeof HINT_LAYOUTS]

type SettingHintProps = { id: string; hint: ReactNode; children?: ReactNode }

const SETTING_HINTS = {
  [HINT_LAYOUTS.alone]: ({ id, hint }: SettingHintProps) => (
    <p id={`${id}-hint`} className={styles.settingHint}>
      {hint}
    </p>
  ),
  [HINT_LAYOUTS.withExtra]: ({ id, hint, children }: SettingHintProps) => (
    <div className={styles.layoutHint}>
      <p id={`${id}-hint`}>{hint}</p>
      {children}
    </div>
  ),
} as const satisfies Record<HintLayout, ComponentType<SettingHintProps>>

type SettingToggleProps = {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  // The line under the label, which the box is described by.
  hint: ReactNode
  // What follows the hint, kept apart from it: the layouts read so far.
  children?: ReactNode
}

// One of the library's switches: its box, its label beside it and its hint under them.
const SettingToggle = ({
  id,
  label,
  checked,
  disabled = false,
  onChange,
  hint,
  children,
}: SettingToggleProps) => {
  const Hint = SETTING_HINTS[children === undefined ? HINT_LAYOUTS.alone : HINT_LAYOUTS.withExtra]
  return (
    <div className={styles.setting}>
      <input
        id={id}
        type="checkbox"
        className={styles.checkbox}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={`${id}-hint`}
      />
      <label htmlFor={id}>{label}</label>
      <Hint id={id} hint={hint}>
        {children}
      </Hint>
    </div>
  )
}

type LibrarySettingsFieldsProps = {
  settings: LibrarySettings
  onChange: (change: Partial<LibrarySettings>) => void
  // What the Watched at field holds; null while it is empty.
  watchedPercent: number | null
  onWatchedPercent: (watchedPercent: number | null) => void
  // How each of the library's paths was read; none for a library being added.
  layouts: readonly LibraryPathLayout[]
}

// The library's settings: its switches, Watched at, and for a matched library its layouts and ratings.
export const LibrarySettingsFields = ({
  settings,
  onChange,
  watchedPercent,
  onWatchedPercent,
  layouts,
}: LibrarySettingsFieldsProps) => {
  const id = useId()
  const lock = useQuery(lockQuery)
  const lockable = !!lock.data?.available
  const isMatched = matchTypeFor(settings.kind) != null
  const LockHint = LOCK_HINTS[lockable ? SERVICE_STATES.on : SERVICE_STATES.off]
  return (
    <fieldset className={styles.group}>
      <legend>{COMMON_COPY.settings}</legend>
      <SettingToggle
        id={`${id}-progress`}
        label={LIBRARY_DIALOG_COPY.saveProgress}
        checked={settings.saveProgress}
        onChange={(saveProgress) => onChange({ saveProgress })}
        hint={LIBRARY_DIALOG_COPY.saveProgressHint}
      />
      <SettingToggle
        id={`${id}-refresh`}
        label={LIBRARY_DIALOG_COPY.autoRefresh}
        checked={settings.autoRefresh}
        onChange={(autoRefresh) => onChange({ autoRefresh })}
        hint={LIBRARY_DIALOG_COPY.autoRefreshHint}
      />
      <SettingToggle
        id={`${id}-locked`}
        label={LIBRARY_DIALOG_COPY.lock}
        checked={settings.locked}
        disabled={!lockable && !settings.locked}
        onChange={(locked) => onChange({ locked })}
        hint={<LockHint />}
      />
      <div className={styles.watched}>
        <label htmlFor={`${id}-watched`}>{LIBRARY_DIALOG_COPY.watchedAt}</label>
        <span className={styles.percent}>
          <input
            id={`${id}-watched`}
            type="number"
            inputMode="numeric"
            className={styles.input}
            min={1}
            max={100}
            step={1}
            value={watchedPercent ?? ''}
            onChange={(event) => {
              const typed = event.target.value
              onWatchedPercent(typed === '' ? null : Number(typed))
            }}
            aria-describedby={`${id}-watched-hint`}
          />
          <span aria-hidden="true">{LIBRARY_DIALOG_COPY.percent}</span>
        </span>
        <p id={`${id}-watched-hint`} className={styles.settingHint}>
          {LIBRARY_DIALOG_COPY.watchedHint}
        </p>
      </div>
      {isMatched && (
        <SettingToggle
          id={`${id}-layout`}
          label={LIBRARY_DIALOG_COPY.readLayouts}
          checked={settings.folderLayout === FOLDER_LAYOUTS.auto}
          onChange={(isAuto) =>
            onChange({ folderLayout: isAuto ? FOLDER_LAYOUTS.auto : FOLDER_LAYOUTS.flat })
          }
          hint={LIBRARY_DIALOG_COPY.readLayoutsHint}
        >
          {layouts.length > 0 && (
            <ul className={styles.layouts}>
              {layouts.map((entry) => (
                <li key={entry.path}>
                  {LIBRARY_DIALOG_COPY.pathLayout({
                    path: entry.path,
                    label: pathLayoutLabel(entry),
                  })}
                </li>
              ))}
            </ul>
          )}
        </SettingToggle>
      )}
      {isMatched && (
        <div className={styles.watched}>
          <label htmlFor={`${id}-ratings`}>{LIBRARY_DIALOG_COPY.ratingsShown}</label>
          <select
            id={`${id}-ratings`}
            className={styles.input}
            value={settings.ratingsSource}
            onChange={(event) => {
              const ratingsSource = event.target.value
              if (isRatingSource(ratingsSource)) onChange({ ratingsSource })
            }}
            aria-describedby={`${id}-ratings-hint`}
          >
            {isRatingSource.values.map((source) => (
              <option key={source} value={source}>
                {RATING_SOURCE_LABELS[source]}
              </option>
            ))}
          </select>
          <p id={`${id}-ratings-hint`} className={styles.settingHint}>
            {LIBRARY_DIALOG_COPY.ratingsHint} <code>{LIBRARY_DIALOG_COPY.mdblistKey}</code>{' '}
            {LIBRARY_DIALOG_COPY.or} <code>{LIBRARY_DIALOG_COPY.omdbKey}</code>
            {LIBRARY_DIALOG_COPY.ratingsHintEnd}
          </p>
        </div>
      )}
    </fieldset>
  )
}
