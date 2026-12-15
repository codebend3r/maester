import { describe, expect, it } from 'bun:test'
import { PICTURE_EXTENSIONS, pictureExtensionOf } from '@/pictureTypes'

describe('pictureExtensionOf', () => {
  it.each([
    ['image/jpeg', PICTURE_EXTENSIONS.jpg],
    ['image/png', PICTURE_EXTENSIONS.png],
    ['image/webp', PICTURE_EXTENSIONS.webp],
    ['image/avif', PICTURE_EXTENSIONS.avif],
    ['Image/JPEG; charset=binary', PICTURE_EXTENSIONS.jpg],
  ])('saves %p as %p', (contentType, extension) => {
    expect(pictureExtensionOf(contentType)).toBe(extension)
  })

  it.each([null, '', 'image/gif', 'text/html', 'constructor'])('keeps no %p', (contentType) => {
    expect(pictureExtensionOf(contentType)).toBeNull()
  })
})
