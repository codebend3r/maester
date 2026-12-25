import {
  MUSIC_SORTS,
  SORT_DIRECTIONS,
  type MusicListParams,
  type MusicSort,
  type SortDirection,
} from '@raven/core'

type CreditedArtistsProps = {
  // The credit table, `album_artists` or `track_artists`.
  table: string
  // The table's column naming what is credited, matched against `owner`.
  column: string
  // The outer query's id of what is credited.
  owner: string
}

// Who is credited on the outer query's row, in credit order, as one JSON list.
const creditedArtists = ({ table, column, owner }: CreditedArtistsProps): string =>
  `(SELECT json_group_array(json_object('id', credited.id, 'name', credited.name))
      FROM (SELECT ar.id, ar.name
              FROM ${table} cr
              JOIN artists ar ON ar.id = cr.artist_id
             WHERE cr.${column} = ${owner}
             ORDER BY cr.position) credited)`

// An album's artists in credit order, as one JSON list per row of album `a`.
const ALBUM_ARTISTS = creditedArtists({ table: 'album_artists', column: 'album_id', owner: 'a.id' })

// A track's artists in credit order, as one JSON list per row of media `m`.
export const TRACK_ARTISTS = creditedArtists({
  table: 'track_artists',
  column: 'media_id',
  owner: 'm.id',
})

/**
 * A track unless the album holds another copy of it (same disc, number and title)
 * that is better: more bits, then a higher sample rate, then the earlier file.
 * Merged albums hold both copies of a release's files; each track shows once.
 */
export const SHOWN_TRACK = `NOT EXISTS (
  SELECT 1 FROM tracks copy
   WHERE copy.album_id = t.album_id AND copy.media_id <> t.media_id AND copy.disc = t.disc
     AND copy.number = t.number AND lower(copy.title) = lower(t.title)
     AND (COALESCE(copy.bit_depth, 0) * 10000000 + COALESCE(copy.sample_rate, 0), -copy.media_id)
       > (COALESCE(t.bit_depth, 0) * 10000000 + COALESCE(t.sample_rate, 0), -t.media_id))`

/**
 * The account's plays of album `a`'s tracks, each found by the account's key. The CROSS JOIN
 * starts from the album's tracks: left to choose, SQLite read every play the account has, once
 * for each album listed.
 */
const ALBUM_PLAYS = `FROM tracks listened
  CROSS JOIN plays pl INDEXED BY plays_account ON pl.account_id = @account AND pl.media_id = listened.media_id
  WHERE listened.album_id = a.id`
const LAST_PLAY = `(SELECT MAX(pl.played_at) ${ALBUM_PLAYS})`
const PLAY_COUNT = `(SELECT COUNT(*) ${ALBUM_PLAYS})`

// The calling account's plays of an album's tracks: a query that adds them binds `@account`.
const ACCOUNT_PLAYS = `, ${LAST_PLAY} AS played_at, ${PLAY_COUNT} AS play_count`

// An album with its credits, track count and length; `more` adds columns the album's page reads.
const selectAlbums = (more = ''): string =>
  `SELECT a.id, a.library_id, a.title, a.sort_title, a.year, a.release_date, a.type, a.is_compilation,
          a.cover_source, a.cover_ref, a.cover_stamp, a.mbid, a.match, a.added_at, a.genres, ${ALBUM_ARTISTS} AS artists,
          COUNT(t.media_id) AS track_count, SUM(m.duration) AS duration,
          MAX(m.mtime_ms) AS modified_ms, SUM(m.size) AS size${more}
     FROM albums a
     LEFT JOIN tracks t ON t.album_id = a.id AND ${SHOWN_TRACK}
     LEFT JOIN media m ON m.id = t.media_id`

export const SELECT_ALBUMS = selectAlbums(ACCOUNT_PLAYS)

const ALBUM_DETAILS = ', a.label, COUNT(DISTINCT t.disc) AS disc_count'

// An album's page with no account to bind, so without its plays.
export const SELECT_ALBUM_DETAILS = selectAlbums(ALBUM_DETAILS)

