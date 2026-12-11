import { HTTP_METHODS, isRecord } from '@shared/http'
import type { ArrClient } from '@/client'
import { QUERY_KEYS, ROUTES } from '@/constants'
import { isRecordArray, readString } from '@/guards'
import { parentOf, trimPath } from '@/pathing'

type FileSystem = { hasFolder: (path: string) => Promise<boolean> }

type FileSystemArgs = { client: ArrClient }

// Existence is read from the arr's own view of the disk (its parent folder's listing), since `filesystem/type` answers `folder` for any path.
export const createFileSystem = ({ client }: FileSystemArgs): FileSystem => {
  const listings = new Map<string, Promise<Set<string>>>()
  const list = async (parent: string): Promise<Set<string>> => {
    const body = await client.request({
      method: HTTP_METHODS.get,
      path: ROUTES.filesystem,
      query: {
        [QUERY_KEYS.path]: parent,
        [QUERY_KEYS.includeFiles]: 'false',
        [QUERY_KEYS.allowFolders]: 'true',
      },
    })
    const directories = isRecord(body) ? body.directories : undefined
    return new Set(
      (isRecordArray(directories) ? directories : []).map((record) =>
        trimPath(readString({ record, key: 'path' })),
      ),
    )
  }
  const hasFolder = async (path: string): Promise<boolean> => {
    const parent = parentOf(path)
    const cached = listings.get(parent) ?? list(parent)
    listings.set(parent, cached)
    return (await cached).has(trimPath(path))
  }
  return { hasFolder }
}
