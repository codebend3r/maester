import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DATE_FORMATS, DATE_FORMAT_LABELS, type DateFormat, type FetchLike } from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native'

import { AccountPanel } from '@/screens/SettingsPanels'
import { SETTINGS_COPY } from '@/screens/copy'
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

// The row as it is read out with `format` chosen.
const rowNamed = (format: DateFormat) =>
  `${SETTINGS_COPY.dates.format}: ${DATE_FORMAT_LABELS[format]}`

describe("Settings' Dates on a TV", () => {
  beforeEach(() => {
    mockAccount = accountDataOf({
      preferences: { showPinServers: false, dateFormat: DATE_FORMATS.monthFirst },
    })
    signInTestAccount()
  })

  it('picks the format from a list the remote moves through, and saves it on the account', async () => {
    await renderScreen({ ui: <AccountPanel /> })
    await fireEvent.press(
      await screen.findByRole('button', { name: rowNamed(DATE_FORMATS.monthFirst) }),
    )
    await fireEvent.press(
      within(screen.getByLabelText(SETTINGS_COPY.dates.format)).getByRole('button', {
        name: DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst],
      }),
    )
    expect(
      await screen.findByRole('button', { name: rowNamed(DATE_FORMATS.dayFirst) }),
    ).toBeTruthy()
    await waitFor(() =>
      expect(mockAccount.preferences).toEqual({
        showPinServers: false,
        dateFormat: DATE_FORMATS.dayFirst,
      }),
    )
  })
})
