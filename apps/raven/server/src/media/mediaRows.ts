// The columns, joins and orders the media listings read, and how a row becomes a client's `MediaItem`.
import {
  ITEM_TYPES,
  MATCH_STATES,
  MEDIA_SORTS,
  type MediaItem,
  type MediaSort,
  isMatchState,
  isThumbnailState,
  readCut,
  THUMBNAIL_STATES,
  readRelease,
} from '@raven/core'
import { cutOfSplit } from '@/media/cardSplits'
import { BEST_FIRST, FIRST_ITEM, cardWatched, fileWatched, score } from '@/media/mediaSql'
import { enumColumn } from '@/db/enumColumn'

// A media row as the listings read it; the path is selected with the rest but never leaves `MediaRepository`.
export type MediaRow = {
  id: number
  library_id: number
  file_name: string
  folder: string
  title: string
  container: string
  size: number
  mtime_ms: number
  duration: number | null
  width: number | null
  height: number | null
  video_codec: string | null
  video_bit_depth: number | null
  hdr: number
  dolby_vision_only: number
  dolby_vision_profile: number | null
  audio_codec: string | null
  audio_channels: number | null
  bitrate: number | null
  thumbnail: string
  added_at: string
  changed_at: string
  year: number | null
  edition: string | null
  match: string
  position: number | null
  favourited_at: string | null
  item_id: number | null
  item_type: string | null
  item_tmdb_title: string | null
  item_tmdb_original_title: string | null
  split: string | null
  versions: number
  watched: number
}

// What a card is titled, dated and scored by: its item `i`'s, or its album `a`'s for a track.
const TITLE_COLUMNS = `i.title AS item_title, i.original_title AS item_original_title,
         i.sort_title AS item_sort_title, COALESCE(i.year, a.year) AS item_year,
         COALESCE(i.released, a.release_date) AS item_released,
         ${score({ item: 'i.id', source: 'l.ratings_source' })} AS score`

// File `m`'s first item `i`, and its album `a`.
const TITLE_JOINS = `
    LEFT JOIN ${FIRST_ITEM}
    LEFT JOIN shown_items i ON i.id = mi.item_id
    LEFT JOIN tracks audio ON audio.media_id = m.id
    LEFT JOIN albums a ON a.id = audio.album_id`

/**
 * A saved spot counts only while its library saves progress; turned off, it
 * is kept but not shown. A file holding two episodes takes the first as its
 * item. `versions` counts the files in the library on the same movie's card,
 * which its `split` names; `IS` holds two NULLs equal, so the files on the
 * movie's own card count each other. The CROSS JOIN makes that count start
 * from the movie's files: left to choose, SQLite walked every file in the
 * library for each card, seconds for a few thousand movies. TMDB's own
 * titles come along for telling a split file's cut. `watched` is the card's,
 * not the file's.
 */
export const SELECT_COLUMNS = `
  SELECT m.*, CASE WHEN l.save_progress = 1 THEN p.position END AS position,
         f.added_at AS favourited_at,
         i.id AS item_id, i.type AS item_type, ${TITLE_COLUMNS},
         t.title AS item_tmdb_title, t.original_title AS item_tmdb_original_title,
         CASE WHEN i.type = '${ITEM_TYPES.movie}'
              THEN (SELECT COUNT(*) FROM media_items x CROSS JOIN media y ON y.id = x.media_id
                     WHERE x.item_id = i.id AND y.library_id = m.library_id
                       AND y.split IS m.split)
              ELSE 1 END AS versions,
         ${cardWatched({ file: 'm', item: 'i' })} AS watched`

export const FROM_MEDIA = `
    FROM media m
    JOIN libraries l ON l.id = m.library_id
    LEFT JOIN playback_progress p ON p.account_id = @account AND p.media_id = m.id
    LEFT JOIN favourites f ON f.account_id = @account AND f.media_id = m.id${TITLE_JOINS}
    LEFT JOIN items t ON t.id = mi.item_id`

export const SELECT_MEDIA = `${SELECT_COLUMNS}${FROM_MEDIA}`

