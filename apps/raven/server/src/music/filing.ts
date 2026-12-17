import { basename, dirname } from 'node:path'
import { ALBUM_TYPES, type AlbumType, MATCH_STATES, titleFromFileName } from '@raven/core'
import type { AudioTags } from '@/music/audioReader'
import { COVER_SOURCES, isHeldPick } from '@/music/musicCoverStore'

// The names a file with no album artist is filed under.
export const FALLBACK_ARTISTS = { unknown: 'Unknown Artist', various: 'Various Artists' } as const

type ArtistToMatchProps = { artist: string | null }

// The artist an album is searched by: its first, unless it has none or is Various Artists', which is no one.
export const artistToMatch = ({ artist }: ArtistToMatchProps): string | null =>
  artist === null || artist === FALLBACK_ARTISTS.various ? null : artist

// A name as it is found again: lowercased, unaccented, one space between words.
export const nameKeyOf = (name: string): string =>
  name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

type AlbumTypeOfProps = Pick<AudioTags, 'releaseTypes' | 'isCompilation'>

// What a release is, from its MusicBrainz release types, the strongest word first.
export const albumTypeOf = ({ releaseTypes, isCompilation }: AlbumTypeOfProps): AlbumType => {
  const types = new Set(releaseTypes)
  if (types.has(ALBUM_TYPES.soundtrack)) return ALBUM_TYPES.soundtrack
  if (types.has(ALBUM_TYPES.live)) return ALBUM_TYPES.live
  if (types.has(ALBUM_TYPES.compilation) || isCompilation) return ALBUM_TYPES.compilation
  if (types.has(ALBUM_TYPES.single)) return ALBUM_TYPES.single
  if (types.has(ALBUM_TYPES.ep)) return ALBUM_TYPES.ep
  return ALBUM_TYPES.album
}

// An artist as a file names one: the name, and the MusicBrainz id when the tags pair one with it.
export type NamedArtist = { name: string; mbid: string | null }

type NamedArtistsProps = { names: readonly string[]; mbids: readonly string[] }

/**
 * Each name with its id, where the tags list as many ids as names; else with
 * none. Ids are kept lowercase, as MusicBrainz and ListenBrainz send them, so
 * they join by plain equality on `artists.mbid`'s index.
 */
const namedArtists = ({ names, mbids }: NamedArtistsProps): NamedArtist[] =>
  names.map((name, at) => ({
    name,
    mbid: mbids.length === names.length ? (mbids[at]?.toLowerCase() ?? null) : null,
  }))

// How a file is filed: its album's identity and credits, read off its tags and, failing those, its folder.
export type Filing = {
  albumKey: string
  albumTitle: string
  albumArtists: NamedArtist[]
  // Whether the album's artists come from its tags, or stand in from the track, the folder or a fallback.
  isAlbumCredited: boolean
  trackArtists: NamedArtist[]
  trackTitle: string
}

type AlbumArtistsOfProps = {
  taggedAlbumArtists: NamedArtist[]
  trackArtists: NamedArtist[]
  tags: AudioTags
  folder: string
}

// The album's tagged artists, else Various Artists' for a compilation, else the track's, else the folder above's.
const albumArtistsOf = ({
  taggedAlbumArtists,
  trackArtists,
  tags,
  folder,
}: AlbumArtistsOfProps): NamedArtist[] => {
  if (taggedAlbumArtists.length > 0) return taggedAlbumArtists
  if (tags.isCompilation) return [{ name: FALLBACK_ARTISTS.various, mbid: null }]
  if (trackArtists.length > 0) return trackArtists
  return [{ name: basename(dirname(folder)) || FALLBACK_ARTISTS.unknown, mbid: null }]
}

/**
 * Only explicit disc folder names collapse into their parent, never arbitrary
 * numbered albums: "CD 1", "Disc 02", and the "Digital Media 01" some stores name them.
 */
const DISC_FOLDER = /^(?:cd|disc|disk|digital[\s._-]*media)[\s._-]*0*(\d+)(?:\s*[-:]\s*.+)?$/i

