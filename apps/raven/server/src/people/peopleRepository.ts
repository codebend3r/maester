import { Inject, Injectable } from '@nestjs/common'
import {
  type Credit,
  type CreditJob,
  isCreditJob,
  isMatchItemType,
  isNumber,
  ITEM_TYPES,
  listOf,
  type PersonDetails,
  type PersonProfile,
} from '@raven/core'
import type Sqlite from 'better-sqlite3'
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import { groupBy } from '@/groupBy'
import { parseJsonAs } from '@/db/json'
import { under } from '@/media/mediaSql'
import { PictureVersions } from '@/metadata/pictureVersions'
import type { FetchedCredit, FetchedPerson, FetchedPersonCredit } from '@/metadata/tmdbShapes'
import { foldForSearch, holdsWords, searchWordsOf } from '@/search/searchWords'

const DAY_MS = 24 * 60 * 60 * 1000

// A person whose filmography was fetched this recently keeps their id with no credits left.
const FILMOGRAPHY_KEPT_DAYS = 180

// One of a person's TMDB credits as stored, with Raven's item for its title.
export type FilmographyRow = Pick<
  FetchedPersonCredit,
  | 'type'
  | 'tmdbId'
  | 'title'
  | 'released'
  | 'poster'
  | 'genreIds'
  | 'department'
  | 'role'
  | 'episodes'
> & {
  // The movie or show of that type and TMDB id, whether or not a file of it is on disk.
  itemId: number | null
}

// A person's TMDB id, name and photo, what TMDB says of them, and when their filmography was fetched.
export type StoredProfile = {
  tmdbId: string
  name: string
  photoVersion: string | null
  // Null until a filmography has been fetched.
  profile: PersonProfile | null
  fetchedAt: string | null
}

type ProfileRow = {
  tmdb_id: string
  name: string
  photo: string | null
  imdb_id: string | null
  birthday: string | null
  deathday: string | null
  place_of_birth: string | null
  biography: string | null
  known_for: string | null
  filmography_fetched_at: string | null
}

type CreditRow = {
  type: string
  tmdb_id: string
  title: string
  released: string | null
  poster: string | null
  genre_ids: string
  department: string
  role: string | null
  episodes: number | null
  item_id: number | null
}

const isGenreIds = listOf(isNumber)

// A credit on a movie or show Raven holds, with the title's TMDB id and date, which only the server reads.
export type LocalCredit = PersonDetails['credits'][number] & {
  tmdbId: string
  released: string | null
}

/**
 * A person as Raven's own credits know them, each credit by the item it is
 * on; what TMDB says of them is `profile`'s.
 */
export type StoredPerson = Pick<PersonDetails, 'id' | 'tmdbId' | 'name' | 'photoVersion'> & {
  credits: CreditOnDisk[]
}

// A credited person as `people` keeps them, by the id Raven knows them by, and their place in the credits.
export type SavedCredit = { credit: FetchedCredit; personId: number; position: number }

type PersonRow = { id: number; tmdb_id: string; name: string; photo: string | null }

type CreditOnDiskRow = {
  person_id: number
  item_id: number
  tmdb_id: string
  released: string | null
  job: string
  role: string | null
}

// A credit on a title on disk whose job the contract knows.
export type CreditOnDisk = Omit<CreditOnDiskRow, 'job'> & { job: CreditJob }

// A person's credit on a movie or show on disk, as a search by name reads it.
export type NamedCredit = { itemId: number; job: CreditJob }

// A person whose name a search matched, with their credits on movies and shows on disk, newest first.
export type NamedPerson = {
  id: number
  name: string
  photoVersion: string | null
  // Whether the search is their whole name, accents and case aside.
  isExact: boolean
  credits: readonly NamedCredit[]
}

// A person's name, folded as a search is.
type FoldedName = { id: number; text: string }

// How many name searches are remembered: what is typed into the box, and typed again.
const SEARCHES_KEPT = 200

// People's ids as the JSON list a statement reads them from.
const idsOf = (people: readonly FoldedName[]): string => JSON.stringify(people.map(({ id }) => id))

type PeopleRepositoryNamedProps = {
  search: string
  limit: number
}

type PeopleRepositorySaveFilmographyProps = {
  personId: number
  tmdbId: string
  person: FetchedPerson
  at: string
}

// A person's page as TMDB describes it: who they are, and everything they are credited on.
@Injectable()
export class PeopleRepository {
  private readonly searches: CatalogMemo<readonly NamedPerson[]>
  private readonly names: CatalogMemo<readonly FoldedName[]>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PictureVersions) private readonly pictureVersions: PictureVersions,
  ) {
    this.searches = new CatalogMemo({ catalog: database.catalog, maxEntries: SEARCHES_KEPT })
    this.names = new CatalogMemo({ catalog: database.catalog, maxEntries: 1 })
  }

  private get db(): Sqlite.Database {
    return this.database.db
  }

  // A person's page: the movies and shows on disk they are credited on, newest first.
  person(id: number): StoredPerson | null {
    const row = this.db
      .prepare<[number], PersonRow>('SELECT id, tmdb_id, name, photo FROM people WHERE id = ?')
      .get(id)
    if (!row) return null
    return {
      id: row.id,
      tmdbId: row.tmdb_id,
      name: row.name,
      photoVersion: this.pictureVersions.photo({ id: row.id, photo: row.photo }),
      credits: this.creditsOnDisk([id]),
    }
  }

  // These people's credits on movies and shows a file of is on disk, newest first.
  private creditsOnDisk(personIds: readonly number[]): CreditOnDisk[] {
    const people = JSON.stringify(personIds)
    return this.db
      .prepare<[string, string], CreditOnDiskRow>(
        `WITH RECURSIVE ${under('SELECT item_id, item_id FROM credits WHERE person_id IN (SELECT value FROM json_each(?))')}
         SELECT c.person_id, c.item_id, i.tmdb_id, i.released, c.job, c.role
           FROM credits c JOIN items i ON i.id = c.item_id
          WHERE c.person_id IN (SELECT value FROM json_each(?))
            AND i.type IN ('${ITEM_TYPES.movie}', '${ITEM_TYPES.show}')
            AND c.item_id IN (SELECT u.root FROM under u JOIN media_items mi ON mi.item_id = u.id)
          ORDER BY i.released DESC, i.title`,
      )
      .all(people, people)
      .flatMap((row) => (isCreditJob(row.job) ? [{ ...row, job: row.job }] : []))
  }

  /**
   * Credits as TMDB gave them for a title no library holds, each person kept
   * in Raven's people under their TMDB id, so their photo and page work as a
   * library title's cast does.
   */
  creditsOf(credits: readonly FetchedCredit[]): Credit[] {
    return this.savePeople(credits).map(({ credit, personId }) => ({
      personId,
      name: credit.name,
      job: credit.job,
      role: credit.role,
      photoVersion: this.pictureVersions.photo({ id: personId, photo: credit.photo }),
    }))
  }

  /**
   * Keeps each credited person in `people` under their TMDB id, with the name and photo TMDB
   * gives now, in one transaction, and answers each credit with the id Raven knows them by.
   */
  savePeople(credits: readonly FetchedCredit[]): SavedCredit[] {
    const person = this.db.prepare<[string, string, string | null], { id: number }>(
      `INSERT INTO people (tmdb_id, name, photo) VALUES (?, ?, ?)
       ON CONFLICT (tmdb_id) DO UPDATE SET name = excluded.name, photo = excluded.photo
       RETURNING id`,
    )
    return this.db.transaction(() =>
      credits.flatMap((credit, position) => {
        const stored = person.get(credit.tmdbId, credit.name, credit.photo)
        return stored ? [{ credit, personId: stored.id, position }] : []
      }),
    )()
  }

  /**
   * Removes people left with no credits, but for those whose filmography was
   * fetched in the last 180 days, so a person someone looked at keeps their page.
   */
  sweep(): void {
    this.db
      .prepare<[string]>(
        `DELETE FROM people WHERE id NOT IN (SELECT person_id FROM credits)
           AND (filmography_fetched_at IS NULL OR filmography_fetched_at < ?)`,
      )
      .run(new Date(Date.now() - FILMOGRAPHY_KEPT_DAYS * DAY_MS).toISOString())
  }

  // A person's photo path on TMDB, or null.
  photo(personId: number): string | null {
    return (
      this.db
        .prepare<[number], { photo: string | null }>('SELECT photo FROM people WHERE id = ?')
        .get(personId)?.photo ?? null
    )
  }

  // Null for an id that names no one.
  profile(personId: number): StoredProfile | null {
    const row = this.db
      .prepare<[number], ProfileRow>(
        `SELECT tmdb_id, name, photo, imdb_id, birthday, deathday, place_of_birth, biography,
                known_for, filmography_fetched_at
           FROM people WHERE id = ?`,
      )
      .get(personId)
    if (!row) return null
    return {
      tmdbId: row.tmdb_id,
      name: row.name,
      photoVersion: this.pictureVersions.photo({ id: personId, photo: row.photo }),
      fetchedAt: row.filmography_fetched_at,
      profile:
        row.filmography_fetched_at == null
          ? null
          : {
              imdbId: row.imdb_id,
              birthday: row.birthday,
              deathday: row.deathday,
              placeOfBirth: row.place_of_birth,
              biography: row.biography,
              knownFor: row.known_for,
            },
    }
  }

  /**
   * People whose name holds every word of `search`, accents and case aside:
   * one named exactly that first, then whoever is credited on the most of
   * Raven's titles. Remembered until the libraries change, since weighing
   * everyone whose name holds a letter or two reads most credits there are.
   */
  named({ search, limit }: PeopleRepositoryNamedProps): readonly NamedPerson[] {
    return this.searches.of({
      key: `${limit}.${foldForSearch(search)}`,
      read: () => this.readNamed({ search, limit }),
    })
  }

  // Everyone's name, folded once and searched in memory: folding a big library's 170,000 names is most of a search.
  private foldedNames(): readonly FoldedName[] {
    return this.names.of({
      key: '',
      read: () =>
        this.db
          .prepare<[], { id: number; name: string }>('SELECT id, name FROM people')
          .all()
          .map(({ id, name }) => ({ id, text: foldForSearch(name) })),
    })
  }

  private readNamed({ search, limit }: PeopleRepositoryNamedProps): NamedPerson[] {
    const words = searchWordsOf(search)
    if (words.length === 0) return []
    const wanted = foldForSearch(search)
    const found = this.foldedNames().filter(({ text }) => holdsWords({ text, words }))
    const exact = found.filter(({ text }) => text === wanted)
    const people = this.db
      .prepare<
        { found: string; exact: string; limit: number },
        { id: number; name: string; photo: string | null; is_exact: number }
      >(
        `SELECT p.id, p.name, p.photo,
                p.id IN (SELECT value FROM json_each(@exact)) AS is_exact
           FROM people p
          WHERE p.id IN (SELECT value FROM json_each(@found))
          ORDER BY is_exact DESC,
                   (SELECT COUNT(*) FROM credits c WHERE c.person_id = p.id) DESC,
                   p.name
          LIMIT @limit`,
      )
      .all({ found: idsOf(found), exact: idsOf(exact), limit })
    const credits = groupBy({
      items: this.creditsOnDisk(people.map(({ id }) => id)),
      key: (credit) => credit.person_id,
    })
    return people.map((row) => ({
      id: row.id,
      name: row.name,
      photoVersion: this.pictureVersions.photo({ id: row.id, photo: row.photo }),
      isExact: row.is_exact === 1,
      credits: (credits.get(row.id) ?? []).map(({ item_id, job }) => ({ itemId: item_id, job })),
    }))
  }

  /**
   * Puts what TMDB says of a person in place of what it said before, credits
   * and all. `tmdbId` is the one the fetch asked for.
   */
  saveFilmography({ personId, tmdbId, person, at }: PeopleRepositorySaveFilmographyProps): void {
    this.db.transaction(() => {
      const updated = this.db
        .prepare(
          `UPDATE people
              SET name = @name, photo = @photo, imdb_id = @imdbId, birthday = @birthday,
                  deathday = @deathday, place_of_birth = @placeOfBirth, biography = @biography,
                  known_for = @knownFor, filmography_fetched_at = @at
            WHERE id = @personId AND tmdb_id = @tmdbId`,
        )
        .run({
          personId,
          tmdbId,
          at,
          name: person.name,
          photo: person.photo,
          imdbId: person.imdbId,
          birthday: person.birthday,
          deathday: person.deathday,
          placeOfBirth: person.placeOfBirth,
          biography: person.biography,
          knownFor: person.knownFor,
        })
      /**
       * A person cleared up while TMDB was answering has no row to hang credits
       * on, and their id may since have gone to someone else.
       */
      if (updated.changes === 0) return
      this.db.prepare('DELETE FROM person_credits WHERE person_id = ?').run(personId)
      const insert = this.db.prepare(
        `INSERT INTO person_credits (person_id, credit_id, type, tmdb_id, title, released, poster,
                                     genre_ids, department, role, episodes, position)
         VALUES (@personId, @creditId, @type, @tmdbId, @title, @released, @poster,
                 @genreIds, @department, @role, @episodes, @position)`,
      )
      person.credits.forEach((credit) =>
        insert.run({ ...credit, personId, genreIds: JSON.stringify(credit.genreIds) }),
      )
    })()
  }

  // A person's TMDB credits in TMDB's order, each with the item Raven keeps for its title.
  filmographyRows(personId: number): FilmographyRow[] {
    return this.db
      .prepare<[number], CreditRow>(
        `SELECT pc.type, pc.tmdb_id, pc.title, pc.released, pc.poster, pc.genre_ids,
                pc.department, pc.role, pc.episodes, i.id AS item_id
           FROM person_credits pc
           LEFT JOIN items i ON i.type = pc.type AND i.tmdb_id = pc.tmdb_id
          WHERE pc.person_id = ?
          ORDER BY pc.position`,
      )
      .all(personId)
      .flatMap((row): FilmographyRow[] =>
        isMatchItemType(row.type)
          ? [
              {
                type: row.type,
                tmdbId: row.tmdb_id,
                title: row.title,
                released: row.released,
                poster: row.poster,
                genreIds: parseJsonAs({ json: row.genre_ids, guard: isGenreIds }) ?? [],
                department: row.department,
                role: row.role,
                episodes: row.episodes,
                itemId: row.item_id,
              },
            ]
          : [],
      )
  }
}
