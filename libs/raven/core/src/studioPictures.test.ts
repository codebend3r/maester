import { describe, expect, it } from 'bun:test'
import type { StudioTitles } from '@/contract'
import { STUDIO_ART_KINDS, studioArt, studioLogoSize, studioWordSize } from '@/studioPictures'
import { itemSummary, mediaItem } from '@/test/fixtures'

const empty: StudioTitles = {
  studio: { key: 'a24', name: 'A24', tint: null, logo: null, shows: 0, movies: 1 },
  shows: [],
  movies: [],
}

describe('what stands behind a studio', () => {
  type MovieProps = { id: number; backdrop?: string; poster?: string }

  const movie = ({ id, backdrop, poster }: MovieProps) =>
    mediaItem({
      id,
      item: itemSummary({
        id,
        backdropVersion: backdrop ?? null,
        posterVersion: poster ?? null,
      }),
    })

  it('is the first backdrop there is', () => {
    expect(
      studioArt({
        ...empty,
        movies: [movie({ id: 1, poster: 'p' }), movie({ id: 2, backdrop: 'b' })],
      }),
    ).toEqual({ kind: STUDIO_ART_KINDS.backdrop, pictures: [{ id: 2, version: 'b' }] })
  })

  it('is its first three posters with no backdrop, and nothing with neither', () => {
    expect(
      studioArt({ ...empty, movies: [1, 2, 3, 4].map((id) => movie({ id, poster: `p${id}` })) }),
    ).toEqual({
      kind: STUDIO_ART_KINDS.posters,
      pictures: [1, 2, 3].map((id) => ({ id, version: `p${id}` })),
    })
    expect(studioArt(empty)).toEqual({ kind: STUDIO_ART_KINDS.posters, pictures: [] })
  })
})

describe("a logo's size", () => {
  const box = { width: 100, height: 50 }

  it('keeps its shape and never leaves its box', () => {
    ;[0.4, 1, 2, 5, 12].forEach((aspect) => {
      const { width, height } = studioLogoSize({ aspect, box })
      expect(width / height).toBeCloseTo(aspect)
      expect(width).toBeLessThanOrEqual(box.width + 0.001)
      expect(height).toBeLessThanOrEqual(box.height + 0.001)
    })
  })

  it('covers the same area for logos of different shapes that fit', () => {
    const area = (aspect: number) => {
      const { width, height } = studioLogoSize({ aspect, box })
      return width * height
    }
    expect(area(2)).toBeCloseTo(area(3))
  })
})

describe("a name's size in its logo's place", () => {
  it('sets a name no larger than keeps its longest word whole', () => {
    const wordOf = (name: string) => studioWordSize({ name, width: 100 })
    expect(wordOf('Warner Entertainment')).toBe(wordOf('Entertainment'))
    expect(wordOf('Entertainment')).toBeLessThan(wordOf('Warner Bros.'))
  })
})
