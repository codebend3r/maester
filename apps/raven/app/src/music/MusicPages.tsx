import type { Library } from '@raven/core'
import type { ComponentType } from 'react'

import { useLibraryDownloadCount } from '@/downloads/useLibraryDownloadCount'
import { MUSIC_PAGES_COPY } from '@/music/copy'
import { AlbumsGrid } from '@/music/AlbumsGrid'
import { ArtistsGrid } from '@/music/ArtistsGrid'
import { PlaylistsGrid } from '@/music/PlaylistsGrid'
import type { AppQueries } from '@/queries/useAppQueries'
import { DownloadsGrid } from '@/screens/LibraryDownloads'
import { DOWNLOADS_TAB, type PageFrame, type PageTab } from '@/screens/PageTools'
import { useOpenPage } from '@/screens/useOpenPage'
import { APP_ICONS } from '@/theme/icons'

/**
 * A music library's pages: its albums as covers, its artists by name, the account's playlists,
 * and what of it is on this device.
 */
const MUSIC_PAGES = {
  albums: 'albums',
  artists: 'artists',
  playlists: 'playlists',
  downloads: 'downloads',
} as const

type MusicPage = (typeof MUSIC_PAGES)[keyof typeof MUSIC_PAGES]

// The pages every music library has, in the order the toolbar names them.
const STANDING_PAGES: readonly MusicPage[] = [
  MUSIC_PAGES.albums,
  MUSIC_PAGES.artists,
  MUSIC_PAGES.playlists,
]

// Those and, last, Downloads, which a library has while this device holds any of it.
const PAGES_WITH_DOWNLOADS: readonly MusicPage[] = [...STANDING_PAGES, MUSIC_PAGES.downloads]

// What each page's button says and draws.
const PAGE_TABS = {
  [MUSIC_PAGES.albums]: { name: MUSIC_PAGES_COPY.albums, icon: APP_ICONS.disc },
  [MUSIC_PAGES.artists]: { name: MUSIC_PAGES_COPY.artists, icon: APP_ICONS.music },
  [MUSIC_PAGES.playlists]: { name: MUSIC_PAGES_COPY.playlists, icon: APP_ICONS.list },
  [MUSIC_PAGES.downloads]: DOWNLOADS_TAB,
} as const satisfies Record<MusicPage, PageTab>

type MusicPagesProps = { session: AppQueries; library: Library; asked: string }

// What a music library's pages share: the page open, the pages, and the library the toolbar frames.
export type MusicFrame = PageFrame<MusicPage>

type MusicPageViewProps = MusicPagesProps & { frame: MusicFrame }

// Each page as the toolbar's choice draws it.
const MUSIC_PAGE_VIEWS = {
  [MUSIC_PAGES.albums]: AlbumsGrid,
  [MUSIC_PAGES.artists]: ArtistsGrid,
  [MUSIC_PAGES.playlists]: PlaylistsGrid,
  [MUSIC_PAGES.downloads]: DownloadsGrid,
} as const satisfies Record<MusicPage, ComponentType<MusicPageViewProps>>

/**
 * A music library's pages, its albums, its artists, the account's playlists and, while this device
 * holds any of it, its downloads, with a press from each to the others. It opens on the albums,
 * searched by what it was handed; the choice lasts while the page is open.
 */
export const MusicPages = ({ session, library, asked }: MusicPagesProps) => {
  const downloads = useLibraryDownloadCount({ session, library })
  const pages = downloads > 0 ? PAGES_WITH_DOWNLOADS : STANDING_PAGES
  const { page, choose } = useOpenPage({ pages, opening: MUSIC_PAGES.albums })
  const Page = MUSIC_PAGE_VIEWS[page]
  const frame: MusicFrame = {
    page,
    pages,
    tabs: PAGE_TABS,
    counts: { [MUSIC_PAGES.downloads]: downloads },
    onChange: choose,
    library,
    api: session.api,
  }
  return <Page asked={asked} frame={frame} library={library} session={session} />
}
