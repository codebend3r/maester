import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DATE_FORMATS, DATE_FORMAT_LABELS, type DateFormat, type FetchLike } from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { useAccountSession } from '@/account/session'
import { AccountPanel } from '@/screens/SettingsPanels'
import { SETTINGS_COPY } from '@/screens/copy'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import { answerSheetShown } from '@/test/actionSheet'
import { renderScreen } from '@/test/renderScreen'

let mockAccount: AccountData = accountDataOf()
const mockAccountFetch: FetchLike = (url, init) => accountFetchOf(mockAccount)(url, init)

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}))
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

describe("Settings' Dates on a phone or tablet", () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockAccount = accountDataOf()
    signInTestAccount()
  })

  it('shows the format the account keeps, month first for one that never chose', async () => {
    await renderScreen({ ui: <AccountPanel /> })
    expect(
      await screen.findByRole('button', { name: rowNamed(DATE_FORMATS.monthFirst) }),
    ).toBeTruthy()
    expect(screen.getByText(SETTINGS_COPY.dates.heading)).toBeTruthy()
  })

  it("reads the account's own format", async () => {
    mockAccount = accountDataOf({
      preferences: { showPinServers: true, dateFormat: DATE_FORMATS.dayFirst },
    })
    await renderScreen({ ui: <AccountPanel /> })
    expect(
      await screen.findByRole('button', { name: rowNamed(DATE_FORMATS.dayFirst) }),
    ).toBeTruthy()
  })

  it("saves the format picked, leaving the account's other choices as they are", async () => {
    mockAccount = accountDataOf({
      preferences: { showPinServers: false, dateFormat: DATE_FORMATS.monthFirst },
    })
    const sheets = answerSheetShown({ answer: DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst] })
    await renderScreen({ ui: <AccountPanel /> })
    await fireEvent.press(
      await screen.findByRole('button', { name: rowNamed(DATE_FORMATS.monthFirst) }),
    )
    expect(sheets[0]?.options).toEqual([
      DATE_FORMAT_LABELS[DATE_FORMATS.monthFirst],
      DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst],
      'Cancel',
    ])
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

  it('says a change the database refused did not save, and goes back to what is kept', async () => {
    mockAccount = accountDataOf({ isPreferencesRefused: true })
    answerSheetShown({ answer: DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst] })
    await renderScreen({ ui: <AccountPanel /> })
    await fireEvent.press(
      await screen.findByRole('button', { name: rowNamed(DATE_FORMATS.monthFirst) }),
    )
    expect(await screen.findByText(/^Could not save your date format: /)).toBeTruthy()
    expect(screen.getByRole('button', { name: rowNamed(DATE_FORMATS.monthFirst) })).toBeTruthy()
    expect(mockAccount.preferences).toBeNull()
  })

  it('offers no format to choose while no one is signed in to keep it', async () => {
    useAccountSession.setState({ session: null })
    await renderScreen({ ui: <AccountPanel /> })
    expect(await screen.findByRole('button', { name: SETTINGS_COPY.signOut })).toBeTruthy()
    expect(screen.queryByText(SETTINGS_COPY.dates.heading)).toBeNull()
  })
})
