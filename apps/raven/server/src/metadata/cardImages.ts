import { ITEM_IMAGE_KINDS, ITEM_TYPES, type ItemImageKind } from '@raven/core'
import type Sqlite from 'better-sqlite3'
import type { DatabaseService } from '@/db/database'
import type { PictureVersions } from '@/metadata/pictureVersions'

/**
 * Where a split movie's card gets a cover of its own: `chosen` is the TMDB
 * path Edit images picked for that card, and `card` the poster found beside
 * the card's own files. The chosen one wins.
 */
export const CARD_IMAGE_SOURCES = { chosen: 'chosen', card: 'card' } as const

type CardImageSource = (typeof CARD_IMAGE_SOURCES)[keyof typeof CARD_IMAGE_SOURCES]

// A card's own cover: where it comes from, and its TMDB path or its file's path.
export type CardImage = { source: CardImageSource; ref: string }

// One card of a split movie: the library it is in, the movie, and the `media.split` its files share.
export type CardPlace = { libraryId: number; itemId: number; card: string }

// A cover found beside one card's own files.
export type CardPicture = { libraryId: number; card: string; ref: string }

// Only a poster is a card's own; a backdrop and a logo stay the title's.
const KIND = ITEM_IMAGE_KINDS.poster

type CardOfKindProps = { card: CardPlace | null; kind: ItemImageKind }

// The card whose own `kind` picture is asked for: null for a backdrop or a logo, which stay the title's.
export const cardOfKind = ({ card, kind }: CardOfKindProps): CardPlace | null =>
  kind === KIND ? card : null

type ForgetCardImagesProps = { db: Sqlite.Database; itemId: number; libraryId: number }

// Forgets every cover the cards of an item hold in one library, as its files go back on one card.
export const forgetCardImages = ({ db, itemId, libraryId }: ForgetCardImagesProps): void => {
  db.prepare('DELETE FROM card_images WHERE item_id = ? AND library_id = ?').run(itemId, libraryId)
}

// A card as one comparable key.
export const cardKeyOf = ({ libraryId, itemId, card }: CardPlace): string =>
  `${libraryId}|${itemId}|${card}`

type CardRow = { library_id: number; item_id: number; card: string; source: string; ref: string }

const isCardSource = (source: string): source is CardImageSource =>
  Object.values(CARD_IMAGE_SOURCES).some((known) => known === source)

const toCardImage = (row: Pick<CardRow, 'source' | 'ref'>): CardImage[] =>
  isCardSource(row.source) ? [{ source: row.source, ref: row.ref }] : []

type CardImagesFromProps = CardPlace & { source: CardImageSource }

type CardImagesChooseProps = CardPlace & { ref: string | null }

type CardImagesReplaceBesideProps = { itemId: number; pictures: readonly CardPicture[] }

type CardImagesPlaceOfProps = { itemId: number; mediaId: number }

type CardImagesProps = { database: DatabaseService; pictureVersions: PictureVersions }

/**
 * The covers split movies' cards hold of their own, in `card_images`. A
 * card with none shows its title's poster, which the callers fall back to.
 */
export class CardImages {
  private readonly database: DatabaseService
  private readonly pictureVersions: PictureVersions

  constructor({ database, pictureVersions }: CardImagesProps) {
    this.database = database
    this.pictureVersions = pictureVersions
  }

  private get db(): Sqlite.Database {
    return this.database.db
  }

  /**
   * The cover each of `cards` shows of its own, the chosen one before the
   * one beside its files, by `cardKeyOf`; a card with neither is left out.
   * One statement however many cards.
   */
  images(cards: readonly CardPlace[]): Map<string, CardImage> {
    if (cards.length === 0) return new Map()
    const wanted = new Set(cards.map(cardKeyOf))
    const rows = this.db
      .prepare<{ ids: string; kind: string; chosen: string }, CardRow>(
        `SELECT library_id, item_id, card, source, ref FROM card_images
          WHERE item_id IN (SELECT value FROM json_each(@ids)) AND kind = @kind
          ORDER BY item_id, library_id, card, CASE source WHEN @chosen THEN 0 ELSE 1 END`,
      )
      .all({
        ids: JSON.stringify([...new Set(cards.map((card) => card.itemId))]),
        kind: KIND,
        chosen: CARD_IMAGE_SOURCES.chosen,
      })
    return rows.reduce((found, row) => {
      const key = cardKeyOf({ libraryId: row.library_id, itemId: row.item_id, card: row.card })
      const [image] = toCardImage(row)
      return image == null || found.has(key) || !wanted.has(key) ? found : found.set(key, image)
    }, new Map<string, CardImage>())
  }

