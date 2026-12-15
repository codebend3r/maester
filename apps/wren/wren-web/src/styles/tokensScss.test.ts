import { describe, expect, it } from 'bun:test'
import { TOKENS_FILE, tokensScss } from '@/styles/tokensScss'

describe('_tokens.scss', () => {
  it("is what `bun tokens` writes from @raven/wren's palettes and scales, so it never drifts", async () => {
    expect(await Bun.file(TOKENS_FILE).text()).toBe(tokensScss())
  })
})
