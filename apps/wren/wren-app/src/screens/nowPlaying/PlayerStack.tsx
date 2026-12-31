import { type SongActions, TRANSPORTS } from '@raven/wren'
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'

import { SCRUBBERS, Scrubber } from '@/player/Scrubber'
import { Transport } from '@/player/Transport'
import { PlayerCover } from '@/screens/nowPlaying/PlayerCover'
import { PlayerExtras } from '@/screens/nowPlaying/PlayerExtras'
import { SongTitle } from '@/screens/nowPlaying/SongTitle'
import type { Playing } from '@/screens/nowPlaying/usePlaying'
import { heldStyles, usePhoneHold } from '@/theme/wrenTheme'
import { PHONE_HOLDS, type PhoneHold, PLAYER_SIZES, SPACE } from '@/theme/wrenTokens'

/**
 * The share of the window's height the cover may take: over the controls, so a short phone still
 * fits them, or beside them on a phone held sideways, between the header and the bar.
 */
const ART_HEIGHT_SHARES = {
  [PHONE_HOLDS.upright]: 0.4,
  [PHONE_HOLDS.sideways]: 0.55,
} as const satisfies Record<PhoneHold, number>

const styles = StyleSheet.create({
  pane: { flex: 1 },
  player: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: PLAYER_SIZES.gutter },
})

const useHeldStyles = heldStyles({
  [PHONE_HOLDS.upright]: {
    player: { alignItems: 'center', gap: SPACE.s5, paddingVertical: SPACE.s5 },
    controls: { alignSelf: 'stretch', gap: SPACE.s5 },
  },
  [PHONE_HOLDS.sideways]: {
    player: {
      alignItems: 'flex-start',
      flexDirection: 'row',
      gap: SPACE.s8,
      paddingVertical: SPACE.s2,
    },
    controls: { flex: 1, gap: SPACE.s3 },
  },
})

type PlayerStackProps = {
  playing: Playing
  actions: SongActions
  // Opens the song's cover menu.
  onCoverMenu: () => void
  // The width it is given: the phone's window, or the tablet's player column.
  width: number
}

/**
 * The player, as the phone's player pane and the tablet's first column draw it: the cover
 * large, the song with its heart and Add to playlist, the scrubber over its times, Previous,
 * Play or Pause and Next, the volume and a book's speed. A phone held sideways, too short to stack
 * them, sets the cover beside the rest. It scrolls when a short window cannot hold it.
 */
export function PlayerStack({ playing, actions, onCoverMenu, width }: PlayerStackProps) {
  const hold = usePhoneHold()
  const held = useHeldStyles()
  const { height } = useWindowDimensions()
  const artSize = Math.min(
    width - 2 * PLAYER_SIZES.gutter,
    PLAYER_SIZES.art,
    height * ART_HEIGHT_SHARES[hold],
  )
  return (
    <ScrollView contentContainerStyle={[styles.player, held.player]} style={styles.pane}>
      <PlayerCover
        cover={playing.cover}
        onMenu={onCoverMenu}
        size={artSize}
        track={playing.track}
      />
      <View style={held.controls}>
        <SongTitle
          like={actions.like}
          onAddToPlaylist={actions.onAddToPlaylist}
          playing={playing}
        />
        <Scrubber kind={SCRUBBERS.player} length={playing.length} />
        <Transport kind={TRANSPORTS.player} />
        <PlayerExtras isAudiobook={playing.isAudiobook} />
      </View>
    </ScrollView>
  )
}
