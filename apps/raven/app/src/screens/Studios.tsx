import { LIBRARY_VIEWS, STUDIOS_COPY } from '@raven/core'
import { useRouter } from 'expo-router'

import { Grid } from '@/layouts'
import { useGoBack } from '@/layouts/useGoBack'
import type { AppQueries } from '@/queries/useAppQueries'
import { hrefOf } from '@/routes'
import { ServerScreen } from '@/screens/ServerScreen'
import { useStudioWall } from '@/screens/useStudioWall'

type StudiosWallProps = { session: AppQueries }

const StudiosWall = ({ session }: StudiosWallProps) => {
  const router = useRouter()
  const goBack = useGoBack()
  const { grid, tools } = useStudioWall({ session, libraryId: null })
  return (
    <Grid
      {...grid}
      icon={null}
      jump={null}
      line={null}
      onBack={goBack}
      onOpen={({ target }) => router.push(hrefOf(target))}
      title={STUDIOS_COPY.title}
      toolbar={tools}
      view={LIBRARY_VIEWS.grid}
    />
  )
}

/**
 * `/studios`: the studios behind every movie and show in the libraries, each a tile wearing its
 * logo on its own colour, searched and sorted, and each opening its own page.
 */
export const Studios = () => (
  <ServerScreen>{({ session }) => <StudiosWall session={session} />}</ServerScreen>
)
