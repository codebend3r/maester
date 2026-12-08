import { SETTINGS_COPY } from '@raven/wren'
import { View } from 'react-native'

import { NotedGroup } from '@/screens/settings/NotedGroup'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import { CheckRow } from '@/ui/CheckRow'
import { GroupedList } from '@/ui/GroupedList'
import { type WrenSession, useMusicLibraries } from '@raven/wren-native'

type LibraryGroupProps = { session: WrenSession }

/**
 * The server's music libraries, one of them worn: Home, Search and the collection show the one
 * picked. It draws nothing until the server has named a music library.
 */
export function LibraryGroup({ session }: LibraryGroupProps) {
  const music = useMusicLibraries(session)
  const change = useWrenPrefs((state) => state.change)
  const [worn] = music.libraries
  return (
    worn !== undefined && (
      <NotedGroup note={SETTINGS_COPY.libraryNote}>
        <View accessibilityLabel={SETTINGS_COPY.library} accessibilityRole="radiogroup">
          <GroupedList heading={SETTINGS_COPY.library}>
            {music.all.map(({ id, name }) => (
              <CheckRow
                isPicked={id === worn.id}
                key={id}
                label={name}
                onPress={() => change({ libraryId: id })}
              />
            ))}
          </GroupedList>
        </View>
      </NotedGroup>
    )
  )
}
