import { describe, expect, it } from 'bun:test'

import { type MediaItem, WATCHED_STATES } from '@raven/core'
import { MARK_TONES } from '@raven/ui/headless'

import { ITEM_MARKS } from '@/layouts/itemKit'
import type { VideoMarks } from '@/queries/useMarks'
import { videoMarksOf } from '@/screens/itemMarks'
import { BUSBOYS_FILE } from '@/test/itemServer'

const MARKS: VideoMarks = {
  watched: { state: WATCHED_STATES.unwatched, onToggle: () => undefined },
  favourite: { isOn: false, onToggle: () => undefined },
}

const DURATION = 6000

const watchedOf = (media: MediaItem) =>
  videoMarksOf({ marks: MARKS, media }).find((mark) => mark.kind === ITEM_MARKS.watched)

describe('videoMarksOf', () => {
  it('reads a video under way as part way, with its percentage and ring', () => {
    expect(watchedOf(BUSBOYS_FILE)).toMatchObject({
      word: '50%',
      tone: MARK_TONES.partial,
      progress: 0.5,
      isOn: 'mixed',
    })
  })

  it('says No for one under half a percent in, as the web does', () => {
    const barely = { ...BUSBOYS_FILE, duration: DURATION, position: DURATION * 0.004 }
    expect(watchedOf(barely)).toMatchObject({
      word: 'No',
      tone: MARK_TONES.off,
      progress: null,
      isOn: false,
    })
  })

  it('says No for one never started', () => {
    expect(watchedOf({ ...BUSBOYS_FILE, position: 0 })).toMatchObject({ word: 'No', isOn: false })
  })
})
