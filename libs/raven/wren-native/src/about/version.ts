import { releaseVersion } from '@raven/core'
import Constants from 'expo-constants'

import { BUILD_EXTRA } from '@/about/buildExtra'

type WrenVersionOfProps = { packageVersion: string }

// The version a Wren shows: the build its tag names, else the app's package.json's.
export const wrenVersionOf = ({ packageVersion }: WrenVersionOfProps): string => {
  const built: unknown = Constants.expoConfig?.extra?.[BUILD_EXTRA.releaseVersion]
  return releaseVersion({ built: typeof built === 'string' ? built : undefined, packageVersion })
}