export const albumFolderOf = (path: string): string => {
  const folder = dirname(path)
  return DISC_FOLDER.test(basename(folder)) ? dirname(folder) : folder
}

export const discOfPath = (path: string): number => {
  const match = DISC_FOLDER.exec(basename(dirname(path)))
  return Math.max(1, Number(match?.[1] ?? 1))
}

// The key an album is filed under: its folder, disc folders collapsed into their parent.
export const albumKeyOf = (path: string): string => `folder:${albumFolderOf(path)}`

type DiscOfProps = { disc: number | null; path: string }

// A track's disc: what its tags or its row say, unless its disc folder names a later one.
export const discOf = ({ disc, path }: DiscOfProps): number => Math.max(disc ?? 0, discOfPath(path))

// What the identity rules read of an album: its id, how it was matched and the release it holds.
export type AlbumIdentity = { id: number; match: string; mbid: string | null }

type ManualConflict = { first: AlbumIdentity; other: AlbumIdentity }

/**
 * Two of `albums` the owner matched by hand to different releases, the first
 * manual one and the first that disagrees with it; null when they agree. A
 * manual match is the owner's own choice, so such albums never become one.
 */
export const manualConflictOf = (albums: readonly AlbumIdentity[]): ManualConflict | null => {
  const manual = albums.filter((album) => album.match === MATCH_STATES.manual)
  const [first] = manual
  const other = manual.find((album) => album.mbid !== first?.mbid)
  return first && other ? { first, other } : null
}

type AssertNoManualConflictProps = { albums: readonly AlbumIdentity[] }

// Refuses to file albums together when the owner matched them by hand to different releases.
export const assertNoManualConflict = ({ albums }: AssertNoManualConflictProps): void => {
  const conflict = manualConflictOf(albums)
  if (conflict)
    throw new Error(
      `Resolve conflicting manual matches for albums ${conflict.first.id} and ${conflict.other.id} before merging`,
    )
}

// A cover as an album's row names it: where the picture is, if anywhere.
type CoverPlace = { source: string | null; ref: string | null }

// An album's cover as its row holds it: where the picture is, and how the album came by it (`cover_pick`).
export type CoverColumns = CoverPlace & { pick: string }

type TakesCoverProps = { current: CoverColumns; found: CoverPlace | null }

/**
 * Whether a cover `found` for an album replaces the one it has: when it has
 * none, when it is the same picture (its stamp is read again), and when a
 * picture in the folder turns up for an album showing an embedded one. A
 * cover a rematch or an owner picked is held: only its own stamp is read again.
 */
export const takesCover = ({ current, found }: TakesCoverProps): boolean => {
  const isSame = found !== null && current.source === found.source && current.ref === found.ref
  if (current.source !== null && isHeldPick(current.pick)) return isSame
  return (
    current.source === null ||
    isSame ||
    (current.source === COVER_SOURCES.embedded && found?.source === COVER_SOURCES.file)
  )
}

// A track as the album grouping reads it.
export type FiledTrack = {
  media_id: number
  album_id: number
  library_id: number
  path: string
  disc: number
  title: string
}

/**
 * The files of an album in path order, a folder holding other tracks than the
 * ones before it a disc of its own. A folder that holds the same tracks as an
 * earlier one is a second copy, which keeps its disc and is shown once.
 */
const numberedByDisc = <T extends FiledTrack>(files: readonly T[]): T[] => {
  const sorted = files.toSorted((a, b) => a.path.localeCompare(b.path))
  const folders = [...new Set(sorted.map((file) => albumFolderOf(file.path)))]
  const titlesOf = (folder: string): string[] =>
    sorted
      .filter((file) => albumFolderOf(file.path) === folder)
      .map((file) => file.title.toLowerCase())
  const discs = folders.reduce((numbers, folder, at) => {
    const titles = titlesOf(folder)
    const isCopy = folders
      .slice(0, at)
      .some((earlier) => titles.every((title) => titlesOf(earlier).includes(title)))
    const next = isCopy ? 0 : Math.max(0, ...numbers.values()) + 1
    return new Map([...numbers, [folder, next]])
  }, new Map<string, number>())
  return sorted.map((file) => {
    const own = discOf(file)
    const place = discs.get(albumFolderOf(file.path)) ?? 0
    return { ...file, disc: folders.length > 1 && own === 1 && place > 0 ? place : own }
  })
}

