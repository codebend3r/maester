import { describe, expect, it } from 'bun:test'
import { HEADERS, HTTP_STATUSES } from '@shared/http'

import { type FileAsk, servedCheckFor } from '@/player/stallCheck'

const FILE = 'http://nas:8484/api/media/7/file?t=account.abc'

type Asked = { uri: string; headers: FileAsk['headers'] }

type AnsweringProps = { status: number }

// A server that answers every ask with `status`, noting each.
const answering = ({ status }: AnsweringProps) => {
  const asked: Asked[] = []
  const isServed = servedCheckFor({
    fetchFile: async ({ uri, ask: { headers } }) => {
      asked.push({ uri, headers })
      return { ok: status >= 200 && status < 300 }
    },
  })
  return { asked, isServed }
}

describe('servedCheckFor', () => {
  it("asks the file's first byte by the player's own address and headers", async () => {
    const { asked, isServed } = answering({ status: HTTP_STATUSES.partialContent })
    const unlock = { [HEADERS.cookie]: 'raven_unlock=1' }
    expect(await isServed({ source: { uri: FILE, headers: unlock } })).toBe(true)
    expect(asked).toEqual([{ uri: FILE, headers: { ...unlock, [HEADERS.range]: 'bytes=0-0' } }])
  })

  it('says the server let go of a file it refuses, as a lapsed pass answers', async () => {
    const { isServed } = answering({ status: HTTP_STATUSES.unauthorized })
    expect(await isServed({ source: { uri: FILE, headers: {} } })).toBe(false)
  })

  it('says the server let go of a file it does not answer for', async () => {
    const isServed = servedCheckFor({
      fetchFile: async () => {
        throw new TypeError('Network request failed')
      },
    })
    expect(await isServed({ source: { uri: FILE, headers: {} } })).toBe(false)
  })

  it('never asks about a download on the device, which no server lets go of', async () => {
    const { asked, isServed } = answering({ status: HTTP_STATUSES.unauthorized })
    expect(await isServed({ source: { uri: 'file:///media.mp4', headers: {} } })).toBe(true)
    expect(asked).toEqual([])
  })
})
