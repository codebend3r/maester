/**
 * Each account's request cart: the titles it means to request, in the order
 * it wants them requested (`position`, smallest first), with what a page
 * needs to show each without asking TMDB again. And the members the owner
 * gave a daily budget apart from `REQUEST_DAILY_LIMIT`.
 */
export const MIGRATION_078 = `
  CREATE TABLE request_carts (
    account_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('movie', 'show')),
    tmdb_id TEXT NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL,
    released TEXT,
    poster TEXT,
    position INTEGER NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (account_id, type, tmdb_id)
  ) WITHOUT ROWID;
  CREATE INDEX request_carts_order ON request_carts (account_id, position);
  CREATE TABLE request_limits (
    account_id TEXT PRIMARY KEY,
    daily_limit INTEGER NOT NULL CHECK (daily_limit >= 0)
  ) WITHOUT ROWID;
  `
