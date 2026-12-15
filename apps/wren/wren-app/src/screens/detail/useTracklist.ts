import { type TracklistRow, useTracklist as useSharedTracklist } from '@raven/wren-native'
import { useFormFactor } from '@/theme/wrenTheme'
import { FORM_FACTORS, type FormFactor } from '@/theme/wrenTokens'

// A tablet's tracklist marks the playing row with a soft fill as well as the equalizer.
const IS_ROW_HIGHLIGHTED = {
  [FORM_FACTORS.phone]: false,
  [FORM_FACTORS.tablet]: true,
} as const satisfies Record<FormFactor, boolean>

type UseTracklistProps = Parameters<typeof useSharedTracklist>[0]

// Every Wren's tracklist, its rows marked on a tablet as well.
export const useTracklist = (props: UseTracklistProps) => {
  const tracklist = useSharedTracklist(props)
  const formFactor = useFormFactor()
  return {
    ...tracklist,
    rowPropsOf: (row: TracklistRow) => ({
      ...tracklist.rowPropsOf(row),
      isHighlighted: IS_ROW_HIGHLIGHTED[formFactor],
    }),
  }
}
