import { isSearchRead, useSearch } from '@raven/ui/search'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { FoundShelves, type OpenFoundProps } from '@/components/FoundShelves'
import { QueryBody } from '@/components/QueryBody'
import { SearchBox } from '@/components/SearchBox'
import { Failed, Loading, Message } from '@/components/StatusViews'
import { VEGA_COPY } from '@/copy'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { useHomeSearch, useLibraries, usePeopleSearch } from '@/queries/queries'
import { foundShelvesOf } from '@/search/searchShelves'
import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type ResultsProps = {
  query: string
  openingKey: string | null
  onOpen: (props: OpenFoundProps) => void
}

const Results = ({ query, openingKey, onOpen }: ResultsProps) => {
  const titles = useHomeSearch(query)
  const people = usePeopleSearch(query)
  const libraries = useLibraries()
  // The people come under the titles, so they wait for them, but not for a search by title that failed.
  const shelves =
    titles.isPending || libraries.data === undefined
      ? []
      : foundShelvesOf({ titles: titles.data, libraries: libraries.data, people: people.data })
  const isRead = isSearchRead({ titles, people })
  return (
    <QueryBody query={libraries}>
      {titles.isError && <Failed onRetry={() => void titles.refetch()} />}
      <FoundShelves shelves={shelves} openingKey={openingKey} onOpen={onOpen} />
      {shelves.length === 0 && !isRead && !titles.isError && <Loading />}
      {shelves.length === 0 && isRead && (
        <Message message={VEGA_COPY.search.nothingMatches(query)} />
      )}
    </QueryBody>
  )
}

type SearchScreenProps = { screen: Screen<typeof SCREEN_KINDS.search> }

/**
 * The search through every library, by title and by the name of anyone who acts in, directs or
 * produces one, as every other Raven has it. Opening a card keeps the search and the card on the
 * stack, so Back opens on both; a new search leaves the remote where the viewer has it.
 */
export const SearchScreen = ({ screen }: SearchScreenProps) => {
  const { query: asked, leftFrom } = screen
  const open = useNavigation((state) => state.open)
  const replace = useNavigation((state) => state.replace)
  const search = useSearch({ initial: asked })
  const { query } = search
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {VEGA_COPY.search.title}
        </Text>
        <SearchBox
          label={VEGA_COPY.search.label}
          search={search}
          hasTVPreferredFocus={leftFrom === null}
        />
      </View>
      {query !== '' && (
        <Results
          query={query}
          openingKey={query === asked ? leftFrom : null}
          onOpen={(opened) => {
            replace({ kind: SCREEN_KINDS.search, query, leftFrom: opened.leftFrom })
            open(opened.screen)
          }}
        />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.large, paddingVertical: SPACE.edge },
  header: { gap: SPACE.medium, paddingHorizontal: SPACE.edge, alignItems: 'flex-start' },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
})
