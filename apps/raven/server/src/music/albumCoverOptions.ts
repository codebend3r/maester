import { Inject, Injectable } from '@nestjs/common'
import { type AlbumCoverOptions as CoverOptions, POSTER_OWN_WIDTH } from '@raven/core'
import { ServerEvents } from '@/events/serverEvents'
import { ImageCache } from '@/metadata/imageCache'
import { PictureVersions } from '@/metadata/pictureVersions'
import {
  AlbumCoverCandidates,
  type CoverCandidate,
  type CoverCandidatesProps,
} from '@/music/albumCoverCandidates'
import { AlbumCovers } from '@/music/albumCovers'
import { bestCoverOf, sizeKeyOf } from '@/music/coverPicks'
import {
  type AlbumCover,
  COVER_PICKS,
  COVER_SOURCES,
  type CoverPick,
  type CoverState,
  MusicCoverStore,
} from '@/music/musicCoverStore'
import { Remembered } from '@/music/remembered'

// How long the options listed for an album stay addressable by their keys.
const REGISTRY_TTL_MS = 30 * 60 * 1000

// What choosing an option came to.
export const COVER_CHOICES = {
  chosen: 'chosen',
  noAlbum: 'noAlbum',
  noOption: 'noOption',
  // The picture could not be fetched from the archive, so nothing changed.
  unavailable: 'unavailable',
} as const

export type CoverChoice = (typeof COVER_CHOICES)[keyof typeof COVER_CHOICES]

// What a rematch of one album's cover came to.
export const COVER_REMATCHES = {
  changed: 'changed',
  kept: 'kept',
  // No clean cover was found, so the album keeps what it wears.
  noneClean: 'noneClean',
  // An owner chose the cover, so it was not looked at.
  chosen: 'chosen',
} as const

export type CoverRematchOutcome = (typeof COVER_REMATCHES)[keyof typeof COVER_REMATCHES]

// One cover an album could wear, with the key that names it in a picture's address or a choice.
type Candidate = CoverCandidate & { key: string }

type RememberedProps = { albumId: number; state: CoverState }
type ChooseProps = { albumId: number; key: string | null }
type PreviewProps = { albumId: number; key: string }
type WearProps = { albumId: number; libraryId: number; cover: AlbumCover; pick: CoverPick }
type KeyedProps = { albumId: number; candidates: readonly CoverCandidate[] }
type IsWornProps = { state: CoverState; candidate: Candidate }
type WearsProps = { state: CoverState; cover: AlbumCover }

// Whether the album's row names this very picture as its cover.
const wears = ({ state, cover }: WearsProps): boolean =>
  state.cover?.source === cover.source && state.cover.ref === cover.ref

/**
 * Whether the album wears this candidate: the same stored picture, or,
 * for an album still on the archive's cover by its release id alone, the
 * matched release's main front.
 */
const isWorn = ({ state, candidate }: IsWornProps): boolean => {
  if (wears({ state, cover: candidate.cover })) return true
  return (
    state.cover?.source === COVER_SOURCES.coverArtArchive &&
    state.cover.ref === state.mbid &&
    candidate.image !== null &&
    candidate.image.release === state.mbid &&
    candidate.image.isMainFront
  )
}

/**
 * The covers an album could wear (`AlbumCoverCandidates`), the best of
 * them, and an owner's choice among them. The list is remembered for a
 * while, so a key in a picture's address or a choice names an option the
 * owner was shown.
 */
@Injectable()
export class AlbumCoverOptions {
  private readonly registry = new Remembered<number, Candidate[]>(REGISTRY_TTL_MS)

  constructor(
    @Inject(MusicCoverStore) private readonly store: MusicCoverStore,
    @Inject(AlbumCoverCandidates) private readonly candidates: AlbumCoverCandidates,
    @Inject(AlbumCovers) private readonly covers: AlbumCovers,
    @Inject(ImageCache) private readonly images: ImageCache,
    @Inject(ServerEvents) private readonly events: ServerEvents,
    @Inject(PictureVersions) private readonly versions: PictureVersions,
  ) {}

  // Each candidate with its key, which names where it is and its size, so a picture replaced on disk is another option.
  private keyed({ albumId, candidates }: KeyedProps): Candidate[] {
    return candidates.map((candidate) => ({
      ...candidate,
      key: this.versions.coverOption({
        albumId,
        option: `${candidate.cover.source}:${candidate.cover.ref}:${sizeKeyOf(candidate)}`,
      }),
    }))
  }

  // Every candidate for the album, each with its key.
  private async build(props: CoverCandidatesProps): Promise<Candidate[]> {
    return this.keyed({ albumId: props.albumId, candidates: await this.candidates.of(props) })
  }

