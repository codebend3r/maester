import { LIBRARY_VIEWS, type Library as LibraryRecord, libraryIconOf, plural } from '@raven/core'
import { useRouter } from 'expo-router'

import { Grid } from '@/layouts'
import { useGoBack } from '@/layouts/useGoBack'
import type { AppQueries } from '@/queries/useAppQueries'
import { hrefOf } from '@/routes'
import { STUDIO_COPY } from '@/screens/copy'
import { type PageFrame, pageChromeOf } from '@/screens/PageTools'
import { useStudioWall } from '@/screens/useStudioWall'

export type StudiosGridProps<P extends string> = {
  session: AppQueries
  library: LibraryRecord
  // The library's pages, whose toggles and Lock are the toolbar's, beside the studios' own sort.
  frame: PageFrame<P>
}

/**
 * A library's Studios page: the studios behind its own movies or shows, each counted by what
 * this library holds of it, under the library's name and the way to its other pages.
 */
export const StudiosGrid = <P extends string>({ session, library, frame }: StudiosGridProps<P>) => {
  const router = useRouter()
  const goBack = useGoBack()
  const { grid, tools, count } = useStudioWall({ session, libraryId: library.id })
  return (
    <Grid
      {...grid}
      {...pageChromeOf({ frame, tools })}
      icon={libraryIconOf(library.settings)}
      jump={null}
      line={count === null ? null : plural({ n: count, ...STUDIO_COPY.count })}
      onBack={goBack}
      onOpen={({ target }) => router.push(hrefOf(target))}
      title={library.name}
      view={LIBRARY_VIEWS.grid}
    />
  )
}
