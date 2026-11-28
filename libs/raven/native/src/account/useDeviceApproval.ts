import { deviceApprovalStateOf, shownDeviceCode } from '@raven/core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useReducer } from 'react'

import {
  CODE_ACTIONS,
  type CodeAction,
  type CodeEntry,
  DEVICE_APPROVAL_VIEWS,
  type DeviceApprovalView,
  type DeviceApprover,
  NO_CODE,
  codeEntryAfter,
  deviceRequestQueryOf,
} from '@/account/deviceApproval'

// A retry's failure is the query's own state, which the screen draws.
const IGNORED = () => undefined

type UseDeviceApprovalProps = {
  approver: DeviceApprover
  /** Who is signed in; null while the session is still on its way, so nothing is asked yet. */
  userId: string | null
}

/** What an approve screen draws, and what each of its controls does. */
export type DeviceApproval = {
  view: DeviceApprovalView
  /** The code held, as the TV shows it, or the empty string. */
  shown: string
  /** The device the code belongs to, once the database has said. */
  deviceName: string
  /** Whether the approval is on its way. */
  isBusy: boolean
  /** Takes a typed code, asking about it once it is whole. */
  enter: (typed: string) => void
  /** Hears each QR code the camera reads; one that holds no code changes nothing. */
  scanned: (text: string) => void
  /** Opens the camera, to read the TV's QR code instead of typing its code. */
  scan: () => void
  /** Leaves the camera for the typed code. */
  type: () => void
  approve: () => void
  /** Asks about the code again once the database did not answer. */
  retry: () => void
}

// React hands a reducer the state and the action in turn, so this one takes them so.
const reduceEntry = (entry: CodeEntry, action: CodeAction): CodeEntry =>
  codeEntryAfter({ entry, action })

/**
 * A phone's or a tablet's approval of the code a TV shows: holds the code typed or scanned, asks
 * the account which device waits on it and approves it, never keeping an answer (a code is spent
 * in minutes), and says what to draw through core's `deviceApprovalStateOf`. The screen always
 * shows the device, the account and the code before Approve, since a scanned code proves nothing
 * about who made it.
 */
export const useDeviceApproval = ({ approver, userId }: UseDeviceApprovalProps): DeviceApproval => {
  const [entry, act] = useReducer(reduceEntry, NO_CODE)
  const request = useQuery(deviceRequestQueryOf({ approver, userId, code: entry.code }))
  const approval = useMutation({
    mutationFn: (code: string) => approver.approveDeviceSignIn({ code }),
  })
  const state = deviceApprovalStateOf({
    canAsk: userId !== null,
    code: entry.code,
    deviceName: request.data,
    isApproved: approval.data,
    isFailed: request.isError || approval.isError,
  })
  const ask = (action: CodeAction) => {
    approval.reset()
    act(action)
  }
  return {
    view: entry.isScanning ? DEVICE_APPROVAL_VIEWS.scan : state,
    shown: entry.code === null ? '' : shownDeviceCode(entry.code),
    deviceName: request.data ?? '',
    isBusy: approval.isPending,
    enter: (typed) => ask({ kind: CODE_ACTIONS.typed, text: typed }),
    scanned: (text) => ask({ kind: CODE_ACTIONS.scanned, text }),
    scan: () => act({ kind: CODE_ACTIONS.scan }),
    type: () => act({ kind: CODE_ACTIONS.type }),
    approve: () => {
      if (entry.code !== null) approval.mutate(entry.code)
    },
    retry: () => {
      approval.reset()
      request.refetch().catch(IGNORED)
    },
  }
}
