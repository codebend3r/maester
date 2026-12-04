import type { Library, LibraryPin, ServerId } from '@/contract'

type PinnedIdsOnProps = { pins: readonly LibraryPin[]; serverId: ServerId | null }

// The ids of the libraries pinned on one server, in the account's order; none for a server with no id.
export const pinnedIdsOn = ({ pins, serverId }: PinnedIdsOnProps): number[] =>
  pins.filter((pin) => pin.serverId === serverId).map((pin) => pin.libraryId)

type PinnedIdsListedOnProps = PinnedIdsOnProps & {
  // The server's libraries as it lists them for this viewer; undefined until they are read.
  libraries: readonly { id: number }[] | undefined
}

/**
 * The ids pinned on one server that its library list for this viewer holds, so a pin on a library
 * the viewer may not see (the owner's locked one, for a member) leaves Home's shelves as if it were
 * not there. Every pinned id stands until the list has been read.
 */
export const pinnedIdsListedOn = ({
  pins,
  serverId,
  libraries,
}: PinnedIdsListedOnProps): number[] => {
  const ids = pinnedIdsOn({ pins, serverId })
  if (libraries === undefined) return ids
  return ids.filter((id) => libraries.some((library) => library.id === id))
}

// A server a pin may name, with the libraries it lists for this viewer.
type PinPlace = { serverId: ServerId | null; libraries: readonly { id: number }[] }

type PinsInOrderProps<P extends PinPlace> = { pins: readonly LibraryPin[]; places: readonly P[] }

// A pin shown: the pin itself, its library, and the place it is on.
export type PlacedPin<P extends PinPlace> = {
  pin: LibraryPin
  library: P['libraries'][number]
  place: P
}

/**
 * The pinned libraries in the account's order, across every server: one list, so a pin opens its
 * library from whichever server is in use. A pin whose server is not among `places`, or whose
 * library that server does not list for this viewer (gone, or locked to them), is left out.
 */
export const pinsInOrder = <P extends PinPlace>({
  pins,
  places,
}: PinsInOrderProps<P>): PlacedPin<P>[] =>
  pins.flatMap((pin) => {
    const place = places.find((candidate) => candidate.serverId === pin.serverId)
    if (place === undefined) return []
    const library = place.libraries.find(({ id }) => id === pin.libraryId)
    return library === undefined ? [] : [{ pin, library, place }]
  })

type PinnedShelvesOfProps<T extends { libraryId: number }> = {
  shelves: readonly T[]
  // The libraries pinned on the server the shelves are from (`pinnedIdsOn`).
  pinnedHere: readonly number[]
}

/**
 * Home's shelves of the libraries pinned on this server, in the account's order of its pins, or
 * every library's while none is pinned here. The server sends a shelf for every library it lets
 * the account see; the pins, kept beside the servers, choose.
 */
export const pinnedShelvesOf = <T extends { libraryId: number }>({
  shelves,
  pinnedHere,
}: PinnedShelvesOfProps<T>): T[] =>
  pinnedHere.length === 0
    ? [...shelves]
    : pinnedHere.flatMap((id) => shelves.filter((shelf) => shelf.libraryId === id))

type HomeLibrariesOfProps = {
  // Every library the server lists, in the side menu's order.
  libraries: readonly Library[]
  pinnedHere: readonly number[]
}

/**
 * The libraries with a row on Home: every one not locked (a locked library never shows there,
 * PIN or not), pinned here in the account's order of its pins, or all of them while none is.
 */
export const homeLibrariesOf = ({ libraries, pinnedHere }: HomeLibrariesOfProps): Library[] =>
  pinnedShelvesOf({
    shelves: libraries
      .filter(({ settings }) => !settings.locked)
      .map((library) => ({ libraryId: library.id, library })),
    pinnedHere,
  }).map(({ library }) => library)

type PinsToggledProps = {
  pins: readonly LibraryPin[]
  serverId: ServerId
  libraryId: number
  shouldPin: boolean
  // When the pin is made, as its database will stamp it.
  pinnedAt: string
}

// The account's pins with one library pinned or unpinned, as they will read once the database has it.
export const pinsToggled = ({
  pins,
  serverId,
  libraryId,
  shouldPin,
  pinnedAt,
}: PinsToggledProps): LibraryPin[] => {
  const others = pins.filter((pin) => pin.serverId !== serverId || pin.libraryId !== libraryId)
  return shouldPin ? [...others, { serverId, libraryId, pinnedAt }] : others
}

// One pin, by its server and library.
export type PinRef = Pick<LibraryPin, 'serverId' | 'libraryId'>

type PinsSwappedProps = { pins: readonly LibraryPin[]; first: PinRef; second: PinRef }

type IndexOfProps = { pins: readonly LibraryPin[]; ref: PinRef }

const indexOf = ({ pins, ref }: IndexOfProps): number =>
  pins.findIndex((pin) => pin.serverId === ref.serverId && pin.libraryId === ref.libraryId)

/**
 * The account's pins with two swapped: how a pin moves past the one shown beside it, which need
 * not be its neighbour in the list when a pin between them is hidden (a library locked to this
 * viewer, or a server out of reach). The list as it was when either is not in it.
 */
export const pinsSwapped = ({ pins, first, second }: PinsSwappedProps): LibraryPin[] => {
  const from = indexOf({ pins, ref: first })
  const to = indexOf({ pins, ref: second })
  const moving = pins[from]
  const swapped = pins[to]
  if (moving === undefined || swapped === undefined) return [...pins]
  return pins.with(from, swapped).with(to, moving)
}
