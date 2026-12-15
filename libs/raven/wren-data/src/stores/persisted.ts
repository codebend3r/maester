import { type PersistOptions, type StateStorage, createJSONStorage } from 'zustand/middleware'

// The slice of a persisted zustand store loading it reads.
type PersistedStore<S, U> = {
  persist: {
    setOptions: (options: Partial<PersistOptions<S, U>>) => void
    rehydrate: () => Promise<void> | void
  }
}

type LoadPersistedProps<S, U> = { store: PersistedStore<S, U>; storage: StateStorage }

// Gives a store its storage, AsyncStorage on a device and localStorage on the web, and reads it back.
export const loadPersisted = async <S, U>({
  store,
  storage,
}: LoadPersistedProps<S, U>): Promise<void> => {
  store.persist.setOptions({ storage: createJSONStorage<U>(() => storage) })
  await store.persist.rehydrate()
}

// What a host hands a store to keep it in: AsyncStorage on a device, localStorage on the web.
export type StorageProps = { storage: StateStorage }
