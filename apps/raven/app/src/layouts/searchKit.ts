import type { Search } from '@raven/ui/headless'
import type { ReactNode } from 'react'

import type { PageNotice } from '@/layouts/loadingKit'

// How large a phone or tablet draws a search box: the display face's large size, or the body's for a page whose field sits under its own title.
export const SEARCH_SIZES = { large: 'large', compact: 'compact' } as const

export type SearchSize = (typeof SEARCH_SIZES)[keyof typeof SEARCH_SIZES]

export type SearchFieldProps = {
  // The box's state, from headless `useSearch`, so it searches only once typing pauses.
  search: Search
  // What it searches, shown while it is empty and said aloud: "Search Films".
  label: string
  /**
   * Whether the screen opens on the field: it takes the remote's focus as it mounts on a TV,
   * and brings the keyboard up under the thumb.
   */
  isPreferred?: boolean
  // How large a phone or tablet draws it; large unless the page picks compact.
  size?: SearchSize
  // Hears each time the field gets the focus.
  onFocused?: () => void
}

export type SearchLayoutProps = {
  title: string
  // The field's label: "Search every library".
  label: string
  search: Search
  // In place of the results: the loading mark while they are read, else a line when they fail or none match.
  notice: PageNotice | null
  onBack: () => void
  // The results, as shelves.
  children: ReactNode
}

// A search box and the search screen, which each platform lays out and drives its own way.
export type SearchKit = {
  SearchField: (props: SearchFieldProps) => ReactNode
  SearchLayout: (props: SearchLayoutProps) => ReactNode
}

// The button that empties a search box, as it is called aloud, and what it shows.
export const CLEAR_SEARCH = { label: 'Clear search', text: '×' } as const
