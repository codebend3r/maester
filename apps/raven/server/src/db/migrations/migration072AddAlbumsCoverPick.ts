/**
 * How an album came by its cover. `auto` is the cover its files gave it,
 * which a later scan may replace; `best` is the one a rematch of covers
 * picked, which a scan leaves alone and the next rematch may better;
 * `chosen` is the one an owner picked by hand, which nothing replaces.
 * `cover_art_sizes` remembers the pixel size of each Cover Art Archive
 * picture once it has been read, as the archive's listing gives none.
 */
export const MIGRATION_072 = `
  ALTER TABLE albums ADD COLUMN cover_pick TEXT NOT NULL DEFAULT 'auto';
  CREATE TABLE cover_art_sizes (
    release_mbid TEXT NOT NULL,
    image_id TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    PRIMARY KEY (release_mbid, image_id)
  ) WITHOUT ROWID;
  `
