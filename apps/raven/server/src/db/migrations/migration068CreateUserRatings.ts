/**
 * The mark each account gives a title, a whole number from 0 to 100, kept
 * by account so every device it signs in on shows the same one.
 */
export const MIGRATION_068 = `
  CREATE TABLE user_ratings (
    account_id TEXT NOT NULL,
    item_id INTEGER NOT NULL REFERENCES items (id) ON DELETE CASCADE,
    value INTEGER NOT NULL CHECK (value BETWEEN 0 AND 100),
    rated_at TEXT NOT NULL,
    PRIMARY KEY (account_id, item_id)
  ) WITHOUT ROWID;
  CREATE INDEX user_ratings_item ON user_ratings (item_id);
  `
