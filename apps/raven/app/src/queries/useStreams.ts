import {
  ITEM_IMAGE_KINDS,
  STREAMING_COPY,
  type StreamCard,
  streamCardsOf,
  streamsLineOf,
} from '@raven/core'
import { messageOf } from '@shared/http'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'

import type { ShownStream, StreamsLayoutProps } from '@/layouts/streamsKit'
import { type Pictures, imageOf, pictureAt } from '@/queries/cards'
import { useAppActive } from '@/queries/useAppActive'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { STREAMS_COPY } from '@/screens/copy'
import { isServerInReach, useServerReach } from '@/stores/serverReach'

type ShownStreamOfProps = { card: StreamCard; pictures: Pictures }

// A stream with what it plays by its poster, else a frame of the file.
const shownStreamOf = ({ card, pictures }: ShownStreamOfProps): ShownStream => ({
  ...card,
  picture: pictureAt({
    uri:
      imageOf({ api: pictures.api, item: card.media.item, kind: ITEM_IMAGE_KINDS.poster }) ??
      pictures.api.thumbnailUrl(card.media),
    headersFor: pictures.headersFor,
  }),
})

type NoticeOfProps = { isInReach: boolean; error: Error | null; count: number }

// The words in place of the streams: null while there are some.
const noticeOf = ({ isInReach, error, count }: NoticeOfProps): string | null => {
  if (!isInReach) return STREAMS_COPY.outOfReach
  if (error !== null) return error.message
  return count === 0 ? STREAMING_COPY.nobodyStreaming : null
}

type Streams = Omit<StreamsLayoutProps, 'onBack'> & {
  // Whether the first answer is still on its way.
  isReading: boolean
}

type UseStreamsProps = {
  session: AppQueries
  // Whether this is the approved owner; nobody else asks.
  canAsk: boolean
}

/**
 * The owner's Streams page: everything the server is sending now, read again every couple of
 * seconds while the page is in front, the app is too and the server is in reach, and Stop, which
 * reads them again once the server has answered. Out of reach it shows no stream, since what it
 * last heard may long be over.
 */
export const useStreams = ({
  session: { server, api, queries },
  canAsk,
}: UseStreamsProps): Streams => {
  const queryClient = useQueryClient()
  const isInReach = useServerReach(isServerInReach)
  const isActive = useAppActive()
  const isInFront = useIsFocused()
  const pictures = usePictures({ server, api })
  const live = useQuery({
    ...queries.liveStreamsQuery,
    enabled: canAsk && isInReach && isActive && isInFront,
  })
  const stop = useMutation({
    mutationFn: (id: string) => api.stopStream(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.liveStreamsQuery.queryKey }),
  })
  const known = isInReach ? (live.data ?? []) : []
  const streams =
    pictures === null ? [] : streamCardsOf(known).map((card) => shownStreamOf({ card, pictures }))
  return {
    streams,
    line: streamsLineOf(known),
    notice: noticeOf({
      isInReach,
      error: live.data === undefined ? live.error : null,
      count: known.length,
    }),
    isReading: isInReach && (pictures === null || (live.data === undefined && live.error === null)),
    onStop: stop.mutate,
    stopping: stop.isPending ? stop.variables : null,
    failure: stop.isError ? { id: stop.variables, message: messageOf(stop.error) } : null,
  }
}
