import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CHECK_OUTCOMES, type ServerId, cleanName, serverNameFor } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import {
  SETTING_ROWS,
  SETTING_SCOPES,
  afterServersChanged,
  useActiveServer,
} from '@raven/ui/headless'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { FieldRow } from '@/components/SettingRows/FieldRow'
import { RowMenu, type RowMenuAction } from '@/components/SettingRows/RowMenu'
import { RowProblem } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { RowList, SettingRow } from '@/components/SettingRows/SettingRow'
import { type AccountKeeping, useAccountKeeping } from '@/lib/accountData'
import { COMMON_COPY } from '@/lib/copy'
import {
  type AccountEntry,
  type AddProblem,
  SERVER_KINDS,
  type ServerEntry,
  checkNewServer,
  isActiveEntry,
  isReachableFromPage,
  useOpenServer,
  useServers,
} from '@/lib/servers'
import { useReturnFocus } from '@/lib/useReturnFocus'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/ServersGroup.module.scss'

const ROWS = SETTING_ROWS.servers
const COPY = SETTINGS_COPY.server

const PROBLEM_COPY = COPY.problems satisfies Record<AddProblem, string>

// One of the account's own servers, where the viewer may change the list.
type KeptServer = { server: AccountEntry; keeping: AccountKeeping }

// A server the viewer may rename: one the account added, or the home one by its id.
type RenamableServer = { server: ServerEntry; keeping: AccountKeeping; serverId: ServerId }

type RenameProps = RenamableServer & { name: string }

/**
 * Writes a server's new name where the account keeps it: the account's row for one it added,
 * the account's name for the home one, which has no row.
 */
const renameServer = ({ server, keeping, serverId, name }: RenameProps): Promise<unknown> => {
  if (server.kind === SERVER_KINDS.account) {
    return keeping.client.renameServer({ id: server.rowId, name })
  }
  return keeping.client.nameServer({ serverId, name })
}

type RenameFormProps = RenamableServer & { onDone: () => void }

// A server's new name, tidied and checked as every client's names are (`cleanName`).
const RenameForm = ({ server, keeping, serverId, onDone }: RenameFormProps) => {
  const field = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(server.name)
  const [isBadName, setBadName] = useState(false)
  const queryClient = useQueryClient()
  const rename = useMutation({
    mutationFn: (newName: string) => renameServer({ server, keeping, serverId, name: newName }),
    onSuccess: async () => {
      await afterServersChanged({ queryClient, userId: keeping.userId })
      onDone()
    },
  })
  useEffect(() => field.current?.select(), [])
  const save = (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    setBadName(cleaned === null)
    if (cleaned !== null) rename.mutate(cleaned)
  }
  return (
    <form onSubmit={save}>
      <FieldRow ref={field} label={COPY.newName} value={name} autoComplete="off" onType={setName}>
        <Button type="submit" tone={BUTTON_TONES.primary} disabled={rename.isPending}>
          {COPY.save}
        </Button>
        <Button onClick={onDone}>{COMMON_COPY.cancel}</Button>
      </FieldRow>
      {isBadName && <RowProblem>{COPY.badName}</RowProblem>}
      {rename.isError && <RowProblem>{COPY.failed(rename.error.message)}</RowProblem>}
    </form>
  )
}

type AddressOfProps = { name: string; origin: string }

// A server's address as its row shows it: the host, or the whole of it where the host is already its name.
const addressOf = ({ name, origin }: AddressOfProps): string => {
  const { host } = new URL(origin)
  return host === name ? origin : host
}

type ServerRowProps = {
  server: ServerEntry
  // Set where the viewer may change the list: signed in, with accounts on.
  keeping: AccountKeeping | null
}

/**
 * One server: its name and address, whether it is in use, and Use for another one in reach. Its
 * menu has Rename for any the account can name (the home one too, once its id is read) and
 * Remove for one the account added. Removing the one in use goes home first.
 */
