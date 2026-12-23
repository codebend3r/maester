import { PLAY_REPEATS, type PlayRepeat } from '@/playRepeat'
import { QUEUE_SOURCE_KINDS, type Queue, REPEAT_MODES, currentOf, next } from '@/queue'

type SongRepeat = { id: number; repeat: PlayRepeat }

// An album to play again, with its tracks, so a queue can tell where the album ends.
type AlbumRepeat = SongRepeat & { trackIds: readonly number[] }

/**
 * The songs and albums told to play again, apart from the queue's own repeat. One can be marked
 * before it plays, and one that is off is not listed.
 */
export type RepeatMarks = { songs: readonly SongRepeat[]; albums: readonly AlbumRepeat[] }

export const NO_REPEAT_MARKS: RepeatMarks = { songs: [], albums: [] }

type RepeatInProps = { list: readonly SongRepeat[]; id: number }

const repeatIn = ({ list, id }: RepeatInProps): PlayRepeat =>
  list.find((mark) => mark.id === id)?.repeat ?? PLAY_REPEATS.off

type RepeatOfProps = { marks: RepeatMarks; id: number }

export const songRepeatOf = ({ marks, id }: RepeatOfProps): PlayRepeat =>
  repeatIn({ list: marks.songs, id })

export const albumRepeatOf = ({ marks, id }: RepeatOfProps): PlayRepeat =>
  repeatIn({ list: marks.albums, id })

type MarkedProps<Mark extends SongRepeat> = { list: readonly Mark[]; mark: Mark }

// The list with `mark` in place of the one it held, or without it once it is off.
const marked = <Mark extends SongRepeat>({ list, mark }: MarkedProps<Mark>): readonly Mark[] => {
  const others = list.filter(({ id }) => id !== mark.id)
  return mark.repeat === PLAY_REPEATS.off ? others : [...others, mark]
}

type MarkSongProps = SongRepeat & { marks: RepeatMarks }

export const markSong = ({ marks, ...mark }: MarkSongProps): RepeatMarks => ({
  ...marks,
  songs: marked({ list: marks.songs, mark }),
})

type MarkAlbumProps = AlbumRepeat & { marks: RepeatMarks }

export const markAlbum = ({ marks, ...mark }: MarkAlbumProps): RepeatMarks => ({
  ...marks,
  albums: marked({ list: marks.albums, mark }),
})

type IsAlbumQueuedProps = { queue: Queue; album: AlbumRepeat }

/**
 * Whether the queue plays the album itself: it was started from it, or holds all of it. A
 * playlist with a few of its songs does not, so the album's repeat leaves that playlist alone.
 */
const isAlbumQueued = ({ queue, album }: IsAlbumQueuedProps): boolean =>
  (queue.source?.kind === QUEUE_SOURCE_KINDS.album && queue.source.id === album.id) ||
  album.trackIds.every((trackId) => queue.items.includes(trackId))

// A queue, and what repeats in it.
export type MarkedQueue = { queue: Queue; marks: RepeatMarks }

// The marks a new queue keeps: those of the songs and albums it plays.
export const marksIn = ({ queue, marks }: MarkedQueue): RepeatMarks => ({
  songs: marks.songs.filter(({ id }) => queue.items.includes(id)),
  albums: marks.albums.filter((album) => isAlbumQueued({ queue, album })),
})

// A repeat taken once more: Once is spent, Always stays.
const spent = (repeat: PlayRepeat): PlayRepeat =>
  repeat === PLAY_REPEATS.once ? PLAY_REPEATS.off : repeat

/**
 * The queue back at the first song of the album whose last song is playing, the album's repeat
 * spent if it was Once; null where no marked album ends here. A shuffled album ends and starts
 * where the shuffle put its songs.
 */
const albumAgain = ({ queue, marks }: MarkedQueue): MarkedQueue | null => {
  const playing = currentOf(queue)
  const album = marks.albums.find(
    (mark) =>
      playing !== null && mark.trackIds.includes(playing) && isAlbumQueued({ queue, album: mark }),
  )
  if (album === undefined) return null
  const places = queue.order.flatMap((index, place) => {
    const item = queue.items[index]
    return item !== undefined && album.trackIds.includes(item) ? [place] : []
  })
  const first = places.at(0)
  if (first === undefined || places.at(-1) !== queue.at) return null
  return {
    queue: { ...queue, at: first },
    marks: markAlbum({ marks, ...album, repeat: spent(album.repeat) }),
  }
}

/**
 * What plays when the current track ends. The song's own repeat wins, then the queue's repeat
 * one, then its album's repeat, and only then does the queue step on.
 */
export const afterTrackEnd = ({ queue, marks }: MarkedQueue): MarkedQueue => {
  const id = currentOf(queue)
  if (id === null) return { queue, marks }
  const repeat = songRepeatOf({ marks, id })
  if (repeat !== PLAY_REPEATS.off) {
    return { queue, marks: markSong({ marks, id, repeat: spent(repeat) }) }
  }
  if (queue.repeat === REPEAT_MODES.one) return { queue, marks }
  return albumAgain({ queue, marks }) ?? { queue: next(queue), marks }
}

/**
 * What Next plays. It always leaves the song, whatever repeats; on the queue's very last song it
 * starts a repeating album over rather than running out.
 */
export const afterNextPress = ({ queue, marks }: MarkedQueue): MarkedQueue => {
  const stepped = { queue: next(queue), marks }
  return stepped.queue.at === null ? (albumAgain({ queue, marks }) ?? stepped) : stepped
}
