import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { unpackCommand, unpackZip } from '@/unpackZip'

const run = promisify(execFile)

describe('unpackCommand', () => {
  const paths = { zip: 'made.zip', to: 'out', systemRoot: 'root' }

  it('unpacks with ditto on macOS, which keeps an app sealed', () => {
    expect(unpackCommand({ ...paths, platform: 'darwin' })).toEqual({
      command: 'ditto',
      args: ['-x', '-k', 'made.zip', 'out'],
    })
  })

  it("unpacks with Windows' own tar, never the one a shell finds first", () => {
    expect(unpackCommand({ ...paths, platform: 'win32' })).toEqual({
      command: join('root', 'System32', 'tar.exe'),
      args: ['-xf', 'made.zip', '-C', 'out'],
    })
  })
})

describe.if(process.platform === 'darwin')('unpackZip', () => {
  let folder = ''
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'unpack-zip-'))
  })
  afterEach(() => rm(folder, { recursive: true, force: true }))

  it('replaces whatever the folder held', async () => {
    const app = join(folder, 'Raven.app')
    const to = join(folder, 'out')
    await mkdir(app)
    await mkdir(to)
    await writeFile(join(app, 'version'), 'new')
    await writeFile(join(to, 'stale'), 'old')
    const zip = join(folder, 'made.zip')
    await run('ditto', ['-c', '-k', '--keepParent', app, zip])

    await unpackZip({ zip, to })

    expect(await readFile(join(to, 'Raven.app', 'version'), 'utf8')).toBe('new')
    expect(existsSync(join(to, 'stale'))).toBe(false)
  })
})