const ServerRow = ({ server, keeping }: ServerRowProps) => {
  const [isRenaming, setRenaming] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  useReturnFocus({ isOpen: isRenaming, target: menuButton })
  const queryClient = useQueryClient()
  const open = useOpenServer()
  const isActive = useActiveServer((state) => isActiveEntry({ server, active: state.active }))
  const canReach = isReachableFromPage({ origin: server.origin })
  const remove = useMutation({
    mutationFn: async ({ server: removed, keeping: { client } }: KeptServer) => {
      if (isActive) useActiveServer.getState().choose(null)
      await client.removeServer({ id: removed.rowId })
    },
    onSuccess: (_, { keeping: { userId } }) => afterServersChanged({ queryClient, userId }),
  })
  const kept: KeptServer | null =
    server.kind === SERVER_KINDS.account && keeping !== null ? { server, keeping } : null
  const renamable: RenamableServer | null =
    keeping !== null && server.serverId !== null
      ? { server, keeping, serverId: server.serverId }
      : null
  const actions = [
    ...(renamable === null
      ? []
      : [
          {
            key: COPY.rename,
            label: COPY.rename,
            icon: 'edit',
            onPick: () => setRenaming(true),
          } as const satisfies RowMenuAction,
        ]),
    ...(kept === null
      ? []
      : [
          {
            key: COPY.remove,
            label: COPY.remove,
            icon: 'trash',
            isDanger: true,
            isDisabled: remove.isPending,
            onPick: () => remove.mutate(kept),
          } as const satisfies RowMenuAction,
        ]),
  ]
  const isNamedOtherwise = server.kind === SERVER_KINDS.home && server.name !== COPY.home
  return (
    <li>
      <SettingRow
        label={server.name}
        hint={
          <>
            <a href={server.origin}>{addressOf(server)}</a>
            {!canReach && <span className={styles.warning}>{COPY.needsHttps}</span>}
          </>
        }
      >
        {isNamedOtherwise && <span className={styles.tag}>{COPY.home}</span>}
        {isActive && <span className={`${styles.tag} ${styles.inUse}`}>{ROWS.inUse}</span>}
        {!isActive && canReach && (
          <Button aria-label={COPY.switchTo(server.name)} onClick={() => open(server)}>
            {ROWS.use}
          </Button>
        )}
        {actions.length > 0 && (
          <RowMenu label={COPY.more(server.name)} actions={actions} button={menuButton} />
        )}
      </SettingRow>
      {renamable !== null && isRenaming && (
        <RenameForm {...renamable} onDone={() => setRenaming(false)} />
      )}
      {remove.isError && <RowProblem>{COPY.failed(remove.error.message)}</RowProblem>}
    </li>
  )
}

type AddServerProps = { servers: readonly ServerEntry[]; keeping: AccountKeeping }

/**
 * Adds a server by its address: read as every client reads one, checked against this page
 * (an http server from an https page is refused, as the browser would refuse it without a
 * word) and the list, then asked for its id on its open `/api/health`, which names it on the
 * account. It is named after its address, which Rename changes.
 */
const AddServer = ({ servers, keeping }: AddServerProps) => {
  const [address, setAddress] = useState('')
  const [problem, setProblem] = useState<AddProblem | null>(null)
  const queryClient = useQueryClient()
  const add = useMutation({
    mutationFn: async (typed: string) => {
      const check = await checkNewServer({ address: typed, servers })
      if (check.kind === CHECK_OUTCOMES.refused) return check.problem
      await keeping.client.addServer({
        serverId: check.serverId,
        name: serverNameFor(check.origin),
        origin: check.origin,
      })
      await afterServersChanged({ queryClient, userId: keeping.userId })
      return null
    },
    onSuccess: (refusal) => {
      setProblem(refusal)
      if (refusal === null) setAddress('')
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    add.mutate(address)
  }
  return (
    <form onSubmit={submit}>
      <FieldRow
        label={ROWS.add}
        hint={ROWS.addHint}
        value={address}
        placeholder={COPY.addressExample}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        onType={setAddress}
      >
        <Button type="submit" disabled={add.isPending || address.trim() === ''}>
          {add.isPending ? COPY.adding : ROWS.addShort}
        </Button>
      </FieldRow>
      {problem !== null && <RowProblem>{PROBLEM_COPY[problem]}</RowProblem>}
      {add.isError && <RowProblem>{COPY.failed(add.error.message)}</RowProblem>}
    </form>
  )
}

/**
 * Where the media comes from: the home server (the one this page came from) first, then the
 * account's others, the one in use marked, and a new one added by its address. With accounts
 * off, or no one signed in, there is only the home server. In Raven, main reads a new server's
 * health and switches its own reach to the one in use (`desktop/servers.ts`).
 */
export const ServersGroup = () => {
  const servers = useServers()
  const keeping = useAccountKeeping()
  return (
    <SettingGroup
      heading={ROWS.heading}
      scope={SETTING_SCOPES.account}
      note={keeping === null && COPY.signInToAdd}
    >
      <RowList label={ROWS.heading}>
        {servers.map((server) => (
          <ServerRow key={server.key} server={server} keeping={keeping} />
        ))}
      </RowList>
      {keeping !== null && <AddServer servers={servers} keeping={keeping} />}
    </SettingGroup>
  )
}
