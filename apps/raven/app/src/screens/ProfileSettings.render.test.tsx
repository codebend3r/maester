import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import type { FetchLike } from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen } from '@testing-library/react-native'

import { AccountPanel } from '@/screens/SettingsPanels'
import { PROFILE_COPY } from '@/screens/copy'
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

const AVATAR = 'data:image/webp;base64,UklGRg=='

describe("Settings' Profile on a phone or tablet", () => {
  beforeEach(() => {
    mockAccount = accountDataOf()
    signInTestAccount()
  })

  it('wears the letter of the email address while the account has no profile', async () => {
    await renderScreen({ ui: <AccountPanel /> })
    expect(await screen.findByText('V', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText('viewer@example.com')).toBeTruthy()
    expect(screen.getByText(PROFILE_COPY.heading)).toBeTruthy()
  })

  it('shows the picture and the username the account keeps', async () => {
    mockAccount = accountDataOf({ profile: { username: 'ada_99', avatar: AVATAR } })
    await renderScreen({ ui: <AccountPanel /> })
    const picture = await screen.findByLabelText(PROFILE_COPY.pictureOf('ada_99'))
    expect(picture.props.source).toEqual({ uri: AVATAR })
    expect(screen.getByLabelText(PROFILE_COPY.username).props.value).toBe('ada_99')
  })

  it('says what is wrong with a username as it is typed, and saves one that will do', async () => {
    await renderScreen({ ui: <AccountPanel /> })
    const field = await screen.findByLabelText(PROFILE_COPY.username)
    await fireEvent.changeText(field, 'ab')
    expect(screen.getByText(PROFILE_COPY.problems.tooShort)).toBeTruthy()
    await fireEvent.changeText(field, 'ada lovelace')
    expect(screen.getByText(PROFILE_COPY.problems.characters)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: PROFILE_COPY.save }).props.accessibilityState,
    ).toMatchObject({
      disabled: true,
    })

    await fireEvent.changeText(field, ' Lovelace ')
    await fireEvent.press(screen.getByRole('button', { name: PROFILE_COPY.save }))
    expect(await screen.findByText(PROFILE_COPY.saved)).toBeTruthy()
    expect(mockAccount.profile).toEqual({ username: 'Lovelace', avatar: null })
    expect(await screen.findByText('Lovelace')).toBeTruthy()
  })

  it('says a username another account goes by is taken', async () => {
    mockAccount = accountDataOf({ takenUsernames: ['Lovelace'] })
    await renderScreen({ ui: <AccountPanel /> })
    await fireEvent.changeText(await screen.findByLabelText(PROFILE_COPY.username), 'lovelace')
    await fireEvent.press(screen.getByRole('button', { name: PROFILE_COPY.save }))
    expect(await screen.findByText(PROFILE_COPY.taken)).toBeTruthy()
    expect(mockAccount.profile).toBeNull()
  })
})