  // The version of the cover each of `cards` shows of its own, by `cardKeyOf`.
  versions(cards: readonly CardPlace[]): Map<string, string> {
    const images = this.images(cards)
    return new Map(
      cards.flatMap((card): Array<[string, string]> => {
        const key = cardKeyOf(card)
        const image = images.get(key)
        return image == null
          ? []
          : [[key, this.pictureVersions.item({ id: card.itemId, kind: KIND, ...image })]]
      }),
    )
  }

  // The cover one card shows of its own, or null for a card with none.
  image(card: CardPlace): CardImage | null {
    return this.images([card]).get(cardKeyOf(card)) ?? null
  }

  // The cover of `source` a card holds, whatever it shows.
  imageFrom({ libraryId, itemId, card, source }: CardImagesFromProps): string | null {
    return (
      this.db
        .prepare<[number, number, string, string, string], { ref: string }>(
          `SELECT ref FROM card_images
            WHERE item_id = ? AND library_id = ? AND card = ? AND kind = ? AND source = ?`,
        )
        .get(itemId, libraryId, card, KIND, source)?.ref ?? null
    )
  }

  // Every cover any card of an item holds, so a picture's address finds the one it names.
  all(itemId: number): CardImage[] {
    return this.db
      .prepare<[number, string], Pick<CardRow, 'source' | 'ref'>>(
        `SELECT DISTINCT source, ref FROM card_images WHERE item_id = ? AND kind = ?`,
      )
      .all(itemId, KIND)
      .flatMap(toCardImage)
  }

  /**
   * Edit images, for one card: it shows TMDB's poster at `ref` from now on,
   * or, for null, the one beside its files, else its title's.
   */
  choose({ libraryId, itemId, card, ref }: CardImagesChooseProps): void {
    this.db.transaction(() => {
      this.db
        .prepare(
          `DELETE FROM card_images
            WHERE item_id = ? AND library_id = ? AND card = ? AND kind = ? AND source = ?`,
        )
        .run(itemId, libraryId, card, KIND, CARD_IMAGE_SOURCES.chosen)
      if (ref != null) {
        this.db
          .prepare(
            `INSERT INTO card_images (item_id, library_id, card, kind, source, ref)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(itemId, libraryId, card, KIND, CARD_IMAGE_SOURCES.chosen, ref)
      }
    })()
  }

  // Replaces the covers found beside an item's cards' files with `pictures`, the first for each card staying.
  replaceBeside({ itemId, pictures }: CardImagesReplaceBesideProps): void {
    this.db.transaction(() => {
      this.db
        .prepare('DELETE FROM card_images WHERE item_id = ? AND source = ?')
        .run(itemId, CARD_IMAGE_SOURCES.card)
      const insert = this.db.prepare(
        `INSERT OR IGNORE INTO card_images (item_id, library_id, card, kind, source, ref)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      pictures.forEach(({ libraryId, card, ref }) =>
        insert.run(itemId, libraryId, card, KIND, CARD_IMAGE_SOURCES.card, ref),
      )
    })()
  }

  // Removes the covers of cards no file sits on any more: joined, matched again or deleted.
  sweep(): void {
    this.db
      .prepare(
        `DELETE FROM card_images
          WHERE NOT EXISTS (
            SELECT 1 FROM media_items mi JOIN media m ON m.id = mi.media_id
             WHERE mi.item_id = card_images.item_id
               AND m.library_id = card_images.library_id
               AND m.split = card_images.card)`,
      )
      .run()
  }

  // The split card each of a movie's files sits on, by the file's id; a file on the movie's own card is left out.
  placesOf(itemId: number): Map<number, CardPlace> {
    return new Map(
      this.db
        .prepare<[string, number], { id: number; library_id: number; split: string }>(
          `SELECT m.id, m.library_id, m.split
             FROM media_items mi
             JOIN media m ON m.id = mi.media_id
             JOIN items i ON i.id = mi.item_id AND i.type = ?
            WHERE mi.item_id = ? AND m.split IS NOT NULL`,
        )
        .all(ITEM_TYPES.movie, itemId)
        .map((row) => [row.id, { libraryId: row.library_id, itemId, card: row.split }]),
    )
  }

  // The split card of `itemId` that file `mediaId` sits on; null for a file on the movie's own card, or not the movie's.
  placeOf({ itemId, mediaId }: CardImagesPlaceOfProps): CardPlace | null {
    return this.placesOf(itemId).get(mediaId) ?? null
  }
}
