/**
 * The library whose copy of a show the admin chose to showcase in home's
 * hero, where more than one library holds the show. Null shows it from the
 * first library holding it, and so does a chosen library once it is gone.
 */
export const MIGRATION_070 = `
  ALTER TABLE hero_curation
    ADD COLUMN library_id INTEGER REFERENCES libraries (id) ON DELETE SET NULL;
  `
