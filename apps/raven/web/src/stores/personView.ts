import { DEFAULT_PERSON_VIEW, type PersonView, isPersonView, isRecord } from '@raven/core'
import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

type PersonViewState = {
  view: PersonView
  setView: (view: PersonView) => void
}

// How a person's page shows their work, their career timeline until the films are picked, kept across people and visits.
export const usePersonView = create<PersonViewState>()(
  keptInStorage({
    key: STORE_KEYS.personView,
    name: 'raven/personView',
    state: (set): PersonViewState => ({
      view: DEFAULT_PERSON_VIEW,
      setView: (view) => set({ view }),
    }),
    keep: ({ view }) => ({ view }),
    restore: (saved) => (isRecord(saved) && isPersonView(saved.view) ? { view: saved.view } : {}),
  }),
)
