import { describe, expect, it } from 'bun:test'
import { PAGE_GUARDS } from '@/main/security'

describe('PAGE_GUARDS', () => {
  it("keeps the window on Raven's web host, never on Wren's port", () => {
    expect(PAGE_GUARDS.isPageUrl('http://localhost:47484/watch/12')).toBe(true)
    expect(PAGE_GUARDS.isPageUrl('http://localhost:47485/')).toBe(false)
    expect(PAGE_GUARDS.isTrustedSender('http://localhost:47484/downloads')).toBe(true)
  })
})
