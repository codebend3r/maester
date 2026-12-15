import { describe, expect, it } from 'bun:test'
import { hookOf, serverOriginFrom } from '@/testHooks'

const NAME = 'APP_SERVER_ORIGIN'
const DEFAULT = 'https://raven.example'
const BUILT = 'https://raven.example.synology.me:8443'
const HOOK = 'http://127.0.0.1:9000'

const isOrigin = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^https?:/.test(value) &&
  URL.canParse(value) &&
  new URL(value).origin === value

type PickProps = {
  isPackaged: boolean
  built: string | undefined
  env: Record<string, string | undefined>
}

const pick = (input: PickProps) => {
  const warnings: string[] = []
  const origin = serverOriginFrom({
    ...input,
    name: NAME,
    appName: 'Raven',
    defaultOrigin: DEFAULT,
    isOrigin,
    warn: (message) => warnings.push(message),
  })
  return { origin, warnings }
}

describe('hookOf', () => {
  it("reads an unpackaged run's environment, and never a packaged app's", () => {
    expect(hookOf({ isPackaged: false, env: { [NAME]: HOOK }, name: NAME })).toBe(HOOK)
    expect(hookOf({ isPackaged: true, env: { [NAME]: HOOK }, name: NAME })).toBe('')
    expect(hookOf({ isPackaged: false, env: {}, name: NAME })).toBe('')
  })
})

describe('serverOriginFrom', () => {
  it('uses the built origin when packaged, whatever the environment says', () => {
    expect(pick({ isPackaged: true, built: BUILT, env: { [NAME]: HOOK } })).toEqual({
      origin: BUILT,
      warnings: [],
    })
  })

  it('falls back to the default server when the build named none', () => {
    expect(pick({ isPackaged: true, built: '', env: {} })).toEqual({
      origin: DEFAULT,
      warnings: [],
    })
    expect(pick({ isPackaged: true, built: undefined, env: {} }).origin).toBe(DEFAULT)
  })

  it('warns and falls back when the build named something that is not an origin', () => {
    const { origin, warnings } = pick({ isPackaged: true, built: 'raven.example/api', env: {} })
    expect(origin).toBe(DEFAULT)
    expect(warnings).toEqual([
      `Raven was built with a ${NAME} that is not an http or https origin, so it uses ${DEFAULT}.`,
    ])
  })

  it('lets an unpackaged run point at another server', () => {
    expect(pick({ isPackaged: false, built: BUILT, env: { [NAME]: HOOK } })).toEqual({
      origin: HOOK,
      warnings: [],
    })
  })

  it('ignores an empty or malformed test hook', () => {
    expect(pick({ isPackaged: false, built: BUILT, env: { [NAME]: '' } }).origin).toBe(BUILT)
    const malformed = pick({ isPackaged: false, built: BUILT, env: { [NAME]: `${HOOK}/api` } })
    expect(malformed.origin).toBe(BUILT)
    expect(malformed.warnings).toEqual([
      `Raven ignored ${NAME}: it is not an http or https origin.`,
    ])
  })

  it('warns of both when neither is an origin, and falls back', () => {
    expect(pick({ isPackaged: false, built: 'ftp://x', env: { [NAME]: 'nas.local' } })).toEqual({
      origin: DEFAULT,
      warnings: [
        `Raven ignored ${NAME}: it is not an http or https origin.`,
        `Raven was built with a ${NAME} that is not an http or https origin, so it uses ${DEFAULT}.`,
      ],
    })
  })
})
