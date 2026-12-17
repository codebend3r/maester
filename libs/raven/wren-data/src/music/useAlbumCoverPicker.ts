import type { AlbumCoverOptions } from '@raven/core'
import { useChooseAlbumCover } from '@raven/ui/headless'
import { coverChoicesOf } from '@raven/wren'
import { useQuery } from '@tanstack/react-query'

import type { WrenClient } from '@/client'
import type { PickerState } from '@/music/pickerStates'
import { toastFailure } from '@/stores/toast'

type UseAlbumCoverPickerProps = Pick<WrenClient, 'api' | 'queries'> & {
  albumId: number
  // Called once the server has taken a choice, as the picker closes.
  onDone: () => void
}

// What the picker offers before the server has answered: the best automatic cover alone.
const NO_COVERS: Pick<AlbumCoverOptions, 'options' | 'current' | 'isChosen'> = {
  options: [],
  current: null,
  isChosen: false,
}

/**
 * An owner's cover picker on every Wren: the covers, asked for while the picker is up, where the
 * picker is, the choices to draw, and the press that sets one (null for the best automatic
 * cover), a failure said in a toast.
 */
export const useAlbumCoverPicker = ({
  api,
  queries,
  albumId,
  onDone,
}: UseAlbumCoverPickerProps) => {
  const covers = useQuery(queries.albumCoversQuery(albumId))
  const choose = useChooseAlbumCover({ api, albumId, onChosen: onDone, onFailure: toastFailure })
  const state: PickerState = covers.status
  return {
    state,
    ...coverChoicesOf(covers.data ?? NO_COVERS),
    isChoosing: choose.isPending,
    onChoose: (key: string | null) => choose.mutate(key),
  }
}

// The picker as `useAlbumCoverPicker` hands it to a view: everything but where it is.
export type AlbumCoverPicker = Omit<ReturnType<typeof useAlbumCoverPicker>, 'state'>
