/**
 * The polyfills come first: @raven/core builds Intl constructors Vega's Hermes lacks at module
 * scope, and sorts with `toSorted`, which it lacks too.
 */
import '@raven/native/polyfills'
import { AppRegistry } from 'react-native'

import { App } from '@/App'
import { APP_NAME } from '@/identity'

AppRegistry.registerComponent(APP_NAME, () => App)
