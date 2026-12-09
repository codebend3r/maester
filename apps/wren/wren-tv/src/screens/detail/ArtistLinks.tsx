import type { ArtistCredit } from '@raven/core'
import { ALBUM_COPY } from '@raven/wren'
import { router } from 'expo-router'
import { Text, View } from 'react-native'

import { WREN_PAGES, pageHref } from '@raven/wren-native/headless'
import { SPACE, TYPE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'
import { FOCUS_ROLES, Focusable } from '@/ui/Focusable'

const useStyles = themedStyles(({ colors }) => ({
  links: { columnGap: SPACE.s2, flexDirection: 'row', flexWrap: 'wrap' },
  name: { ...TYPE.row, color: colors.accentText },
  // Lit by the remote: the text's own colour, underlined, so the name stays in line with the title.
  lit: { color: colors.text, textDecorationLine: 'underline' },
}))

type ArtistLinksProps = { artists: readonly ArtistCredit[] }

// An album's artists in the accent under its title, each opening the artist's page.
export function ArtistLinks({ artists }: ArtistLinksProps) {
  const styles = useStyles()
  return (
    <View style={styles.links}>
      {artists.map((artist) => (
        <Focusable
          key={artist.id}
          label={ALBUM_COPY.openArtist(artist.name)}
          onPress={() => router.push(pageHref({ page: WREN_PAGES.artist, id: artist.id }))}
          hasRing={false}
          role={FOCUS_ROLES.link}
        >
          {({ isFocused }) => (
            <Text style={[styles.name, isFocused && styles.lit]}>{artist.name}</Text>
          )}
        </Focusable>
      ))}
    </View>
  )
}
