import { BINGE_LISTS } from '@raven/core'
import { useRouter } from 'expo-router'

import { BingeRows, ShelfPage } from '@/layouts'
import { useGoBack } from '@/layouts/useGoBack'
import type { AppQueries } from '@/queries/useAppQueries'
import { ServerScreen } from '@/screens/ServerScreen'
import { useBingeIds } from '@/queries/useBinge'
import { useBingeCards } from '@/queries/useBingeCards'
import { usePictures } from '@/queries/usePictures'
import { type RouteTarget, hrefOf } from '@/routes'
import { BINGE_PAGE_COPY } from '@/screens/copy'
import { BINGE_BANDS } from '@/stores/shelfBands'

type ServerBingeProps = { session: AppQueries }

const ServerBinge = ({ session }: ServerBingeProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const pictures = usePictures({ server, api })
  const ids = useBingeIds(BINGE_LISTS.current)
  const cards = useBingeCards({ queries, pictures, list: BINGE_LISTS.current })
  const history = useBingeCards({ queries, pictures, list: BINGE_LISTS.history })
  const open = (target: RouteTarget) => router.push(hrefOf(target))
  return (
    <ShelfPage
      note={ids.length === 0 ? BINGE_PAGE_COPY.none : null}
      onBack={goBack}
      title={BINGE_PAGE_COPY.title}
    >
      {cards.length > 0 && (
        <BingeRows
          band={BINGE_BANDS.current}
          cards={cards}
          heading={BINGE_PAGE_COPY.current}
          isFirst
          onOpen={open}
        />
      )}
      {history.length > 0 && (
        <BingeRows
          band={BINGE_BANDS.history}
          cards={history}
          heading={BINGE_PAGE_COPY.history}
          isFirst={cards.length === 0}
          onOpen={open}
        />
      )}
    </ShelfPage>
  )
}

/**
 * `/binge`: the shows the account binges, at most `BINGE_LIMIT`, then the ones it binged to the
 * end, each list under its heading as the web's Binge page lists them, a row a show: its poster
 * and title, which open its page, the episode it is on, how much
 * of the show is watched, and a button that resumes it; or a word in Young Serif that none is
 * set. Each server gets a page of its own.
 */
export const Binge = () => {
  return <ServerScreen>{({ session }) => <ServerBinge session={session} />}</ServerScreen>
}
