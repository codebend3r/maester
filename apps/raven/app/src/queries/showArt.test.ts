import { describe, expect, it } from 'bun:test'

import { showArtsOf } from '@/queries/showArt'
import { FILMS, SERIES, SEVERANCE_PAGE, homeApi } from '@/test/homeServer'

const PICTURES = { api: homeApi(), headersFor: () => ({}) }

const PAGE = {
  ...SEVERANCE_PAGE,
  logoVersion: 'own',
  libraryPictures: [
    {
      libraryId: SERIES.id,
      posterVersion: null,
      backdropVersion: 'series-backdrop',
      logoVersion: 'series-logo',
    },
  ],
}

describe('showArtsOf', () => {
  it('gives a title the art its library chose, and its own where none is named', () => {
    const logoIn = (libraries: ReadonlyMap<number, number>) =>
      showArtsOf({ items: [PAGE], libraries, pictures: PICTURES }).get(PAGE.id)?.logo?.uri
    expect(logoIn(new Map([[PAGE.id, SERIES.id]]))).toContain('series-logo')
    expect(logoIn(new Map([[PAGE.id, FILMS.id]]))).toContain('/own')
    expect(logoIn(new Map())).toContain('/own')
  })
})
