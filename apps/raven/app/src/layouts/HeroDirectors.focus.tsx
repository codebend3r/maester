import { DIRECTORS_COPY } from '@raven/core'
import { type ComponentRef, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { useOpenerFocus, useOpeningFocus } from '@/layouts/focus'
import { FocusBand } from '@/layouts/FocusBand'
import type { ItemLayoutProps } from '@/layouts/itemKit'
import { Text } from '@/layouts/Text'
import type { HeroDirector } from '@/queries/itemPage'
import { TV_SIZES } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

type DirectorsProps = {
  // Whether the remote may land on a name: not until Play is there to take the opening focus.
  canFocus: boolean
  onOpen: ItemLayoutProps['onOpen']
}

type DirectorProps = DirectorsProps & { director: HeroDirector }

// A director the remote moves to and selects to open their page; Back from it lands here again.
const Director = ({ director, canFocus, onOpen }: DirectorProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { settle } = useOpeningFocus()
  const { remember } = useOpenerFocus({ place: `director:${director.key}`, view })
  const styles = useStyles()
  return (
    <Pressable
      ref={view}
      accessibilityLabel={DIRECTORS_COPY.person(director.name)}
      accessibilityRole="link"
      focusable={canFocus}
      onFocus={settle}
      onPress={() => {
        remember()
        onOpen(director.target)
      }}
      style={({ focused }) => [styles.link, focused && styles.focused]}
    >
      <Text style={styles.name}>{director.name}</Text>
    </Pressable>
  )
}

type FocusDirectorsProps = DirectorsProps & { directors: readonly HeroDirector[] }

/**
 * Who directed a title, under its name, each name opening that person's page as a cast card does.
 * A focus band of its own, so Up from the marks lands on the first name wherever the marks stand.
 */
export const FocusDirectors = ({ directors, ...rest }: FocusDirectorsProps) => {
  const styles = useStyles()
  return (
    <FocusBand>
      <View style={styles.row}>
        <Text style={styles.lead}>{DIRECTORS_COPY.lead}</Text>
        {directors.map((director) => (
          <Director key={director.key} director={director} {...rest} />
        ))}
      </View>
    </FocusBand>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: TV_SIZES.space1,
    },
    lead: { color: colours.text, fontSize: TV_SIZES.textLg },
    name: { color: colours.text, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    // Ringed as the way back to a show is while the remote is on it.
    link: {
      padding: TV_SIZES.space1,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    focused: { borderColor: colours.text },
  }),
)
