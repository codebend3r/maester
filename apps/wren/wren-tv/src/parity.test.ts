import { describe, expect, it } from 'bun:test'

import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

import { DEVICE_LINK_PATH } from '@raven/core'

const APP_ROUTES = join(import.meta.dir, '..', 'app')
const PHONE_ROUTES = join(import.meta.dir, '..', '..', 'wren-app', 'app')

/**
 * The phone app's pages a TV has no use for: `/link` approves the code a TV shows, so the
 * TV, which is what signs in, has none.
 */
const PHONE_ONLY = new Set([`${DEVICE_LINK_PATH.slice(1)}.tsx`])

/** Every route file under `root`, by its path there, layouts left out. */
const routeFilesOf = (root: string): string[] =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('_layout'))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .toSorted()

describe("Wren on TV's routes", () => {
  it("are the phone app's, page for page but the one a TV has no use for, so no Wren has a page another lacks", () => {
    const phonePages = routeFilesOf(PHONE_ROUTES).filter((file) => !PHONE_ONLY.has(file))
    expect(routeFilesOf(APP_ROUTES)).toEqual(phonePages)
  })
})
