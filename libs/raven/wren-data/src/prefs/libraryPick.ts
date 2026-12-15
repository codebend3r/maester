import { type StoreApi, create, createStore } from 'zustand'

// What the listings read of an app's prefs: the music library picked in Settings, null for the server's first.
type LibraryPick = { libraryId: number | null }

// A store read and never written here, as `useStore` reads one.
type ReadOnlyStore<State> = Pick<StoreApi<State>, 'getState' | 'getInitialState' | 'subscribe'>

type PickedPrefs = { prefs: ReadOnlyStore<LibraryPick> }

// Before an app has made its prefs store, nothing is picked, so the server's first is worn.
const NO_PICK = createStore<LibraryPick>()(() => ({ libraryId: null }))

/**
 * The prefs store the listings read the music library from: the app's own, which
 * `createWrenPrefsStore` hands over as it makes it.
 */
export const useLibraryPick = create<PickedPrefs>()(() => ({ prefs: NO_PICK }))