type AlbumGroupsOfProps<T extends FiledTrack> = {
  tracks: readonly T[]
  albums: readonly AlbumIdentity[]
}

/**
 * The albums `tracks` belong in, each a list of its files numbered by disc.
 * Each album folder is one, and folders that belong to one album stay one:
 * they hold the same MusicBrainz release (disc folders not named as discs,
 * artist spellings that differ), or their files are already filed under one
 * album, as a merge of copies of a release leaves them. A manual match is the
 * owner's own choice of release for a folder, so it never joins another.
 */
export const albumGroupsOf = <T extends FiledTrack>({
  tracks,
  albums,
}: AlbumGroupsOfProps<T>): T[][] => {
  const releases = new Map(albums.map((album) => [album.id, album]))
  const groups = tracks.reduce((found, track) => {
    const key = JSON.stringify([track.library_id, albumFolderOf(track.path)])
    found.set(key, [...(found.get(key) ?? []), track])
    return found
  }, new Map<string, T[]>())
  const parent = new Map([...groups.keys()].map((key) => [key, key]))
  const rootOf = (key: string): string => {
    const up = parent.get(key) ?? key
    return up === key ? key : rootOf(up)
  }
  const join = (a: string, b: string): void => {
    parent.set(rootOf(b), rootOf(a))
  }
  const owners = new Map<string, string>()
  groups.forEach((files, key) => {
    const filed = [...new Set(files.map((file) => file.album_id))].flatMap(
      (id) => releases.get(id) ?? [],
    )
    if (filed.some((album) => album.match === MATCH_STATES.manual)) return
    const mbids = [...new Set(filed.map((album) => album.mbid))]
    const [mbid] = mbids
    const shared = [
      ...(mbids.length === 1 && mbid != null
        ? [JSON.stringify([files[0]?.library_id, 'mbid', mbid])]
        : []),
      ...filed.map((album) => JSON.stringify(['album', album.id])),
    ]
    shared.forEach((owner) => {
      const known = owners.get(owner)
      if (known === undefined) owners.set(owner, key)
      else join(known, key)
    })
  })
  const merged = [...groups.entries()].reduce((found, [key, files]) => {
    const root = rootOf(key)
    found.set(root, [...(found.get(root) ?? []), ...files])
    return found
  }, new Map<string, T[]>())
  return [...merged.values()].map(numberedByDisc)
}

type FilingOfProps = { tags: AudioTags; path: string }

/**
 * Folders define album identity; tags describe the album, never split it.
 * Explicit disc subfolders share their parent's album.
 */
export const filingOf = ({ tags, path }: FilingOfProps): Filing => {
  const folder = albumFolderOf(path)
  const trackArtists = namedArtists({ names: tags.artists, mbids: tags.artistMbids })
  const taggedAlbumArtists = namedArtists({
    names: tags.albumArtists,
    mbids: tags.albumArtistMbids,
  })
  const albumArtists = albumArtistsOf({ taggedAlbumArtists, trackArtists, tags, folder })
  const albumTitle =
    tags.album?.replace(/\s*[([](?:cd|disc|disk)\s*\d+[)\]]\s*$/i, '').trim() ??
    (basename(folder) || FALLBACK_ARTISTS.unknown)
  return {
    albumKey: albumKeyOf(path),
    albumTitle,
    albumArtists,
    isAlbumCredited: taggedAlbumArtists.length > 0,
    trackArtists: trackArtists.length > 0 ? trackArtists : albumArtists,
    trackTitle: tags.title ?? titleFromFileName(basename(path)),
  }
}