export const SELECT_ACCOUNT_ALBUM_DETAILS = selectAlbums(`${ALBUM_DETAILS}${ACCOUNT_PLAYS}`)

export const SELECT_TRACKS = `SELECT m.id AS media_id, m.library_id, t.album_id, t.title, t.disc, t.number,
                              m.duration, m.container, m.audio_codec, m.bitrate, t.sample_rate,
                              t.bit_depth, t.is_lossless, t.mbid, m.added_at,
                              ${TRACK_ARTISTS} AS artists,
                              a.title AS album_title, a.cover_source AS album_cover_source,
                              a.cover_ref AS album_cover_ref, a.cover_stamp AS album_cover_stamp, a.mbid AS album_mbid,
                              t.replaygain_gain AS track_gain, t.replaygain_peak AS track_peak,
                              a.replaygain_gain AS album_gain, a.replaygain_peak AS album_peak
                         FROM tracks t
                         JOIN media m ON m.id = t.media_id
                         JOIN albums a ON a.id = t.album_id`

// The albums artist `@id` is credited on as the album's artist.
export const OWN_ALBUMS = '(a.id IN (SELECT album_id FROM album_artists WHERE artist_id = @id))'

// The albums artist `@id` appears on through a track, but is not the album's artist of.
export const APPEARS_ON_ALBUMS = `a.id IN (SELECT t2.album_id FROM track_artists ta
                                    JOIN tracks t2 ON t2.media_id = ta.media_id WHERE ta.artist_id = @id)
                                   AND NOT ${OWN_ALBUMS}`

// The first album artist's sort name, for a listing by artist.
const FIRST_ARTIST = `(SELECT ar.sort_name FROM album_artists aa JOIN artists ar ON ar.id = aa.artist_id
                        WHERE aa.album_id = a.id ORDER BY aa.position LIMIT 1)`

// Albums as a discography reads: by year, the undated last, then by title.
const BY_ALBUM = 'a.year IS NULL, a.year, a.sort_title COLLATE NOCASE'

const RELEASE_DATE = 'COALESCE(a.release_date, CAST(a.year AS TEXT))'
// When the album's newest file last changed on disk; a subquery, since a track listing orders by it ungrouped.
const MODIFIED = `(SELECT MAX(mm.mtime_ms) FROM tracks mt JOIN media mm ON mm.id = mt.media_id
  WHERE mt.album_id = a.id)`

// The bytes the album's shown tracks take, as the listing sums them; a subquery for the same reason.
const ALBUM_SIZE = `(SELECT SUM(sm.size) FROM tracks t JOIN media sm ON sm.id = t.media_id
  WHERE t.album_id = a.id AND ${SHOWN_TRACK})`

const SQL_DIRECTIONS = {
  [SORT_DIRECTIONS.ascending]: 'ASC',
  [SORT_DIRECTIONS.descending]: 'DESC',
} as const satisfies Record<SortDirection, string>

const ALBUM_FIELDS = {
  [MUSIC_SORTS.title]: 'a.sort_title COLLATE NOCASE',
  [MUSIC_SORTS.artist]: `${FIRST_ARTIST} COLLATE NOCASE`,
  [MUSIC_SORTS.year]: 'a.year',
  [MUSIC_SORTS.added]: 'a.added_at',
  [MUSIC_SORTS.release]: RELEASE_DATE,
  [MUSIC_SORTS.modified]: MODIFIED,
  [MUSIC_SORTS.size]: ALBUM_SIZE,
  [MUSIC_SORTS.played]: LAST_PLAY,
  [MUSIC_SORTS.plays]: PLAY_COUNT,
  [MUSIC_SORTS.random]: '((a.id * (1103515245 + @seed * 2)) % 2147483647)',
} as const satisfies Record<MusicSort, string>