// A video `account` has a saved spot in, in a library that saves progress: what is in progress.
export const IN_PROGRESS = 'p.media_id IS NOT NULL AND l.save_progress = 1'

/**
 * A video `account` favoured, in no library of `@hidden` (a JSON list of ids): those locked to the
 * caller, whose favourites show only once its PIN is entered.
 */
export const FAVOURITE = `f.media_id IS NOT NULL
  AND m.library_id NOT IN (SELECT value FROM json_each(@hidden))`

/**
 * What sets a split movie file's card apart: the cut Smart split apart
 * gave it, else the cut or release its name reads as. Null for a file on
 * its movie's own card, and for anything but a movie.
 */
const variantOf = (row: MediaRow): string | null => {
  if (row.item_type !== ITEM_TYPES.movie || row.split == null) return null
  const cut = cutOfSplit(row.split)
  if (cut !== null) return cut
  const titles = [row.item_tmdb_title, row.item_tmdb_original_title]
  return readCut({ fileName: row.file_name, titles })?.label ?? readRelease(row.file_name)
}

// The client's view of a row, before its item's summary is attached: no path, no bookkeeping.
export const toItem = (row: MediaRow): MediaItem => ({
  id: row.id,
  libraryId: row.library_id,
  title: row.title,
  fileName: row.file_name,
  folder: row.folder,
  size: row.size,
  container: row.container,
  duration: row.duration,
  width: row.width,
  height: row.height,
  videoCodec: row.video_codec,
  videoBitDepth: row.video_bit_depth,
  hdr: row.hdr === 1,
  isDolbyVisionOnly: row.dolby_vision_only === 1,
  dolbyVisionProfile: row.dolby_vision_profile,
  audioCodec: row.audio_codec,
  audioChannels: row.audio_channels,
  bitrate: row.bitrate,
  thumbnail: enumColumn({
    value: row.thumbnail,
    guard: isThumbnailState,
    unknownAs: THUMBNAIL_STATES.pending,
  }),
  thumbnailVersion: row.mtime_ms,
  position: row.position ?? 0,
  favourite: row.favourited_at != null,
  watched: row.watched === 1,
  addedAt: row.added_at,
  changedAt: row.changed_at,
  match: enumColumn({ value: row.match, guard: isMatchState, unknownAs: MATCH_STATES.pending }),
  year: row.year,
  edition: row.edition,
  item: null,
  versions: row.versions,
  variant: variantOf(row),
  card: row.item_type === ITEM_TYPES.movie ? row.split : null,
  album: null,
})

// A show in a TV library's listing, before its next episode is looked up.
export type ShowRow = {
  id: number
  ended: string | null
  episodes: number
  seasons: number
  total_episodes: number
  watched_episodes: number
  added_at: string
  // The day its newest episode on disk aired.
  latest_aired: string | null
  bitrate: number | null
}

const SHOW_BY_TITLE = 'sh.sort_title COLLATE NOCASE, sh.id'

// The day a show first aired, else its year alone.
const SHOW_RELEASED = 'COALESCE(sh.released, CAST(sh.year AS TEXT))'

/**
 * The day a show's newest episode on disk aired, else the day the show
 * first aired, so a show TMDB names no episode day for still sorts.
 */
const SHOW_LATEST = `COALESCE(latest_aired, ${SHOW_RELEASED})`

/**
 * A show's listing order: by its files' mean bitrate for the bitrate sorts,
 * by the day its newest episode aired for the release sorts, so a show with
 * a new season sorts as new, by the day it first aired for the first aired
 * sorts, and by title for the others that only mean something per file.
 */
