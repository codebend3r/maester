/**
 * The admin's lineup for home's hero, in order: a movie or show by its item,
 * or an album. With none, the hero shows each included library's newest
 * release. The movies and shows picked before carry over in their picked order.
 */
export const MIGRATION_063 = `
  CREATE TABLE hero_curation (
    position INTEGER PRIMARY KEY,
    item_id INTEGER REFERENCES items (id) ON DELETE CASCADE,
    album_id INTEGER REFERENCES albums (id) ON DELETE CASCADE,
    CHECK ((item_id IS NULL) <> (album_id IS NULL))
  );
  INSERT INTO hero_curation (position, item_id)
    SELECT ROW_NUMBER() OVER (ORDER BY picked_at, item_id), item_id FROM hero_picks;
  DROP TABLE hero_picks;
  `
