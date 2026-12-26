import {
  LIBRARY_DOWNLOADS_SORTS,
  LIBRARY_DOWNLOADS_SORT_LABELS,
  LIBRARY_VIEWS,
  type LibraryDownloadsSort,
  libraryIconOf,
} from '@raven/core'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import { libraryDownloadsOf } from '@/downloads/downloadsPage'
import { useDownloadFacts } from '@/downloads/useDownloadFacts'
import { useDownloadHandlers } from '@/downloads/useDownloadHandlers'
import { useSavedPictures } from '@/downloads/useSavedPictures'
import { Grid, LibraryDownloadsList, Picker, ToolFold } from '@/layouts'
import { foldLabelOf } from '@/layouts/gridKit'
import { useGoBack } from '@/layouts/useGoBack'
import { deviceKind } from '@/platform/devicePlatform'
import { DEVICE_KIND_TRAITS } from '@/platform/platform'
import type { MarksGridProps } from '@/screens/LibraryMarks'
import { pageChromeOf } from '@/screens/PageTools'
import { useAppPrefs } from '@/stores/appPrefs'
import { APP_ICONS } from '@/theme/icons'

// The orders the page offers, the newest download first.
const SORT_OPTIONS = Object.values(LIBRARY_DOWNLOADS_SORTS).map((sort) => ({
  key: sort,
  label: LIBRARY_DOWNLOADS_SORT_LABELS[sort],
}))

type DownloadsSortProps = {
  sort: LibraryDownloadsSort
  onChange: (sort: LibraryDownloadsSort) => void
}

// The page's Sort: an icon on a phone, whose sheet ticks the one in use, and its words anywhere wider.
const DownloadsSort = ({ sort, onChange }: DownloadsSortProps) => (
  <ToolFold
    accessibilityLabel={foldLabelOf({
      label: DOWNLOAD_COPY.sort,
      values: [LIBRARY_DOWNLOADS_SORT_LABELS[sort]],
    })}
    choices={SORT_OPTIONS.map(({ key, label }) => ({
      key,
      label,
      isOn: key === sort,
      onPress: () => onChange(key),
    }))}
    icon={APP_ICONS.sort}
    label={DOWNLOAD_COPY.sort}
  >
    <Picker
      icon={APP_ICONS.sort}
      label={DOWNLOAD_COPY.sort}
      onChoose={onChange}
      options={SORT_OPTIONS}
      value={sort}
    />
  </ToolFold>
)

/**
 * A library's Downloads page: what of it is on this device, under the library's name with how
 * many and how much, those on their way first and then each season, movie or album with its
 * files, played and deleted as Downloads plays and deletes them. The order is one choice for
 * every library, kept on this device.
 */
export const DownloadsGrid = <P extends string>({ session, library, frame }: MarksGridProps<P>) => {
  const goBack = useGoBack()
  const facts = useDownloadFacts({ session })
  const handlers = useDownloadHandlers()
  const withPictures = useSavedPictures()
  const sort = useAppPrefs((prefs) => prefs.libraryDownloadsSort)
  const change = useAppPrefs((prefs) => prefs.change)
  const page = libraryDownloadsOf({ ...facts, libraryId: library.id, sort })
  return (
    <Grid
      {...pageChromeOf({
        frame,
        tools: (
          <DownloadsSort
            onChange={(libraryDownloadsSort) => change({ libraryDownloadsSort })}
            sort={sort}
          />
        ),
      })}
      body={
        <LibraryDownloadsList
          {...handlers}
          finished={page.finished.map((group) => withPictures(group))}
          underway={page.underway.map((row) => withPictures(row))}
        />
      }
      icon={libraryIconOf(library.settings)}
      jump={null}
      line={DOWNLOAD_COPY.onDevice({
        count: page.count,
        bytes: page.bytes,
        device: DEVICE_KIND_TRAITS[deviceKind()].name,
      })}
      notice={null}
      onBack={goBack}
      onOpen={() => undefined}
      search={null}
      sections={[]}
      title={library.name}
      view={LIBRARY_VIEWS.grid}
    />
  )
}
