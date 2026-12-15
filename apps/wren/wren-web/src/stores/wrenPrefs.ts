import { createWrenPrefsStore } from '@raven/wren-data'

// The web keeps nothing of its own: a browser has no downloads and no cellular stream.
const NO_WEB_PREFS = {} as const

/**
 * Settings' themes, Home's order, Albums' cover size and the library, persisted to localStorage
 * and guarded when read: the choices every Wren has. The apps keep the downloads' and the
 * cellular stream's too.
 */
export const { useWrenPrefs, useThemeChoice, configureWrenPrefs } = createWrenPrefsStore({
  defaults: NO_WEB_PREFS,
  extraOf: () => NO_WEB_PREFS,
})
