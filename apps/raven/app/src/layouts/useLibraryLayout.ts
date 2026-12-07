import { useWindowDimensions } from 'react-native'

import { type LibraryLayout, libraryLayoutOf } from '@/layouts/libraryLayout'

// This window's library layout, read again as it turns or is resized.
export const useLibraryLayout = (): LibraryLayout => libraryLayoutOf(useWindowDimensions().width)
