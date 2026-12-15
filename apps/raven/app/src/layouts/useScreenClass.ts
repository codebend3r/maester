import { useWindowDimensions } from 'react-native'

import { type ScreenClass, screenClassOf } from '@/layouts/screenSizes'

// The window's class, read again as it turns or shares the screen.
export const useScreenClass = (): ScreenClass => screenClassOf(useWindowDimensions())
