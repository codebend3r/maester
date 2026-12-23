import { plainStudioName } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { TMDB_IMAGE_PATH } from '@/metadata/tmdbShapes'
import { studiosOf, wellKnownStudio } from '@/studios/studioIdentity'
import { WELL_KNOWN_STUDIOS } from '@/studios/wellKnownStudios'

const keysOf = (names: readonly string[]): string[] => studiosOf(names).map((studio) => studio.key)

describe('which studios a title belongs to', () => {
  it('takes every name of one studio as that studio', () => {
    expect(keysOf(['20th Century Fox', '20th Century Studios'])).toEqual(['20th-century'])
    expect(keysOf(['Apple TV+'])).toEqual(['apple-tv'])
    expect(keysOf(['BBC Two', 'BBC One'])).toEqual(['bbc'])
    expect(keysOf(['Amazon MGM Studios'])).toEqual(['prime-video'])
  })

  it('tells studios with near names apart', () => {
    expect(keysOf(['Paramount+'])).toEqual(['paramount-plus'])
    expect(keysOf(['Paramount Pictures'])).toEqual(['paramount'])
    expect(keysOf(['Disney+'])).toEqual(['disney-plus'])
    expect(keysOf(['Walt Disney Pictures'])).toEqual(['disney'])
    expect(keysOf(['HBO', 'HBO Max'])).toEqual(['hbo', 'hbo-max'])
  })

  it('puts a title under every well-known studio on it, and leaves the others out', () => {
    expect(keysOf(['Nowhere Films', 'Warner Bros. Pictures', 'Legendary'])).toEqual([
      'warner-bros',
      'legendary',
    ])
  })

  it('puts a title of no well-known studio under its first one alone, by name', () => {
    expect(studiosOf(['Studio Óne', 'Money People'])).toEqual([
      { key: '~studioone', name: 'Studio Óne', wellKnown: null },
    ])
    expect(keysOf(['STUDIO ONE'])).toEqual(['~studioone'])
  })

  it('puts a title with no studio, or one with no letters in its name, under none', () => {
    expect(studiosOf([])).toEqual([])
    expect(studiosOf(['...'])).toEqual([])
  })
})

describe('the well-known studios', () => {
  it('have a key each, a dark ground and a logo the picture cache will fetch', () => {
    const keys = WELL_KNOWN_STUDIOS.map((studio) => studio.key)
    expect(new Set(keys).size).toBe(keys.length)
    WELL_KNOWN_STUDIOS.forEach(({ key, name, tint, logo }) => {
      expect(wellKnownStudio(key)?.name).toBe(name)
      expect(tint).toMatch(/^#[0-9a-f]{6}$/)
      if (logo !== null) expect(logo.path).toMatch(TMDB_IMAGE_PATH)
    })
  })

  it('give each name once, so a title never lands on the wrong one', () => {
    const names = WELL_KNOWN_STUDIOS.flatMap((studio) =>
      [studio.name, ...studio.aliases].map(plainStudioName),
    )
    expect(names.filter((name, at) => names.indexOf(name) !== at)).toEqual([])
  })
})
