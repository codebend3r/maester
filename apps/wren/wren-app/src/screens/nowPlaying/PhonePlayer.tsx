import { PANES, type Pane, TRANSPORTS, paneAfter } from '@raven/wren'
import type { ComponentType, ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { SCRUBBERS, Scrubber } from '@/player/Scrubber'
import { Transport } from '@/player/Transport'
import { BottomBar } from '@/screens/nowPlaying/BottomBar'
import { LyricsView } from '@/screens/nowPlaying/LyricsView'
import { PlayerHeader } from '@/screens/nowPlaying/PlayerHeader'
import { PlayerStack } from '@/screens/nowPlaying/PlayerStack'
import { CompactSong } from '@/screens/nowPlaying/SongTitle'
import { UP_NEXT_PLACES, UpNext } from '@/screens/nowPlaying/UpNext'
import type { PlayerLayoutProps } from '@/screens/nowPlaying/playerLayout'
import { type WrenTheme, heldStyles, themedStyles } from '@/theme/wrenTheme'
import { PHONE_HOLDS, PLAYER_SIZES, SPACE } from '@/theme/wrenTokens'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  sheet: { backgroundColor: colors.bg, flex: 1 },
  header: { paddingHorizontal: SPACE.s3 },
  lyrics: { flex: 1, paddingHorizontal: PLAYER_SIZES.gutter },
  bar: { paddingHorizontal: PLAYER_SIZES.gutter, paddingTop: SPACE.s3 },
}))

// Sideways, the song over its controls takes a pane's first half, and what it is for the second.
const HALF = '50%'

const useHeldStyles = heldStyles({
  [PHONE_HOLDS.upright]: {
    pane: { flex: 1 },
    song: {
      paddingBottom: SPACE.s3,
      paddingHorizontal: PLAYER_SIZES.gutter,
      paddingTop: SPACE.s4,
    },
    body: { flex: 1 },
    controls: {
      gap: SPACE.s3,
      paddingHorizontal: PLAYER_SIZES.gutter,
      paddingTop: SPACE.s3,
    },
  },
  [PHONE_HOLDS.sideways]: {
    pane: { flex: 1, gap: SPACE.s4, justifyContent: 'center' },
    song: { paddingHorizontal: PLAYER_SIZES.gutter, width: HALF },
    body: { bottom: 0, left: HALF, position: 'absolute', right: 0, top: 0 },
    controls: { gap: SPACE.s3, paddingHorizontal: PLAYER_SIZES.gutter, width: HALF },
  },
})

type PaneProps = Pick<PlayerLayoutProps, 'playing' | 'actions' | 'onCoverMenu'>

type CompactPaneProps = Pick<PaneProps, 'playing'> & {
  // What fills the middle: the lyrics, or Up next.
  body: ReactNode
  // What sits under it: the scrubber and the transport, or the transport alone.
  controls: ReactNode
}

/**
 * A pane beside the player's own: the song and its controls around what the pane is for. It is one
 * tree however the phone is held, so the body keeps its place as the phone turns.
 */
function CompactPane({ playing, body, controls }: CompactPaneProps) {
  const held = useHeldStyles()
  return (
    <View style={held.pane}>
      <View style={held.song}>
        <CompactSong playing={playing} />
      </View>
      <View style={held.body}>{body}</View>
      <View style={held.controls}>{controls}</View>
    </View>
  )
}

// The lyrics, the scrubber and transport under them.
function LyricsPane({ playing }: PaneProps) {
  const styles = useStyles()
  return (
    <CompactPane
      body={
        <View style={styles.lyrics}>
          <LyricsView lyrics={playing.lyrics} />
        </View>
      }
      controls={
        <>
          <Scrubber kind={SCRUBBERS.player} length={playing.length} />
          <Transport kind={TRANSPORTS.lyrics} />
        </>
      }
      playing={playing}
    />
  )
}

// What plays next, under what changes the queue, the transport under it.
function UpNextPane({ playing }: PaneProps) {
  return (
    <CompactPane
      body={
        <UpNext
          place={UP_NEXT_PLACES.sheet}
          session={playing.session}
          sourceName={playing.title.sourceName}
        />
      }
      controls={<Transport kind={TRANSPORTS.queue} />}
      playing={playing}
    />
  )
}

// The player itself, as wide as the window.
function PlayerPane({ playing, actions, onCoverMenu }: PaneProps) {
  const { width } = useWindowDimensions()
  return <PlayerStack actions={actions} onCoverMenu={onCoverMenu} playing={playing} width={width} />
}

const PANE_VIEWS = {
  [PANES.player]: PlayerPane,
  [PANES.lyrics]: LyricsPane,
  [PANES.upNext]: UpNextPane,
} as const satisfies Record<Pane, ComponentType<PaneProps>>

/**
 * The phone's Now Playing, over everything: the header, the pane picked (the player, the
 * lyrics or Up next) and the bar along the foot that picks it. Held sideways, each pane sets side
 * by side what it stacks upright, clear of the notch.
 */
export function PhonePlayer({ playing, actions, onCoverMenu, pane, onPane }: PlayerLayoutProps) {
  const styles = useStyles()
  const { top, bottom, left, right } = useSafeAreaInsets()
  const edges = {
    paddingTop: top + SPACE.s2,
    paddingBottom: bottom + SPACE.s2,
    paddingLeft: left,
    paddingRight: right,
  }
  const PaneView = PANE_VIEWS[pane]
  return (
    <View style={[styles.sheet, edges]}>
      <View style={styles.header}>
        <PlayerHeader onClose={playing.close} onMore={actions.onMore} title={playing.title} />
      </View>
      <PaneView actions={actions} onCoverMenu={onCoverMenu} playing={playing} />
      <View style={styles.bar}>
        <BottomBar
          onPane={(pressed) => onPane(paneAfter({ current: pane, pressed }))}
          output={playing.output}
          pane={pane}
        />
      </View>
    </View>
  )
}
