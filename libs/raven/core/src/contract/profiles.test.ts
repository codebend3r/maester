import { describe, expect, it } from 'bun:test'
import {
  AVATAR_RULES,
  PROFILE_FACES,
  USERNAME_PROBLEMS,
  isAvatarDataUrl,
  profileFaceOf,
  profileInitialOf,
  shownNameOf,
  typedUsernameOf,
  usernameProblemOf,
} from '@/contract/profiles'

describe('usernameProblemOf', () => {
  it('takes letters, digits, dots, dashes and underscores, 3 to 30 of them', () => {
    expect(usernameProblemOf('Ada.Love-lace_9')).toBeNull()
    expect(usernameProblemOf('abc')).toBeNull()
    expect(usernameProblemOf('a'.repeat(30))).toBeNull()
  })

  it('says why a username will not do', () => {
    expect(usernameProblemOf('ab')).toBe(USERNAME_PROBLEMS.tooShort)
    expect(usernameProblemOf('a'.repeat(31))).toBe(USERNAME_PROBLEMS.tooLong)
    expect(usernameProblemOf('ada lovelace')).toBe(USERNAME_PROBLEMS.characters)
    expect(usernameProblemOf('adà')).toBe(USERNAME_PROBLEMS.characters)
  })
})

describe('typedUsernameOf', () => {
  it('keeps a username trimmed, and clears one left empty', () => {
    expect(typedUsernameOf('  ada_99 ')).toEqual({ username: 'ada_99', problem: null })
    expect(typedUsernameOf('   ')).toEqual({ username: null, problem: null })
  })

  it('says why a typed username will not do', () => {
    expect(typedUsernameOf(' ab ')).toEqual({ username: 'ab', problem: USERNAME_PROBLEMS.tooShort })
  })
})

describe('isAvatarDataUrl', () => {
  it('takes a base64 WebP, JPEG or PNG data URL', () => {
    expect(isAvatarDataUrl('data:image/webp;base64,UklGRg==')).toBe(true)
    expect(isAvatarDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(true)
    expect(isAvatarDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true)
  })

  it('refuses another kind, an address or one too long to keep', () => {
    expect(isAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
    expect(isAvatarDataUrl('https://example.test/me.png')).toBe(false)
    expect(isAvatarDataUrl(`data:image/webp;base64,${'A'.repeat(AVATAR_RULES.maxLength)}`)).toBe(
      false,
    )
    expect(isAvatarDataUrl(null)).toBe(false)
  })
})

describe('shownNameOf and profileInitialOf', () => {
  const email = 'ada@maester.test'

  it('go by the username where there is one', () => {
    const profile = { username: 'lovelace', avatar: null }
    expect(shownNameOf({ profile, email })).toBe('lovelace')
    expect(profileInitialOf({ profile, email })).toBe('L')
  })

  it('fall back to the email address', () => {
    expect(shownNameOf({ profile: null, email })).toBe(email)
    expect(profileInitialOf({ profile: { username: null, avatar: null }, email })).toBe('A')
  })
})

describe('profileFaceOf', () => {
  it('wears the picture where there is one, else the initial', () => {
    expect(profileFaceOf('data:image/webp;base64,UklGRg==')).toBe(PROFILE_FACES.picture)
    expect(profileFaceOf(null)).toBe(PROFILE_FACES.initial)
  })
})
