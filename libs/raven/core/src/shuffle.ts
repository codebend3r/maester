import type { MediaItem, ShowEntry } from '@/contract'

/**
 * How many videos a shuffle lines up, the one it starts with among them, so
 * the queue riding along with each video stays small however big the library.
 */
export const SHUFFLE_LENGTH = 50

type ShuffledProps<T> = {
  items: readonly T[]
  roll?: () => number
}

/**
 * `items` in a random order, every order as likely as the next: each item
 * drops in at a random place among those dealt before it. `roll` is the die,
 * 0 up to 1, so a test can load it. The list is dealt into in place: copied
 * for each item, a library of twenty thousand tracks took seconds.
 */
export const shuffled = <T>({ items, roll = Math.random }: ShuffledProps<T>): T[] =>
  items.reduce<T[]>((dealt, item, index) => {
    dealt.splice(Math.floor(roll() * (index + 1)), 0, item)
    return dealt
  }, [])

const FNV_OFFSET = 2_166_136_261
const FNV_PRIME = 16_777_619

// FNV-1a over `text`: a cheap, stable unsigned 32-bit number, the same for the same text every time.
export const fnv1a = (text: string): number =>
  [...text].reduce(
    (hash, character) => Math.imul(hash ^ (character.codePointAt(0) ?? 0), FNV_PRIME) >>> 0,
    FNV_OFFSET,
  )

type ShuffleChoicesProps = { shows: readonly ShowEntry[]; files: readonly MediaItem[] }

// What a library's Shuffle deals from: each show's next episode, then every file it lists.
export const shuffleChoices = ({ shows, files }: ShuffleChoicesProps): MediaItem[] => [
  ...shows.flatMap((entry) => entry.next ?? []),
  ...files,
]