  // The candidates an owner is shown, remembered so their keys name them for a while.
  private async remembered({ albumId, state }: RememberedProps): Promise<Candidate[]> {
    const candidates = await this.build({ albumId, state, isLenient: true })
    this.registry.set({ key: albumId, value: candidates })
    return candidates
  }

  // The album's options, which it wears and which the automatic pick would take; null for no such album.
  async list(albumId: number): Promise<CoverOptions | null> {
    const state = this.store.coverState(albumId)
    if (state === null) return null
    const candidates = await this.remembered({ albumId, state })
    return {
      options: candidates.map(({ key, kind, width, height, isClean }) => ({
        key,
        kind,
        width,
        height,
        isClean,
      })),
      current: candidates.find((candidate) => isWorn({ state, candidate }))?.key ?? null,
      best: bestCoverOf(candidates)?.key ?? null,
      isChosen: state.pick === COVER_PICKS.chosen,
    }
  }

  /**
   * A candidate as an album's row stores it: an archive one once its
   * picture as uploaded is in the cache, a local one with its file's stamp.
   * Null when the archive cannot serve it.
   */
  private async storable(candidate: Candidate): Promise<AlbumCover | null> {
    if (candidate.image !== null) {
      const original = await this.images.coverArtImage({ image: candidate.image })
      return original === null ? null : candidate.cover
    }
    return this.covers.stamped(candidate.cover)
  }

  private wear({ albumId, libraryId, cover, pick }: WearProps): void {
    this.store.pickCover({ id: albumId, cover, pick })
    this.events.libraryChanged(libraryId)
  }

  /**
   * Wears an option by its key, as an owner's choice that nothing replaces,
   * or goes back to the automatic pick for null: the best cover there is
   * now, which a later rematch may better, or the cover as it stands when
   * none is clean.
   */
  async choose({ albumId, key }: ChooseProps): Promise<CoverChoice> {
    const state = this.store.coverState(albumId)
    if (state === null) return COVER_CHOICES.noAlbum
    const { libraryId } = state
    const candidates = this.registry.get(albumId) ?? (await this.remembered({ albumId, state }))
    const candidate =
      key === null
        ? bestCoverOf(candidates)
        : (candidates.find((option) => option.key === key) ?? null)
    if (candidate === null && key !== null) return COVER_CHOICES.noOption
    if (candidate === null) {
      // None is clean: the cover stays as it stands, a scan's to replace again.
      this.store.setPick({ id: albumId, pick: COVER_PICKS.auto })
      this.events.libraryChanged(libraryId)
      return COVER_CHOICES.chosen
    }
    const cover = await this.storable(candidate)
    if (cover === null) return COVER_CHOICES.unavailable
    const pick = key === null ? COVER_PICKS.best : COVER_PICKS.chosen
    this.wear({ albumId, libraryId, cover, pick })
    return COVER_CHOICES.chosen
  }

  /**
   * Gives an album the best cover there is for it, unless an owner chose
   * its cover. MusicBrainz or the archive being away fails the album
   * rather than picking from half a list.
   */
  async rematch(albumId: number): Promise<CoverRematchOutcome> {
    const before = this.store.coverState(albumId)
    if (before === null || before.pick === COVER_PICKS.chosen) return COVER_REMATCHES.chosen
    const best = bestCoverOf(await this.build({ albumId, state: before, isLenient: false }))
    if (best === null) return COVER_REMATCHES.noneClean
    const cover = wears({ state: before, cover: best.cover }) ? null : await this.storable(best)
    // The archive took its time: a cover an owner chose meanwhile is theirs, and nothing is waited for from here on.
    const state = this.store.coverState(albumId)
    if (state === null || state.pick === COVER_PICKS.chosen) return COVER_REMATCHES.chosen
    if (wears({ state, cover: best.cover })) {
      // The best is the one worn: it is held from now on, so a scan does not trade it for a lesser picture.
      this.store.setPick({ id: albumId, pick: COVER_PICKS.best })
      return COVER_REMATCHES.kept
    }
    if (cover === null) return COVER_REMATCHES.kept
    this.wear({ albumId, libraryId: state.libraryId, cover, pick: COVER_PICKS.best })
    return COVER_REMATCHES.changed
  }

  // The cached file of an option an owner was shown, at a poster's width; null for a key not listed lately.
  async previewPath({ albumId, key }: PreviewProps): Promise<string | null> {
    const candidate = this.registry.get(albumId)?.find((option) => option.key === key)
    if (candidate === undefined) return null
    if (candidate.image !== null) {
      return this.images.coverArtImage({ image: candidate.image, isPreview: true })
    }
    const source = this.covers.localPathOf(candidate.cover)
    return source === null
      ? null
      : this.images.album({ albumId, source, width: POSTER_OWN_WIDTH, isPreview: true })
  }
}
