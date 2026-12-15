import { RENAME_OUTCOMES, type RenameOutcome } from '@raven/core'
import { SETTINGS_COPY, STATUS_COPY, WREN_ICONS } from '@raven/wren'
import { useServerNameField } from '@raven/wren-data'
import { serverNamesQuery } from '@raven/ui/headless'
import { useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { useAccountData } from '@/lib/accountData'
import { serverAddress } from '@/lib/serverAddress'
import { useServerName } from '@/lib/serverName'
import { NotedGroup } from '@/screens/Settings/NotedGroup'
import { FactRow } from '@/ui/FactRow/FactRow'
import { IconTile, TILE_TONES } from '@/ui/IconTile/IconTile'
import { ServerStatusChip } from '@/ui/ServerStatusChip/ServerStatusChip'
import { TextField } from '@/ui/TextField/TextField'
import styles from '@/screens/Settings/ServerGroup.module.scss'

/**
 * The server Wren plays from: its name, which the listener can change, whether it answers, and
 * its address with its port, which cannot be changed here. The name is the account's, saved as
 * the field is left or sent, so Raven and every Wren signed in to it wear it; blank keeps it.
 */
export function ServerGroup() {
  const name = useServerName()
  const { client, userId, serverId } = useAccountData()
  const queryClient = useQueryClient()
  const rename = async (typed: string): Promise<RenameOutcome> => {
    if (client === null || userId === null || serverId === null) return RENAME_OUTCOMES.noAccount
    await client.nameServer({ serverId, name: typed })
    await queryClient.invalidateQueries({
      queryKey: serverNamesQuery({ client: null, userId: userId }).queryKey,
    })
    return RENAME_OUTCOMES.renamed
  }
  const field = useServerNameField({ current: name, rename })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    field.onSubmit()
  }

  return (
    <NotedGroup heading={SETTINGS_COPY.server} note={SETTINGS_COPY.serverNote}>
      <div className={styles.row}>
        <IconTile icon={WREN_ICONS.server} tone={TILE_TONES.accent} />
        <p className={styles.name}>{name}</p>
        <ServerStatusChip />
      </div>
      <form className={styles.edit} onSubmit={submit}>
        <TextField
          autoComplete="off"
          disabled={field.isSaving}
          error={field.error}
          label={SETTINGS_COPY.serverName}
          onBlur={field.onSubmit}
          onChangeText={field.onChangeText}
          placeholder={STATUS_COPY.raven}
          value={field.value}
        />
      </form>
      <FactRow label={SETTINGS_COPY.serverAddress} value={serverAddress()} />
    </NotedGroup>
  )
}
