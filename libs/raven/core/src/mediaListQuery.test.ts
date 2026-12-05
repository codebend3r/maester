import { describe, expect, it } from 'bun:test'
import { LISTING_PAGE, listingPageQuery, mediaListQuery } from '@/mediaListQuery'

describe('mediaListQuery', () => {
  it('writes the search trimmed, and the seed only with a random sort', () => {
    expect(mediaListQuery.encode({ search: ' matrix ' })).toBe('sort=title&q=matrix')
    expect(mediaListQuery.encode({ sort: 'random', seed: 42 })).toBe('sort=random&seed=42')
    expect(mediaListQuery.encode({ sort: 'added', seed: 42 })).toBe('sort=added')
  })

  it('reads back what it writes', () => {
    expect(
      mediaListQuery.decode(mediaListQuery.encode({ sort: 'random', seed: 7, search: 'heat' })),
    ).toEqual({
      search: 'heat',
      sort: 'random',
      seed: 7,
    })
  })

  it('fills in what the query leaves out or gets wrong', () => {
    expect(mediaListQuery.decode({})).toEqual({ search: '', sort: 'title', seed: 0 })
    expect(mediaListQuery.decode({ q: 'heat', sort: 'loudest', seed: 'x' })).toEqual({
      search: 'heat',
      sort: 'title',
      seed: 0,
    })
  })
})

describe('listingPageQuery', () => {
  it("writes the listing's query, then where the page starts and how many it holds", () => {
    expect(listingPageQuery.encode({ sort: 'added', offset: 120, limit: 60 })).toBe(
      'sort=added&offset=120&limit=60',
    )
    expect(listingPageQuery.encode({ sort: 'random', seed: 3, search: 'heat' })).toBe(
      'sort=random&seed=3&q=heat',
    )
  })

  it('reads back what it writes', () => {
    expect(
      listingPageQuery.decode(
        listingPageQuery.encode({ sort: 'random', seed: 7, search: 'heat', offset: 60, limit: 30 }),
      ),
    ).toEqual({ search: 'heat', sort: 'random', seed: 7, offset: 60, limit: 30 })
  })

  it('holds a page to its bounds, and fills in what is left out or wrong', () => {
    const page = (offset: string, limit: string) => {
      const { offset: start, limit: size } = listingPageQuery.decode({ offset, limit })
      return [start, size]
    }
    expect(listingPageQuery.decode({})).toEqual({
      search: '',
      sort: 'title',
      seed: 0,
      offset: 0,
      limit: LISTING_PAGE.size,
    })
    expect(page('0', '1000')).toEqual([0, LISTING_PAGE.most])
    expect(page('5', '0')).toEqual([5, 1])
    expect(page('-5', '-1')).toEqual([0, LISTING_PAGE.size])
    expect(page('1.5', 'x')).toEqual([0, LISTING_PAGE.size])
  })
})
