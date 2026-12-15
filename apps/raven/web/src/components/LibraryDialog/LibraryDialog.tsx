import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  DEFAULT_LIBRARY_SETTINGS,
  type Library,
  type LibraryInput,
  type LibraryIconName,
  type LibraryKind,
  type LibrarySettings,
  defaultLibrarySettings,
  libraryIconOf,
  validateLibraryInput,
  withLibraryKind,
  libraryPath,
} from '@raven/core'
import { type FormEvent, useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BUTTON_TONES, Button, Icon } from '@raven/ui'
import { IconPicker } from '@/components/LibraryDialog/IconPicker'
import { LibraryFolderFields } from '@/components/LibraryDialog/LibraryFolderFields'
import { LibraryKindFields } from '@/components/LibraryDialog/LibraryKindFields'
import { LibrarySettingsFields } from '@/components/LibraryDialog/LibrarySettingsFields'
import { api } from '@/lib/api'
import { afterLibraryDeleted, afterLibrarySaved } from '@raven/ui/headless'
import { ravenQueries } from '@/lib/queries'
import { useModal } from '@/lib/useModal'
import { LIBRARY_DIALOG_COPY } from '@/components/LibraryDialog/copy'
import styles from '@/components/LibraryDialog/LibraryDialog.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { APP_PATHS } from '@/lib/appPaths'
import { ModalFrame } from '@/components/Modal/Modal'

// Whether the dialog adds a library or edits one.
export const LIBRARY_DIALOG_MODES = { add: 'add', edit: 'edit' } as const

type LibraryDialogModeKind = (typeof LIBRARY_DIALOG_MODES)[keyof typeof LIBRARY_DIALOG_MODES]

export type LibraryDialogMode =
  | { kind: typeof LIBRARY_DIALOG_MODES.add }
  | { kind: typeof LIBRARY_DIALOG_MODES.edit; library: Library }

type DialogModeCopy = { title: string; submit: string }

const DIALOG_MODE_COPY = {
  [LIBRARY_DIALOG_MODES.add]: {
    title: LIBRARY_DIALOG_COPY.addTitle,
    submit: COMMON_COPY.addLibrary,
  },
  [LIBRARY_DIALOG_MODES.edit]: {
    title: LIBRARY_DIALOG_COPY.editTitle,
    submit: LIBRARY_DIALOG_COPY.saveChanges,
  },
} as const satisfies Record<LibraryDialogModeKind, DialogModeCopy>

// The library being edited, or null for one being added.
const libraryOf = (mode: LibraryDialogMode): Library | null =>
  mode.kind === LIBRARY_DIALOG_MODES.edit ? mode.library : null

type IconFieldProps = {
  settings: LibrarySettings
  onChange: (icon: LibraryIconName) => void
}

// The library's icon, picked from the set, with where it is shown said under it.
const IconField = ({ settings, onChange }: IconFieldProps) => {
  const id = useId()
  return (
    <fieldset className={styles.group} aria-describedby={`${id}-hint`}>
      <legend>{LIBRARY_DIALOG_COPY.icon}</legend>
      <IconPicker value={libraryIconOf(settings)} onChange={onChange} />
      <p id={`${id}-hint`} className={styles.hint}>
        {LIBRARY_DIALOG_COPY.iconHint}
      </p>
    </fieldset>
  )
}

type LibraryDialogProps = { mode: LibraryDialogMode; onClose: () => void }

/**
 * Creates a library, or edits the one its mode carries: its name, type, icon, folders and
 * settings in hairline-ruled groups, and the actions in a footer that stays in view as the form
 * scrolls, Delete at its start and Save at its end. A native modal <dialog> handles focus
 * trapping and Escape; closing hands focus back to whatever opened it.
 */
