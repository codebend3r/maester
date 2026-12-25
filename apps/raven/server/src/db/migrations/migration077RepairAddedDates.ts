/**
 * Puts back when each video was added. A scan whose share dropped partway took every folder it
 * could not read for deleted, and the next one added them again as new, thousands of old films
 * and episodes at one instant, ahead of whatever really came last.
 *
 * Only a scan that adds `50` videos or more at once is looked at, and never a music library,
 * whose files often keep a date years older than the day they came. A video there dates from its
 * file, but never before the library's own first scan, which is when the files it already had
 * were added; a video whose file is newer than the date it has keeps that date. One that had not
 * changed since it was added still has not.
 */
export const MIGRATION_077 = `
  WITH firsts AS (
    SELECT library_id, MIN(added_at) AS at FROM media GROUP BY library_id
  ),
  batches AS (
    SELECT m.library_id, m.added_at FROM media m
      JOIN libraries l ON l.id = m.library_id
     WHERE l.kind NOT IN ('music', 'audiobooks')
     GROUP BY m.library_id, m.added_at HAVING COUNT(*) >= 50
  ),
  repaired AS (
    SELECT m.id, m.added_at AS was,
           MAX(f.at, strftime('%Y-%m-%dT%H:%M:%fZ', m.mtime_ms / 1000.0, 'unixepoch')) AS at
      FROM batches b
      JOIN media m ON m.library_id = b.library_id AND m.added_at = b.added_at
      JOIN firsts f ON f.library_id = m.library_id
  )
  UPDATE media
     SET added_at = repaired.at,
         changed_at = CASE WHEN changed_at = repaired.was THEN repaired.at ELSE changed_at END
    FROM repaired
   WHERE media.id = repaired.id AND repaired.at < repaired.was;
  `
