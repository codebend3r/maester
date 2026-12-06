import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { type FixtureRequest, logOf, readBody } from '@/e2e/fixtureRequests'

type ServeProps = {
  request: IncomingMessage
  response: ServerResponse
  body: string | null
}

export type Serve = (input: ServeProps) => void

type StallProps = { path: RegExp }

type Stall = { path: RegExp; gate: Promise<void>; release: () => void }

// The answers the fixture holds back: each stall holds every answer whose path matches it.
type Stalls = {
  // Holds every answer whose path matches `path` until the returned release is called.
  stall: (input: StallProps) => () => void
  // Settles once every stall that holds `path` is released.
  gateFor: (path: string) => Promise<void>
  releaseAll: () => void
}

export const createStalls = (): Stalls => {
  let stalls: readonly Stall[] = []
  return {
    stall: ({ path }) => {
      const opened: { release: () => void } = { release: () => {} }
      const gate = new Promise<void>((resolve) => {
        opened.release = resolve
      })
      const held = { path, gate, release: opened.release }
      stalls = [...stalls, held]
      return () => {
        stalls = stalls.filter((candidate) => candidate !== held)
        held.release()
      }
    },
    gateFor: async (path) => {
      await Promise.all(stalls.filter((stall) => stall.path.test(path)).map(({ gate }) => gate))
    },
    releaseAll: () => {
      stalls.forEach(({ release }) => release())
      stalls = []
    },
  }
}

type ListenerProps = { serve: Serve; stalls: Stalls }

type Listener = { server: Server; requests: FixtureRequest[] }

// A listener and its own request log: each request is logged, then held by any stall it matches.
export const createListener = ({ serve, stalls }: ListenerProps): Listener => {
  const requests: FixtureRequest[] = []
  type HandleProps = {
    request: IncomingMessage
    response: ServerResponse
  }

  const handle = async ({ request, response }: HandleProps) => {
    const body = await readBody(request)
    requests.push(logOf({ request, body }))
    await stalls.gateFor(request.url ?? '')
    if (response.destroyed) return
    serve({ request, response, body })
  }
  const server = createServer((request, response) => {
    handle({ request, response }).catch(() => {
      response.destroy()
    })
  })
  return { server, requests }
}

type ListenProps = { server: Server; port: number }

// Listens on `127.0.0.1` at `port`, any free one for 0, and answers the origin it took.
export const listen = async ({ server, port }: ListenProps): Promise<string> => {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('No fixture port')
  return `http://127.0.0.1:${address.port}`
}

export const shut = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    if (!server.listening) return resolve()
    server.closeAllConnections()
    server.close(() => resolve())
  })