export const LibraryDialog = ({ mode, onClose }: LibraryDialogProps) => {
  const modal = useModal()
  const ids = { name: useId(), errors: useId() }
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const library = libraryOf(mode)
  const copy = DIALOG_MODE_COPY[mode.kind]
  const [name, setName] = useState(library?.name ?? '')
  const [paths, setPaths] = useState<readonly string[]>(library?.paths ?? [])
  const [settings, setSettings] = useState<LibrarySettings>(
    library?.settings ?? DEFAULT_LIBRARY_SETTINGS,
  )
  const [watchedPercent, setWatchedPercent] = useState<number | null>(settings.watchedPercent)
  // What the last Save found wrong with the form, until a folder is added or the form is sent.
  const [problems, setProblems] = useState<readonly string[]>([])
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const save = useMutation({
    mutationFn: (input: LibraryInput) =>
      library ? api.updateLibrary({ id: library.id, input }) : api.createLibrary(input),
    onSuccess: async (saved) => {
      await afterLibrarySaved(queryClient)
      onClose()
      if (!library) navigate(libraryPath(saved.id))
    },
  })
  // The list the page lands on already lacks it, so it goes there without waiting on the reading again.
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteLibrary(id),
    onSuccess: (_answer, id) => {
      afterLibraryDeleted({ queryClient, queries: ravenQueries, id }).catch(() => undefined)
      onClose()
      navigate(APP_PATHS.libraries)
    },
  })
  const failure = save.error ?? remove.error
  const errors = failure ? [failure.message] : problems

  const clearErrors = () => {
    save.reset()
    remove.reset()
    setProblems([])
  }

  const change = (patch: Partial<LibrarySettings>) =>
    setSettings((current) => ({ ...current, ...patch }))

  /**
   * A new library takes the view, grouping and saved spots its type starts
   * with; one being edited keeps its own where the new type can show them.
   */
  const pickKind = (kind: LibraryKind) =>
    setSettings((current) => {
      if (library) return withLibraryKind({ settings: current, kind })
      const { view, groupBy, saveProgress } = defaultLibrarySettings(kind)
      return { ...current, kind, view, groupBy, saveProgress }
    })

  const addPath = (path: string) => {
    setPaths((current) => (current.includes(path) ? current : [...current, path]))
    clearErrors()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = validateLibraryInput({ name, paths, settings: { ...settings, watchedPercent } })
    clearErrors()
    if (!result.ok) {
      setProblems(result.errors)
      return
    }
    save.mutate(result.value)
  }

  return (
    <ModalFrame modal={modal} title={copy.title} onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.body}>
          <div className={styles.field}>
            <label htmlFor={ids.name}>{COMMON_COPY.name}</label>
            <input
              id={ids.name}
              className={styles.input}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={LIBRARY_DIALOG_COPY.namePlaceholder}
              autoComplete="off"
              aria-describedby={errors.length > 0 ? ids.errors : undefined}
            />
          </div>

          <LibraryKindFields kind={settings.kind} onPick={pickKind} />

          <IconField settings={settings} onChange={(icon) => change({ icon })} />

          <LibraryFolderFields
            paths={paths}
            onAdd={addPath}
            onRemove={(path) => setPaths((current) => current.filter((item) => item !== path))}
          />

          <LibrarySettingsFields
            settings={settings}
            onChange={change}
            watchedPercent={watchedPercent}
            onWatchedPercent={setWatchedPercent}
            layouts={library?.layouts ?? []}
          />

          {errors.length > 0 && (
            <ul id={ids.errors} className={styles.errors} role="alert">
              {errors.map((error) => (
                <li key={error} className={styles.error}>
                  <Icon name="alert" size={16} />
                  {error}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.actions}>
          {mode.kind === LIBRARY_DIALOG_MODES.edit && (
            <Button
              tone={BUTTON_TONES.danger}
              icon="trash"
              className={styles.delete}
              disabled={remove.isPending}
              onClick={() =>
                confirmingDelete ? remove.mutate(mode.library.id) : setConfirmingDelete(true)
              }
            >
              {confirmingDelete ? COMMON_COPY.deleteForGood : LIBRARY_DIALOG_COPY.deleteLibrary}
            </Button>
          )}
          <Button onClick={modal.close}>{COMMON_COPY.cancel}</Button>
          <Button type="submit" tone={BUTTON_TONES.primary} disabled={save.isPending}>
            {copy.submit}
          </Button>
        </div>
      </form>
    </ModalFrame>
  )
}
