import { describe, expect, it } from 'bun:test'
import { WREN_PAGE_ORIGIN } from '@raven/wren'
import { PAGE_GUARDS } from '@/main/security'

describe('PAGE_GUARDS', () => {
  it("keeps the window on Wren's web host, never on Raven's port", () => {
    expect(PAGE_GUARDS.isPageUrl(`${WREN_PAGE_ORIGIN}/album/3`)).toBe(true)
    expect(PAGE_GUARDS.isPageUrl('http://localhost:47484/')).toBe(false)
    expect(PAGE_GUARDS.isPageUrl('http://user:secret@localhost:47485/')).toBe(false)
  })
})
