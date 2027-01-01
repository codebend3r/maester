import { beforeEach, describe, expect, it } from 'bun:test'

import { PERSON_VIEWS } from '@raven/core'

import { usePersonView } from '@/person/personView'

describe('usePersonView', () => {
  beforeEach(() => usePersonView.setState(usePersonView.getInitialState()))

  it('opens on the timeline, and keeps the films once they are picked', () => {
    expect(usePersonView.getState().view).toBe(PERSON_VIEWS.timeline)
    usePersonView.getState().setView(PERSON_VIEWS.films)
    expect(usePersonView.getState().view).toBe(PERSON_VIEWS.films)
  })
})
