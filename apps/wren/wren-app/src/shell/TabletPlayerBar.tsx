import type { Track } from '@raven/core'
import { playingTrackOf, useAudioQueue } from '@raven/ui/headless'
import { usePlayedQuality } from '@raven/native/headless'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { factsLineOf, PLAYER_COPY, TRANSPORTS, WREN_ICONS } from '@raven/wren'
import { SCRUBBERS, Scrubber } from '@/player/Scrubber'
import { Transport } from '@/player/Transport'
import { useNowPlaying, type WrenSession, useWren } from '@raven/wren-native'
import { WREN_ROUTES } from '@raven/wren-native/headless'
import { type WrenTheme, themedStyles, QualityChips, useIsPortrait } from '@/theme/wrenTheme'
import { RADIUS, SHELL_SIZES, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { IconButton } from '@/ui/IconButton'
import { TrackCoverMenu } from '@/ui/CoverMenu'
import { HeldArt, coverHoldPropsOf } from '@/ui/HeldArt'
import { pressedStyleOf } from '@/ui/press'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  bar: {
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderTopColor: colors.line,
    borderTopWidth: SIZE.hairline,
    flexDirection: 'row',
    gap: SPACE.s5,
    minHeight: SHELL_SIZES.tabletPlayerBar,
    paddingHorizontal: SPACE.s6,
  },
  side: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: SPACE.s3 },
  end: { justifyContent: 'flex-end' },
  nowPlaying: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: SPACE.s4 },
  text: { flex: 1 },
  title: { ...TYPE.rowStrong, color: colors.text },
  line: { ...TYPE.meta, color: colors.text2 },
  error: { ...TYPE.meta, color: colors.accentText },
  centre: { alignItems: 'center' },
}))

type PlayingBarProps = { session: WrenSession; track: Track }

function PlayingBar({ session, track }: PlayingBarProps) {
  const styles = useStyles()
  const router = useRouter()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const openMenu = () => setIsMenuOpen(true)
  const { bottom } = useSafeAreaInsets()
  const centreWidth = useIsPortrait() ? SHELL_SIZES.uprightScrubber : SHELL_SIZES.scrubber
  const { cover, artists, length, error } = useNowPlaying({ session, track })
  const quality = usePlayedQuality({ track })
  const clear = useAudioQueue((store) => store.clear)
  const openNowPlaying = () => router.push(WREN_ROUTES.nowPlaying)
  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      <View style={styles.side}>
        <Pressable
          {...coverHoldPropsOf(openMenu)}
          accessibilityLabel={PLAYER_COPY.open({ title: track.title, artists })}
          accessibilityRole="button"
          onPress={openNowPlaying}
          style={pressedStyleOf({ style: styles.nowPlaying })}
        >
          <HeldArt
            cover={cover}
            onHold={openMenu}
            onPress={openNowPlaying}
            radius={RADIUS.thumb}
            size={SHELL_SIZES.barArt}
          />
          <View style={styles.text}>
            <Text numberOfLines={1} style={styles.title}>
              {track.title}
            </Text>
            <Text numberOfLines={1} style={error === null ? styles.line : styles.error}>
              {error ?? factsLineOf([artists, track.album.title])}
            </Text>
            {quality !== null && error === null && <QualityChips quality={quality} />}
          </View>
        </Pressable>
      </View>
      <View style={[styles.centre, { width: centreWidth }]}>
        <Transport kind={TRANSPORTS.bar} />
        <Scrubber kind={SCRUBBERS.bar} length={length} />
      </View>
      <View style={[styles.side, styles.end]}>
        <IconButton icon={WREN_ICONS.lyrics} label={PLAYER_COPY.lyrics} onPress={openNowPlaying} />
        <IconButton icon={WREN_ICONS.upNext} label={PLAYER_COPY.upNext} onPress={openNowPlaying} />
        <IconButton icon={WREN_ICONS.output} label={PLAYER_COPY.output} onPress={openNowPlaying} />
        <IconButton icon={WREN_ICONS.close} label={PLAYER_COPY.close} onPress={clear} />
      </View>
      {isMenuOpen && <TrackCoverMenu onClose={() => setIsMenuOpen(false)} track={track} />}
    </View>
  )
}

/**
 * The tablet's player bar along the foot of every page while a track is queued: what plays and
 * its format as chips, Previous, Play or Pause and Next over the scrubber in the middle, then
 * Lyrics, Up next and Output, which open Now Playing, and an X that stops the music and empties
 * the queue, which takes the bar away.
 */
export function TabletPlayerBar() {
  const session = useWren()
  const track = useAudioQueue(playingTrackOf)
  return session !== null && track !== null && <PlayingBar session={session} track={track} />
}
