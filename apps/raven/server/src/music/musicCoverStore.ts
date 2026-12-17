import { Inject, Injectable } from '@nestjs/common'
import { sameSecret } from '@shared/server'
import type Sqlite from 'better-sqlite3'
import { DatabaseService } from '@/db/database'
import { enumColumn } from '@/db/enumColumn'
import { PictureVersions } from '@/metadata/pictureVersions'
import { type ArchiveImageRef, archiveFileStem, archiveImageOf } from '@/music/coverArtArchive'
import type { ImageSize } from '@/music/imageSize'

// Where an album's cover comes from: a picture embedded in one of its files, a file in its folder, or the Cover Art Archive.
export const COVER_SOURCES = { embedded: 'embedded', file: 'file', coverArtArchive: 'caa' } as const

// An album's cover: the media id of the file that embeds it, the path of the picture in its folder, or the release id the archive files it under.
export type AlbumCover = {
  source: (typeof COVER_SOURCES)[keyof typeof COVER_SOURCES]
  ref: string
  stamp?: string
}

/**
 * How an album came by its cover: `auto` from its files, which a later scan may replace; `best`
 * from a rematch of covers, which a scan leaves alone and the next rematch may better; `chosen`
 * by an owner, which nothing replaces.
 */
export const COVER_PICKS = { auto: 'auto', best: 'best', chosen: 'chosen' } as const

export type CoverPick = (typeof COVER_PICKS)[keyof typeof COVER_PICKS]

const isCoverPick = (value: unknown): value is CoverPick =>
  Object.values(COVER_PICKS).some((pick) => pick === value)

// A `cover_pick` column as read: a value no version of Raven wrote counts as an owner's choice, which nothing replaces.
const coverPickOf = (value: unknown): CoverPick =>
  enumColumn({ value, guard: isCoverPick, unknownAs: COVER_PICKS.chosen })

// Whether a cover picked this way stays when a scan finds other art among the album's files.
export const isHeldPick = (pick: unknown): boolean => coverPickOf(pick) !== COVER_PICKS.auto

const isCoverSource = (value: unknown): value is AlbumCover['source'] =>
  Object.values(COVER_SOURCES).some((source) => source === value)

export type CoverOfProps = {
  source: string | null
  ref: string | null
  mbid: string | null
  stamp?: string
}

/**
 * An album's cover: the one its files or folder gave it or a pick stored
 * for it, else the Cover Art Archive's main front by its release id, which
 * is not stored as a cover so a picture that turns up beside the files
 * later still wins.
 */
export const coverOf = ({ source, ref, mbid, stamp = '' }: CoverOfProps): AlbumCover | null => {
  if (isCoverSource(source) && ref != null) return { source, ref, ...(stamp ? { stamp } : {}) }
  return mbid === null ? null : { source: COVER_SOURCES.coverArtArchive, ref: mbid }
}

type ArtistPictureRow = ArtistSources & { picture: string | null; fetched_at: string | null }

/**
 * Where an artist's picture comes from: the background an owner chose, else the picture found for
 * their MusicBrainz id, once looked for.
 */
export type ArtistPicture = ArtistSources & { picture: string | null; isFetched: boolean }

// What names an artist's pictures: their MusicBrainz id, null while none is known, and the background an owner chose, null for none.
export type ArtistSources = { mbid: string | null; background: string | null }

// Every album's id, and what names each archive picture an album shows: a release's or a group's id, or `<release id>-<file id>`.
type KeptCovers = { albumIds: Set<number>; coverArtIds: Set<string> }

type KeptCoverRow = {
  id: number
  mbid: string | null
  group: string | null
  source: string | null
  ref: string | null
}

// An album with a cover, and the version its address carries.
type CoverVersion = { id: number; version: string }

// A file of an album, which may embed its cover.
export type CoverFile = { id: number; path: string }

type MusicCoverStoreCoverProps = { id: number; version: string }
type MusicCoverStoreSetCoverProps = { id: number; cover: AlbumCover }
type MusicCoverStoreSetArtistPictureProps = { id: number; picture: string | null }
type MusicCoverStoreArtistPictureProps = { id: number; version: string }
type MusicCoverStoreSetArtistBackgroundProps = { id: number; background: string | null }
type MusicCoverStorePickCoverProps = { id: number; cover: AlbumCover; pick: CoverPick }
type MusicCoverStoreSetPickProps = { id: number; pick: CoverPick }
type MusicCoverStoreSaveArchiveSizeProps = { image: ArchiveImageRef; size: ImageSize }

