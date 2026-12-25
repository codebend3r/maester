import {
  type AlbumSummary,
  type MusicFact,
  type Track,
  albumInfoOf,
  artistNames,
  plural,
  trackInfoOf,
} from '@raven/core'
import {
  COVER_FACT_LABELS,
  COUNTS_COPY,
  COVER_FACT_WORDING,
  COVER_TILE_COPY,
  LIBRARY_SEGMENTS,
  TRACK_MENU_COPY,
  WREN_ICONS,
  type WrenIconName,
} from '@raven/wren'
import { type WrenSession, useCovers, useWren } from '@raven/wren-native'
import { WREN_PAGES, libraryHref, pageHref } from '@raven/wren-native/headless'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import type { ComponentProps, ReactNode } from 'react'
import { View } from 'react-native'

import { useSavedAlbum } from '@/downloads/savedDetails'
import { themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'
import { SIZE, SPACE } from '@/theme/wrenTokens'
import { ActionTile } from '@/ui/ActionTile'
import { BottomSheet } from '@/ui/BottomSheet'
import { DownloadTile } from '@/ui/DownloadTile'
import { FactRow } from '@/ui/FactRow'
import { GroupedList } from '@/ui/GroupedList'

// The tiles and the facts, inset as the head's words are.
const useStyles = themedStyles(() => ({
  tiles: {
    flexDirection: 'row',
    gap: SPACE.s2,
    paddingHorizontal: SPACE.s2,
    paddingTop: SPACE.s3,
  },
  facts: { paddingHorizontal: SPACE.s2, paddingTop: SPACE.s3 },
}))

// The album a cover is of, and what its tile says of it: how many songs it has, or its name.
type AlbumPlace = { id: number; line: string }

type PlaceIconProps = { name: WrenIconName }

function PlaceIcon({ name }: PlaceIconProps) {
  const { colors } = useWrenTheme()
  return <WrenIcon color={colors.text} name={name} size={SIZE.largeIcon} />
}

type CoverMenuProps = {
  // What the menu is about, at its top: the cover, the title and the artists.
  head: ComponentProps<typeof BottomSheet>['head']
  facts: readonly MusicFact[]
  // Where it goes from here: the album, and the first of the artists, as the track menu does.
  album: AlbumPlace
  artists: AlbumSummary['artists']
  // The tile before them: an album's download.
  lead?: ReactNode
  onClose: () => void
}

// A held cover's sheet: a row of tiles, what to do with it and where to go, over what the music is.
function CoverMenu({ head, facts, album, artists, lead, onClose }: CoverMenuProps) {
  const styles = useStyles()
  const router = useRouter()
  const goTo = (href: ReturnType<typeof pageHref>) => {
    onClose()
    router.push(href)
  }
  const [artist] = artists
  return (
    <BottomSheet head={head} isOpen onClose={onClose}>
      <View style={styles.tiles}>
        {lead}
        <ActionTile
          glyph={<PlaceIcon name={WREN_ICONS.album} />}
          label={COVER_TILE_COPY.album}
          line={album.line}
          onPress={() => goTo(pageHref({ page: WREN_PAGES.album, id: album.id }))}
          spoken={TRACK_MENU_COPY.goToAlbum}
        />
        {artist !== undefined && (
          <ActionTile
            glyph={<PlaceIcon name={WREN_ICONS.artist} />}
            label={COVER_TILE_COPY.artist}
            line={artist.name}
            onPress={() => goTo(pageHref({ page: WREN_PAGES.artist, id: artist.id }))}
            spoken={TRACK_MENU_COPY.goToArtist}
          />
        )}
      </View>
      {facts.length > 0 && (
        <View style={styles.facts}>
          <GroupedList>
            {facts.map(({ key, value }) => (
              <FactRow key={key} label={COVER_FACT_LABELS[key]} value={value} />
            ))}
          </GroupedList>
        </View>
      )}
    </BottomSheet>
  )
}

type AlbumCoverMenuProps = { album: AlbumSummary; onClose: () => void }

type AlbumCoverMenuOfProps = AlbumCoverMenuProps & { session: WrenSession }

function AlbumCoverMenuOf({ session, album, onClose }: AlbumCoverMenuOfProps) {
  const { coverOf } = useCovers(session)
  const router = useRouter()
  const savedOf = useSavedAlbum()
  const details = useQuery(session.queries.albumQuery(album.id))
  // Out of the server's reach, a downloaded album's songs are the device's.
  const page = details.data ?? savedOf({ serverId: session.server.id, id: album.id })
  const openQueue = () => {
    onClose()
    router.push(libraryHref(LIBRARY_SEGMENTS.downloads))
  }
  return (
    <CoverMenu
      album={{ id: album.id, line: plural({ n: album.trackCount, ...COUNTS_COPY.songs }) }}
      artists={album.artists}
      facts={albumInfoOf({
        album,
        extras: details.data ?? null,
        wording: COVER_FACT_WORDING,
      })}
      head={{
        title: album.title,
        subtitle: artistNames(album),
        cover: coverOf({ albumId: album.id, coverVersion: album.coverVersion }),
      }}
      lead={
        <DownloadTile
          album={album}
          onQueue={openQueue}
          serverId={session.server.id}
          tracks={page?.tracks ?? null}
        />
      }
      onClose={onClose}
    />
  )
}

/**
 * The menu a held album cover opens: tiles for its download, its album and its artist, over the
 * album's release, genres, label, songs, length and format (the page's facts once it is read).
 */
export function AlbumCoverMenu(props: AlbumCoverMenuProps) {
  const session = useWren()
  return session !== null && <AlbumCoverMenuOf {...props} session={session} />
}

type TrackCoverMenuProps = { track: Track; onClose: () => void }

type TrackCoverMenuOfProps = TrackCoverMenuProps & { session: WrenSession }

function TrackCoverMenuOf({ session, track, onClose }: TrackCoverMenuOfProps) {
  const { trackCoverOf } = useCovers(session)
  const details = useQuery(session.queries.albumQuery(track.albumId))
  return (
    <CoverMenu
      album={{ id: track.albumId, line: track.album.title }}
      artists={track.artists}
      facts={trackInfoOf({
        track,
        details: details.data ?? null,
        quality: null,
        wording: COVER_FACT_WORDING,
      })}
      head={{ title: track.title, subtitle: artistNames(track), cover: trackCoverOf(track) }}
      onClose={onClose}
    />
  )
}

/**
 * The menu a held track cover opens, the playing song's or a row's: tiles for its album and its
 * artist, over its album, the album's release and genres once read, its length and format.
 */
export function TrackCoverMenu(props: TrackCoverMenuProps) {
  const session = useWren()
  return session !== null && <TrackCoverMenuOf {...props} session={session} />
}
