/**
 * A split movie's card can show a cover of its own: the one Edit images
 * chose for that card (`chosen`, a TMDB path), else the poster found beside
 * that card's own files (`card`, a file's path). `card` is the files'
 * `media.split`, so a card that is joined back or matched again simply has
 * no row that names it.
 */
export const MIGRATION_071 = `
  CREATE TABLE card_images (
    item_id INTEGER NOT NULL REFERENCES items (id) ON DELETE CASCADE,
    library_id INTEGER NOT NULL REFERENCES libraries (id) ON DELETE CASCADE,
    card TEXT NOT NULL,
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    ref TEXT NOT NULL,
    PRIMARY KEY (item_id, library_id, card, kind, source)
  ) WITHOUT ROWID;
  CREATE INDEX card_images_library ON card_images (library_id);
  `
