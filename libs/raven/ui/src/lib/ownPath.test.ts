import { describe, expect, it } from 'bun:test'
import { ownPathOf } from '@/lib/ownPath'

describe('ownPathOf', () => {
  it('keeps a path on the page’s own origin as asked, with its pathname apart', () => {
    expect(ownPathOf('/libraries/3?x=1#y')).toEqual({
      path: '/libraries/3?x=1#y',
      pathname: '/libraries/3',
    })
  })

  it.each([
    ['nothing', null],
    ['an empty value', ''],
    ['a protocol-relative URL', '//elsewhere.example'],
    ['an absolute URL', 'https://elsewhere.example'],
    ['a backslash after the slash', '/\\elsewhere.example'],
    ['a control character', '/libraries\n3'],
    ['a path with no leading slash', 'libraries/3'],
  ])('refuses %s', (_name, value) => {
    expect(ownPathOf(value)).toBeNull()
  })
})
