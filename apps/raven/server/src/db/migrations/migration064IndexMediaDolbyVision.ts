/**
 * A library's Dolby Vision tab lists profile 7, a 4K Blu-ray's, beside profile 5, so the
 * index of each library's Dolby Vision files takes in both. The release still draining reads
 * profile 5 alone, which the library's other indexes find without this one.
 */
export const MIGRATION_064 = `
  DROP INDEX media_library_dolby_vision_only;
  CREATE INDEX media_library_dolby_vision ON media (library_id)
    WHERE dolby_vision_only = 1 OR dolby_vision_profile = 7;
  `
