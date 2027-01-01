import { formatBytes } from '@raven/core'
import { IGNORED, keyOfEntry } from '@raven/native/headless'
import { SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'

import { confirmDelete } from '@/downloads/confirmDelete'
import { usedBytesOf } from '@/downloads/downloadEntries'
import { isVisible } from '@/downloads/downloadVisibility'
import { useShowsLocked } from '@/downloads/useShowsLocked'
import { SettingsAction, SettingsGroup, SettingsUsage } from '@/layouts'
import { SETTINGS_TONES } from '@/layouts/settingsKit'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { type SessionProps, forSession } from '@/screens/settings/sectionViews'
import { useDownloadQueue, useDownloads } from '@/stores/downloads'

const ROWS = SETTING_ROWS.storage

/**
 * Every server's downloads on this device but those of a locked library: a lock is told of and
 * emptied only once its PIN is in, and a PIN unlocks the server in use alone.
 */
const useDeviceDownloads = ({ session }: SessionProps) => {
  const isUnlocked = useShowsLocked({ session })
  return Object.values(useDownloads((state) => state.entries)).filter((entry) =>
    isVisible({ entry, isUnlocked: isUnlocked && entry.serverId === session.server.id }),
  )
}

// The room downloads take on this device and what is left, and the way to clear them all, which asks first.
export const DownloadsSection = forSession(({ session }: SessionProps) => {
  const downloads = useDeviceDownloads({ session })
  const disk = useDownloadQueue((state) => state.device.disk)
  const used = usedBytesOf(downloads)
  // The free space is read on every render: each delete and each download done draws this again.
  const free = disk.freeBytes()
  const total = used + (free ?? 0)
  const isEmpty = downloads.length === 0
  const deleteAll = () =>
    confirmDelete({
      name: null,
      question: SETTINGS_COPY.deleteEveryDownload,
      onDelete: () => {
        useDownloads
          .getState()
          .removeEach({ keys: downloads.map(keyOfEntry) })
          .catch(IGNORED)
      },
    })
  return (
    <SettingsGroup heading={ROWS.heading} scope={SETTING_SCOPES.device}>
      <SettingsUsage
        free={free === null ? null : ROWS.free(formatBytes(free))}
        share={total === 0 ? 0 : used / total}
        used={ROWS.used(formatBytes(used))}
      />
      <SettingsAction
        button={{
          text: ROWS.deleteAllShort,
          name: ROWS.deleteAll,
          tone: SETTINGS_TONES.danger,
          isDisabled: isEmpty,
          onPress: deleteAll,
        }}
        hint={isEmpty ? ROWS.nothing : ROWS.deleteAllFrees(formatBytes(used))}
        label={ROWS.deleteAll}
      />
    </SettingsGroup>
  )
})

export const DownloadsValue = forSession(({ session }: SessionProps) =>
  formatBytes(usedBytesOf(useDeviceDownloads({ session }))),
)
