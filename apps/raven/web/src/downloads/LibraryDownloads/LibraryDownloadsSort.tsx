import {
  isLibraryDownloadsSort,
  LIBRARY_DOWNLOADS_SORT_LABELS,
  LIBRARY_DOWNLOADS_SORTS,
} from '@raven/core'
import { LabelledSelect } from '@/downloads/DownloadsPage/LabelledSelect'
import { COMMON_COPY } from '@/lib/copy'
import { useDownloadsSort } from '@/stores/downloadsSort'

// The order of a library's downloaded titles.
export const LibraryDownloadsSort = () => {
  const sort = useDownloadsSort((state) => state.library)
  const setLibrary = useDownloadsSort((state) => state.setLibrary)
  return (
    <LabelledSelect
      label={COMMON_COPY.sort}
      value={sort}
      options={Object.values(LIBRARY_DOWNLOADS_SORTS).map((value) => ({
        value,
        label: LIBRARY_DOWNLOADS_SORT_LABELS[value],
      }))}
      onChoose={(value) => isLibraryDownloadsSort(value) && setLibrary(value)}
    />
  )
}
