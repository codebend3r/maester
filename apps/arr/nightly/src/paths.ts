import { HTTP_METHODS } from '@shared/http'
import type { ArrClient } from '@/client'
import { PATH_OUTCOMES, QUERY_KEYS, ROUTES } from '@/constants'
import { createFileSystem } from '@/fileSystem'
import { KIND_SPECS } from '@/kinds'
import { baseOf, isUnder, parentOf } from '@/pathing'
import { inSequence } from '@/sequence'
import type { InvalidPath, Item } from '@/types'

type RepairArgs = {
  client: ArrClient
  items: readonly Item[]
  missingRoots: readonly string[]
  isDryRun: boolean
}

type UnresolvedPath = Exclude<InvalidPath, { target: string }>

const UNRESOLVED = [PATH_OUTCOMES.nowhere, PATH_OUTCOMES.several] as const

export const isUnresolved = (entry: InvalidPath): entry is UnresolvedPath =>
  UNRESOLVED.some((outcome) => outcome === entry.outcome)

/**
 * A path is invalid when it sits under a root the arr reports missing, or when files are tracked
 * in a folder the disk lacks. A title with no files yet may have no folder, so that alone is not a fault.
 */
export const repairInvalidPaths = async ({
  client,
  items,
  missingRoots,
  isDryRun,
}: RepairArgs): Promise<InvalidPath[]> => {
  const fileSystem = createFileSystem({ client })
  const spec = KIND_SPECS[client.instance.kind]
  const flagged = await inSequence({
    items,
    run: async (item) => {
      const isUnderMissing = missingRoots.some((root) => isUnder({ path: item.path, root }))
      const isMissingWithFiles = item.fileCount > 0 && !(await fileSystem.hasFolder(item.path))
      return isUnderMissing || isMissingWithFiles ? [item] : []
    },
  })
  const parents = [...new Set(items.map((item) => parentOf(item.path)))].filter(
    (parent) => !missingRoots.some((root) => parent === root || isUnder({ path: parent, root })),
  )
  return inSequence({
    items: flagged.flat(),
    run: async (item): Promise<InvalidPath> => {
      const { title, path } = item
      const folder = baseOf(path)
      const found = await inSequence({
        items: parents,
        run: async (parent) =>
          (await fileSystem.hasFolder(`${parent}/${folder}`)) ? [`${parent}/${folder}`] : [],
      })
      const candidates = found.flat()
      const [target] = candidates
      if (target === undefined) return { title, path, outcome: PATH_OUTCOMES.nowhere }
      if (candidates.length > 1) return { title, path, outcome: PATH_OUTCOMES.several }
      if (isDryRun) return { title, path, outcome: PATH_OUTCOMES.wouldRepoint, target }
      await client.request({
        method: HTTP_METHODS.put,
        path: `${spec.collection}/${item.id}`,
        query: { [QUERY_KEYS.moveFiles]: 'false' },
        body: { ...item.record, path: target },
      })
      await client.request({
        method: HTTP_METHODS.post,
        path: ROUTES.command,
        body: { name: spec.rescanCommand, ...spec.rescanBody(item.id) },
      })
      return { title, path, outcome: PATH_OUTCOMES.repointed, target }
    },
  })
}
