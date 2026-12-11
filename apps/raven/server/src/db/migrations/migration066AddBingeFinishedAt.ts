/**
 * When an account watched the last episode of a show it was binging. Such a
 * show leaves the list for the account's binge history, and no longer counts
 * toward how many it can binge at once.
 */
export const MIGRATION_066 = `
  ALTER TABLE binge_shows ADD COLUMN finished_at TEXT;
  `
