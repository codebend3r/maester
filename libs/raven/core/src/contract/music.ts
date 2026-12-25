import { isUuid } from '@/contract/ids'
import { isMatchState } from '@/contract/items'
import {
  type Infer,
  isBoolean,
  isNumber,
  isString,
  isStringArray,
  listOf,
  nullable,
  object,
  oneOf,
  optional,
} from '@/schema'

// What a release is, as its tags or MusicBrainz say: `album` when nothing says.
export const ALBUM_TYPES = {
  album: 'album',
  ep: 'ep',
  single: 'single',
  compilation: 'compilation',
  live: 'live',
  soundtrack: 'soundtrack',
} as const

export const isAlbumType = oneOf(Object.values(ALBUM_TYPES))

export type AlbumType = Infer<typeof isAlbumType>

// An artist as an album or a track names one: enough for a link and its text.
export const isArtistCredit = object({
  id: isNumber,
  name: isString,
})

export type ArtistCredit = Infer<typeof isArtistCredit>

type ArtistNamesProps = { artists: readonly ArtistCredit[] }

// The credited artists as one line: "Radiohead", or "A, B" for several.
export const artistNames = ({ artists }: ArtistNamesProps): string =>
  artists.map(({ name }) => name).join(', ')

// An artist among a library's, with how much of the library is theirs.
export const isArtist = object({
  id: isNumber,
  name: isString,
  // The name as it sorts: "Beatles, The" for The Beatles, when the tags say.
  sortName: isString,
  // The MusicBrainz artist id, when the tags or matching supply one.
  mbid: nullable(isString),
  // The version of the artist's Wikimedia Commons photo, when MusicBrainz links one.
  photoVersion: nullable(isString),
  // Albums credited to the artist: in the library listed, or on the artist's page in the libraries the caller sees.
  albumCount: isNumber,
  // Tracks credited to the artist, counted the same way.
  trackCount: isNumber,
})

export type Artist = Infer<typeof isArtist>

export const isArtistList = listOf(isArtist)

// An album among a library's, as a cover in a grid or a row in a list.
export const isAlbumSummary = object({
  id: isNumber,
  libraryId: isNumber,
  title: isString,
  sortTitle: isString,
  // The release's year, from the tags; null when they say none.
  year: nullable(isNumber),
  // ISO calendar date with year, month or day precision; no invented components.
  releaseDate: nullable(isString),
  type: isAlbumType,
  // The album's artists, in credit order; one entry, "Various Artists", for a compilation.
  artists: listOf(isArtistCredit),
  isCompilation: isBoolean,
  trackCount: isNumber,
  // Seconds across its tracks, counting those probed so far.
  duration: isNumber,
  // Changes with the cover, so its address caches for good; null while the album has none.
  coverVersion: nullable(isString),
  // How far matching to MusicBrainz got: see `MatchState`; `off` never applies to an album.
  match: isMatchState,
  // When its first track came in.
  addedAt: isString,
  // When its newest file last changed on disk; an older server leaves it out.
  modifiedAt: optional(isString),
  // When the account last played one of its tracks, null for never; an older server leaves it out.
  playedAt: optional(nullable(isString)),
  // How many times the account has played its tracks; an older server leaves it out.
  plays: optional(isNumber),
  // The bytes its tracks' files take on disk; an older server leaves it out.
  size: optional(isNumber),
  // What its tags call its music, as they spell it; an older server leaves it out.
  genres: optional(isStringArray),
})

export type AlbumSummary = Infer<typeof isAlbumSummary>

export const isAlbumList = listOf(isAlbumSummary)

// One track: a file in a music library, as its album and the queue list it.
export const isTrack = object({
  // The file's media id, which plays, saves progress and favourites as any file's does.
  id: isNumber,
  libraryId: isNumber,
  albumId: isNumber,
  title: isString,
  // The disc the track is on, 1 for a single disc.
  disc: isNumber,
  // The track's number on its disc; null when the tags say none.
  number: nullable(isNumber),
  // Seconds, or null until the file has been read.
  duration: nullable(isNumber),
  // The track's own artists, in credit order; the album's when its tags name none.
  artists: listOf(isArtistCredit),
  // The file's container as `containerOf` names it: 'flac', 'mp3', 'm4a', ...
  container: isString,
  // ffprobe's codec name: 'flac', 'mp3', 'aac', 'alac', 'opus', ...
  codec: nullable(isString),
  // Bits per second across the file.
  bitrate: nullable(isNumber),
  sampleRate: nullable(isNumber),
  bitDepth: nullable(isNumber),
  isLossless: isBoolean,
  // The MusicBrainz recording id, when the tags carry one.
  mbid: nullable(isString),
  addedAt: isString,
  // The album's name and cover, so a queue, the bar and the lock screen need no second fetch.
  album: object({ title: isString, coverVersion: nullable(isString) }),
  /**
   * ReplayGain in dB and true peaks as ratios of full scale, from the tags
   * or the server's loudness scan; null where neither gave one. `levelOf`
   * turns them into a volume factor.
   */
  gain: object({
    track: nullable(isNumber),
    album: nullable(isNumber),
    trackPeak: nullable(isNumber),
    albumPeak: nullable(isNumber),
  }),
})

