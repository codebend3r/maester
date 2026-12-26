import { IGNORED } from '@raven/native/headless'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { confirmDelete } from '@/downloads/confirmDelete'
import { downloadsPageOf } from '@/downloads/downloadsPage'
import { useDownloadFacts } from '@/downloads/useDownloadFacts'
import { useDownloadHandlers } from '@/downloads/useDownloadHandlers'
import { useSavedPictures } from '@/downloads/useSavedPictures'
import { DownloadsLayout } from '@/layouts'
import { useGoBack } from '@/layouts/useGoBack'
import type { AppQueries } from '@/queries/useAppQueries'
import { ServerScreen } from '@/screens/ServerScreen'
import { useAppPrefs } from '@/stores/appPrefs'
import { useDownloadQueue, useDownloads } from '@/stores/downloads'

type SessionProps = { session: AppQueries }

// Writes each library's lock, as the server lists it now, onto the downloads filed under it.
const useLockRefresh = ({ session }: SessionProps) => {
  const libraries = useQuery(session.queries.librariesQuery)
  const serverId = session.server.id
  useEffect(() => {
    if (libraries.data === undefined) return
    useDownloads.getState().refreshLocks({
      serverId,
      locks: libraries.data.map((library) => ({
        libraryId: library.id,
        isLocked: library.settings.locked,
      })),
    })
  }, [libraries.data, serverId])
}

const ServerDownloads = ({ session }: SessionProps) => {
  const goBack = useGoBack()
  const facts = useDownloadFacts({ session })
  const handlers = useDownloadHandlers()
  const withPictures = useSavedPictures()
  const disk = useDownloadQueue((state) => state.device.disk)
  const grouping = useAppPrefs((prefs) => prefs.downloadsGrouping)
  const changePrefs = useAppPrefs((prefs) => prefs.change)
  useLockRefresh({ session })
  // The free space is read on every render: each reading, delete and tick draws the page again.
  const page = downloadsPageOf({ ...facts, freeBytes: disk.freeBytes() })
  const shownKeys = [...page.underway, ...page.finished.flatMap(({ rows }) => rows)].map(
    ({ key }) => key,
  )
  const store = useDownloads.getState
  return (
    <DownloadsLayout
      {...handlers}
      available={page.available}
      finished={page.finished.map((group) => withPictures(group))}
      finishedByLibrary={page.finishedByLibrary.map((section) => ({
        ...section,
        groups: section.groups.map((group) => withPictures(group)),
      }))}
      grouping={grouping}
      hidden={page.hidden}
      onBack={goBack}
      onDeleteAll={() =>
        confirmDelete({
          name: null,
          // What a lock or another server's page holds is not this page's to delete, nor to tell of.
          onDelete: () => {
            store().removeEach({ keys: shownKeys }).catch(IGNORED)
          },
        })
      }
      onGrouping={(downloadsGrouping) => changePrefs({ downloadsGrouping })}
      onMove={(move) => store().move(move)}
      speed={page.speed}
      underway={page.underway.map((row) => withPictures(row))}
      used={page.used}
    />
  )
}

/**
 * `/downloads`: the space left on the device, the downloads on their way with their progress
 * and speed, and those on the device, grouped and played from their files, the server or no
 * server. Each server keeps its own. A locked library's show only once its PIN is in.
 */
export const Downloads = () => {
  return <ServerScreen>{({ session }) => <ServerDownloads session={session} />}</ServerScreen>
}
