/**
 * Letterboxd's average takes the Tomatometer's place: the Tomatometer scores
 * go, a library that led with them leads with Metacritic, and MDBList, the
 * one source of Letterboxd's, is asked again for every title it has answered.
 * The release still draining reads the scores it knows and skips the rest.
 */
export const MIGRATION_067 = `
  DELETE FROM ratings WHERE source = 'rottenTomatoes';
  UPDATE libraries SET ratings_source = 'metacritic' WHERE ratings_source = 'rottenTomatoes';
  UPDATE items SET mdblist_fetched_at = NULL WHERE mdblist_fetched_at IS NOT NULL;
  `