export type Track = Infer<typeof isTrack>

// A page of a library's tracks: `GET /api/libraries/:id/tracks` with `limit` and `offset`.
export const isTrackPage = object({
  tracks: listOf(isTrack),
  // How many tracks the whole listing holds, so a client can page.
  total: isNumber,
})

export type TrackPage = Infer<typeof isTrackPage>

// An album's page: the summary, what else the tags say of it, and its tracks in disc and number order.
export const isAlbumDetails = object({
  album: isAlbumSummary,
  label: nullable(isString),
  genres: isStringArray,
  // The MusicBrainz release id, when the tags carry one.
  mbid: nullable(isString),
  // How many discs its tracks span.
  discCount: isNumber,
  tracks: listOf(isTrack),
  // Whether the caller marked the album a favourite.
  isFavourite: isBoolean,
})

export type AlbumDetails = Infer<typeof isAlbumDetails>

// An artist's page: their albums, and the albums of others they appear on.
export const isArtistDetails = object({
  artist: isArtist,
  albums: listOf(isAlbumSummary),
  appearsOn: listOf(isAlbumSummary),
  // Whether the caller marked the artist a favourite.
  isFavourite: isBoolean,
})

export type ArtistDetails = Infer<typeof isArtistDetails>

// Where an artist's background option comes from: a photo (fanart.tv, TheAudioDB or Wikimedia Commons), or the cover of one of their albums.
export const ARTIST_BACKGROUND_KINDS = { photo: 'photo', cover: 'cover' } as const

export type ArtistBackgroundKind =
  (typeof ARTIST_BACKGROUND_KINDS)[keyof typeof ARTIST_BACKGROUND_KINDS]

// One picture an owner may set as an artist's background; `key` names it in the picture's address and in the choice.
export const isArtistBackgroundOption = object({
  key: isString,
  kind: oneOf(Object.values(ARTIST_BACKGROUND_KINDS)),
})

export type ArtistBackgroundOption = Infer<typeof isArtistBackgroundOption>

// `GET /api/artists/:id/backgrounds`: every option, and the key of the one worn, or null for the artist's default photo.
export const isArtistBackgrounds = object({
  options: listOf(isArtistBackgroundOption),
  chosen: nullable(isString),
})

export type ArtistBackgrounds = Infer<typeof isArtistBackgrounds>

// `GET /api/artists/:id/about`: who the artist is, from Wikipedia and Wikidata; a part neither knows is null or empty.
export const isArtistAbout = object({
  // The opening of their Wikipedia article.
  bio: nullable(isString),
  // The name they were born with, as Wikidata records it.
  birthName: nullable(isString),
  // The day they were born, `1986-10-24`.
  born: nullable(isString),
  // Where they were born: "Toronto".
  birthplace: nullable(isString),
  // The countries they are a citizen of: "Canada", "United States".
  nationality: isStringArray,
  // The awards Wikidata says they received, each named once.
  awards: isStringArray,
})

export type ArtistAbout = Infer<typeof isArtistAbout>

// `PUT /api/artists/:id/background`: the option to wear, or null to go back to the default photo.
export const isArtistBackgroundChoice = object({ key: nullable(isString) })

export type ArtistBackgroundChoice = Infer<typeof isArtistBackgroundChoice>

/**
 * Where a cover an album could wear comes from: a picture in its folder, one embedded in its
 * files, or the Cover Art Archive's front of the release it is matched to or of another release
 * of the same album.
 */
export const ALBUM_COVER_KINDS = {
  folder: 'folder',
  embedded: 'embedded',
  release: 'release',
  otherRelease: 'other-release',
} as const

export const isAlbumCoverKind = oneOf(Object.values(ALBUM_COVER_KINDS))

export type AlbumCoverKind = Infer<typeof isAlbumCoverKind>

