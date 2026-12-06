import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { BYPASS_ENV, BYPASS_GLOBAL } from '@/server/bypassGlobal'

/**
 * The Vega CLI bundles only an `index.js` at the project's root, and the repo holds no `.js`
 * file, so the build writes this entry beside the manifest (git ignores it) and everything it
 * loads stays TypeScript. A test build names its server in `RAVEN_VEGA_BYPASS_ORIGIN`, which the
 * entry sets as a global before `require` loads the app, since an `import` would run first.
 */
const bypassOrigin = process.env[BYPASS_ENV] ?? ''

const ENTRY = `globalThis.${BYPASS_GLOBAL} = ${JSON.stringify(bypassOrigin)}\nrequire('./src/main')\n`

writeFileSync(join(import.meta.dir, '..', 'device', 'index.js'), ENTRY)
