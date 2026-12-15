import { Inject, Injectable } from '@nestjs/common'
import {
  ITEM_TYPES,
  type LibraryKind,
  MATCH_STATES,
  type MatchState,
  isMatchState,
  matchTypeFor,
} from '@raven/core'
import { DatabaseService } from '@/db/database'
import { BEST_FIRST, escapeLike } from '@/media/mediaSql'
import { namedAs } from '@/media/namedAs'
import { MetadataRepository } from '@/metadata/metadataRepository'
import type { LayoutRow, RelayoutPlan } from '@/scanner/layout'
import { enumColumn } from '@/db/enumColumn'

export const FIX_MATCH_KINDS = { none: 'none', notAMatch: 'not-a-match', tmdb: 'tmdb' } as const

// A Fix match kept for a place: none, "this is not a movie or show", or a TMDB id.
export type FixMatch =
  | { kind: typeof FIX_MATCH_KINDS.none }
  | { kind: typeof FIX_MATCH_KINDS.notAMatch }
  | { kind: typeof FIX_MATCH_KINDS.tmdb; tmdbId: string }

// What Fix match can keep for a place.
export type FixMatchChoice = Exclude<FixMatch, { kind: typeof FIX_MATCH_KINDS.none }>

// A file as matching sees it: its name, where it sits, and how matching went so far.
export type MatchFile = {
  id: number
  libraryId: number
  path: string
  fileName: string
  folder: string
  title: string
  year: number | null
  match: MatchState
}

type FileRow = {
  id: number
  library_id: number
  path: string
  file_name: string
  folder: string
  title: string
  year: number | null
  match: string
}

const SELECT_FILES =
  'SELECT m.id, m.library_id, m.path, m.file_name, m.folder, m.title, m.year, m.match FROM media m'

const toMatchFile = (row: FileRow): MatchFile => ({
  id: row.id,
  libraryId: row.library_id,
  path: row.path,
  fileName: row.file_name,
  folder: row.folder,
  title: row.title,
  year: row.year,
  match: enumColumn({ value: row.match, guard: isMatchState, unknownAs: MATCH_STATES.pending }),
})

type MatchFilesFilesProps = {
  where: string
  params: ReadonlyArray<string | number>
  order?: string
}

type MatchFilesRewriteNamesProps = {
  rows: ReadonlyArray<{ id: number; fileName: string; folder: string }>
  kind: LibraryKind
}

type MatchFilesInFolderProps = { libraryId: number; folder: string }

type MatchFilesUnderFolderProps = { libraryId: number; folder: string }

type MatchFilesFixMatchAtProps = { libraryId: number; place: string }

type MatchFilesSaveFixMatchProps = {
  libraryId: number
  place: string
  fix: FixMatchChoice
}

type MatchFilesSettleProps = {
  ids: readonly number[]
  itemIds: readonly number[]
  match: MatchState
}

type MatchFilesSetMatchProps = { ids: readonly number[]; match: MatchState }

type MatchFilesRenameProps = { libraryId: number; kind: LibraryKind }

type MatchFilesRetitleProps = { libraryId: number; kind: LibraryKind }

type MatchFilesApplyRelayoutProps = {
  libraryId: number
  kind: LibraryKind
  plan: RelayoutPlan
}

/**
 * The match queue: which files wait to be matched, the files that share a
 * place with one, the Fix match kept for a place, and how matching went.
 * Only metadata matching uses it.
 */
