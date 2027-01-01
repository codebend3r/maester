import {
  type AddProblem,
  type AppServer,
  IGNORED,
  RENAME_OUTCOMES,
  type RenameOutcome,
} from '@raven/native/headless'
import { SETTING_ROWS, SETTING_SCOPES, afterPins } from '@raven/ui/headless'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { useAccountSession } from '@/account/session'
import {
  SettingsAction,
  SettingsField,
  SettingsGroup,
  SettingsItem,
  SettingsNotice,
} from '@/layouts'
import { useGoHome } from '@/layouts/useGoHome'
import { deviceKind } from '@/platform/devicePlatform'
import { DEVICE_KIND_TRAITS } from '@/platform/platform'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { PinsGroup } from '@/screens/settings/PinsGroup'
import { accountServers, useActiveServer } from '@/stores/activeServer'

const ROWS = SETTING_ROWS.servers
const COPY = SETTINGS_COPY.server

// What a rename that did not take says, by why; null once it did.
const RENAME_WORDS = {
  [RENAME_OUTCOMES.renamed]: null,
  [RENAME_OUTCOMES.badName]: COPY.badName,
  [RENAME_OUTCOMES.noAccount]: COPY.noAccount,
} as const satisfies Record<RenameOutcome, string | null>

type RenameFieldProps = { server: AppServer; onDone: () => void }

// A server's new name, tidied and checked as every client's list renames (`renamedServers`).
const RenameField = ({ server, onDone }: RenameFieldProps) => {
  const [name, setName] = useState(server.name)
  const [refusal, setRefusal] = useState<string | null>(null)
  const rename = useMutation({
    mutationFn: (typed: string) => accountServers.rename({ id: server.id, name: typed }),
    onSuccess: (outcome) => {
      setRefusal(RENAME_WORDS[outcome])
      if (outcome === RENAME_OUTCOMES.renamed) onDone()
    },
  })
  return (
    <>
      <SettingsField
        button={{ text: COPY.save, isDisabled: rename.isPending }}
        label={COPY.newName(server.name)}
        onChangeText={setName}
        onSubmit={(text) => rename.mutate(text)}
        value={name}
      />
      {refusal !== null && <SettingsNotice isAlert text={refusal} />}
      {rename.isError && <SettingsNotice isAlert text={COPY.failed(rename.error.message)} />}
      <SettingsAction button={{ text: SETTINGS_COPY.cancel, onPress: onDone }} label={null} />
    </>
  )
}

const SERVER_ACTIONS = { rename: 'rename', remove: 'remove' } as const

type ServerRowProps = {
  server: AppServer
  // Whether the account may change the list: someone is signed in.
  canChange: boolean
}

/**
 * One server: its name and address, In use or Use, and in its menu Rename for any but on a TV
 * (home's name is the account's too, once its id is known) and Remove for one the account added.
 * Using another opens its Home, since the screens below were the last server's; removing the one
 * in use goes home first.
 */
const ServerRow = ({ server, canChange }: ServerRowProps) => {
  const [isRenaming, setRenaming] = useState(false)
  const queryClient = useQueryClient()
  const goHome = useGoHome()
  const homeId = useActiveServer((state) => state.home.id)
  const isActive = useActiveServer((state) => state.activeId === server.id)
  const activate = useActiveServer((state) => state.activate)
  const homeServerId = useActiveServer((state) => state.homeServerId)
  const isHome = server.id === homeId
  /**
   * Home's name is kept by its own id, which a server too old to say it has none of. A TV only
   * reads the names: they are changed under the thumb or on the web.
   */
  const canRename =
    canChange &&
    DEVICE_KIND_TRAITS[deviceKind()].canRenameServers &&
    (!isHome || homeServerId !== null)
  const remove = useMutation({
    mutationFn: () => accountServers.remove(server.id),
    onSuccess: () => afterPins(queryClient),
  })
  const switchTo = () => {
    activate(server.id)
    goHome()
  }
  const renameAction = {
    key: SERVER_ACTIONS.rename,
    label: COPY.rename,
    isDestructive: false,
    onPress: () => setRenaming(true),
  }
  const removeAction = {
    key: SERVER_ACTIONS.remove,
    label: COPY.remove,
    isDestructive: true,
    isDisabled: remove.isPending,
    onPress: () => remove.mutate(),
  }
  const actions = [
    ...(canRename ? [renameAction] : []),
    ...(canChange && !isHome ? [removeAction] : []),
  ]
  return (
    <>
      <SettingsItem
        button={
          isActive ? null : { text: ROWS.use, name: COPY.switchTo(server.name), onPress: switchTo }
        }
        hint={isHome ? COPY.homeAt(server.origin) : server.origin}
        label={server.name}
        menu={actions.length === 0 ? null : { name: COPY.more(server.name), actions }}
        tag={isActive ? ROWS.inUse : null}
      />
      {isRenaming && <RenameField onDone={() => setRenaming(false)} server={server} />}
      {remove.isError && <SettingsNotice isAlert text={COPY.failed(remove.error.message)} />}
    </>
  )
}

/**
 * Adds a server by its address, in a field Add server unfolds: read as every client reads one,
 * checked against the list, then asked for its id on its open `/api/health`, which names it on
 * the account. It is named after its address, which Rename changes.
 */
const AddServer = () => {
  const [isOpen, setOpen] = useState(false)
  const [address, setAddress] = useState('')
  const [problem, setProblem] = useState<AddProblem | null>(null)
  const add = useMutation({
    mutationFn: (typed: string) => accountServers.add(typed),
    onSuccess: (refusal) => {
      setProblem(refusal)
      if (refusal !== null) return
      setAddress('')
      setOpen(false)
    },
  })
  return (
    <>
      <SettingsAction
        button={{ text: ROWS.addShort, onPress: () => setOpen((isShown) => !isShown) }}
        hint={ROWS.addHint}
        label={ROWS.add}
      />
      {isOpen && (
        <>
          <SettingsField
            button={{
              text: add.isPending ? COPY.adding : ROWS.addShort,
              isDisabled: add.isPending || address.trim() === '',
            }}
            label={COPY.address}
            onChangeText={setAddress}
            onSubmit={(text) => add.mutate(text)}
            placeholder={COPY.addressExample}
            value={address}
          />
          {problem !== null && <SettingsNotice isAlert text={COPY.problems[problem]} />}
          {add.isError && <SettingsNotice isAlert text={COPY.failed(add.error.message)} />}
        </>
      )}
    </>
  )
}

/**
 * Where the media comes from: home (the server this app was built for) first, then the account's
 * others, then the libraries the account pinned. The list, the names and the pins are the
 * account's, so a change here shows on every device it signs in on, and the servers are read
 * again as the section opens.
 */
export const ServersSection = () => {
  const servers = useActiveServer((state) => state.servers)
  const isSignedIn = useAccountSession((state) => state.session !== null)
  useEffect(() => {
    accountServers.sync().catch(IGNORED)
  }, [])
  return (
    <>
      <SettingsGroup heading={ROWS.heading} scope={SETTING_SCOPES.account}>
        {servers.map((server) => (
          <ServerRow key={server.id} canChange={isSignedIn} server={server} />
        ))}
        {isSignedIn && <AddServer />}
        {!isSignedIn && <SettingsNotice text={COPY.signInToAdd} />}
      </SettingsGroup>
      {isSignedIn && <PinsGroup />}
    </>
  )
}

// The server in use, as the phone's list names it.
export const ServersValue = () =>
  useActiveServer(({ servers, activeId }) => servers.find(({ id }) => id === activeId)?.name ?? '')
