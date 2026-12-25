import {
  type AlbumDetails,
  type AlbumTrack,
  QUEUE_SOURCE_KINDS,
  albumDiscsOf,
  artistNames,
} from '@raven/core'
import { BROWSE_KINDS } from '@raven/native/headless'
import { useIsOwner, useServerAlbumFavourite } from '@raven/ui/headless'
import { ALBUM_COPY, albumMetaOf, PLAYER_COPY, SONG_LEADS, WREN_ICONS } from '@raven/wren'
import { useState } from 'react'
import { SectionList, Text } from 'react-native'

import { DetailAction } from '@/components/DetailAction'
import { DownloadButton } from '@/components/DownloadButton'
import { FavouriteAction } from '@/components/FavouriteAction'
import { TracksMenu } from '@/components/TrackMenu'
import { TrackRow } from '@/components/TrackRow'
import { DOWNLOAD_SOURCES } from '@/downloads/downloadEntries'
import { useSavedAlbum, useSavedCover } from '@/downloads/savedDetails'
import { useCovers, toastFailure, useWrenAccount, type WrenSession } from '@raven/wren-native'
import { ArtistLinks } from '@/screens/detail/ArtistLinks'
import { ChooseCoverSheet } from '@/screens/detail/ChooseCoverSheet'
import { CollectionHead } from '@/screens/detail/CollectionHead'
import { DetailRoute } from '@/screens/detail/DetailRoute'
import { DetailSplit } from '@/screens/detail/DetailSplit'
import { QueueAction } from '@/screens/detail/QueueAction'
import { useTracklist } from '@/screens/detail/useTracklist'
import { type WrenTheme, themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { SPACE, TYPE } from '@/theme/wrenTokens'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  disc: { ...TYPE.overline, color: colors.text3, paddingBottom: SPACE.s2, paddingTop: SPACE.s5 },
}))

type AlbumPageProps = { session: WrenSession; details: AlbumDetails }

type AlbumDisc = { key: string; title: string | null; data: AlbumTrack[] }

type RenderRowProps = { item: AlbumTrack }

type RenderDiscProps = { section: AlbumDisc }

function AlbumPage({ session, details }: AlbumPageProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const { coverOf, largeCoverOf } = useCovers(session)
  const { album, tracks, discCount, isFavourite } = details
  const [isCoverOpen, setIsCoverOpen] = useState(false)
  const userId = useWrenAccount((state) => state.session?.userId ?? null)
  const isOwner = useIsOwner({ queries: session.queries, userId })
  const favourite = useServerAlbumFavourite({ api: session.api, albumId: album.id })
  const { rowPropsOf, tracksOf, play, shuffle, queue, isMenuOpen, openMenu, closeMenu } =
    useTracklist({
      tracks,
      source: { kind: QUEUE_SOURCE_KINDS.album, id: album.id },
      queued: ALBUM_COPY.queued(album.title),
    })
  const savedCover = useSavedCover({
    serverId: session.server.id,
    target: { kind: BROWSE_KINDS.album, albumId: album.id },
  })
  const cover = coverOf({ albumId: album.id, coverVersion: album.coverVersion })
  const discs = albumDiscsOf({ tracks, discCount }).map(({ key, title, tracks: data }) => ({
    key,
    title,
    data,
  }))
  const toggleFavourite = () =>
    favourite.attempt({ variables: !isFavourite, onRefused: toastFailure })
  const renderRow = ({ item }: RenderRowProps) => (
    <TrackRow {...rowPropsOf(item)} lead={{ kind: SONG_LEADS.number, number: item.number }} />
  )
  const renderDisc = ({ section }: RenderDiscProps) =>
    section.title !== null && (
      <Text accessibilityRole="header" style={styles.disc}>
        {section.title}
      </Text>
    )
  return (
    <>
      <DetailSplit
        head={
          <CollectionHead
            actions={
              <>
                <DownloadButton
                  collection={{ kind: DOWNLOAD_SOURCES.album, album }}
                  cover={cover}
                  serverId={session.server.id}
                  title={album.title}
                  tracks={tracks}
                />
                <FavouriteAction
                  isOn={isFavourite}
                  label={PLAYER_COPY.like}
                  onToggle={toggleFavourite}
                />
                <QueueAction onPress={queue} />
                {isOwner && (
                  <DetailAction
                    glyph={<WrenIcon color={colors.text2} name={WREN_ICONS.image} />}
                    label={ALBUM_COPY.chooseCover}
                    onPress={() => setIsCoverOpen(true)}
                  />
                )}
              </>
            }
            byline={<ArtistLinks artists={album.artists} />}
            cover={largeCoverOf({ albumId: album.id, coverVersion: album.coverVersion })}
            coverFallback={savedCover ?? cover}
            meta={albumMetaOf({ details })}
            onMore={openMenu}
            onPlay={play}
            onShuffle={shuffle}
            title={album.title}
          />
        }
        renderList={(frame) => (
          <SectionList
            {...frame}
            keyExtractor={(row) => row.key}
            renderItem={renderRow}
            renderSectionHeader={renderDisc}
            sections={discs}
            stickySectionHeadersEnabled={false}
          />
        )}
      />
      {isOwner && (
        <ChooseCoverSheet
          albumId={album.id}
          albumTitle={album.title}
          isOpen={isCoverOpen}
          onClose={() => setIsCoverOpen(false)}
          session={session}
        />
      )}
      {isMenuOpen && (
        <TracksMenu
          canAddToPlaylist
          head={{ title: album.title, subtitle: artistNames(album), cover }}
          onClose={closeMenu}
          places={{ artists: album.artists }}
          session={session}
          tracksOf={tracksOf}
        />
      )}
    </>
  )
}

/**
 * `/album/[id]`: the cover, the artists and the facts, Play and Shuffle, Download, Like and
 * Queue, the owner's Choose cover, and the tracks by disc; on a tablet the head and the tracklist side by side.
 * A downloaded album opens from the device while the server is out of reach.
 */
export function Album() {
  const savedOf = useSavedAlbum()
  return (
    <DetailRoute
      Page={AlbumPage}
      copy={ALBUM_COPY}
      queryOf={(queries) => queries.albumQuery}
      savedOf={savedOf}
    />
  )
}
