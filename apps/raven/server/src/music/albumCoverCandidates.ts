import { Inject, Injectable, Logger } from '@nestjs/common'
import { ALBUM_COVER_KINDS } from '@raven/core'
import { messageOf } from '@shared/server'
import { numberOf, recordOf, recordsOf } from '@/externalJson'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { OUTBOUND_FETCH, type OutboundFetch } from '@/outboundFetch'
import { AlbumCovers } from '@/music/albumCovers'
import {
  type ArchiveImage,
  archiveFronts,
  archiveHeader,
  archiveRefOf,
  isCleanCover,
} from '@/music/coverArtArchive'
import { type RankedCover, sizeKeyOf } from '@/music/coverPicks'
import { type ImageSize, imageSizeOf } from '@/music/imageSize'
import { MusicBrainzClient } from '@/music/musicBrainzClient'
import {
  type AlbumCover,
  COVER_SOURCES,
  type CoverState,
  MusicCoverStore,
} from '@/music/musicCoverStore'
import { mapWithConcurrency } from '@/work/concurrency'

// Files read for a picture of their own: each read is a probe over the network share, and an album's files mostly embed the same one.
const EMBEDDED_CONSIDERED = 3

// Other releases of the album asked of the archive, beside the matched one: a much pressed album has a hundred.
const OTHER_RELEASES_CONSIDERED = 10

// Front pictures taken from one release: its main front, and one more an editor filed as a front.
const FRONTS_PER_RELEASE = 2

// Releases asked of the archive at once; its own limit spaces the calls.
const ARCHIVE_CONCURRENCY = 2

const PROBE_FIELDS = { streams: 'streams', width: 'width', height: 'height' } as const

// One cover an album could wear: what its row would store, and what the pick weighs of it.
export type CoverCandidate = RankedCover & {
  cover: AlbumCover
  // The archive picture it is; null for one among the album's files.
  image: ArchiveImage | null
}

export type CoverCandidatesProps = {
  albumId: number
  state: CoverState
  // Whether MusicBrainz or the archive being away leaves that part out, rather than failing the whole list.
  isLenient: boolean
}

type ArchiveCandidatesProps = Omit<CoverCandidatesProps, 'albumId'>
type LocalCandidateProps = { cover: AlbumCover; path: string; kind: RankedCover['kind'] }
type ReleaseCandidatesProps = { release: string; kind: RankedCover['kind']; isLenient: boolean }

// The size of the first picture ffprobe lists: an image file's own, or the one an audio file embeds.
const pictureSizeOf = (probe: unknown): ImageSize | null =>
  recordsOf(recordOf(probe)[PROBE_FIELDS.streams]).flatMap((stream) => {
    const width = numberOf(stream[PROBE_FIELDS.width])
    const height = numberOf(stream[PROBE_FIELDS.height])
    return width === null || height === null || width <= 0 || height <= 0 ? [] : [{ width, height }]
  })[0] ?? null

/**
 * Every cover an album could wear, each with its size in pixels: the
 * pictures named as covers in the album's folders, the pictures its files
 * embed, and the Cover Art Archive's fronts of the release it is matched to
 * and of the other releases of its release group. A local picture is
 * measured with ffprobe; an archive one by the first bytes of the file,
 * remembered in `cover_art_sizes` so it is asked for once.
 */
@Injectable()
export class AlbumCoverCandidates {
  private readonly logger = new Logger(AlbumCoverCandidates.name)

  constructor(
    @Inject(MusicCoverStore) private readonly store: MusicCoverStore,
    @Inject(AlbumCovers) private readonly covers: AlbumCovers,
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
    @Inject(MusicBrainzClient) private readonly musicBrainz: MusicBrainzClient,
    @Inject(OUTBOUND_FETCH) private readonly fetch: OutboundFetch,
  ) {}

  // Every candidate for the album, its own pictures first.
  async of({ albumId, state, isLenient }: CoverCandidatesProps): Promise<CoverCandidate[]> {
    const [local, archive] = await Promise.all([
      this.localCandidates(albumId),
      this.archiveCandidates({ state, isLenient }),
    ])
    return [...local, ...archive]
  }

  private async localCandidate({
    cover,
    path,
    kind,
  }: LocalCandidateProps): Promise<CoverCandidate | null> {
    const size = await this.ffmpeg
      .probeJson(path)
      .then(pictureSizeOf)
      .catch(() => null)
    // A file with no picture in it, or one ffprobe cannot read, is no cover.
    if (size === null) return null
    return { kind, cover, image: null, ...size, isClean: true }
  }

