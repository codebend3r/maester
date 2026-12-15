import { describe, expect, it } from 'bun:test'

import { downloadKeyOf, keyOfEntry } from '@/downloads/downloadPaths'

describe('downloadKeyOf', () => {
  it('keys a download by its server and its id', () => {
    expect(downloadKeyOf({ serverId: 'home', id: 4 })).toBe('home:4')
  })
})

describe('keyOfEntry', () => {
  it('keys an entry by its server and its media id', () => {
    expect(keyOfEntry({ serverId: 'home', mediaId: 4 })).toBe('home:4')
  })
})
