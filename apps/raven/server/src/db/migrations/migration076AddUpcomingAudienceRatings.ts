/**
 * The audience scores of Requests' titles beside their Metascores: a JSON
 * list of what MDBList or OMDb gave from IMDb and Letterboxd, each out of
 * 10. Null for a title last asked about by a release that kept only the
 * Metascore, until it is next due.
 *
 * It only adds, so the last release still reads and writes the table while it drains.
 */
export const MIGRATION_076 = `
  ALTER TABLE upcoming_scores ADD COLUMN audience_ratings TEXT;
  `
