import type { ScaledSize } from 'react-native'
import type { EdgeInsets } from 'react-native-safe-area-context'

import { type PictureSize, isSizeKnown, isUprightShape } from '@/player/pictureSize'

type PictureFrameOfProps = {
  window: Pick<ScaledSize, 'width' | 'height'>
  insets: Pick<EdgeInsets, 'top' | 'bottom'>
  // The video's size as it is shown.
  size: PictureSize
}

// Where the picture is laid: from the top, as tall as it stands.
export type PictureFrame = { top: number; height: number }

/**
 * Where a vertical video is laid in an upright window: the window's whole width, raised to start
 * right under the island or the notch, so the room it leaves is all at the foot, under the
 * controls. Null where the picture takes the whole window, fitted into its middle: one too tall
 * to clear both insets (an iPhone SE's, an iPad's), any video wider than it is tall, and a
 * window on its side.
 */
export const pictureFrameOf = ({
  window,
  insets,
  size,
}: PictureFrameOfProps): PictureFrame | null => {
  if (!isSizeKnown(size) || !isUprightShape(size) || !isUprightShape(window)) return null
  const height = (window.width * size.height) / size.width
  return window.height - height < insets.top + insets.bottom ? null : { top: insets.top, height }
}
