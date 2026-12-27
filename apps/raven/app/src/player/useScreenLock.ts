import { useNavigation } from 'expo-router'
import { useEffect } from 'react'

import { DEVICE_INPUT } from '@/platform/devicePlatform'
import { INPUT_KINDS } from '@/platform/platform'
import type { PictureSize } from '@/player/pictureSize'
import { screenOrientationOf } from '@/player/screenLock'

// A phone and a tablet turn in the hand; a TV never does.
const CAN_TURN = DEVICE_INPUT === INPUT_KINDS.touch

/**
 * Locks a phone or tablet the way the picture lies for as long as its screen is open: upright
 * for a vertical video, sideways for any other.
 */
export const useScreenLock = (size: PictureSize) => {
  const navigation = useNavigation()
  const orientation = screenOrientationOf(size)
  useEffect(() => {
    if (CAN_TURN) navigation.setOptions({ orientation })
  }, [navigation, orientation])
}
