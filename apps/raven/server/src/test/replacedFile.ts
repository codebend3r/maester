import { LIBRARY_KINDS } from '@raven/core'
import type { MediaIndex } from '@/media/mediaIndex'

type ReplaceFileProps = {
  index: MediaIndex
  id: number
  size: number
  mtimeMs: number
}

// The file at `id` was replaced on disk, as a scan applies it: the same path, a new size and time.
export const replaceFile = ({ index, id, size, mtimeMs }: ReplaceFileProps): void => {
  index.apply({
    libraryId: 0,
    kind: LIBRARY_KINDS.other,
    changes: {
      added: [],
      moved: [],
      changed: [{ id, file: { path: `/replaced/${id}`, root: '/replaced', size, mtimeMs } }],
      gone: [],
      unprobed: [],
    },
  })
}
