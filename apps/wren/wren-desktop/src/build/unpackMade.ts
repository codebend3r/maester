import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { unpackZip, versionOf } from '@shared/desktop/build'

/**
 * Puts the app `make` zipped back in `out/`, where the seal check and the deploy read it. Nx keeps
 * only `out/make` of a make, so one it restored leaves no app there, or an older one.
 */

const PACKAGED_FOLDER = 'Wren-darwin-arm64'

const out = join(import.meta.dirname, '..', '..', 'out')
const version = versionOf(JSON.parse(await readFile(join(out, '..', 'package.json'), 'utf8')))
const zip = join(out, 'make', 'zip', 'darwin', 'arm64', `${PACKAGED_FOLDER}-${version}.zip`)
if (!existsSync(zip)) throw new Error('Run bunx nx run @wren/desktop:make first.')
await unpackZip({ zip, to: join(out, PACKAGED_FOLDER) })
