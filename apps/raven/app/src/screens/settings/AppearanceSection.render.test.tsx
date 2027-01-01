import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DATE_FORMATS, DATE_FORMAT_LABELS, type DateFormat, type FetchLike } from '@raven/core'
import type * as Native from '@raven/native'
import { SETTING_ROWS } from '@raven/ui/headless'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { AppearanceSection } from '@/screens/settings/AppearanceSection'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import { renderScreen } from '@/test/renderScreen'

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
  `${SETTING_ROWS.dates.format}: ${DATE_FORMAT_LABELS[format]}`

const findRow = (format: DateFormat) => screen.findByRole('button', { name: rowNamed(format) })

const pick = async (format: DateFormat) => {
  await fireEvent.press(await findRow(DATE_FORMATS.monthFirst))
  await fireEvent.press(screen.getByRole('button', { name: DATE_FORMAT_LABELS[format] }))
}

describe('the date format', () => {
  beforeEach(() => {
    mockAccount = accountDataOf()
    signInTestAccount()
  })

  it('shows the format the account keeps, month first for one that never chose', async () => {
    await renderScreen({ ui: <AppearanceSection /> })
    expect(await findRow(DATE_FORMATS.monthFirst)).toBeTruthy()
  })

  it("saves the format picked, leaving the account's other choices as they are", async () => {
    mockAccount = accountDataOf({
      preferences: { showPinServers: false, dateFormat: DATE_FORMATS.monthFirst },
    })
    await renderScreen({ ui: <AppearanceSection /> })
    await pick(DATE_FORMATS.dayFirst)
    expect(await findRow(DATE_FORMATS.dayFirst)).toBeTruthy()
    await waitFor(() =>
      expect(mockAccount.preferences).toEqual({
        showPinServers: false,
        dateFormat: DATE_FORMATS.dayFirst,
      }),
    )
  })

  it('says a change the database refused did not save, and goes back to what is kept', async () => {
    mockAccount = accountDataOf({ isPreferencesRefused: true })
    await renderScreen({ ui: <AppearanceSection /> })
    await pick(DATE_FORMATS.dayFirst)
    expect(await screen.findByText(/^Could not save: /u)).toBeTruthy()
    expect(await findRow(DATE_FORMATS.monthFirst)).toBeTruthy()
    expect(mockAccount.preferences).toBeNull()
  })
})
