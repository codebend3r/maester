import { albumCardDetail } from '@raven/core'
import { WREN_ICONS } from '@raven/wren'
import { classNames, hasPlayingTrackOf, shuffledTracksOf, useAudioQueue } from '@raven/ui/headless'
import {
  HOME_COPY,
  HOME_RECENT_CHOICES,
  HOME_RECENT_TITLES,
  LIBRARY_PAGE_COPY,
  OFFLINE_COPY,
  RECENT_SERVER_SORTS,
  countsLineOf,
  greetingOf,
  lineValueOf,
} from '@raven/wren'
import { useState } from 'react'
import { AlbumGrid } from '@/components/AlbumGrid/AlbumGrid'
import { ListNotice } from '@/components/ListNotice/ListNotice'
import { LIST_SHAPES } from '@/components/ListSkeleton/ListSkeleton'
import { Notice } from '@/components/Notice/Notice'
import { Section } from '@/components/Section/Section'
import { WrenLockup } from '@/components/WrenLockup/WrenLockup'
import { api } from '@/lib/api'
import { useDateFormat } from '@/lib/dateFormat'
import { COLLECTION_KINDS, albumsInOrderPath, collectionPath } from '@/routes'
import { ContinueCard } from '@/screens/Home/ContinueCard'
import { ShortcutCard } from '@/screens/Home/ShortcutCard'
import { Page } from '@/shell/Page/Page'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import { FORM_FACTORS, type FormFactor, useFormFactor } from '@/theme/formFactor'
import { SIZES } from '@/theme/tokens'
import { Card } from '@/ui/Card/Card'
import { SegmentedControl } from '@/ui/SegmentedControl/SegmentedControl'
import { ServerStatusChip } from '@/ui/ServerStatusChip/ServerStatusChip'
import { GRID_COLUMNS, type GridColumns } from '@/ui/TileGrid/TileGrid'
import styles from '@/screens/Home/Home.module.scss'
import {
  usePlaylists,
  useRecentAlbums,
  useSongCount,
  useMusicLibraries,
  toastFailure,
} from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

// How many rows of albums Home's grid shows.
const RECENT_ROWS = 6

// Home's grid holds six to the wide layout's row, one more than a list's.
const RECENT_COLUMNS = {
  [FORM_FACTORS.phone]: GRID_COLUMNS[FORM_FACTORS.phone],
  [FORM_FACTORS.tablet]: 6,
} as const satisfies GridColumns

// The narrow layout's header: the lockup, and whether the server answers. The sidebar has both.
function HomeHeader() {
  return (
    <header className={styles.header}>
      <WrenLockup size={SIZES.lockup} />
      <ServerStatusChip />
    </header>
  )
}

type OfflineProps = { message: string }

// With the server out of reach: that it is, and why.
function Offline({ message }: OfflineProps) {
  return (
    <Card className={styles.offline}>
      <h2 className={styles.offlineTitle}>{OFFLINE_COPY.title}</h2>
      <Notice text={message} />
    </Card>
  )
}

// The wide layout's second shortcut: the account's playlists.
function PlaylistsShortcut() {
  const playlists = usePlaylists(wrenClient)
  return (
    <ShortcutCard
      href={collectionPath(COLLECTION_KINDS.playlists)}
      icon={WREN_ICONS.playlist}
      title={LIBRARY_PAGE_COPY.playlists}
      value={lineValueOf({
        line: playlists.isSuccess ? countsLineOf({ playlists: playlists.data.length }) : null,
        none: HOME_COPY.firstPlaylist,
      })}
    />
  )
}

type ShortcutsProps = { formFactor: FormFactor }

// Shuffle all, and on the wide layout Playlists too.
function Shortcuts({ formFactor }: ShortcutsProps) {
  const music = useMusicLibraries(wrenClient)
  const songs = useSongCount({ session: wrenClient, search: '' })
  const playTracks = useAudioQueue((store) => store.playTracks)
  // A random page of each library, dealt anew each press: every song at once would be too many to queue.
  const shuffleAll = async () => {
    const tracks = await shuffledTracksOf({ api, libraries: music.libraries })
    playTracks({ tracks, isShuffled: true })
  }
  return (
    <div className={styles.shortcuts}>
      <ShortcutCard
        icon={WREN_ICONS.shuffle}
        isAccent
        isDisabled={songs === 0}
        onPress={() => {
          shuffleAll().catch(toastFailure)
        }}
        title={HOME_COPY.shuffleAll}
        value={lineValueOf({
          line: songs === null ? null : countsLineOf({ songs }),
          none: LIBRARY_PAGE_COPY.noneYet,
        })}
      />
      {formFactor === FORM_FACTORS.tablet && <PlaylistsShortcut />}
    </div>
  )
}

/**
 * Every music library's newest albums, six rows of them, by when they were added or when they
 * came out, as the control under the title sets, each under the date it is ordered by; See all
 * opens Albums in that same order.
 */
function RecentlyAdded() {
  const sort = useWrenPrefs((state) => state.homeSort)
  const change = useWrenPrefs((state) => state.change)
  const limit = RECENT_ROWS * RECENT_COLUMNS[useFormFactor()]
  const { albums, listing } = useRecentAlbums({ session: wrenClient, sort, limit })
  const format = useDateFormat()
  return (
    <Section seeAll={{ href: albumsInOrderPath({ sort }) }} title={HOME_RECENT_TITLES[sort]}>
      <SegmentedControl
        choices={HOME_RECENT_CHOICES}
        label={HOME_COPY.sortAlbums}
        onSelect={(homeSort) => change({ homeSort })}
        selected={sort}
      />
      {albums.length === 0 && (
        <ListNotice
          empty={LIBRARY_PAGE_COPY.noAlbums}
          listing={listing}
          shape={LIST_SHAPES.tiles}
        />
      )}
      <AlbumGrid
        albums={albums}
        columns={RECENT_COLUMNS}
        detailOf={(album) => albumCardDetail({ album, sort: RECENT_SERVER_SORTS[sort], format })}
      />
    </Section>
  )
}

/**
 * `/`, Wren's first tab: a greeting, the track to pick up again, the way to shuffle everything,
 * and what every music library gained lately.
 */
export function Home() {
  const formFactor = useFormFactor()
  const music = useMusicLibraries(wrenClient)
  const isBesideContinue = useAudioQueue(hasPlayingTrackOf)
  // Read once as Home opens, so a redraw never changes the greeting under the listener.
  const [greeting] = useState(() => greetingOf(new Date().getHours()))
  return (
    <Page className={styles.page}>
      {formFactor === FORM_FACTORS.phone && <HomeHeader />}
      <h1 className={styles.greeting}>{greeting}</h1>
      {music.failure !== null && <Offline message={music.failure.message} />}
      <div className={classNames([styles.feature, isBesideContinue && styles.continuing])}>
        <ContinueCard />
        <Shortcuts formFactor={formFactor} />
      </div>
      <RecentlyAdded />
    </Page>
  )
}
