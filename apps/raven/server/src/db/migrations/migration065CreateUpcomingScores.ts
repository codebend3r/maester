/**
 * The Metascores of Requests' titles that are out, by TMDB id: `imdb_id` is
 * the id OMDb is asked by, null when TMDB has none or it was not needed;
 * `metacritic` is the score out of 100, null while MDBList and OMDb have
 * none; `checked_at` is when a source (or TMDB, for a movie with no IMDb id)
 * was last asked, so each is asked again only once it is due.
 */
export const MIGRATION_065 = `
  CREATE TABLE upcoming_scores (
    type TEXT NOT NULL CHECK (type IN ('movie', 'show')),
    tmdb_id TEXT NOT NULL,
    imdb_id TEXT,
    metacritic INTEGER,
    checked_at TEXT NOT NULL,
    PRIMARY KEY (type, tmdb_id)
  ) WITHOUT ROWID;
  `
