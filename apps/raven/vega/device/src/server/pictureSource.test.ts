import { describe, expect, it } from 'bun:test'

import { pictureSourceOf } from '@/server/pictureSource'

const origin = 'https://raven.example'
const server = { id: 'raven', name: 'Raven', origin, addedAt: 0 }
const own = `${origin}/api/items/7/poster`

describe('pictureSourceOf', () => {
  it("sends the account's token with a picture on the server's own API", () => {
    expect(pictureSourceOf({ uri: own, server, accessToken: 'token' })).toEqual({
      uri: own,
      headers: { authorization: 'Bearer token' },
    })
  })

  it('sends it nowhere else, and nothing while nobody is signed in', () => {
    const elsewhere = 'https://image.tmdb.org/t/p/w342/poster.jpg'
    const lookalike = `${origin}.evil.example/api/items/7/poster`
    expect(pictureSourceOf({ uri: elsewhere, server, accessToken: 'token' })).toEqual({
      uri: elsewhere,
    })
    expect(pictureSourceOf({ uri: lookalike, server, accessToken: 'token' })).toEqual({
      uri: lookalike,
    })
    expect(pictureSourceOf({ uri: own, server, accessToken: null })).toEqual({ uri: own })
  })
})
