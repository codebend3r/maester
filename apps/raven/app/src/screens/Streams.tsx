import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'

import { useOwnership } from '@/account/useOwnerId'
import { ItemNotice, Loading, StreamsLayout } from '@/layouts'
import type { ItemNoticeProps } from '@/layouts/itemKit'
import type { LoadingProps } from '@/layouts/loadingKit'
import type { StreamsLayoutProps } from '@/layouts/streamsKit'
import { useGoBack } from '@/layouts/useGoBack'
import type { AppQueries } from '@/queries/useAppQueries'
import { useStreams } from '@/queries/useStreams'
import { STREAMS_COPY } from '@/screens/copy'
import { ServerScreen } from '@/screens/ServerScreen'

// What the page draws: the mark while it is read, the streams, or why there are none to read.
const STREAMS_VIEW_KEYS = { loading: 'loading', streams: 'streams', refused: 'refused' } as const

type StreamsViewProps = {
  [STREAMS_VIEW_KEYS.loading]: LoadingProps
  [STREAMS_VIEW_KEYS.streams]: StreamsLayoutProps
  [STREAMS_VIEW_KEYS.refused]: ItemNoticeProps
}

const STREAMS_VIEWS = {
  [STREAMS_VIEW_KEYS.loading]: Loading,
  [STREAMS_VIEW_KEYS.streams]: StreamsLayout,
  [STREAMS_VIEW_KEYS.refused]: ItemNotice,
} as const satisfies ViewsOf<StreamsViewProps>

type ServerStreamsProps = { session: AppQueries }

const ServerStreams = ({ session }: ServerStreamsProps) => {
  const onBack = useGoBack()
  const { ownerId, isAsking } = useOwnership(session)
  const isOwner = ownerId !== null
  const { isReading, ...streams } = useStreams({ session, canAsk: isOwner })
  const view = ((): ViewOf<StreamsViewProps> => {
    if (isAsking || (isOwner && isReading)) {
      return {
        key: STREAMS_VIEW_KEYS.loading,
        props: { label: STREAMS_COPY.opening, onBack },
      }
    }
    if (!isOwner) {
      return {
        key: STREAMS_VIEW_KEYS.refused,
        props: { notice: STREAMS_COPY.ownersOnly, onBack },
      }
    }
    return { key: STREAMS_VIEW_KEYS.streams, props: { ...streams, onBack } }
  })()
  return <KeyedView<StreamsViewProps> view={view} views={STREAMS_VIEWS} />
}

/**
 * `/streams`: who is streaming now, what, how it reaches them, and Stop, for the approved owner,
 * as the web's Streams page has it. Anyone else who opens it is told whose it is, and nothing is
 * asked of the server for them.
 */
export const Streams = () => (
  <ServerScreen>{({ session }) => <ServerStreams session={session} />}</ServerScreen>
)
