import { KIT_COPY, LIBRARY_PAGE_COPY, LIBRARY_SEGMENTS, WREN_ICONS } from '@raven/wren'
import type { WrenSession } from '@raven/wren-native'
import { libraryHref } from '@raven/wren-native/headless'
import { useRouter } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

import { useDownloadsSummary } from '@/screens/library/downloadsSummary'
import { type WrenTheme, themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { pressedStyleOf } from '@/ui/press'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: RADIUS.lg,
    flexDirection: 'row',
    gap: SPACE.s4,
    padding: SPACE.s4,
  },
  tile: {
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderRadius: RADIUS.item,
    height: SIZE.rowArt,
    justifyContent: 'center',
    width: SIZE.rowArt,
  },
  emptyTile: { backgroundColor: colors.line },
  text: { flex: 1 },
  title: { ...TYPE.compactTitle, color: colors.text },
  line: { ...TYPE.meta, color: colors.text2 },
}))

type DownloadsCardProps = { session: WrenSession }

/**
 * Library's first card: what is downloaded from this server and what is on its way, opening
 * Downloads. It is there with nothing downloaded too, quiet and saying so, so the rows under it
 * never move.
 */
export function DownloadsCard({ session }: DownloadsCardProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const router = useRouter()
  const { isEmpty, line } = useDownloadsSummary(session.server.id)
  return (
    <Pressable
      accessibilityLabel={KIT_COPY.labelled({ label: LIBRARY_PAGE_COPY.downloads, value: line })}
      accessibilityRole="button"
      onPress={() => router.push(libraryHref(LIBRARY_SEGMENTS.downloads))}
      style={pressedStyleOf({ style: styles.card })}
    >
      <View style={[styles.tile, isEmpty && styles.emptyTile]}>
        <WrenIcon
          color={isEmpty ? colors.text2 : colors.accentText}
          name={WREN_ICONS.downloads}
          size={SIZE.icon}
        />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{LIBRARY_PAGE_COPY.downloads}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      <WrenIcon color={colors.text3} name={WREN_ICONS.chevronRight} size={SIZE.smallIcon} />
    </Pressable>
  )
}
