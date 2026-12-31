import type { ApiClient, Library as LibraryRecord } from '@raven/core'
import type { IconName } from '@raven/ui/iconDrawings'
import type { ReactNode } from 'react'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import type { GridAction, GridPage, GridProps } from '@/layouts/gridKit'
import { LIBRARY_COPY } from '@/screens/copy'
import { RelockButton } from '@/screens/LockedLibrary'
import { APP_ICONS } from '@/theme/icons'

// What a page's button shows: the page's name, and the web's icon for it.
export type PageTab = { name: string; icon: IconName }

// A library's Downloads page, a video library's and a music one's alike.
export const DOWNLOADS_TAB = {
  name: DOWNLOAD_COPY.title,
  icon: APP_ICONS.download,
} as const satisfies PageTab

/**
 * A library's pages as its controls frame them: the page open, every page in the order their
 * buttons stand, how each is named and drawn, how many each holds where the screen already
 * knows, the press between them, and the library itself, whose Lock ends the toolbar while it
 * is locked.
 */
export type PageFrame<P extends string> = {
  page: P
  pages: readonly P[]
  tabs: Record<P, PageTab>
  // How many each page holds, for those the screen has read anyway; the rest show no count.
  counts?: Partial<Record<P, number>>
  onChange: (page: P) => void
  library: LibraryRecord
  api: ApiClient
}

// The frame's pages as a grid takes them, in the order their buttons stand.
const gridPagesOf = <P extends string>(frame: PageFrame<P>): GridPage[] =>
  frame.pages.map((page) => ({
    key: page,
    name: frame.tabs[page].name,
    label: LIBRARY_COPY.showPage(frame.tabs[page].name),
    icon: frame.tabs[page].icon,
    count: frame.counts?.[page] ?? null,
    isOn: page === frame.page,
    onPress: () => frame.onChange(page),
  }))

type PageChromeOfProps<P extends string> = {
  frame: PageFrame<P>
  // The buttons that play from the library: Shuffle.
  actions?: readonly GridAction[]
  // The page's own tools: the sort and its order, New playlist.
  tools?: ReactNode
  // The page's view pickers, which a wide touch window keeps at the toolbar's far end.
  views?: ReactNode
}

// What a library page hands its grid for its controls.
type PageChrome = Pick<GridProps, 'pages' | 'actions' | 'toolbar' | 'ends'>

// Lock, on a locked library: the web header's, which asks the PIN again the next time.
const lockOf = <P extends string>(frame: PageFrame<P>): ReactNode =>
  frame.library.settings.locked && <RelockButton api={frame.api} library={frame.library} />

/**
 * A library page's controls, spread into the page's `Grid`: the pages and the actions as they are,
 * the page's tools as the toolbar, and its view pickers then Lock as the toolbar's far end.
 */
export const pageChromeOf = <P extends string>({
  frame,
  actions,
  tools,
  views,
}: PageChromeOfProps<P>): PageChrome => ({
  pages: gridPagesOf(frame),
  actions,
  toolbar: tools,
  ends: (
    <>
      {views}
      {lockOf(frame)}
    </>
  ),
})
