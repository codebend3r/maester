/**
 * Indexes that hold every column a walk of a whole library reads. A file's row carries its
 * tracks, chapters and keyframes as JSON, over half of the table, so a scan that read the rows
 * for four short columns read 98 MB for one library, off a hard disk, while every request waited.
 *
 * `media_library_files` serves the scan's index of a library and where its files sit. Whether a
 * file has tracks is kept as the expression `MediaIndex.forLibrary` asks, never the tracks.
 * `media_library_dates` serves the show listing. Both walk a library in the order its files were
 * added, by `id`, so the titles then looked up for each file lie near one another; by date, the
 * show listing took a third longer. The other two list the pictures still stored for the image
 * cache's sweep.
 *
 * It only adds, so the last release still reads the tables while it drains.
 */
export const MIGRATION_073 = `
  CREATE INDEX media_library_files ON media
    (library_id, id, path, size, mtime_ms, probed, probe_error, (tracks IS NOT NULL), folder, file_name);
  CREATE INDEX media_library_dates ON media
    (library_id, id, added_at, changed_at, bitrate, duration);
  CREATE INDEX item_images_source_ref ON item_images (source, ref);
  CREATE INDEX people_photo ON people (photo) WHERE photo IS NOT NULL;
  `
