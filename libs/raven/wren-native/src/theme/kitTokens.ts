import type { TextStyle } from 'react-native'

/**
 * The sizes the kit `createWrenTheming` makes draws at, which each app passes from its own
 * tokens: the phone's in points, the TV's made for the sofa.
 */
export type WrenKitTokens = {
  icon: {
    // An icon's size when its control names none.
    size: number
    // A line icon's width, in the drawing's own 24 unit box.
    stroke: number
  }
  chips: {
    // The gap between chips, and inside a chip between its dot and its word.
    tightGap: number
    // The gap between the chips and the words after them, and a chip's side padding.
    looseGap: number
    radius: number
    edge: number
    dot: { size: number; radius: number }
    label: TextStyle
    facts: TextStyle
  }
}
