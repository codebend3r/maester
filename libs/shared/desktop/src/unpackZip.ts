import { execFile } from 'node:child_process'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { DMG_TOOLS } from '@/dmgMaker'

const WINDOWS = 'win32' as const satisfies NodeJS.Platform
const SYSTEM_ROOT = { name: 'SystemRoot', fallback: 'C:\\Windows' } as const

const run = promisify(execFile)

type UnpackZipProps = { zip: string; to: string }
type UnpackCommandProps = UnpackZipProps & { platform: NodeJS.Platform; systemRoot: string }
type UnpackCommand = { command: string; args: string[] }

/**
 * What unpacks a zip with nothing installed: `ditto` on macOS, which keeps an app's links and seal,
 * and on Windows its own tar, named by its path since Git's comes first in a shell and reads no zip.
 */
export const unpackCommand = ({
  zip,
  to,
  platform,
  systemRoot,
}: UnpackCommandProps): UnpackCommand =>
  platform === WINDOWS
    ? { command: join(systemRoot, 'System32', 'tar.exe'), args: ['-xf', zip, '-C', to] }
    : { command: DMG_TOOLS.ditto, args: ['-x', '-k', zip, to] }

// Puts what a zip holds in a folder of its own, in place of whatever the folder held.
export const unpackZip = async ({ zip, to }: UnpackZipProps): Promise<void> => {
  const { command, args } = unpackCommand({
    zip,
    to,
    platform: process.platform,
    systemRoot: process.env[SYSTEM_ROOT.name] ?? SYSTEM_ROOT.fallback,
  })
  await rm(to, { recursive: true, force: true })
  await mkdir(to, { recursive: true })
  await run(command, args)
}
