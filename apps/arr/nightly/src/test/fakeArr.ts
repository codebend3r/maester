import type { ArrClient } from '@/client'
import { ROUTES, type ArrKind } from '@/constants'

type Sent = {
  method: string
  path: string
  query: Record<string, string> | undefined
  body: unknown
}

type FakeArrArgs = { kind: ArrKind; folders: readonly string[]; requestsRoot?: string }

type FakeArr = { client: ArrClient; sent: Sent[] }

// An arr whose disk holds only `folders`: it lists them under their parents and records every other request.
export const fakeArr = ({ kind, folders, requestsRoot }: FakeArrArgs): FakeArr => {
  const sent: Sent[] = []
  const client: ArrClient = {
    instance: { kind, name: 'TEST', url: 'http://arr.test', apiKey: 'key', requestsRoot },
    request: async ({ method, path, query, body }) => {
      if (path === ROUTES.filesystem) {
        const parent = query?.path ?? ''
        return {
          directories: folders
            .filter((folder) => folder.slice(0, folder.lastIndexOf('/')) === parent)
            .map((folder) => ({ path: folder })),
        }
      }
      if (path === ROUTES.command && body === undefined) return []
      sent.push({ method, path, query, body })
      return {}
    },
  }
  return { client, sent }
}
