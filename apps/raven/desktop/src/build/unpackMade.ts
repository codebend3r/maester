import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { NATIVE_TARGETS, type NativeTarget, nativeTargetOf } from '@raven/mpv'
import { unpackZip, versionOf } from '@shared/desktop/build'
import { PACKAGED_APP, WINDOWS_APP } from '@/build/bundleAudit'
import { madeFilesFor } from '@/build/releaseAssets'

/**
 * Puts the app `make` zipped back in `out/`, where the audit, the smoke and the deploy read it. Nx
 * keeps only `out/make` of a make, so one it restored leaves no app there, or an older one.
 */

// The folder each target's zip was made of: the one holding the app on macOS, the app itself on Windows.
const PACKAGED_FOLDERS = {
  [NATIVE_TARGETS.darwinArm64]: dirname(PACKAGED_APP),
  [NATIVE_TARGETS.win32X64]: WINDOWS_APP,
} as const satisfies Record<NativeTarget, string>

const project = join(import.meta.dirname, '..', '..')
const target = nativeTargetOf({ platform: process.platform, arch: process.arch })
if (target === null) throw new Error(`Raven has no build for ${process.platform} ${process.arch}.`)
const version = versionOf(JSON.parse(await readFile(join(project, 'package.json'), 'utf8')))
const zip = join(project, 'out', 'make', madeFilesFor({ version, target }).zip)
if (!existsSync(zip)) throw new Error('Run bunx nx run @raven/desktop:make first.')
await unpackZip({ zip, to: join(project, PACKAGED_FOLDERS[target]) })
