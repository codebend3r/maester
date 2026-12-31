import { DEFAULT_PERSON_VIEW, type PersonView } from '@raven/core'
import { create } from 'zustand'

type PersonViewState = { view: PersonView; setView: (view: PersonView) => void }

/**
 * Whether a person's page shows their career timeline or their films, one choice for everyone, as
 * on the other Ravens. This app has no storage that outlives it, so it lasts until Raven is closed.
 */
export const usePersonView = create<PersonViewState>((set) => ({
  view: DEFAULT_PERSON_VIEW,
  setView: (view) => set({ view }),
}))
