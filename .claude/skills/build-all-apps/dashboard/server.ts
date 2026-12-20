import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs'
import { CACHE_POLICIES, CONTENT_TYPES, HEADERS } from '@shared/http/http'
import page from '@/index.html'
import { DASHBOARD_PORT, LOG_FILE } from '@/log'
import {
  ROUTES,
  applyEvent,
  emptyBoard,
  isLogEvent,
  parseJson,
  type Board,
  type Snapshot,
} from '@/model'

/**
 * The /build-all-apps dashboard: tails the run log run.ts writes, folds each
 * event into the board and streams it to the page over server-sent events.
 * A fresh run (run.ts --new-run) moves the log aside, and the board starts over.
 */

const PUSH_MS = 1000

const tail: { board: Board; offset: number; inode: number | null; pending: string } = {
  board: emptyBoard(),
  offset: 0,
  inode: null,
  pending: '',
}

const restart = (inode: number | null) => {
  tail.board = emptyBoard()
  tail.offset = 0
  tail.inode = inode
  tail.pending = ''
}

const readNew = () => {
  if (!existsSync(LOG_FILE)) {
    if (tail.inode !== null) restart(null)
    return
  }
  const { size, ino } = statSync(LOG_FILE)
  if (ino !== tail.inode || size < tail.offset) restart(ino)
  if (size <= tail.offset) return
  const buffer = Buffer.alloc(size - tail.offset)
  const fd = openSync(LOG_FILE, 'r')
  readSync(fd, buffer, 0, buffer.length, tail.offset)
  closeSync(fd)
  tail.offset = size
  const lines = `${tail.pending}${buffer.toString('utf8')}`.split('\n')
  tail.pending = lines.pop() ?? ''
  tail.board = lines
    .map(parseJson)
    .filter(isLogEvent)
    .reduce((board, event) => applyEvent({ board, event }), tail.board)
}

const snapshot = (): Snapshot => ({ now: Date.now(), board: tail.board })
const frame = () => `data: ${JSON.stringify(snapshot())}\n\n`

const clients = new Set<ReadableStreamDefaultController<string>>()

const push = () => {
  readNew()
  const payload = frame()
  clients.forEach((client) => {
    try {
      client.enqueue(payload)
    } catch {
      clients.delete(client)
    }
  })
}

readNew()
setInterval(push, PUSH_MS)

const events = () => {
  const held: { client: ReadableStreamDefaultController<string> | null } = { client: null }
  const stream = new ReadableStream<string>({
    start(client) {
      held.client = client
      clients.add(client)
      client.enqueue(frame())
    },
    cancel() {
      if (held.client) clients.delete(held.client)
    },
  })
  return new Response(stream, {
    headers: {
      [HEADERS.contentType]: CONTENT_TYPES.eventStream,
      [HEADERS.cacheControl]: CACHE_POLICIES.noCache,
    },
  })
}

Bun.serve({
  port: DASHBOARD_PORT,
  idleTimeout: 0,
  development: false,
  routes: { [ROUTES.page]: page, [ROUTES.events]: events },
})

process.stdout.write(`Dashboard on http://localhost:${DASHBOARD_PORT}, reading ${LOG_FILE}\n`)
