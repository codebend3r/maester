import type { Library } from '@raven/core'
import { SETTINGS_COPY } from '@raven/wren'
import { CheckChoices } from '@/screens/Settings/CheckChoices'
import { NotedGroup } from '@/screens/Settings/NotedGroup'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import { useMusicLibraries } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

type LibraryChoicesProps = {
  libraries: readonly Library[]
  // The library Wren shows now.
  worn: Library
}

function LibraryChoices({ libraries, worn }: LibraryChoicesProps) {
  const change = useWrenPrefs((state) => state.change)
  return (
    <NotedGroup heading={SETTINGS_COPY.library} note={SETTINGS_COPY.libraryNote}>
      <CheckChoices
        choices={libraries.map(({ id, name }) => ({ key: id, label: name }))}
        label={SETTINGS_COPY.library}
        onSelect={(libraryId) => change({ libraryId })}
        selected={worn.id}
      />
    </NotedGroup>
  )
}

/**
 * The server's music libraries, one of them worn: Home, Search and the collection show the one
 * picked. It draws nothing until the server has named a music library.
 */
export function LibraryGroup() {
  const music = useMusicLibraries(wrenClient)
  const [worn] = music.libraries
  return worn !== undefined && <LibraryChoices libraries={music.all} worn={worn} />
}
