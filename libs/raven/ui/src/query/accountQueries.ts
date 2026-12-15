import { queryOptions, skipToken } from '@tanstack/react-query'
import {
  ACCOUNT_DATA_REFRESH_MS,
  type AccountDataClient,
  type ApiClient,
  type BingeState,
  DEFAULT_ACCOUNT_PREFERENCES,
  type ServerId,
} from '@raven/core'
import { KEY_PREFIXES, KEY_ROOTS } from '@/query/keys'

type AccountDataQueryProps<TRead extends keyof AccountDataClient> = {
  // What reads the account database, or null while nothing does (accounts off, or not read yet).
  client: Pick<AccountDataClient, TRead> | null
  // Who is signed in; null while no one is, which the query waits on.
  userId: string | null
}

// The account's extra servers, from its own database, read again every `ACCOUNT_DATA_REFRESH_MS` so another device's change shows; it waits while there is no client or no one signed in.
export const accountServersQuery = ({ client, userId }: AccountDataQueryProps<'listServers'>) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountData, KEY_ROOTS.servers, userId],
    queryFn: client === null || userId === null ? skipToken : () => client.listServers(),
    refetchInterval: ACCOUNT_DATA_REFRESH_MS,
  })

// The names the account gave servers it keeps no row for (its home one), read again as the servers are.
export const serverNamesQuery = ({ client, userId }: AccountDataQueryProps<'listServerNames'>) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountData, KEY_ROOTS.serverNames, userId],
    queryFn: client === null || userId === null ? skipToken : () => client.listServerNames(),
    refetchInterval: ACCOUNT_DATA_REFRESH_MS,
  })

// The account's choices; the defaults stand while there is no client or no one signed in.
export const accountPreferencesQuery = ({
  client,
  userId,
}: AccountDataQueryProps<'readPreferences'>) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountData, KEY_ROOTS.preferences, userId],
    queryFn: client === null || userId === null ? skipToken : () => client.readPreferences(),
    placeholderData: DEFAULT_ACCOUNT_PREFERENCES,
  })

type ProfileQueryProps<T> = Omit<AccountDataQueryProps<'readProfile'>, 'client'> & {
  // The account database's client, or a device's account servers, which answer null with no account to ask.
  client: { readProfile: () => Promise<T> } | null
}

// The account's username and picture; it waits while there is no client or no one signed in.
export const profileQuery = <T>({ client, userId }: ProfileQueryProps<T>) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountData, KEY_ROOTS.profile, userId],
    queryFn: client === null || userId === null ? skipToken : () => client.readProfile(),
  })

/**
 * The account's pinned libraries on every server, in its order: its own list, or the owner's
 * while it follows them. Read again every `ACCOUNT_DATA_REFRESH_MS`, so a change made on another
 * device, or by the owner for every account that follows the owner's, shows here without a relaunch.
 */
export const libraryPinsQuery = ({ client, userId }: AccountDataQueryProps<'listPins'>) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountPins, userId],
    queryFn: client === null || userId === null ? skipToken : () => client.listPins(),
    refetchInterval: ACCOUNT_DATA_REFRESH_MS,
  })

// Whether the account keeps pins of its own (false while it follows the owner's, and for the owner), read as the pins are.
export const pinsCustomQuery = ({ client, userId }: AccountDataQueryProps<'pinsAreCustom'>) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountPins, KEY_ROOTS.custom, userId],
    queryFn: client === null || userId === null ? skipToken : () => client.pinsAreCustom(),
    refetchInterval: ACCOUNT_DATA_REFRESH_MS,
  })

// How long another server's library list stands before the side menu asks it again.
const SERVER_LIBRARIES_FRESH_MS = 5 * 60_000

type ServerLibrariesQueryProps = {
  serverId: ServerId
  // What reads that server's library list: its client at its own origin, or a host's relay to it.
  api: Pick<ApiClient, 'listLibraries'>
}

/**
 * Another server's libraries, for the names and types of the pins kept on it. A server that does
 * not answer is not asked again at once: its pins wait for the next read.
 */
export const serverLibrariesQuery = ({ serverId, api }: ServerLibrariesQueryProps) =>
  queryOptions({
    queryKey: [...KEY_PREFIXES.accountData, KEY_ROOTS.serverLibraries, serverId],
    queryFn: () => api.listLibraries(),
    staleTime: SERVER_LIBRARIES_FRESH_MS,
    retry: false,
  })

type BingeStateQueryProps = {
  // Who is signed in, or the host's word for no one: the next account never sees the last one's lists.
  account: string
  readBinge: () => Promise<BingeState>
}

// The account's binge shows, keyed by the account so another one never reads them.
export const bingeStateQuery = ({ account, readBinge }: BingeStateQueryProps) =>
  queryOptions({ queryKey: [...KEY_PREFIXES.bingeState, account], queryFn: readBinge })

// The account's two calls about a TV's code.
export type DeviceApprover = Pick<AccountDataClient, 'deviceSignInRequest' | 'approveDeviceSignIn'>

type DeviceRequestQueryProps = {
  // What asks the account database, or null while nothing does.
  approver: DeviceApprover | null
  // Who is signed in, which keys the answer; null while the session is still on its way.
  userId: string | null
  code: string | null
}

/**
 * Which device waits on `code`, asked only once someone is signed in and the code is whole, and
 * never kept or asked again by itself: a code is spent in minutes, and a refusal is the screen's
 * to retry.
 */
export const deviceRequestQuery = ({ approver, userId, code }: DeviceRequestQueryProps) =>
  queryOptions({
    queryKey: [KEY_ROOTS.deviceSignIn, userId, code],
    queryFn:
      approver === null || userId === null || code === null
        ? skipToken
        : () => approver.deviceSignInRequest({ code }),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })
