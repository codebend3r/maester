import { Inject, Injectable } from '@nestjs/common'
import { HERO_PICK_KINDS, type HeroPick } from '@raven/core'
import { DatabaseService } from '@/db/database'

type CurationRow = {
  item_id: number | null
  album_id: number | null
  media_id: number | null
  library_id: number | null
}

const pickOf = ({ item_id, album_id, media_id, library_id }: CurationRow): HeroPick[] => {
  if (item_id !== null)
    return [{ kind: HERO_PICK_KINDS.item, id: item_id, mediaId: media_id, libraryId: library_id }]
  return album_id === null ? [] : [{ kind: HERO_PICK_KINDS.album, id: album_id }]
}

type HeroRepositoryReplaceProps = { picks: readonly HeroPick[] }

// The admin's lineup for home's hero, in order: movies and shows by their item, a movie's chosen file or a show's chosen library with it, albums by their own id.
@Injectable()
export class HeroRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db
  }

  picks(): HeroPick[] {
    return this.db
      .prepare<[], CurationRow>(
        'SELECT item_id, album_id, media_id, library_id FROM hero_curation ORDER BY position',
      )
      .all()
      .flatMap(pickOf)
  }

  // Puts `picks` in place of the lineup, in their order; none clears it.
  replace({ picks }: HeroRepositoryReplaceProps): void {
    const insert = this.db.prepare(
      'INSERT INTO hero_curation (position, item_id, album_id, media_id, library_id) VALUES (?, ?, ?, ?, ?)',
    )
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM hero_curation').run()
      picks.forEach(({ kind, id, mediaId, libraryId }, index) =>
        insert.run(
          index + 1,
          kind === HERO_PICK_KINDS.item ? id : null,
          kind === HERO_PICK_KINDS.album ? id : null,
          kind === HERO_PICK_KINDS.item ? (mediaId ?? null) : null,
          kind === HERO_PICK_KINDS.item ? (libraryId ?? null) : null,
        ),
      )
    })()
  }
}
