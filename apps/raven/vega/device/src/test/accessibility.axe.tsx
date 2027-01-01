import { FILMOGRAPHY_DEPARTMENTS, MEMBER_STATUSES, UPCOMING_SHELVES } from '@raven/core'
import { expectAccessible } from '@raven/native/testing/accessibility'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'bun:test'
import { type ReactElement, act } from 'react'
import { type Root, createRoot } from 'test-renderer'

import { useAccountSession } from '@/account/session'
import { IntroPlate, UpNextPlate } from '@/components/PlayerOffers'
import { RatingSheet } from '@/components/RatingSheet'
import { SheetDrawer } from '@/components/settings/SheetDrawer'
import { Failed } from '@/components/StatusViews'
import { useNavigation } from '@/navigation/navigation'
import {
  HOME_SCREEN,
  REQUESTS_SCREEN,
  SCREEN_KINDS,
  SEARCH_SCREEN,
  STREAMS_SCREEN,
  type Screen,
} from '@/navigation/screens'
import { HeldAccountScreen } from '@/screens/HeldAccountScreen'
import { Router } from '@/screens/Router'
import { SignInScreen } from '@/screens/SignInScreen'
import { sectionGroupsFor } from '@/settings/sections'
import { confirmSheetOf, useSettingsSheet } from '@/settings/sheet'
import { FILM, type MemberStatus, PERSON_ID, PLAYED, TITLE_ASK, seededClient } from '@/test/seeded'

/**
 * What a screen reader is told of each screen on a Fire TV: every control's name, role and state.
 * It reads the host elements React Native is handed, not what Vega then does with them.
 */

const nothing = (): void => undefined

// What a ref to an element holds: a screen hands the remote on through it.
const TAKES_FOCUS = { requestTVFocus: nothing, focus: nothing }

// Every section of Settings this TV has, which the owner alone sees whole.
const OWNED_SECTIONS = sectionGroupsFor({ isSignedIn: true, isOwner: true }).flatMap(
  ({ sections }) => sections,
)

const SESSION = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: Number.MAX_SAFE_INTEGER,
  userId: 'owner',
  email: 'owner@example.com',
}

const shown: { root: Root | null } = { root: null }

type DrawProps = { view: ReactElement; status?: MemberStatus }

const draw = async ({ view, status }: DrawProps) => {
  const root = createRoot({ createRefValue: () => TAKES_FOCUS })
  shown.root = root
  await act(async () => {
    root.render(<QueryClientProvider client={seededClient(status)}>{view}</QueryClientProvider>)
  })
  return root.container.toJSON()
}

afterEach(async () => {
  await act(async () => {
    shown.root?.unmount()
    shown.root = null
    useAccountSession.setState({ session: null })
    useSettingsSheet.getState().close()
  })
})

const SCREENS: readonly Screen[] = [
  HOME_SCREEN,
  REQUESTS_SCREEN,
  SEARCH_SCREEN,
  STREAMS_SCREEN,
  { kind: SCREEN_KINDS.item, itemId: FILM.id },
  { kind: SCREEN_KINDS.player, media: PLAYED },
  { kind: SCREEN_KINDS.requestShelf, shelf: UPCOMING_SHELVES.movies, leftFrom: null },
  { kind: SCREEN_KINDS.requestTitle, ask: TITLE_ASK },
  {
    kind: SCREEN_KINDS.person,
    personId: PERSON_ID,
    department: FILMOGRAPHY_DEPARTMENTS.directing,
    leftFrom: null,
  },
]

describe('every screen names its controls for a screen reader', () => {
  it.each(SCREENS.map((screen) => [screen.kind, screen] as const))('%s', async (_kind, screen) => {
    useNavigation.setState({ stack: [screen] })
    const tree = await draw({ view: <Router /> })
    expect(tree).not.toBeNull()
    expectAccessible(tree)
  })

  it.each(OWNED_SECTIONS)('Settings, on %s', async (section) => {
    useAccountSession.setState({ session: SESSION })
    useNavigation.setState({ stack: [{ kind: SCREEN_KINDS.settings, section }] })
    expectAccessible(await draw({ view: <Router /> }))
  })

  it('sign-in', async () => {
    expectAccessible(await draw({ view: <SignInScreen /> }))
  })

  it.each([MEMBER_STATUSES.pending, MEMBER_STATUSES.suspended, MEMBER_STATUSES.revoked])(
    'an account held back as %s',
    async (status) => {
      expectAccessible(await draw({ view: <HeldAccountScreen />, status }))
    },
  )
})

describe('what opens over a screen names its controls too', () => {
  it("a setting's choices", async () => {
    const question = { title: 'Sign out?', note: 'On this TV.', action: 'Sign out' }
    useSettingsSheet.getState().open({
      sheet: confirmSheetOf({ ...question, onConfirm: nothing }),
      onClosed: nothing,
    })
    expectAccessible(await draw({ view: <SheetDrawer /> }))
  })

  it.each([
    [
      'the rating sheet',
      <RatingSheet key="rating" rating={70} onChoose={nothing} onClose={nothing} />,
    ],
    ['a failed page', <Failed key="failed" onRetry={nothing} />],
    [
      'the intro offer',
      <IntroPlate key="intro" offer={{ label: 'Skip intro', onSelect: nothing }} />,
    ],
    [
      'the up next card',
      <UpNextPlate
        key="next"
        card={{
          title: 'Silo',
          secondsLeft: 5,
          hasSceneAfter: false,
          playNow: nothing,
          dismiss: nothing,
        }}
      />,
    ],
  ] as const)('%s', async (_name, view) => {
    expectAccessible(await draw({ view }))
  })
})
