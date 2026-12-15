import { jest } from '@jest/globals'
import type * as Native from '@raven/native'

/**
 * `@raven/native` with its downloads' disk swapped for one jest can run, which has no file
 * system: every download a test holds is on disk, and no folder is stray. A test that mocks
 * `@raven/native` itself spreads this rather than the actual module, so the disk stays fake.
 */
export const nativeWithFakeDisk = () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  deviceDisk: {
    fetch: async () => 0,
    uriOf: (path: string) => `file:///documents/${path}`,
    exists: () => true,
    folders: () => [],
    remove: async () => undefined,
    removeAll: async () => undefined,
    freeBytes: () => null,
  },
})
