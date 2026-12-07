import { useRouter } from 'expo-router'

import { BingeRows, ShelfPage } from '@/layouts'
import { useGoBack } from '@/layouts/useGoBack'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { useBingeIds } from '@/queries/useBinge'
import { useBingeCards } from '@/queries/useBingeCards'
import { usePictures } from '@/queries/usePictures'
import { hrefOf } from '@/routes'
import { BINGE_PAGE_COPY } from '@/screens/copy'

type ServerBingeProps = { session: AppQueries }

const ServerBinge = ({ session }: ServerBingeProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const pictures = usePictures({ server, api })
  const ids = useBingeIds()
  const cards = useBingeCards({ queries, pictures })
  return (
    <ShelfPage
      note={ids.length === 0 ? BINGE_PAGE_COPY.none : null}
      onBack={goBack}
      title={BINGE_PAGE_COPY.title}
    >
      {cards.length > 0 && (
        <BingeRows cards={cards} isFirst onOpen={(target) => router.push(hrefOf(target))} />
      )}
    </ShelfPage>
  )
}

/**
 * `/binge`: the shows the account binges, at most `BINGE_LIMIT`, as the web's Binge page lists
 * them, a row a show: its poster and title, which open its page, the episode it is on, how much
 * of the show is watched, and a button that resumes it; or a word in Young Serif that none is
 * set. Each server gets a page of its own.
 */
export const Binge = () => {
  const session = useAppQueries()
  return session !== null && <ServerBinge key={session.server.id} session={session} />
}
