import type { Track } from '@raven/core'
import { playingTrackOf, useAudioQueue } from '@raven/ui/headless'
import { useRouter } from 'expo-router'
import { type ComponentType, useState } from 'react'
import { Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { MENU_VIEWS, type MenuView, NOW_PLAYING_COPY, PANES, type Pane } from '@raven/wren'
import { TrackMenu } from '@/components/TrackMenu'
import { useTrackLike, type WrenSession, useWren } from '@raven/wren-native'
import { PhonePlayer } from '@/screens/nowPlaying/PhonePlayer'
import { CloseButton } from '@/screens/nowPlaying/PlayerHeader'
import { TabletPlayer } from '@/screens/nowPlaying/TabletPlayer'
import type { PlayerLayoutProps } from '@/screens/nowPlaying/playerLayout'
import { usePlaying } from '@/screens/nowPlaying/usePlaying'
import { type WrenTheme, themedStyles, useFormFactor, useIsPortrait } from '@/theme/wrenTheme'
import { SPACE, TYPE, FORM_FACTORS, type FormFactor } from '@/theme/wrenTokens'
import { TrackCoverMenu } from '@/ui/CoverMenu'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  idle: { backgroundColor: colors.bg, flex: 1 },
  idleBody: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  idleText: { ...TYPE.body, color: colors.text2 },
}))

const LAYOUT_VIEWS = {
  [FORM_FACTORS.phone]: PhonePlayer,
  [FORM_FACTORS.tablet]: TabletPlayer,
} as const satisfies Record<FormFactor, ComponentType<PlayerLayoutProps>>

/**
 * The layout for the screen: the tablet's two columns on a tablet held sideways, the phone's
 * panes otherwise, since an upright tablet's player column would be too narrow for the player.
 */
const usePlayerFormFactor = (): FormFactor => {
  const formFactor = useFormFactor()
  const isPortrait = useIsPortrait()
  return isPortrait ? FORM_FACTORS.phone : formFactor
}

// Whether a song is queued for the sheet to show.
const SHEET_STATES = { idle: 'idle', playing: 'playing' } as const

type SheetState = (typeof SHEET_STATES)[keyof typeof SHEET_STATES]

// What the sheet shows: nothing queued, or the song that plays.
type Sheet =
  | { state: typeof SHEET_STATES.idle }
  | { state: typeof SHEET_STATES.playing; track: Track }

type SheetViewProps<K extends SheetState> = { session: WrenSession; sheet: Sheet & { state: K } }

/**
 * A song is queued: the layout for the screen, and the song's menu over it, opened on its
 * actions from More or on the listener's playlists from Add to playlist.
 */
function PlayingSheet({ session, sheet: { track } }: SheetViewProps<typeof SHEET_STATES.playing>) {
  const playing = usePlaying({ session, track })
  const like = useTrackLike({ session, track })
  const [menu, setMenu] = useState<MenuView | null>(null)
  const [isCoverMenuOpen, setIsCoverMenuOpen] = useState(false)
  const [pane, setPane] = useState<Pane>(PANES.player)
  const Layout = LAYOUT_VIEWS[usePlayerFormFactor()]
  return (
    <>
      <Layout
        actions={{
          like,
          onAddToPlaylist: () => setMenu(MENU_VIEWS.playlists),
          onMore: () => setMenu(MENU_VIEWS.actions),
        }}
        onCoverMenu={() => setIsCoverMenuOpen(true)}
        onPane={setPane}
        pane={pane}
        playing={playing}
      />
      {isCoverMenuOpen && (
        <TrackCoverMenu onClose={() => setIsCoverMenuOpen(false)} track={track} />
      )}
      {menu !== null && (
        <TrackMenu like={like} onClose={() => setMenu(null)} startsOn={menu} track={track} />
      )}
    </>
  )
}

// Nothing is queued: the way down, and that nothing plays.
function IdleSheet() {
  const styles = useStyles()
  const router = useRouter()
  const { top, left, right } = useSafeAreaInsets()
  const edges = {
    paddingTop: top + SPACE.s2,
    paddingLeft: left + SPACE.s3,
    paddingRight: right + SPACE.s3,
  }
  return (
    <View style={[styles.idle, edges]}>
      <CloseButton onClose={() => router.back()} />
      <View style={styles.idleBody}>
        <Text style={styles.idleText}>{NOW_PLAYING_COPY.nothing}</Text>
      </View>
    </View>
  )
}

type SheetViews = { [K in SheetState]: ComponentType<SheetViewProps<K>> }

const SHEET_VIEWS = {
  [SHEET_STATES.idle]: IdleSheet,
  [SHEET_STATES.playing]: PlayingSheet,
} as const satisfies SheetViews

// Typed as the mapped type, so a state looks up the view that takes that state's sheet.
const SHEETS: SheetViews = SHEET_VIEWS

function SheetView<K extends SheetState>({ session, sheet }: SheetViewProps<K>) {
  const Shown: ComponentType<SheetViewProps<K>> = SHEETS[sheet.state]
  return <Shown session={session} sheet={sheet} />
}

type NowPlayingSheetProps = { session: WrenSession }

function NowPlayingSheet({ session }: NowPlayingSheetProps) {
  const track = useAudioQueue(playingTrackOf)
  const sheet: Sheet =
    track === null ? { state: SHEET_STATES.idle } : { state: SHEET_STATES.playing, track }
  return <SheetView session={session} sheet={sheet} />
}

/**
 * `/now-playing`, the player opened up: the cover large, the song with its heart and Add to
 * playlist beside its name, the scrubber with the time played and the time left, and Previous,
 * Play or Pause and Next. On a phone a bar at the foot swaps the player for the lyrics (a synced
 * line plays from where it is sung) or Up next (Shuffle, Repeat and Clear over the songs, each
 * playable, dragged to another place or swiped away). On a tablet held sideways those two are
 * the tabs of one pane beside the player.
 */
export function NowPlaying() {
  const session = useWren()
  return session !== null && <NowPlayingSheet key={session.server.id} session={session} />
}
