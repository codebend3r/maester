import { ALBUM_COVER_KINDS } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { type RankedCover, bestCoverOf } from '@/music/coverPicks'

type Named = RankedCover & { name: string }

type CoverProps = Partial<RankedCover> & { name: string }

const cover = (facts: CoverProps): Named => ({
  kind: ALBUM_COVER_KINDS.otherRelease,
  width: 500,
  height: 500,
  isClean: true,
  ...facts,
})

const best = (candidates: Named[]): string | null => bestCoverOf(candidates)?.name ?? null

describe('bestCoverOf', () => {
  it('takes the clean cover with the most pixels, whatever its kind', () => {
    expect(
      best([
        cover({ name: 'folder', kind: ALBUM_COVER_KINDS.folder, width: 600, height: 600 }),
        cover({ name: 'stickered', width: 4000, height: 4000, isClean: false }),
        cover({ name: 'scan', width: 3000, height: 3000 }),
        cover({ name: 'embedded', kind: ALBUM_COVER_KINDS.embedded, width: 1400, height: 1400 }),
      ]),
    ).toBe('scan')
  })

  it("breaks a tie by kind: the folder's, the matched release's, an embedded one, then another release's", () => {
    const tied = [
      cover({ name: 'other' }),
      cover({ name: 'embedded', kind: ALBUM_COVER_KINDS.embedded }),
      cover({ name: 'release', kind: ALBUM_COVER_KINDS.release }),
      cover({ name: 'folder', kind: ALBUM_COVER_KINDS.folder }),
    ]
    expect(best(tied)).toBe('folder')
    expect(best(tied.slice(0, 3))).toBe('release')
    expect(best(tied.slice(0, 2))).toBe('embedded')
    expect(best([cover({ name: 'first' }), cover({ name: 'second' })])).toBe('first')
  })

  it('counts a cover of unknown size as no pixels, and finds none when none is clean', () => {
    expect(
      best([
        cover({ name: 'unknown', width: null, height: null }),
        cover({ name: 'small', width: 10, height: 10 }),
      ]),
    ).toBe('small')
    expect(best([cover({ name: 'unknown', width: null, height: null })])).toBe('unknown')
    expect(best([cover({ name: 'stickered', isClean: false })])).toBeNull()
    expect(best([])).toBeNull()
  })
})
