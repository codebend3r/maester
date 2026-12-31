import type { Track } from '@raven/core'
import { isPlayingOf, playingTrackOf, useAudioQueue } from '@raven/ui/headless'
import { progressOf } from '@raven/wren'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useNowPlaying, type WrenSession, useWren } from '@raven/wren-native'
import { WREN_ROUTES } from '@raven/wren-native/headless'
import { CHROMES } from '@/shell/chrome'
import { sidesClearOf } from '@/shell/pageInsets'
import { useChrome } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SIZE, SPACE } from '@/theme/wrenTokens'
import { TrackCoverMenu } from '@/ui/CoverMenu'
import { MiniPlayer } from '@/ui/MiniPlayer'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  place: { backgroundColor: colors.bg },
}))

type TrackBarProps = {
  session: WrenSession
  track: Track
  // Whether nothing is under the bar to count the home indicator, so the bar clears it itself.
  isAtFoot: boolean
}

function TrackBar({ session, track, isAtFoot }: TrackBarProps) {
  const styles = useStyles()
  const router = useRouter()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const safe = useSafeAreaInsets()
  const { cover, artists, length, error } = useNowPlaying({ session, track })
  const isPlaying = useAudioQueue(isPlayingOf)
  const position = useAudioQueue((store) => store.position)
  const toggle = useAudioQueue((store) => store.toggle)
  const next = useAudioQueue((store) => store.next)
  const clear = useAudioQueue((store) => store.clear)
  // The card floats on the ground, 10 in from the edges, clear of a notch beside it, and 8 above what is under it.
  const edges = {
    paddingBottom: (isAtFoot ? safe.bottom : 0) + SPACE.s2,
    ...sidesClearOf({ safe, least: SIZE.floatInset }),
  }
  return (
    <View style={[styles.place, edges]}>
      <MiniPlayer
        artists={artists}
        cover={cover}
        error={error}
        isPlaying={isPlaying}
        onArtHold={() => setIsMenuOpen(true)}
        onClose={clear}
        onNext={next}
        onOpen={() => router.push(WREN_ROUTES.nowPlaying)}
        onToggle={toggle}
        progress={progressOf({ position, length })}
        title={track.title}
      />
      {isMenuOpen && <TrackCoverMenu onClose={() => setIsMenuOpen(false)} track={track} />}
    </View>
  )
}

/**
 * The phone's mini player while a track is queued: its cover, title and artists, play or
 * pause, next and an X that stops the music and empties the queue; tapped or swiped up, it opens
 * Now Playing, and its cover held, the song's cover menu. It sits above the tab bar, or at the
 * foot of a page without one; never on sign-in or Now Playing.
 */
export function NowPlayingBar() {
  const session = useWren()
  const chrome = useChrome()
  const track = useAudioQueue(playingTrackOf)
  return (
    session !== null &&
    chrome !== CHROMES.bare &&
    track !== null && (
      <TrackBar isAtFoot={chrome === CHROMES.page} session={session} track={track} />
    )
  )
}