const ALBUM_ORDER = {
  [MUSIC_SORTS.title]: 'a.sort_title COLLATE NOCASE, a.id',
  [MUSIC_SORTS.artist]: `${FIRST_ARTIST} COLLATE NOCASE, ${BY_ALBUM}, a.id`,
  [MUSIC_SORTS.year]: `${BY_ALBUM}, a.id`,
  [MUSIC_SORTS.added]: 'a.added_at DESC, a.id DESC',
  [MUSIC_SORTS.release]: `${RELEASE_DATE} IS NULL, ${RELEASE_DATE} DESC, a.id`,
  [MUSIC_SORTS.modified]: `${MODIFIED} IS NULL, ${MODIFIED} DESC, a.id`,
  [MUSIC_SORTS.size]: `${ALBUM_SIZE} IS NULL, ${ALBUM_SIZE} DESC, a.id`,
  [MUSIC_SORTS.played]: `${LAST_PLAY} IS NULL, ${LAST_PLAY} DESC, a.id`,
  [MUSIC_SORTS.plays]: `${PLAY_COUNT} DESC, a.id`,
  [MUSIC_SORTS.random]: `${ALBUM_FIELDS[MUSIC_SORTS.random]}, a.id`,
} as const satisfies Record<MusicSort, string>

type AlbumOrderOfProps = Pick<MusicListParams, 'sort' | 'order'>

export const albumOrderOf = ({ sort, order }: AlbumOrderOfProps): string => {
  if (order === undefined) return ALBUM_ORDER[sort]
  const field = ALBUM_FIELDS[sort]
  const tieBreak = sort === MUSIC_SORTS.artist ? BY_ALBUM : 'a.sort_title COLLATE NOCASE'
  return `${field} IS NULL, ${field} ${SQL_DIRECTIONS[order]}, ${tieBreak}, a.id`
}

// The names credited on the outer query's row, one after another, for its search.
const creditedNames = ({ table, column, owner }: CreditedArtistsProps): string =>
  `(SELECT group_concat(ar.name, ' ')
      FROM ${table} cr JOIN artists ar ON ar.id = cr.artist_id
     WHERE cr.${column} = ${owner})`

// Where an album's search looks: the title, and the names of its artists.
export const ALBUM_SEARCH_FIELDS = [
  'a.title',
  creditedNames({ table: 'album_artists', column: 'album_id', owner: 'a.id' }),
] as const

// Where a track's search looks: its title, its album's, and the names of its artists.
export const TRACK_SEARCH_FIELDS = [
  't.title',
  'a.title',
  creditedNames({ table: 'track_artists', column: 'media_id', owner: 'm.id' }),
] as const

type TrackOrder = { field: string; initial: SortDirection }

/**
 * The sorts a track listing not grouped by album orders on the track's own
 * column, each with the direction it takes when none is asked for.
 */
const TRACK_ORDERS: Partial<Record<MusicSort, TrackOrder>> = {
  [MUSIC_SORTS.title]: { field: 't.title COLLATE NOCASE', initial: SORT_DIRECTIONS.ascending },
  [MUSIC_SORTS.added]: { field: 'm.added_at', initial: SORT_DIRECTIONS.descending },
  [MUSIC_SORTS.modified]: { field: 'm.mtime_ms', initial: SORT_DIRECTIONS.descending },
  [MUSIC_SORTS.size]: { field: 'm.size', initial: SORT_DIRECTIONS.descending },
}

/**
 * Each track's place in a random listing, the albums' hash over the track's own id, so a
 * shuffle of the library draws its tracks from every album rather than an album at a time.
 */
const TRACK_RANDOM = '((m.id * (1103515245 + @seed * 2)) % 2147483647)'

type TrackOrderOfProps = AlbumOrderOfProps & Pick<MusicListParams, 'byAlbum'>

// Tracks by their own column where the sort has one, else by their albums' order, then disc and number.
export const trackOrderOf = ({ sort, order, byAlbum = false }: TrackOrderOfProps): string => {
  if (!byAlbum && sort === MUSIC_SORTS.random) return `${TRACK_RANDOM}, m.id`
  const own = byAlbum ? undefined : TRACK_ORDERS[sort]
  if (own !== undefined) return `${own.field} ${SQL_DIRECTIONS[order ?? own.initial]}, m.id`
  return `${albumOrderOf({ sort, order })}, t.disc, t.number IS NULL, t.number, t.title COLLATE NOCASE, m.id`
}
