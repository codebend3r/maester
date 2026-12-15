import { type DeviceApprovalState, deviceApprovalStateOf } from '@raven/core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { type DeviceApprover, deviceRequestQuery } from '@/query/accountQueries'

// A retry's failure is the query's own state, which the screen draws.
const IGNORED = () => undefined

type UseDeviceApprovalRequestProps = {
  // What asks the account database, or null while nothing does (accounts off, or not read yet).
  approver: DeviceApprover | null
  // Who is signed in; null while the session is still on its way, so nothing is asked yet.
  userId: string | null
  // The code held, as the database keeps it; null while none is whole.
  code: string | null
}

// Where approving one code stands, and what each step does.
export type DeviceApprovalRequest = {
  state: DeviceApprovalState
  // The device the code belongs to, once the database has said.
  deviceName: string
  // Whether the approval is on its way.
  isBusy: boolean
  approve: () => void
  // Forgets the last approval, as a new code is asked about.
  reset: () => void
  // Asks about the code again once the database did not answer.
  retry: () => void
}

/**
 * Approving the code a TV shows, wherever the code comes from: asks the account which device
 * waits on it and approves it, never keeping an answer (a code is spent in minutes), and says
 * what to draw through core's `deviceApprovalStateOf`. A screen always shows the device, the
 * account and the code before Approve, since a scanned code proves nothing about who made it.
 */
export const useDeviceApprovalRequest = ({
  approver,
  userId,
  code,
}: UseDeviceApprovalRequestProps): DeviceApprovalRequest => {
  const request = useQuery(deviceRequestQuery({ approver, userId, code }))
  const approval = useMutation({
    mutationFn: async (approved: string) =>
      (await approver?.approveDeviceSignIn({ code: approved })) ?? false,
  })
  return {
    state: deviceApprovalStateOf({
      canAsk: approver !== null && userId !== null,
      code,
      deviceName: request.data,
      isApproved: approval.data,
      isFailed: request.isError || approval.isError,
    }),
    deviceName: request.data ?? '',
    isBusy: approval.isPending,
    approve: () => {
      if (code !== null) approval.mutate(code)
    },
    reset: () => approval.reset(),
    retry: () => {
      approval.reset()
      request.refetch().catch(IGNORED)
    },
  }
}