// One picture an owner may set as an album's cover; `key` names it in the picture's address and in the choice.
export const isAlbumCoverOption = object({
  key: isString,
  kind: isAlbumCoverKind,
  // The picture's size in pixels; null when it could not be read.
  width: nullable(isNumber),
  height: nullable(isNumber),
  // False for a picture passed over by the automatic pick: something is laid over the artwork.
  isClean: isBoolean,
})

export type AlbumCoverOption = Infer<typeof isAlbumCoverOption>

/**
 * `GET /api/albums/:id/covers`: every option, the key of the cover the album wears (null when it
 * is none of them), the key of the one the automatic pick would take (null when none is clean),
 * and whether an owner chose the cover by hand.
 */
export const isAlbumCoverOptions = object({
  options: listOf(isAlbumCoverOption),
  current: nullable(isString),
  best: nullable(isString),
  isChosen: isBoolean,
})

export type AlbumCoverOptions = Infer<typeof isAlbumCoverOptions>

// `PUT /api/albums/:id/cover`: the option to wear, or null to go back to the best automatic cover.
export const isAlbumCoverChoice = object({ key: nullable(isString) })

export type AlbumCoverChoice = Infer<typeof isAlbumCoverChoice>

// A MusicBrainz release id: a UUID.
export const isMbid = isUuid

// One of MusicBrainz's releases, offered by Fix match for an album.
export const isAlbumMatchCandidate = object({
  mbid: isMbid,
  title: isString,
  // The release's artists as MusicBrainz credits them, joined: "A feat. B".
  artist: isString,
  year: nullable(isNumber),
  trackCount: nullable(isNumber),
  type: isAlbumType,
  // The release's country, ISO 3166-1, when MusicBrainz says.
  country: nullable(isString),
  // How sure Fix match is that this is the album: a whole number from 0 to 100.
  confidence: isNumber,
})

export type AlbumMatchCandidate = Infer<typeof isAlbumMatchCandidate>

export const isAlbumMatchCandidateList = listOf(isAlbumMatchCandidate)

// The facts raven weighs when it decides whether a release is an album.
export const MATCH_FACTS = {
  title: 'title',
  artist: 'artist',
  year: 'year',
  trackCount: 'trackCount',
  official: 'official',
} as const

export const isMatchFact = oneOf(Object.values(MATCH_FACTS))

export type MatchFact = Infer<typeof isMatchFact>

// One fact of an album weighed against a release: what each says, and what it earned of what it could.
export const isMatchFactCheck = object({
  fact: isMatchFact,
  points: isNumber,
  most: isNumber,
  // What the album's tags say, as text; null when they say nothing.
  album: nullable(isString),
  // What MusicBrainz says of the release, as text; null when it says nothing.
  release: nullable(isString),
})

export type MatchFactCheck = Infer<typeof isMatchFactCheck>

/**
 * `GET /api/albums/:id/match/diagnosis`: why an album is unmatched. The
 * closest release MusicBrainz finds for it, or null for none, each fact
 * weighed against it, and smart match's word on why in one short sentence
 * and on what to change in another; both null when there is no AI key or
 * no lookups left.
 */
export const isAlbumMatchDiagnosis = object({
  closest: nullable(isAlbumMatchCandidate),
  facts: listOf(isMatchFactCheck),
  reason: nullable(isString),
  fix: nullable(isString),
})

export type AlbumMatchDiagnosis = Infer<typeof isAlbumMatchDiagnosis>

// `PUT /api/albums/:id/match`: the release the album is, or null for none that MusicBrainz lists.
export const isAlbumMatchChoice = object({ mbid: nullable(isMbid) })

export type AlbumMatchChoice = Infer<typeof isAlbumMatchChoice>

// What each release type is called.
export const ALBUM_TYPE_LABELS: Record<AlbumType, string> = {
  album: 'Album',
  ep: 'EP',
  single: 'Single',
  compilation: 'Compilation',
  live: 'Live',
  soundtrack: 'Soundtrack',
}

// What folding a music library's duplicate albums did: how many albums went into another.
export const isAlbumMerge = object({ merged: isNumber })

export type AlbumMerge = Infer<typeof isAlbumMerge>

// What starting a smart match did: how many unmatched albums it will look at.
export const isSmartMatchStarted = object({ albums: isNumber })

export type SmartMatchStarted = Infer<typeof isSmartMatchStarted>

// What starting a rematch of a music library's covers did: how many albums it will look at.
export const isCoverRematchStarted = object({ albums: isNumber })

export type CoverRematchStarted = Infer<typeof isCoverRematchStarted>
