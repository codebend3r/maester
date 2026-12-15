import { StyleSheet } from 'react-native'

import { COLOURS, FONT_SIZES, PANEL, RADII } from '@/theme/tokens'

// What the scores' panel and the status panel beside it share: the frame round a row of cells, and a cell's caption.
export const PANEL_STYLES = StyleSheet.create({
  frame: {
    flexDirection: 'row',
    borderRadius: RADII.panel,
    borderWidth: PANEL.frame,
    borderColor: COLOURS.line,
    backgroundColor: COLOURS.canopy,
  },
  caption: {
    color: COLOURS.lichen,
    fontSize: FONT_SIZES.small,
    fontWeight: 'bold',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
})
