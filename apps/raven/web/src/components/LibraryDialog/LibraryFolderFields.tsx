import { useId, useState } from 'react'
import { Button } from '@raven/ui'
import { FolderBrowser } from '@/components/FolderBrowser/FolderBrowser'
import { LIBRARY_DIALOG_COPY } from '@/components/LibraryDialog/copy'
import styles from '@/components/LibraryDialog/LibraryDialog.module.scss'

type LibraryFolderFieldsProps = {
  paths: readonly string[]
  onAdd: (path: string) => void
  onRemove: (path: string) => void
}

// The library's folders: those picked so far, the browser to pick more and a field to type one.
export const LibraryFolderFields = ({ paths, onAdd, onRemove }: LibraryFolderFieldsProps) => {
  const id = useId()
  const [typedPath, setTypedPath] = useState('')
  return (
    <fieldset className={styles.group} aria-describedby={id}>
      <legend>{LIBRARY_DIALOG_COPY.folders}</legend>
      <p id={id} className={styles.hint}>
        {LIBRARY_DIALOG_COPY.foldersHint}
      </p>
      {paths.length > 0 && (
        <ul className={styles.paths}>
          {paths.map((path) => (
            <li key={path} className={styles.pathRow}>
              <span className={styles.pathText}>{path}</span>
              <Button
                icon="close"
                aria-label={LIBRARY_DIALOG_COPY.removePath(path)}
                onClick={() => onRemove(path)}
              />
            </li>
          ))}
        </ul>
      )}
      <FolderBrowser onChoose={onAdd} exclude={paths} />
      <div className={styles.typed}>
        <label htmlFor={`${id}-typed`} className="visually-hidden">
          {LIBRARY_DIALOG_COPY.folderPath}
        </label>
        <input
          id={`${id}-typed`}
          className={styles.input}
          value={typedPath}
          onChange={(event) => setTypedPath(event.target.value)}
          placeholder={LIBRARY_DIALOG_COPY.pathPlaceholder}
          autoComplete="off"
        />
        <Button
          icon="plus"
          disabled={typedPath.trim() === ''}
          onClick={() => {
            onAdd(typedPath.trim())
            setTypedPath('')
          }}
        >
          {LIBRARY_DIALOG_COPY.add}
        </Button>
      </div>
    </fieldset>
  )
}
