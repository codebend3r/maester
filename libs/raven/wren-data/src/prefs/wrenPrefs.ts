import { UNCONFIGURED_STORAGE } from '@raven/ui/headless'
import {
  DEFAULT_SHARED_PREFS,
  type ThemeChoice,
  WREN_PREFS_KEY,
  WREN_PREFS_VERSION,
  type WrenSharedPrefs,
  sharedPrefsOf,
  themeChoiceIn,
} from '@raven/wren'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'

import { useLibraryPick } from '@/prefs/libraryPick'
import { type StorageProps, loadPersisted } from '@/stores/persisted'

type MigrateProps<Extra> = {
  // The app's own prefs as an older version kept them, each through its guard.
  extra: Extra
  // The version they were kept at.
  version: number
}

type CreateWrenPrefsStoreProps<Extra extends object> = {
  // A fresh install's values of the app's own prefs.
  defaults: Extra
  // What was read back of the app's own prefs, each kept only where it is one, else its default.
  extraOf: (saved: unknown) => Extra
  // Brings the app's own prefs from an older version to this one; as they were read when omitted.
  migrate?: (props: MigrateProps<Extra>) => Extra
}

const AS_READ = <Extra>({ extra }: MigrateProps<Extra>): Extra => extra

/**
 * An app's prefs store: what every Wren keeps of the listener's choices (the themes, Home's
 * order, Albums' cover size and the music library), the app's own beside them, persisted under
 * `WREN_PREFS_KEY` and guarded when read. It is read back once `configureWrenPrefs` hands it the
 * host's storage, and the listings read its music library from then on. `useThemeChoice` reads
 * Settings' Appearance whole, redrawn only when a part of it changes.
 */
export const createWrenPrefsStore = <Extra extends object>({
  defaults,
  extraOf,
  migrate = AS_READ,
}: CreateWrenPrefsStoreProps<Extra>) => {
  type Values = WrenSharedPrefs & Extra
  type Prefs = Values & {
    // Changes any of the preferences and keeps them on this device.
    change: (change: Partial<Values>) => void
  }
  const prefsOf = (saved: unknown): Values => ({ ...extraOf(saved), ...sharedPrefsOf(saved) })
  const useWrenPrefs = create<Prefs>()(
    persist(
      (set): Prefs => ({
        ...defaults,
        ...DEFAULT_SHARED_PREFS,
        change: (change) => set((state) => ({ ...state, ...change })),
      }),
      {
        name: WREN_PREFS_KEY,
        storage: createJSONStorage(() => UNCONFIGURED_STORAGE),
        skipHydration: true,
        version: WREN_PREFS_VERSION,
        migrate: (saved, version) => ({
          ...migrate({ extra: extraOf(saved), version }),
          ...sharedPrefsOf(saved),
        }),
        // What is kept is what is read back: every value, through the same guard.
        partialize: (state): Values => prefsOf(state),
        merge: (saved, current) => ({ ...current, ...prefsOf(saved) }),
      },
    ),
  )
  useLibraryPick.setState({ prefs: useWrenPrefs })
  return {
    useWrenPrefs,
    useThemeChoice: (): ThemeChoice => useWrenPrefs(useShallow(themeChoiceIn)),
    configureWrenPrefs: async ({ storage }: StorageProps): Promise<void> => {
      await loadPersisted({ store: useWrenPrefs, storage })
    },
  }
}
