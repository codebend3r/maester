import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { LIBRARY_KINDS, type Library } from '@raven/core'
import { useToasts } from '@raven/ui'
import {
  LibraryActionErrors,
  LibraryActions,
  useLibraryActions,
} from '@/components/LibraryActions/LibraryActions'
import { LIBRARY_ACTIONS_COPY } from '@/components/LibraryActions/copy'
import { api } from '@/lib/api'
import { library } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

type ActionsProps = { shown: Library }

const Actions = ({ shown }: ActionsProps) => {
  const actions = useLibraryActions(shown)
  return (
    <>
      <LibraryActions library={shown} isShut={false} actions={actions} />
      <LibraryActionErrors actions={actions} className="errors" />
    </>
  )
}

const MUSIC_NAME = 'Music'

const music = () =>
  library({
    id: 3,
    name: MUSIC_NAME,
    settings: { ...library().settings, kind: LIBRARY_KINDS.music },
  })

describe('LibraryActions', () => {
  const rematch = spyOn(api, 'rematchAlbumCovers')

  afterEach(() => {
    cleanup()
    rematch.mockReset()
    useToasts.setState({ toasts: [] })
  })

  it("rematches a music library's covers, and says where the progress shows", async () => {
    rematch.mockImplementation(async () => ({ albums: 12 }))
    renderWithProviders({ ui: <Actions shown={music()} /> })
    fireEvent.click(
      await screen.findByRole('button', {
        name: `${LIBRARY_ACTIONS_COPY.rematchCovers} ${MUSIC_NAME}`,
      }),
    )
    await waitFor(() =>
      expect(useToasts.getState().toasts.map((toast) => toast.message)).toEqual([
        LIBRARY_ACTIONS_COPY.coversRematching(12),
      ]),
    )
    expect(rematch).toHaveBeenCalledWith(3)
  })

  it('says why a rematch of covers was refused', async () => {
    rematch.mockImplementation(() => Promise.reject(new Error('Already rematching')))
    renderWithProviders({ ui: <Actions shown={music()} /> })
    fireEvent.click(
      await screen.findByRole('button', {
        name: `${LIBRARY_ACTIONS_COPY.rematchCovers} ${MUSIC_NAME}`,
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      LIBRARY_ACTIONS_COPY.couldNot({
        verb: LIBRARY_ACTIONS_COPY.verbs.rematchCovers,
        message: 'Already rematching',
      }),
    )
  })

  it('offers no rematch of covers on a library of videos', async () => {
    renderWithProviders({ ui: <Actions shown={library({ id: 2 })} /> })
    await screen.findByRole('button', { name: new RegExp(`^${LIBRARY_ACTIONS_COPY.fullScan}`) })
    expect(
      screen.queryByRole('button', { name: new RegExp(`^${LIBRARY_ACTIONS_COPY.rematchCovers}`) }),
    ).toBeNull()
  })
})
