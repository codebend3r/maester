import { createWrenPrefsStore } from '@raven/wren-data'

// The TV keeps nothing of its own: a TV has no downloads and no cellular stream.
const NO_TV_PREFS = {} as const

/**
 * Settings' themes, Home's order, Albums' cover size and the library, persisted to AsyncStorage:
 * the choices every Wren has. The phone keeps the downloads' and the cellular stream's too.
 */
export const { useWrenPrefs, useThemeChoice, configureWrenPrefs } = createWrenPrefsStore({
  defaults: NO_TV_PREFS,
  extraOf: () => NO_TV_PREFS,
})