@Injectable()
export class MatchFiles {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
  ) {}

  private get db() {
    return this.database.db
  }

  private files({
    where,
    params,
    order = 'm.folder, m.file_name',
  }: MatchFilesFilesProps): MatchFile[] {
    return this.db
      .prepare<Array<string | number>, FileRow>(`${SELECT_FILES} WHERE ${where} ORDER BY ${order}`)
      .all(...params)
      .map(toMatchFile)
  }

  // Writes each file's name again as its library's type reads it.
  private rewriteNames({ rows, kind }: MatchFilesRewriteNamesProps): void {
    const update = this.db.prepare(
      'UPDATE media SET title = ?, year = ?, edition = ?, match = ? WHERE id = ?',
    )
    rows.forEach((row) => {
      const named = namedAs({ kind, fileName: row.fileName, folder: row.folder })
      update.run(named.title, named.year, named.edition, named.match, row.id)
    })
  }

  // The files with these ids, in the order asked; one that is gone is left out.
  byIds(ids: readonly number[]): MatchFile[] {
    if (ids.length === 0) return []
    const found = new Map(
      this.files({
        where: 'm.id IN (SELECT value FROM json_each(?))',
        params: [JSON.stringify(ids)],
      }).map((file) => [file.id, file]),
    )
    return ids.flatMap((id) => found.get(id) ?? [])
  }

  byId(id: number): MatchFile | null {
    return this.byIds([id])[0] ?? null
  }

  // Every file that is an item, in any library, best first.
  forItem(itemId: number): MatchFile[] {
    return this.files({
      where: 'm.id IN (SELECT media_id FROM media_items WHERE item_id = ?)',
      params: [itemId],
      order: BEST_FIRST,
    })
  }

  // Every file linked to the item or to anything under it, in any library, best first.
  under(itemId: number): MatchFile[] {
    const ids = this.metadata.mediaUnder(itemId)
    if (ids.length === 0) return []
    return this.files({
      where: 'm.id IN (SELECT value FROM json_each(?))',
      params: [JSON.stringify(ids)],
      order: BEST_FIRST,
    })
  }

  // A library's files waiting to be matched, by place so a folder's files come together.
  pending(libraryId: number): MatchFile[] {
    return this.files({
      where: `m.library_id = ? AND m.match = '${MATCH_STATES.pending}'`,
      params: [libraryId],
    })
  }

  // A library's files no movie or show was found for, by place so a folder's files come together.
  unmatched(libraryId: number): MatchFile[] {
    return this.files({
      where: `m.library_id = ? AND m.match = '${MATCH_STATES.unmatched}'`,
      params: [libraryId],
    })
  }

  /**
   * A library's files matched by a search or by an id in a name or NFO, not
   * by a Fix match, by place as `pending` gives them.
   */
  matched(libraryId: number): MatchFile[] {
    return this.files({
      where: `m.library_id = ? AND m.match = '${MATCH_STATES.matched}'`,
      params: [libraryId],
    })
  }

  // A library's files in `folder`, with their names, for the files sharing a place.
  inFolder({ libraryId, folder }: MatchFilesInFolderProps): MatchFile[] {
    return this.files({
      where: 'm.library_id = ? AND m.folder = ?',
      params: [libraryId, folder],
      order: 'm.file_name',
    })
  }

  // A library's files in `folder` and every folder under it: a show's, season folders included.
  underFolder({ libraryId, folder }: MatchFilesUnderFolderProps): MatchFile[] {
    return this.files({
      where: `m.library_id = ? AND (m.folder = ? OR m.folder LIKE ? ESCAPE '\\')`,
      params: [libraryId, folder, `${escapeLike(folder)}/%`],
    })
  }

  // The Fix match kept for a place in a library.
  fixMatchAt({ libraryId, place }: MatchFilesFixMatchAtProps): FixMatch {
    const row = this.db
      .prepare<[number, string], { tmdb_id: string | null }>(
        'SELECT tmdb_id FROM match_overrides WHERE library_id = ? AND place = ?',
      )
      .get(libraryId, place)
    if (!row) return { kind: FIX_MATCH_KINDS.none }
    return row.tmdb_id == null
      ? { kind: FIX_MATCH_KINDS.notAMatch }
      : { kind: FIX_MATCH_KINDS.tmdb, tmdbId: row.tmdb_id }
  }

  // Keeps a Fix match for a place, replacing the one it had.
  saveFixMatch({ libraryId, place, fix }: MatchFilesSaveFixMatchProps): void {
    this.db
      .prepare(
        `INSERT INTO match_overrides (library_id, place, tmdb_id) VALUES (?, ?, ?)
         ON CONFLICT (library_id, place) DO UPDATE SET tmdb_id = excluded.tmdb_id`,
      )
      .run(libraryId, place, fix.kind === FIX_MATCH_KINDS.tmdb ? fix.tmdbId : null)
  }

  // How many files wait to be matched in libraries of `kinds`.
  countPending(kinds: readonly LibraryKind[]): number {
    return (
      this.db
        .prepare<[string], { count: number }>(
          `SELECT COUNT(*) AS count FROM media m JOIN libraries l ON l.id = m.library_id
            WHERE m.match = '${MATCH_STATES.pending}' AND l.kind IN (SELECT value FROM json_each(?))`,
        )
        .get(JSON.stringify(kinds))?.count ?? 0
    )
  }

  // Links files to their items, or to none, and records how matching went, together.
  settle({ ids, itemIds, match }: MatchFilesSettleProps): void {
    this.db.transaction(() => {
      if (itemIds.length === 0) this.metadata.unlink(ids)
      else this.metadata.link({ mediaIds: ids, itemIds })
      this.setMatch({ ids, match })
    })()
  }

  // Starts files' matching over: their links go and they wait to be matched again.
  reset(ids: readonly number[]): void {
    this.db.transaction(() => {
      this.metadata.unlink(ids)
      this.setMatch({ ids, match: MATCH_STATES.pending })
    })()
  }

  /**
   * Removes an item TMDB no longer has, and puts its files back: to pending,
   * or to unmatched where a Fix match pointed at it, in one go. The
   * libraries they are in, for another pass.
   */
  forgetItem(itemId: number): number[] {
    return this.db.transaction(() => {
      const files = this.byIds(this.metadata.mediaUnder(itemId))
      this.metadata.remove(itemId)
      const manual = files
        .filter((file) => file.match === MATCH_STATES.manual)
        .map((file) => file.id)
      const automatic = files
        .filter((file) => file.match !== MATCH_STATES.manual)
        .map((file) => file.id)
      this.setMatch({ ids: manual, match: MATCH_STATES.unmatched })
      this.setMatch({ ids: automatic, match: MATCH_STATES.pending })
      return [...new Set(files.map((file) => file.libraryId))]
    })()
  }

  setMatch({ ids, match }: MatchFilesSetMatchProps): void {
    this.db
      .prepare('UPDATE media SET match = ? WHERE id IN (SELECT value FROM json_each(?))')
      .run(match, JSON.stringify(ids))
  }

  /**
   * Reads every file's name again for the library's type, and starts its
   * matching over: links go, and files are pending, or off in a library that
   * is not matched. Run when a library's type changes how its files are read.
   */
  rename({ libraryId, kind }: MatchFilesRenameProps): void {
    const rows = this.files({ where: 'm.library_id = ?', params: [libraryId] })
    this.db.transaction(() => {
      this.metadata.unlink(rows.map((row) => row.id))
      this.rewriteNames({ rows, kind })
    })()
  }

  /**
   * Reads names again without touching matches, for files indexed before
   * names were parsed. Only titles and years the parser now reads change.
   */
  retitle({ libraryId, kind }: MatchFilesRetitleProps): void {
    const rows = this.pending(libraryId)
    this.db.transaction(() => this.rewriteNames({ rows, kind }))()
  }

  /**
   * Puts a library's unmatched files back in the queue, for another search;
   * Fix match choices and extras stay. How many went back.
   */
  retryUnmatched(libraryId: number): number {
    return Number(
      this.db
        .prepare<[number]>(
          `UPDATE media SET match = '${MATCH_STATES.pending}' WHERE library_id = ? AND match = '${MATCH_STATES.unmatched}'`,
        )
        .run(libraryId).changes,
    )
  }

  // Every file of a library with where it sits, for reading its place again.
  layoutRows(libraryId: number): LayoutRow[] {
    return this.db
      .prepare<[number], { id: number; path: string; folder: string; file_name: string }>(
        'SELECT id, path, folder, file_name FROM media WHERE library_id = ? ORDER BY id',
      )
      .all(libraryId)
      .map((row) => ({ id: row.id, path: row.path, folder: row.folder, fileName: row.file_name }))
  }

  // The places a library keeps Fix matches under.
  overridePlaces(libraryId: number): string[] {
    return this.db
      .prepare<[number], { place: string }>(
        'SELECT place FROM match_overrides WHERE library_id = ?',
      )
      .all(libraryId)
      .map((row) => row.place)
  }

  /**
   * Writes a relayout in one go. A TV library's moved files are regrouped,
   * so they lose their links and wait to be matched again; a movie keeps
   * its match unless its new folder reads its name as another title than its
   * old folder did. Fix matches move with their place, or go.
   */
  applyRelayout({ libraryId, kind, plan }: MatchFilesApplyRelayoutProps): void {
    const setFolder = this.db.prepare('UPDATE media SET folder = ? WHERE id = ?')
    const readFix = this.db.prepare<[number, string], { tmdb_id: string | null }>(
      'SELECT tmdb_id FROM match_overrides WHERE library_id = ? AND place = ?',
    )
    const dropFix = this.db.prepare(
      'DELETE FROM match_overrides WHERE library_id = ? AND place = ?',
    )
    /**
     * The plan never lands two Fix matches on one place; were it to, the one
     * already there would win rather than the relayout, and so the boot, fail.
     */
    const addFix = this.db.prepare(
      `INSERT INTO match_overrides (library_id, place, tmdb_id) VALUES (?, ?, ?)
       ON CONFLICT (library_id, place) DO NOTHING`,
    )
    this.db.transaction(() => {
      const folders = new Map(plan.moves.map((move) => [move.id, move.folder]))
      const moved = this.byIds(plan.moves.map((move) => move.id)).flatMap((file) => {
        const folder = folders.get(file.id)
        return folder == null
          ? []
          : [{ id: file.id, fileName: file.fileName, was: file.folder, folder }]
      })
      plan.moves.forEach((move) => setFolder.run(move.folder, move.id))
      /**
       * Compared with the name as the old folder reads it, not the stored
       * title, which may predate the parser and would rematch for no reason.
       */
      const regrouped =
        matchTypeFor(kind) === ITEM_TYPES.show
          ? moved
          : moved.filter((file) => {
              const before = namedAs({ kind, fileName: file.fileName, folder: file.was })
              const after = namedAs({ kind, fileName: file.fileName, folder: file.folder })
              return (
                before.title !== after.title ||
                before.year !== after.year ||
                before.edition !== after.edition ||
                before.match !== after.match
              )
            })
      this.metadata.unlink(regrouped.map((file) => file.id))
      this.rewriteNames({ rows: regrouped, kind })
      /**
       * Every Fix match that leaves its place is read, then all are cleared
       * before any lands, so one moving into a place another leaves never
       * meets it, whatever order they come in.
       */
      const landing = plan.overrides.flatMap(({ from, to }) => {
        const fix = to == null ? undefined : readFix.get(libraryId, from)
        return to == null || fix == null ? [] : [{ to, tmdbId: fix.tmdb_id }]
      })
      plan.overrides.forEach(({ from }) => dropFix.run(libraryId, from))
      landing.forEach(({ to, tmdbId }) => addFix.run(libraryId, to, tmdbId))
    })()
  }
}
