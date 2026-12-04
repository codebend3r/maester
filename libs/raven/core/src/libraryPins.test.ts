import { describe, expect, it } from 'bun:test'
import {
  pinnedIdsListedOn,
  pinnedIdsOn,
  homeLibrariesOf,
  pinnedShelvesOf,
  pinsInOrder,
  pinsSwapped,
  pinsToggled,
} from '@/libraryPins'
import { library } from '@/test/fixtures'

const HERE = '11111111-2222-4333-8444-555555555555'
const THERE = '66666666-7777-4888-9999-000000000000'
const AT = '2026-11-23T10:00:00.000Z'

const PINS = [
  { serverId: HERE, libraryId: 3, pinnedAt: AT },
  { serverId: THERE, libraryId: 1, pinnedAt: AT },
  { serverId: HERE, libraryId: 1, pinnedAt: AT },
]

describe('pinnedIdsOn', () => {
  it('lists the pins on one server only', () => {
    expect(pinnedIdsOn({ pins: PINS, serverId: HERE })).toEqual([3, 1])
  })

  it('lists none for a server with no id', () => {
    expect(pinnedIdsOn({ pins: PINS, serverId: null })).toEqual([])
  })
})

describe('pinnedIdsListedOn', () => {
  it('leaves out a pin on a library the server does not list for the viewer', () => {
    expect(pinnedIdsListedOn({ pins: PINS, serverId: HERE, libraries: [{ id: 1 }] })).toEqual([1])
  })

  it('leaves no pin standing when the viewer sees none of them, so every shelf shows', () => {
    const pinnedHere = pinnedIdsListedOn({ pins: PINS, serverId: HERE, libraries: [{ id: 2 }] })
    expect(pinnedHere).toEqual([])
    expect(pinnedShelvesOf({ shelves: [{ libraryId: 2 }], pinnedHere })).toEqual([{ libraryId: 2 }])
  })

  it('keeps every pin until the list has been read', () => {
    expect(pinnedIdsListedOn({ pins: PINS, serverId: HERE, libraries: undefined })).toEqual([3, 1])
  })
})

describe('pinsInOrder', () => {
  const here = { serverId: HERE, libraries: [{ id: 1 }, { id: 2 }, { id: 3 }] }
  const there = { serverId: THERE, libraries: [{ id: 1 }] }

  it("keeps the account's order of its pins across servers", () => {
    expect(pinsInOrder({ pins: PINS, places: [here, there] })).toEqual([
      { pin: PINS[0], library: { id: 3 }, place: here },
      { pin: PINS[1], library: { id: 1 }, place: there },
      { pin: PINS[2], library: { id: 1 }, place: here },
    ])
  })

  it('leaves out a pin on a server not listed, or on a library its server does not list', () => {
    expect(
      pinsInOrder({ pins: PINS, places: [{ serverId: HERE, libraries: [{ id: 1 }] }] }),
    ).toEqual([
      { pin: PINS[2], library: { id: 1 }, place: { serverId: HERE, libraries: [{ id: 1 }] } },
    ])
  })
})

describe('pinsSwapped', () => {
  it('swaps two pins, whatever lies between them', () => {
    expect(
      pinsSwapped({
        pins: PINS,
        first: { serverId: HERE, libraryId: 3 },
        second: { serverId: HERE, libraryId: 1 },
      }),
    ).toEqual([PINS[2], PINS[1], PINS[0]])
  })

  it('leaves the list as it was for a pin not in it', () => {
    expect(
      pinsSwapped({
        pins: PINS,
        first: { serverId: HERE, libraryId: 3 },
        second: { serverId: HERE, libraryId: 9 },
      }),
    ).toEqual(PINS)
  })
})

describe('pinnedShelvesOf', () => {
  const shelves = [{ libraryId: 1 }, { libraryId: 2 }]

  it("keeps the pinned libraries' shelves, in the order of the pins", () => {
    expect(pinnedShelvesOf({ shelves, pinnedHere: [2] })).toEqual([{ libraryId: 2 }])
    expect(pinnedShelvesOf({ shelves, pinnedHere: [2, 1] })).toEqual([
      { libraryId: 2 },
      { libraryId: 1 },
    ])
  })

  it('keeps every shelf while none is pinned here', () => {
    expect(pinnedShelvesOf({ shelves, pinnedHere: [] })).toEqual(shelves)
  })
})

describe('pinsToggled', () => {
  it('adds a pin last', () => {
    expect(
      pinsToggled({ pins: PINS, serverId: THERE, libraryId: 2, shouldPin: true, pinnedAt: AT }),
    ).toEqual([...PINS, { serverId: THERE, libraryId: 2, pinnedAt: AT }])
  })

  it('takes a pin off by its server and library', () => {
    expect(
      pinsToggled({ pins: PINS, serverId: HERE, libraryId: 1, shouldPin: false, pinnedAt: AT }),
    ).toEqual(PINS.slice(0, 2))
  })
})

describe('homeLibrariesOf', () => {
  const films = library({ id: 1, name: 'Films' })
  const shows = library({ id: 2, name: 'Shows' })
  const locked = library({
    id: 3,
    name: 'Home Videos',
    settings: { ...films.settings, locked: true },
  })

  it('gives every library but the locked ones while none is pinned here', () => {
    expect(homeLibrariesOf({ libraries: [films, locked, shows], pinnedHere: [] })).toEqual([
      films,
      shows,
    ])
  })

  it('gives the pinned ones in the order of their pins, never a locked one', () => {
    expect(homeLibrariesOf({ libraries: [films, shows, locked], pinnedHere: [3, 2, 1] })).toEqual([
      shows,
      films,
    ])
  })
})
