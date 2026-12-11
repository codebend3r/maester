/**
 * The file of a movie the admin chose to showcase in home's hero, where the
 * movie has more than one quality. Null shows its best file, and so does a
 * chosen file once it is gone.
 */
export const MIGRATION_069 = `
  ALTER TABLE hero_curation
    ADD COLUMN media_id INTEGER REFERENCES media (id) ON DELETE SET NULL;
  `