  // The pictures named as covers in the album's folders, and the distinct ones its first files embed.
  private async localCandidates(albumId: number): Promise<CoverCandidate[]> {
    const files = this.store.coverFiles(albumId)
    const paths = [...new Set((await this.covers.coversBeside(files)).map(({ ref }) => ref))]
    const [folder, embedded] = await Promise.all([
      mapWithConcurrency({
        items: paths,
        limit: 1,
        fn: (path) =>
          this.localCandidate({
            cover: { source: COVER_SOURCES.file, ref: path },
            path,
            kind: ALBUM_COVER_KINDS.folder,
          }),
      }),
      mapWithConcurrency({
        items: files.slice(0, EMBEDDED_CONSIDERED),
        limit: 1,
        fn: (file) =>
          this.localCandidate({
            cover: { source: COVER_SOURCES.embedded, ref: String(file.id) },
            path: file.path,
            kind: ALBUM_COVER_KINDS.embedded,
          }),
      }),
    ])
    // Tracks of one album embed the same picture, so one of each size is kept.
    const distinct = embedded
      .flatMap((candidate) => (candidate === null ? [] : [candidate]))
      .filter(
        (candidate, at, all) =>
          all.findIndex((other) => sizeKeyOf(other) === sizeKeyOf(candidate)) === at,
      )
    return [...folder.flatMap((candidate) => (candidate === null ? [] : [candidate])), ...distinct]
  }

  // An archive picture's size: the one remembered, else read from the bytes its file opens with and remembered.
  private async archiveSize(image: ArchiveImage): Promise<ImageSize | null> {
    const known = this.store.archiveSize(image)
    if (known !== null) return known
    const header = await archiveHeader({ fetch: this.fetch, image })
    const size = header === null ? null : imageSizeOf(header)
    if (size !== null) this.store.saveArchiveSize({ image, size })
    return size
  }

  // The other releases of the album's release group that the archive holds a front for.
  private async otherReleases({ state, isLenient }: ArchiveCandidatesProps): Promise<string[]> {
    if (state.mbid === null) return []
    const { mbid } = state
    // An album matched by the id in its tags may name no group; its release does.
    const listed = async () => {
      const group = state.group ?? (await this.musicBrainz.release(mbid)).releaseGroupMbid
      return group === null ? [] : this.musicBrainz.groupReleases(group)
    }
    const releases = await listed().catch((error: unknown) => {
      if (!isLenient) throw error
      this.logger.warn(`Could not list the releases of "${state.title}": ${messageOf(error)}`)
      return []
    })
    return releases
      .filter((release) => release.hasFront && release.mbid !== mbid)
      .slice(0, OTHER_RELEASES_CONSIDERED)
      .map((release) => release.mbid)
  }

  // The archive's first fronts of one release, each measured.
  private async releaseCandidates({
    release,
    kind,
    isLenient,
  }: ReleaseCandidatesProps): Promise<CoverCandidate[]> {
    const images = await archiveFronts({ fetch: this.fetch, release }).catch((error: unknown) => {
      if (!isLenient) throw error
      this.logger.warn(`Could not list the covers of release ${release}: ${messageOf(error)}`)
      return []
    })
    return mapWithConcurrency({
      items: images.slice(0, FRONTS_PER_RELEASE),
      limit: 1,
      fn: async (image) => ({
        kind,
        cover: { source: COVER_SOURCES.coverArtArchive, ref: archiveRefOf(image) },
        image,
        width: null,
        height: null,
        ...(await this.archiveSize(image)),
        isClean: isCleanCover(image),
      }),
    })
  }

  // The archive's fronts of the matched release, then of the other releases of the album.
  private async archiveCandidates({
    state,
    isLenient,
  }: ArchiveCandidatesProps): Promise<CoverCandidate[]> {
    if (state.mbid === null) return []
    const others = await this.otherReleases({ state, isLenient })
    const releases = [
      { release: state.mbid, kind: ALBUM_COVER_KINDS.release },
      ...others.map((release) => ({ release, kind: ALBUM_COVER_KINDS.otherRelease })),
    ]
    const listed = await mapWithConcurrency({
      items: releases,
      limit: ARCHIVE_CONCURRENCY,
      fn: ({ release, kind }) => this.releaseCandidates({ release, kind, isLenient }),
    })
    return listed.flat()
  }
}