type CoverStateRow = CoverOfProps & {
  pick: string
  group: string | null
  library_id: number
  title: string
}

// An album as picking its cover reads it: the cover it wears, how it came by it, and the release it is.
export type CoverState = {
  libraryId: number
  title: string
  cover: AlbumCover | null
  pick: CoverPick
  mbid: string | null
  group: string | null
}

// An album of a library, as a rematch of covers lists it.
export type CoverAlbum = { id: number; pick: CoverPick }

// The music tables' pictures: where each album's cover and each artist's picture is read from, and the versions that address them.
@Injectable()
export class MusicCoverStore {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PictureVersions) private readonly pictureVersions: PictureVersions,
  ) {}

  private get db(): Sqlite.Database {
    return this.database.db
  }

  setArtistPicture({ id, picture }: MusicCoverStoreSetArtistPictureProps): void {
    this.db
      .prepare('UPDATE artists SET picture = ?, fetched_at = ? WHERE id = ?')
      .run(picture, new Date().toISOString(), id)
  }

  // Keeps the background an owner chose for the artist's page, or null to wear the default photo again.
  setArtistBackground({ id, background }: MusicCoverStoreSetArtistBackgroundProps): void {
    this.db.prepare('UPDATE artists SET background = ? WHERE id = ?').run(background, id)
  }

  // The artist's MusicBrainz id and chosen background; null for no such artist.
  artistSources(id: number): ArtistSources | null {
    return (
      this.db
        .prepare<[number], ArtistSources>('SELECT mbid, background FROM artists WHERE id = ?')
        .get(id) ?? null
    )
  }

  // The albums credited to the artist that have a cover, oldest first.
  artistCoverAlbums(id: number): number[] {
    return this.db
      .prepare<[number], CoverOfProps & { id: number }>(
        `SELECT a.id, a.cover_source AS source, a.cover_ref AS ref, a.cover_stamp AS stamp, a.mbid
           FROM albums a
          WHERE a.id IN (SELECT album_id FROM album_artists WHERE artist_id = ?)
          ORDER BY COALESCE(a.original_year, a.year), a.id`,
      )
      .all(id)
      .filter((row) => coverOf(row) !== null)
      .map((row) => row.id)
  }

  // The version an album's cover address carries; null for an album with no cover, or none at all.
  albumCoverVersion(id: number): string | null {
    const cover = this.albumCover(id)
    return cover === null ? null : this.pictureVersions.album({ id, cover })
  }

  // Where an album's cover is read from, whatever its version; null for an album with no cover, or none at all.
  private albumCover(id: number): AlbumCover | null {
    const row = this.db
      .prepare<[number], CoverOfProps>(
        'SELECT cover_source AS source, cover_ref AS ref, cover_stamp AS stamp, mbid FROM albums WHERE id = ?',
      )
      .get(id)
    return row === undefined ? null : coverOf(row)
  }

  artistPicture({ id, version }: MusicCoverStoreArtistPictureProps): ArtistPicture | null {
    const row = this.db
      .prepare<[number], ArtistPictureRow>(
        'SELECT mbid, picture, fetched_at, background FROM artists WHERE id = ?',
      )
      .get(id)
    if (row === undefined) return null
    const current = this.pictureVersions.artist({
      id,
      mbid: row.mbid,
      background: row.background,
    })
    return current !== null && sameSecret({ given: version, expected: current })
      ? {
          mbid: row.mbid,
          picture: row.picture,
          isFetched: row.fetched_at !== null,
          background: row.background,
        }
      : null
  }

  // Every album's id, and what names every archive picture an album shows, for the image cache's sweep.
  keptCovers(): KeptCovers {
    const rows = this.db
      .prepare<[], KeptCoverRow>(
        'SELECT id, mbid, release_group_mbid AS "group", cover_source AS source, cover_ref AS ref FROM albums',
      )
      .all()
    return {
      albumIds: new Set(rows.map((row) => row.id)),
      coverArtIds: new Set(
        rows.flatMap((row) => {
          const stored =
            row.source === COVER_SOURCES.coverArtArchive && row.ref !== null
              ? archiveImageOf(row.ref)
              : null
          return [row.mbid, row.group, stored === null ? null : archiveFileStem(stored)].flatMap(
            (name) => (name === null ? [] : [name]),
          )
        }),
      ),
    }
  }

  // The release group an album's release belongs to, which the archive files a cover under when the release has none.
  releaseGroupOf(id: number): string | null {
    return (
      this.db
        .prepare<[number], { group: string | null }>(
          'SELECT release_group_mbid AS "group" FROM albums WHERE id = ?',
        )
        .get(id)?.group ?? null
    )
  }

  /**
   * Where an album's cover is read from, when `version` is its current
   * one: the file that embeds it, or the picture in its folder. Null for
   * another version, or an album with no cover.
   */
  cover({ id, version }: MusicCoverStoreCoverProps): AlbumCover | null {
    const cover = this.albumCover(id)
    return cover !== null && this.pictureVersions.album({ id, cover }) === version ? cover : null
  }

  // Every album that has a cover to show, with the version its address carries, for covers made ahead of a request.
  coverVersions(): CoverVersion[] {
    return this.db
      .prepare<[], CoverOfProps & { id: number }>(
        'SELECT id, cover_source AS source, cover_ref AS ref, cover_stamp AS stamp, mbid FROM albums ORDER BY id',
      )
      .all()
      .flatMap((row) => {
        const cover = coverOf(row)
        const version = cover === null ? null : this.pictureVersions.album({ id: row.id, cover })
        return version === null ? [] : [{ id: row.id, version }]
      })
  }

  coverFiles(id: number): CoverFile[] {
    return this.db
      .prepare<[number], { id: number; path: string }>(
        'SELECT m.id, m.path FROM tracks t JOIN media m ON m.id = t.media_id WHERE t.album_id = ? ORDER BY m.path',
      )
      .all(id)
  }

  // The album as picking its cover reads it; null for no such album.
  coverState(id: number): CoverState | null {
    const row = this.db
      .prepare<[number], CoverStateRow>(
        `SELECT cover_source AS source, cover_ref AS ref, cover_stamp AS stamp, mbid,
                cover_pick AS pick, release_group_mbid AS "group", library_id, title
           FROM albums WHERE id = ?`,
      )
      .get(id)
    if (row === undefined) return null
    return {
      libraryId: row.library_id,
      title: row.title,
      cover: coverOf(row),
      pick: coverPickOf(row.pick),
      mbid: row.mbid,
      group: row.group,
    }
  }

  // Whether the album's cover was picked, by a rematch or an owner, and so stays through a scan.
  isHeld(id: number): boolean {
    return isHeldPick(this.coverState(id)?.pick ?? COVER_PICKS.auto)
  }

  // Every album of a library, by id, for a rematch of their covers.
  albumsOf(libraryId: number): CoverAlbum[] {
    return this.db
      .prepare<[number], { id: number; pick: string }>(
        'SELECT id, cover_pick AS pick FROM albums WHERE library_id = ? ORDER BY id',
      )
      .all(libraryId)
      .map((row) => ({
        id: row.id,
        pick: coverPickOf(row.pick),
      }))
  }

  // Stores the cover picked for an album, and how it was picked.
  pickCover({ id, cover, pick }: MusicCoverStorePickCoverProps): void {
    this.db
      .prepare(
        'UPDATE albums SET cover_source = ?, cover_ref = ?, cover_stamp = ?, cover_pick = ? WHERE id = ?',
      )
      .run(cover.source, cover.ref, cover.stamp ?? '', pick, id)
  }

  // Says how the cover the album wears was picked, the cover staying as it is.
  setPick({ id, pick }: MusicCoverStoreSetPickProps): void {
    this.db.prepare('UPDATE albums SET cover_pick = ? WHERE id = ?').run(pick, id)
  }

  // The size of an archive picture, once read; null until then.
  archiveSize({ release, id }: ArchiveImageRef): ImageSize | null {
    return (
      this.db
        .prepare<[string, string], ImageSize>(
          'SELECT width, height FROM cover_art_sizes WHERE release_mbid = ? AND image_id = ?',
        )
        .get(release, id) ?? null
    )
  }

  saveArchiveSize({ image, size }: MusicCoverStoreSaveArchiveSizeProps): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO cover_art_sizes (release_mbid, image_id, width, height) VALUES (?, ?, ?, ?)',
      )
      .run(image.release, image.id, size.width, size.height)
  }

  setCover({ id, cover }: MusicCoverStoreSetCoverProps): void {
    this.db
      .prepare('UPDATE albums SET cover_source = ?, cover_ref = ?, cover_stamp = ? WHERE id = ?')
      .run(cover.source, cover.ref, cover.stamp ?? '', id)
  }
}
