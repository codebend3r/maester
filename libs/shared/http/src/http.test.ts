import { describe, expect, it } from 'bun:test'
import { CONTENT_TYPES, mimeEssence } from '@/http'

describe('mimeEssence', () => {
  it.each([
    ['image/jpeg', CONTENT_TYPES.jpeg],
    ['Image/JPEG; q=1', CONTENT_TYPES.jpeg],
    [' image/png ', CONTENT_TYPES.png],
    [CONTENT_TYPES.vtt, 'text/vtt'],
    ['', ''],
  ])('reads %p as %p', (contentType, essence) => {
    expect(mimeEssence(contentType)).toBe(essence)
  })
})
