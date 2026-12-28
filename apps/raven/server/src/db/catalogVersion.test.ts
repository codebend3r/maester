import Sqlite from 'better-sqlite3'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { CatalogMemo } from '@/db/catalogMemo'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaIndex } from '@/media/mediaIndex'
import { testDatabase } from '@/test/database'

describe('what is remembered of the libraries', () => {
  const database = testDatabase('raven-catalog-')
  const state = { libraryId: 0, mediaId: 0 }
  const db = () => database.get().db
  const version = () => database.get().catalog.current()

  // A memo and how often it had to read.
  const counted = (maxEntries = 10) => {
    const memo = new CatalogMemo<number>({ catalog: database.get().catalog, maxEntries })
    const reads = new Array<string>()
    const ask = (key: string): number =>
      memo.of({
        key,
        read: () => {
          reads.push(key)
          return reads.length
        },
      })
    return { ask, reads }
  }

  beforeAll(async () => {
    await database.open()
    state.libraryId = new LibrariesRepository(database.get()).create({
      name: 'Movies',
      paths: ['/m'],
      settings: { kind: 'movies' },
    }).id
  })

  beforeEach(() => {
    db().exec('DELETE FROM media')
    state.mediaId = new MediaIndex(database.get()).insert({
      libraryId: state.libraryId,
      kind: 'movies',
      file: { path: '/m/Heat.mkv', root: '/m', size: 1, mtimeMs: 1 },
    })
  })

  afterAll(database.close)

  it('answers from what it read until a library changes, then reads again', () => {
    const { ask, reads } = counted()
    expect([ask('a'), ask('a'), ask('b')]).toEqual([1, 1, 2])
    db().prepare("UPDATE media SET title = 'Heat (1995)' WHERE id = ?").run(state.mediaId)
    expect(ask('a')).toBe(3)
    expect(reads).toEqual(['a', 'b', 'a'])
  })

  it('sees a file come and go', () => {
    const before = version()
    db().prepare('DELETE FROM media WHERE id = ?').run(state.mediaId)
    expect(version()).not.toBe(before)
  })

  it('keeps what it read through a write that changes nothing a listing shows', () => {
    const before = version()
    db().prepare('UPDATE media SET title = title WHERE id = ?').run(state.mediaId)
    db().prepare('UPDATE media SET probed = 1 WHERE id = ?').run(state.mediaId)
    db().prepare("INSERT INTO people (tmdb_id, name, photo) VALUES ('1', 'Someone', NULL)").run()
    expect(version()).toBe(before)
  })

  it('sees what another connection wrote, as the other release of a deploy does', () => {
    const before = version()
    const other = new Sqlite(db().name)
    other.prepare("UPDATE media SET title = 'Ronin' WHERE id = ?").run(state.mediaId)
    other.close()
    expect(version()).not.toBe(before)
  })

  it('keeps nothing read inside a transaction, which may be rolled back', () => {
    const { ask, reads } = counted()
    db().transaction(() => ask('a'))()
    ask('a')
    expect(reads).toEqual(['a', 'a'])
  })

  it('lets go of the answer used longest ago once it holds its most', () => {
    const { ask, reads } = counted(2)
    ask('a')
    ask('b')
    ask('a')
    ask('c')
    ask('a')
    ask('b')
    expect(reads).toEqual(['a', 'b', 'c', 'b'])
  })
})
