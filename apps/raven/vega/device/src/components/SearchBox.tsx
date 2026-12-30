import type { Search } from '@raven/ui/search'
import { StyleSheet, TextInput } from 'react-native'

import { COLOURS, FONT_SIZES, RADII, SPACE } from '@/theme/tokens'

type SearchBoxProps = {
  // The box's state, from `useSearch`, so it searches only once typing pauses.
  search: Search
  // What it searches, shown while it is empty and said aloud.
  label: string
  hasTVPreferredFocus?: boolean
}

// A search box the remote lands on: the TV's keyboard types into it, and its Search key runs it at once.
export const SearchBox = ({ search, label, hasTVPreferredFocus = false }: SearchBoxProps) => (
  <TextInput
    accessibilityLabel={label}
    hasTVPreferredFocus={hasTVPreferredFocus}
    placeholder={label}
    placeholderTextColor={COLOURS.lichen}
    value={search.text}
    onChangeText={search.setText}
    onSubmitEditing={() => search.searchNow()}
    returnKeyType="search"
    style={styles.box}
  />
)

const styles = StyleSheet.create({
  box: {
    minWidth: 640,
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
    color: COLOURS.bark,
    fontSize: FONT_SIZES.body,
  },
})
