import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import type { FetchLike } from '@raven/core'
import type * as Native from '@raven/native'
import { screen } from '@testing-library/react-native'

import { AccountPanel } from '@/screens/SettingsPanels'
import { PROFILE_COPY } from '@/screens/copy'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import type * as NavigationFocus from '@/test/navigationFocus'
import { renderScreen } from '@/test/renderScreen'

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)

let mockAccount: AccountData = accountDataOf()
const mockAccountFetch: FetchLike = (url, init) => accountFetchOf(mockAccount)(url, init)

jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  openFetch: ((url, init) => mockAccountFetch(url, init)) satisfies FetchLike,
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

describe("Settings' Profile on a TV", () => {
  beforeEach(() => {
    mockAccount = accountDataOf({
      profile: { username: 'ada_99', avatar: 'data:image/webp;base64,UklGRg==' },
    })
    signInTestAccount()
  })

  it('shows the picture and the username, with nothing to change them by', async () => {
    await renderScreen({ ui: <AccountPanel /> })
    expect(await screen.findByLabelText(PROFILE_COPY.pictureOf('ada_99'))).toBeTruthy()
    expect(screen.getByLabelText(`${PROFILE_COPY.username}: ada_99`)).toBeTruthy()
    expect(screen.getByText(PROFILE_COPY.tvHelp)).toBeTruthy()
    expect(screen.queryByRole('button', { name: PROFILE_COPY.save })).toBeNull()
  })
})
