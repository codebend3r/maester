import { BadRequestException } from '@nestjs/common'
import { HLS_WARM_KINDS, type HlsWarm, isPrepareKey } from '@raven/core'
import { QUERY_PARAMS, queryText } from '@/queryValues'

type WarmOfProps = { prepare: unknown; prepared: unknown }

/**
 * The warm-up an HLS master or a browser's stream names: a key to hold what it opens under, or
 * one to claim; null for none. Both, or a key of another form, is a 400.
 */
export const warmOf = ({ prepare, prepared }: WarmOfProps): HlsWarm | null => {
  const asks = [
    {
      kind: HLS_WARM_KINDS.prepare,
      key: queryText({ value: prepare, name: QUERY_PARAMS.prepare }),
    },
    {
      kind: HLS_WARM_KINDS.prepared,
      key: queryText({ value: prepared, name: QUERY_PARAMS.prepared }),
    },
  ].filter((asked): asked is HlsWarm => asked.key !== undefined)
  const [asked, other] = asks
  if (asked === undefined) return null
  if (other !== undefined || !isPrepareKey(asked.key)) {
    throw new BadRequestException(
      'A warm-up holds or claims one stream, by a key of 16 to 64 letters',
    )
  }
  return asked
}

type AskOfProps = { mode: unknown; audio: unknown; quality: unknown; burn: unknown; at: number }

// What a request asked for, as one text a warmed stream and its claim must share.
export const askOf = ({ mode, audio, quality, burn, at }: AskOfProps): string =>
  JSON.stringify([mode, audio, quality, burn, at])
