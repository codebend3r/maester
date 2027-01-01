import {
  REMOTE_ACCESS_STATES,
  REMOTE_LIMITS,
  type RemoteAccessDraft,
  type RemoteAccessState,
  type RemoteAccessStatus,
  type RemoteLimit,
  STREAM_QUALITIES,
  checkedTimeOf,
  draftNumberOf,
  formatBitrate,
  remoteAccessHopsOf,
  remoteQualityFor,
  remoteStreamsAt,
} from '@raven/core'
import { REACHABILITY_PROBLEM_COPY, REMOTE_ACCESS_SHARED_COPY } from '@/settings/adminCopy'
import { SETTINGS_FORM_COPY } from '@/settings/formCopy'
import { SETTING_ROWS } from '@/settings/rows'

// What the owner has to put right: why the check failed, or a proxy that hides who is watching.
export const remoteWarningOf = (status: RemoteAccessStatus): string | null => {
  if (status.state === REMOTE_ACCESS_STATES.unreachable) {
    return REACHABILITY_PROBLEM_COPY[status.problem]
  }
  const isHidden =
    status.state === REMOTE_ACCESS_STATES.reachable && !status.isClientAddressForwarded
  return isHidden ? REMOTE_ACCESS_SHARED_COPY.notForwarded : null
}

// When the outside check last looked, as a row's hint says it; null before any check.
export const remoteCheckedLineOf = (status: RemoteAccessStatus): string | null => {
  const checkedAt = checkedTimeOf(status)
  return checkedAt === null ? null : SETTING_ROWS.remoteStatus.checkedAt(checkedAt)
}

// A limit's words: Original, or a size with the bitrate it is held under.
export const remoteLimitLabelOf = (limit: RemoteLimit): string =>
  limit === REMOTE_LIMITS.original
    ? REMOTE_ACCESS_SHARED_COPY.original
    : `${STREAM_QUALITIES[limit].label}, ${formatBitrate(STREAM_QUALITIES[limit].bitrate) ?? ''}`

type AddressHop = ReturnType<typeof remoteAccessHopsOf>['privateHop']

// `address:port`, the address alone while no port is set, and words while there is no address.
const addressLineOf = ({ address, port }: AddressHop): string => {
  if (address === null) return REMOTE_ACCESS_SHARED_COPY.unknownAddress
  return port === null ? address : `${address}:${port}`
}

type RemoteAddressLines = { home: string; outside: string }

// The server's two addresses as their rows show them: on its own network, and from outside.
export const remoteAddressLinesOf = (state: RemoteAccessState): RemoteAddressLines => {
  const { privateHop, publicHop } = remoteAccessHopsOf(state)
  return { home: addressLineOf(privateHop), outside: addressLineOf(publicHop) }
}

type StreamsNoteProps = Pick<RemoteAccessDraft, 'remoteLimit' | 'uploadMbps'>

// How many remote streams the upload carries at the size they are held to; null while either is unknown.
export const remoteStreamsNoteOf = ({
  remoteLimit,
  uploadMbps,
}: StreamsNoteProps): string | null => {
  const upload = draftNumberOf(uploadMbps)
  const cap = remoteQualityFor({ remoteLimit, uploadMbps: upload })
  return cap === null || upload === null || Number.isNaN(upload)
    ? null
    : SETTINGS_FORM_COPY.remoteAccess.streams({
        quality: remoteLimitLabelOf(cap),
        streams: remoteStreamsAt({ quality: cap, uploadMbps: upload }),
      })
}
