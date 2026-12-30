import { appendFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { ARCHIVE_PREFIX, ARCHIVES_KEPT, LOG_DIR, LOG_FILE } from '@/log'
import { EVENT_KINDS, isStepKey, type LogEvent, type StepKey } from '@/model'

/**
 * Runs one /build-all-apps command and writes what it prints to the dashboard's
 * log, one timestamped event a line, while still printing it as before.
 *
 *   bun run.ts --new-run                                  start a fresh board
 *   bun run.ts --step mac:install -- bun install ...      a command that is one step
 *   bun run.ts -- bun run --sequential a b c              bun run --sequential names each step
 */

const OPTIONS = { step: { type: 'string' }, 'new-run': { type: 'boolean' } } as const
const TOKEN_KINDS = { option: 'option', terminator: 'option-terminator' } as const

const args = Bun.argv.slice(2)

/**
 * Bun drops a `--` that comes right after the script's name, so the command starts
 * at the `--` or, without one, at the first word that is not a flag of ours.
 */
const { tokens } = parseArgs({
  args,
  options: OPTIONS,
  strict: false,
  allowPositionals: true,
  tokens: true,
})
const start = tokens.find(({ kind }) => kind !== TOKEN_KINDS.option)
const commandAt = start?.index ?? args.length
const command = args.slice(start?.kind === TOKEN_KINDS.terminator ? commandAt + 1 : commandAt)
const { values } = parseArgs({ args: args.slice(0, commandAt), options: OPTIONS })

const ESCAPE = String.fromCharCode(27)
const ANSI = new RegExp(`${ESCAPE}\\[[0-9;?]*[A-Za-z]`, 'g')
// `bun run --sequential` prefixes each line with its script's name, padded: `raven:deploy:tvos     | ...`.
const SEQUENTIAL_PREFIX = /^([a-z:-]+)\s+\|\s?(.*)$/
// Nx prints the project a line comes from: `@raven/app: ==> Installing`.
const PROJECT_PREFIX = /^@[\w-]+\/[\w-]+: /

const write = (event: LogEvent) => appendFileSync(LOG_FILE, `${JSON.stringify(event)}\n`)

const archive = () => {
  if (!existsSync(LOG_FILE)) return
  renameSync(
    LOG_FILE,
    join(LOG_DIR, `${ARCHIVE_PREFIX}${new Date().toISOString().replaceAll(':', '-')}.log`),
  )
  readdirSync(LOG_DIR)
    .filter((name) => name.startsWith(ARCHIVE_PREFIX))
    .toSorted()
    .toReversed()
    .slice(ARCHIVES_KEPT)
    .forEach((name) => rmSync(join(LOG_DIR, name)))
}

mkdirSync(LOG_DIR, { recursive: true })
if (values['new-run']) archive()

const fixedStep = isStepKey(values.step) ? values.step : null
const state: { current: StepKey | null; seen: ReadonlySet<StepKey> } = {
  current: fixedStep,
  seen: new Set(),
}

const startStep = (step: StepKey) => {
  state.current = step
  state.seen = new Set([...state.seen, step])
  write({ kind: EVENT_KINDS.start, at: Date.now(), step })
}

type Attributed = { step: StepKey | null; text: string }

const attribute = (raw: string): Attributed => {
  const plain = raw.replace(ANSI, '').trimEnd()
  const prefixed = plain.match(SEQUENTIAL_PREFIX)
  const named = prefixed?.[1]
  if (prefixed && isStepKey(named))
    return { step: named, text: (prefixed[2] ?? '').replace(PROJECT_PREFIX, '') }
  return { step: state.current, text: plain.replace(PROJECT_PREFIX, '') }
}

const takeLine = (raw: string) => {
  const { step, text } = attribute(raw)
  if (!step) return
  if (!state.seen.has(step)) startStep(step)
  state.current = step
  if (text) write({ kind: EVENT_KINDS.line, at: Date.now(), step, text })
}

type Relay = { stream: ReadableStream<Uint8Array>; echo: NodeJS.WriteStream }

const relay = async ({ stream, echo }: Relay) => {
  const decoder = new TextDecoder()
  const pending = { text: '' }
  const take = (text: string) => {
    echo.write(text)
    const lines = `${pending.text}${text}`.split(/\r?\n|\r/)
    pending.text = lines.pop() ?? ''
    lines.forEach(takeLine)
  }
  await stream.pipeTo(
    new WritableStream<Uint8Array>({
      write(chunk) {
        take(decoder.decode(chunk, { stream: true }))
      },
      close() {
        take(decoder.decode())
        if (pending.text) takeLine(pending.text)
      },
    }),
  )
}

const main = async () => {
  if (command.length === 0) return 0
  if (fixedStep) startStep(fixedStep)
  const child = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe', stdin: 'inherit' })
  await Promise.all([
    relay({ stream: child.stdout, echo: process.stdout }),
    relay({ stream: child.stderr, echo: process.stderr }),
  ])
  const code = await child.exited
  if (state.current) write({ kind: EVENT_KINDS.exit, at: Date.now(), step: state.current, code })
  return code
}

process.exit(await main())
