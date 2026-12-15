import { wrenVersionOf } from '@raven/wren-native'

import packageJson from '#package'

export const wrenVersion = wrenVersionOf({ packageVersion: packageJson.version })
