import { describe, expect, it } from 'bun:test'
import { WINDOW_OPEN_ACTIONS, pageGuards } from '@/security'

const PAGE_ORIGIN = 'http://localhost:47484'

const { isPageUrl, isTrustedSender, navigationFor, windowOpenFor } = pageGuards({
  pageOrigin: PAGE_ORIGIN,
})

describe('isPageUrl', () => {
  it('accepts only the web host on its own origin', () => {
    expect(isPageUrl('http://localhost:47484/')).toBe(true)
    expect(isPageUrl('http://localhost:47484')).toBe(true)
    expect(isPageUrl('http://localhost:47484/watch/12?at=30')).toBe(true)
    expect(isPageUrl('http://LOCALHOST:47484/sign-in')).toBe(true)
  })

  it.each([
    'https://localhost:47484/',
    'http://localhost:47485/',
    'http://localhost/',
    'http://127.0.0.1:47484/',
    'http://[::1]:47484/',
    'http://localhost.evil:47484/',
    'http://evil@localhost:47484/',
    'http://user:pass@localhost:47484/',
    'app://raven/',
    'raven-file://raven/',
    'file:///etc/hosts',
    'about:blank',
    'not a url',
    '',
  ])('refuses %p', (url) => {
    expect(isPageUrl(url)).toBe(false)
  })

  it("follows the origin it is given, so another app's port is not the page", () => {
    const wren = pageGuards({ pageOrigin: 'http://localhost:47485' })
    expect(wren.isPageUrl('http://localhost:47485/album/3')).toBe(true)
    expect(wren.isPageUrl('http://localhost:47484/')).toBe(false)
  })
})

describe('windowOpenFor', () => {
  it('always denies and opens only http and https elsewhere externally', () => {
    expect(windowOpenFor('https://www.themoviedb.org/movie/1')).toEqual({
      action: WINDOW_OPEN_ACTIONS.deny,
      shouldOpenExternally: true,
    })
    expect(windowOpenFor('http://example.com')).toEqual({
      action: WINDOW_OPEN_ACTIONS.deny,
      shouldOpenExternally: true,
    })
    expect(
      ['about:blank', 'file:///x', 'javascript:alert(1)', 'raven://play', ''].map(windowOpenFor),
    ).toEqual(
      Array.from({ length: 5 }, () => ({
        action: WINDOW_OPEN_ACTIONS.deny,
        shouldOpenExternally: false,
      })),
    )
  })

  it('never hands the page itself to the browser', () => {
    expect(windowOpenFor('http://localhost:47484/library/1')).toEqual({
      action: WINDOW_OPEN_ACTIONS.deny,
      shouldOpenExternally: false,
    })
  })
})

describe('navigationFor', () => {
  it('keeps the page on its own origin', () => {
    expect(navigationFor('http://localhost:47484/sign-in')).toEqual({
      isAllowed: true,
      shouldOpenExternally: false,
    })
  })

  it('sends any other web address to the browser instead', () => {
    expect(navigationFor('https://www.imdb.com/name/nm1/')).toEqual({
      isAllowed: false,
      shouldOpenExternally: true,
    })
    expect(navigationFor('http://127.0.0.1:47484/')).toEqual({
      isAllowed: false,
      shouldOpenExternally: true,
    })
  })

  it('stops the rest without opening them', () => {
    expect(navigationFor('file:///etc/hosts')).toEqual({
      isAllowed: false,
      shouldOpenExternally: false,
    })
    expect(navigationFor('app://raven/')).toEqual({ isAllowed: false, shouldOpenExternally: false })
  })
})

describe('isTrustedSender', () => {
  it('trusts only a frame on the page origin', () => {
    expect(isTrustedSender('http://localhost:47484/')).toBe(true)
    expect(isTrustedSender('http://localhost:47484/downloads')).toBe(true)
    expect(isTrustedSender('https://example.com/')).toBe(false)
    expect(isTrustedSender('app://raven/index.html')).toBe(false)
    expect(isTrustedSender('http://localhost:47485/')).toBe(false)
    expect(isTrustedSender(null)).toBe(false)
    expect(isTrustedSender(undefined)).toBe(false)
    expect(isTrustedSender('')).toBe(false)
  })
})
