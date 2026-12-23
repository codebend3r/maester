/**
 * Every network of a show and every production company of a movie, in TMDB's order, for browsing by
 * studio. A title stored before this starts with the one studio Raven kept of it, and learns the
 * rest from TMDB once, in the daily sweep; studios_checked marks the ones that have.
 */
export const MIGRATION_074 = `
  CREATE TABLE item_studios (
    item_id INTEGER NOT NULL REFERENCES items (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (item_id, position)
  ) WITHOUT ROWID;
  INSERT INTO item_studios (item_id, position, name)
    SELECT id, 0, studio FROM items
     WHERE type IN ('movie', 'show') AND studio IS NOT NULL AND TRIM(studio) <> '';
  ALTER TABLE items ADD COLUMN studios_checked INTEGER NOT NULL DEFAULT 0;
  `
