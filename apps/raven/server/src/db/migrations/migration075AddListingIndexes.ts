/**
 * Two more indexes that hold every column a walk of a library reads, as migration 73's do.
 *
 * `items_lineage` serves the walks that take each episode to its season and show. A title's row
 * carries its summary, tagline and dates, so finding which studios a library holds read tens of
 * thousands of them, one by one, to learn two ids each. `media_library_listed` serves the video
 * listing, which orders and searches every file of a library to show one page.
 *
 * It only adds, so the last release still reads the tables while it drains.
 */
export const MIGRATION_075 = `
  CREATE INDEX items_lineage ON items (id, type, parent_id, number, released);
  CREATE INDEX media_library_listed ON media
    (library_id, id, title, year, size, width, height, bitrate, added_at, changed_at, split);
  `