export const SHOW_ORDER_BY = {
  [MEDIA_SORTS.title]: SHOW_BY_TITLE,
  [MEDIA_SORTS.titleDesc]: 'sh.sort_title COLLATE NOCASE DESC, sh.id DESC',
  [MEDIA_SORTS.added]: 'added_at DESC, sh.id DESC',
  [MEDIA_SORTS.oldest]: 'added_at, sh.id',
  [MEDIA_SORTS.changed]: 'changed_at DESC, sh.id DESC',
  [MEDIA_SORTS.changedOld]: 'changed_at, sh.id',
  [MEDIA_SORTS.largest]: SHOW_BY_TITLE,
  [MEDIA_SORTS.smallest]: SHOW_BY_TITLE,
  [MEDIA_SORTS.bitrateHigh]: `bitrate IS NULL, bitrate DESC, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.bitrateLow]: `bitrate IS NULL, bitrate, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.resolutionHigh]: SHOW_BY_TITLE,
  [MEDIA_SORTS.resolutionLow]: SHOW_BY_TITLE,
  [MEDIA_SORTS.yearNew]: `${SHOW_LATEST} IS NULL, ${SHOW_LATEST} DESC, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.yearOld]: `${SHOW_LATEST} IS NULL, ${SHOW_LATEST}, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.firstAiredNew]: `${SHOW_RELEASED} IS NULL, ${SHOW_RELEASED} DESC, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.firstAiredOld]: `${SHOW_RELEASED} IS NULL, ${SHOW_RELEASED}, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.ratingHigh]: `score IS NULL, score DESC, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.ratingLow]: `score IS NULL, score, ${SHOW_BY_TITLE}`,
  [MEDIA_SORTS.random]: SHOW_BY_TITLE,
} as const satisfies Record<MediaSort, string>

/**
 * The files a listing of shows reads: every one of a library, or only those of the shows in
 * `@showIds`, a JSON list. The unary `+` keeps SQLite off the library's index there, so it starts
 * at the shows: found by the library, every file of it is read to keep a handful.
 */
export const SHOW_FILES = {
  library: 'm.library_id = ?',
  picked: '+m.library_id = ? AND s.parent_id IN (SELECT value FROM json_each(@showIds))',
} as const

type ShowFiles = (typeof SHOW_FILES)[keyof typeof SHOW_FILES]

const BY_TITLE = 'COALESCE(item_sort_title, title) COLLATE NOCASE, id'

const YEAR = 'COALESCE(item_year, year)'

/**
 * The day a title came out, as `YYYY-MM-DD`, else its year alone, which
 * sorts as the start of that year.
 */
const RELEASED = `COALESCE(item_released, CAST(${YEAR} AS TEXT))`

/**
 * ORDER BY for each sort, over the listing's columns. Ties fall back to
 * title. Bitrate, resolution and release are unknown for some files, and
 * those go last either way. Random lists by title here and is shuffled after.
 */
export const ORDER_BY = {
  [MEDIA_SORTS.title]: BY_TITLE,
  [MEDIA_SORTS.titleDesc]: 'COALESCE(item_sort_title, title) COLLATE NOCASE DESC, id DESC',
  [MEDIA_SORTS.added]: 'added_at DESC, id DESC',
  [MEDIA_SORTS.oldest]: 'added_at, id',
  [MEDIA_SORTS.changed]: 'changed_at DESC, id DESC',
  [MEDIA_SORTS.changedOld]: 'changed_at, id',
  [MEDIA_SORTS.largest]: `size DESC, ${BY_TITLE}`,
  [MEDIA_SORTS.smallest]: `size, ${BY_TITLE}`,
  [MEDIA_SORTS.bitrateHigh]: `bitrate IS NULL, bitrate DESC, ${BY_TITLE}`,
  [MEDIA_SORTS.bitrateLow]: `bitrate IS NULL, bitrate, ${BY_TITLE}`,
  [MEDIA_SORTS.resolutionHigh]: `width * height IS NULL, width * height DESC, ${BY_TITLE}`,
  [MEDIA_SORTS.resolutionLow]: `width * height IS NULL, width * height, ${BY_TITLE}`,
  [MEDIA_SORTS.yearNew]: `${RELEASED} IS NULL, ${RELEASED} DESC, ${BY_TITLE}`,
  [MEDIA_SORTS.yearOld]: `${RELEASED} IS NULL, ${RELEASED}, ${BY_TITLE}`,
  // A file has one day, so first aired runs as release does: a TV library's files no show was found for.
  [MEDIA_SORTS.firstAiredNew]: `${RELEASED} IS NULL, ${RELEASED} DESC, ${BY_TITLE}`,
  [MEDIA_SORTS.firstAiredOld]: `${RELEASED} IS NULL, ${RELEASED}, ${BY_TITLE}`,
  [MEDIA_SORTS.ratingHigh]: `score IS NULL, score DESC, ${BY_TITLE}`,
  [MEDIA_SORTS.ratingLow]: `score IS NULL, score, ${BY_TITLE}`,
  [MEDIA_SORTS.random]: BY_TITLE,
} as const satisfies Record<MediaSort, string>

// What a SQL listing selects, what its rows must match, and what follows its WHERE: an order, a limit.
type ListingSqlProps = { columns: string; matching: string; tail: string }

/**
 * What a listing orders, searches and marks its jump strip by, for file `m`, its item `i` and its
 * album `a`. Every column of `m` here is in the index `media_library_listed`, and one that is not
 * would send the listing back to the files' own rows, tens of times the size, for a whole library.
 */
const LISTED_COLUMNS = `
  SELECT m.id, m.title, m.year, m.size, m.width, m.height, m.bitrate, m.added_at, m.changed_at,
         ${TITLE_COLUMNS}`

/**
 * A library's videos as its listing lists them: a movie kept as several
 * files is one row, its best file, unless its files were split apart into a
 * card each or one for each cut. `columns` and `tail` read the CTE `listed`,
 * whose columns are `LISTED_COLUMNS`': enough to place each video, whose card
 * is then read by its id. Binds the search's words, then the library's id.
 */
export const mediaListingSql = ({ columns, matching, tail }: ListingSqlProps): string =>
  `WITH listed AS (
     ${LISTED_COLUMNS},
            ROW_NUMBER() OVER (
              PARTITION BY CASE WHEN i.type = '${ITEM_TYPES.movie}' THEN i.id || '|' || COALESCE(m.split, '')
                                ELSE -m.id END
              ORDER BY ${BEST_FIRST}) AS version_rank
       FROM media m
       JOIN libraries l ON l.id = m.library_id${TITLE_JOINS}
      WHERE m.library_id = ?)
   SELECT ${columns} FROM listed
    WHERE version_rank = 1
      AND ${matching}
    ${tail}`

// What a search of a library's videos looks through: the file's title and its movie's.
export const MEDIA_SEARCHED = ['title', 'item_title', 'item_original_title'] as const

type ShowListingSqlProps = ListingSqlProps & { files: ShowFiles }

/**
 * A TV library's shows, over their episodes' files `f` and the show `sh`;
 * `tail` groups them (`GROUP BY sh.id`) for one row a show. Binds `@account`
 * and the search's words, then the library's id. The unary `+` on the type
 * keeps SQLite from starting at every episode there is, in any library.
 */
export const showListingSql = ({ files, columns, matching, tail }: ShowListingSqlProps): string =>
  `WITH files AS (
     SELECT m.id AS media_id, m.library_id, m.added_at, m.changed_at, m.bitrate, e.id AS episode_id,
            e.released AS episode_released,
            s.parent_id AS show_id, ${fileWatched('m')} AS watched
       FROM media m
       JOIN libraries l ON l.id = m.library_id
       JOIN media_items mi ON mi.media_id = m.id
       JOIN shown_items e ON e.id = mi.item_id AND +e.type = '${ITEM_TYPES.episode}'
       JOIN shown_items s ON s.id = e.parent_id
      WHERE ${files})
   SELECT ${columns}
     FROM files f
     JOIN shown_items sh ON sh.id = f.show_id
     JOIN libraries l ON l.id = f.library_id
    WHERE ${matching}
    ${tail}`

// What a search of a library's shows looks through: their titles.
export const SHOWS_SEARCHED = ['sh.title', 'sh.original_title'] as const

// The columns a show is sorted by, one row a show.
export const SHOW_SORT_COLUMNS = `MAX(f.added_at) AS added_at, MAX(f.episode_released) AS latest_aired,
                MAX(f.changed_at) AS changed_at, AVG(f.bitrate) AS bitrate,
                ${score({ item: 'sh.id', source: 'l.ratings_source' })} AS score`
