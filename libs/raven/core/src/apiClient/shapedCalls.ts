import type { RouteCalls } from '@/apiClient/routeCalls'
import {
  type ItemMetadataChange,
  type LibraryInput,
  type LibraryViewChange,
  type ListenStart,
  type MemberStatusChange,
  type Saga,
  type SagaBackdrop,
} from '@/contract'
import { type MediaOriginsAnswer, readMediaOrigins } from '@/mediaOrigins'

type UpdateLibraryProps = { id: number; input: LibraryInput }

type SetMemberStatusProps = { id: string; change: MemberStatusChange }

type SetLibraryViewProps = { id: number; change: LibraryViewChange }

type SetItemMetadataProps = { id: number; change: ItemMetadataChange }

type SetSagaBackdropProps = {
  libraryId: number
  sagaId: Saga['tmdbId']
  backdrop: SagaBackdrop
}

type StartListenProps = { mediaId: number } & ListenStart

/**
 * The calls that do more than ask their route: those whose arguments name the body as a whole
 * rather than its fields, and those that answer part of what the server sent, or read it.
 */
export const shapedCallsFor = (calls: RouteCalls) => ({
  updateLibrary: ({ id, input }: UpdateLibraryProps) => calls.updateLibrary({ id, ...input }),

  // How a member's account stands: approved, suspended or waiting; the owner's.
  setMemberStatus: ({ id, change }: SetMemberStatusProps) =>
    calls.setMemberStatus({ id, ...change }),

  // How a library is laid out, or its pin: what any viewer may change, the admin lock on or off.
  setLibraryView: ({ id, change }: SetLibraryViewProps) => calls.setLibraryView({ id, ...change }),

  // Edit metadata: writes the fields given over TMDB's, or clears each sent as null.
  setItemMetadata: ({ id, change }: SetItemMetadataProps) =>
    calls.setItemMetadata({ id, ...change }),

  // Picks what a saga's page shows behind its title; answers with what was saved.
  setSagaBackdrop: ({ libraryId, sagaId, backdrop }: SetSagaBackdropProps) =>
    calls.setSagaBackdrop({ libraryId, sagaId, ...backdrop }),

  // Opens every locked library for this browser; a wrong PIN fails with the server's reason.
  unlock: (pin: string) => calls.unlock({ pin }),

  // Turns the admin lock off in this browser; a wrong password fails with the server's reason.
  unlockAdmin: (password: string) => calls.unlockAdmin({ password }),

  // Notes that a track started playing; answers the listen's id for `reportListen`.
  startListen: async ({ mediaId, position }: StartListenProps): Promise<number> =>
    (await calls.startListen({ id: mediaId, position })).id,

  // How matching is doing, and whether TMDB is configured at all.
  getMetadataHealth: async () => (await calls.getServerHealth()).metadata,

  // The origins a browser may fetch media from directly, best first; none while tickets are off.
  getMediaOrigins: async (): Promise<MediaOriginsAnswer> =>
    readMediaOrigins(await calls.getMediaOrigins()),
})
