import { describe, expect, it } from 'bun:test'
import {
  NO_REPEAT_MARKS,
  type RepeatMarks,
  afterNextPress,
  afterTrackEnd,
  albumRepeatOf,
  markAlbum,
  markSong,
  marksIn,
  songRepeatOf,
} from '@/musicRepeat'
import { PLAY_REPEATS, type PlayRepeat } from '@/playRepeat'
import {
  QUEUE_SOURCE_KINDS,
  type Queue,
  REPEAT_MODES,
  append,
  currentOf,
  setRepeat,
  startQueue,
} from '@/queue'

const ALBUM_ID = 7
const ALBUM = [10, 11, 12]
const source = { kind: QUEUE_SOURCE_KINDS.album, id: ALBUM_ID }

type SongMarkedProps = { id: number; repeat: PlayRepeat }

const songMarked = (song: SongMarkedProps): RepeatMarks =>
  markSong({ marks: NO_REPEAT_MARKS, ...song })

const albumMarked = (repeat: PlayRepeat): RepeatMarks =>
  markAlbum({ marks: NO_REPEAT_MARKS, id: ALBUM_ID, trackIds: ALBUM, repeat })

type EndsProps = { queue: Queue; marks: RepeatMarks; count: number }

// The tracks that play as `count` tracks end one after another.
const plays = ({ queue, marks, count }: EndsProps): (number | null)[] => {
  if (count === 0) return []
  const after = afterTrackEnd({ queue, marks })
  return [currentOf(after.queue), ...plays({ ...after, count: count - 1 })]
}

describe('a song that repeats', () => {
  it('plays once more and moves on, or plays on and on', () => {
    const queue = startQueue({ items: ALBUM, source })
    expect(
      plays({ queue, marks: songMarked({ id: 10, repeat: PLAY_REPEATS.once }), count: 3 }),
    ).toEqual([10, 11, 12])
    expect(
      plays({ queue, marks: songMarked({ id: 10, repeat: PLAY_REPEATS.always }), count: 3 }),
    ).toEqual([10, 10, 10])
  })

  it('waits for its turn when marked before it plays, and Next leaves it', () => {
    const queue = startQueue({ items: ALBUM, source })
    const marks = songMarked({ id: 11, repeat: PLAY_REPEATS.always })
    expect(plays({ queue, marks, count: 3 })).toEqual([11, 11, 11])
    const second = startQueue({ items: ALBUM, source, startAt: 1 })
    expect(currentOf(afterNextPress({ queue: second, marks }).queue)).toBe(12)
  })
})

describe('an album that repeats', () => {
  it('starts over at its end, once or always', () => {
    const queue = startQueue({ items: ALBUM, source, startAt: 2 })
    expect(plays({ queue, marks: albumMarked(PLAY_REPEATS.once), count: 4 })).toEqual([
      10,
      11,
      12,
      null,
    ])
    expect(plays({ queue, marks: albumMarked(PLAY_REPEATS.always), count: 7 }).at(-1)).toBe(10)
  })

  it("gives way to its last song's own repeat, then goes round", () => {
    const queue = startQueue({ items: ALBUM, source, startAt: 2 })
    const marks = markSong({
      marks: albumMarked(PLAY_REPEATS.always),
      id: 12,
      repeat: PLAY_REPEATS.once,
    })
    expect(plays({ queue, marks, count: 2 })).toEqual([12, 10])
  })

  it('goes round before what was queued after it, and starts where a shuffle put its first song', () => {
    const marks = albumMarked(PLAY_REPEATS.once)
    const queue = append({ queue: startQueue({ items: ALBUM, source, startAt: 2 }), ids: [90] })
    expect(plays({ queue, marks, count: 4 })).toEqual([10, 11, 12, 90])
    const shuffled = { ...startQueue({ items: ALBUM, source }), order: [2, 0, 1], at: 2 }
    expect(plays({ queue: shuffled, marks, count: 1 })).toEqual([12])
  })

  it('leaves a playlist with a few of its songs alone, but not a queue that holds it all', () => {
    const marks = albumMarked(PLAY_REPEATS.always)
    const some = startQueue({ items: [11, 90], startAt: 0 })
    expect(plays({ queue: some, marks, count: 1 })).toEqual([90])
    const all = startQueue({ items: [90, ...ALBUM, 91], startAt: 3 })
    expect(plays({ queue: all, marks, count: 1 })).toEqual([10])
  })

  it('starts over on Next only where nothing else is queued', () => {
    const marks = albumMarked(PLAY_REPEATS.always)
    const last = startQueue({ items: ALBUM, source, startAt: 2 })
    expect(currentOf(afterNextPress({ queue: last, marks }).queue)).toBe(10)
    expect(
      currentOf(afterNextPress({ queue: append({ queue: last, ids: [90] }), marks }).queue),
    ).toBe(90)
    expect(currentOf(afterNextPress({ queue: last, marks: NO_REPEAT_MARKS }).queue)).toBeNull()
  })
})

describe('with nothing marked', () => {
  it("keeps to the queue's own repeat", () => {
    const last = startQueue({ items: ALBUM, startAt: 2 })
    const under = (repeat: Queue['repeat']) =>
      plays({ queue: setRepeat({ queue: last, repeat }), marks: NO_REPEAT_MARKS, count: 1 })
    expect(under(REPEAT_MODES.off)).toEqual([null])
    expect(under(REPEAT_MODES.all)).toEqual([10])
    expect(under(REPEAT_MODES.one)).toEqual([12])
  })
})

describe('marksIn', () => {
  it('keeps the marks of what the new queue plays, and drops the rest', () => {
    const marks = markSong({
      marks: markSong({
        marks: albumMarked(PLAY_REPEATS.always),
        id: 11,
        repeat: PLAY_REPEATS.once,
      }),
      id: 90,
      repeat: PLAY_REPEATS.always,
    })
    const album = marksIn({ queue: startQueue({ items: ALBUM, source }), marks })
    expect(songRepeatOf({ marks: album, id: 11 })).toBe(PLAY_REPEATS.once)
    expect(songRepeatOf({ marks: album, id: 90 })).toBe(PLAY_REPEATS.off)
    expect(albumRepeatOf({ marks: album, id: ALBUM_ID })).toBe(PLAY_REPEATS.always)
    expect(marksIn({ queue: startQueue({ items: [91] }), marks })).toEqual(NO_REPEAT_MARKS)
  })
})
