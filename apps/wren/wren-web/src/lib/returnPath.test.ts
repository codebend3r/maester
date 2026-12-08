import { describe, expect, it } from 'bun:test'
import { returnPathOf, signInPathFrom } from '@/lib/returnPath'
import { WREN_ROUTES } from '@/routes'

describe('returnPathOf', () => {
  it("comes back to the page sign-in was reached from, a TV's code included", () => {
    const signIn = signInPathFrom({ pathname: WREN_ROUTES.link, search: '?code=BCDF-GHJK' })
    const { search } = new URL(signIn, window.location.origin)
    expect(returnPathOf(search)).toBe(`${WREN_ROUTES.link}?code=BCDF-GHJK`)
  })

  it('opens Home where sign-in was opened by itself', () => {
    expect(returnPathOf('')).toBe(WREN_ROUTES.home)
  })

  it('refuses a path that leaves Wren, or lands on sign-in again', () => {
    expect(returnPathOf('?return_to=//elsewhere.example/link')).toBe(WREN_ROUTES.home)
    expect(returnPathOf('?return_to=https://elsewhere.example/')).toBe(WREN_ROUTES.home)
    expect(returnPathOf('?return_to=/\\\\elsewhere.example')).toBe(WREN_ROUTES.home)
    expect(returnPathOf(`?return_to=${WREN_ROUTES.signIn}`)).toBe(WREN_ROUTES.home)
  })
})
