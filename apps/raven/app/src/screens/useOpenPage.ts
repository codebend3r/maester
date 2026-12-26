import { useState } from 'react'

type UseOpenPageProps<P extends string> = {
  // Every page the library lists now.
  pages: readonly P[]
  // The page it opens on until one is chosen.
  opening: P
}

type OpenPage<P extends string> = {
  page: P
  // Whether a press chose the page, rather than the library opening on it.
  isChosen: boolean
  choose: (page: P) => void
}

/**
 * The page of a library open now: the one last chosen, for as long as the screen is open and the
 * page is listed, else the one the library opens on. A page that goes while it is open, as
 * Downloads does with its last download, is let go of, so it never opens by itself once it is back.
 */
export const useOpenPage = <P extends string>({
  pages,
  opening,
}: UseOpenPageProps<P>): OpenPage<P> => {
  const [chosen, choose] = useState<P | null>(null)
  const listed = chosen !== null && pages.includes(chosen) ? chosen : null
  if (chosen !== listed) choose(listed)
  return { page: listed ?? opening, isChosen: listed !== null, choose }
}
