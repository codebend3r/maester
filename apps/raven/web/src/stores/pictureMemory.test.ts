import { afterEach, describe, expect, it } from 'bun:test'
import { LOGO_TONES } from '@/lib/logoTone'
import { HOME_PICTURE_SECTIONS, usePictureMemory } from '@/stores/pictureMemory'
import { STORE_KEYS } from '@/stores/storage'

const OTHER_SERVER = '1b4e28ba-2fa1-41d2-883f-0016d3cca427'

const memory = () => usePictureMemory.getState()

afterEach(() => {
  memory().forget()
  window.localStorage.clear()
})

describe('usePictureMemory', () => {
  it("keeps a title's newest art across visits", async () => {
    memory().noteArt({ id: 4, backdropVersion: 'b1', logoVersion: null })
    memory().noteArt({ id: 4, backdropVersion: 'b2', logoVersion: 'l2' })
    const saved = window.localStorage.getItem(STORE_KEYS.pictureMemory) ?? ''
    memory().forget()
    window.localStorage.setItem(STORE_KEYS.pictureMemory, saved)
    await usePictureMemory.persist.rehydrate()
    expect(memory().art).toEqual([{ id: 4, backdropVersion: 'b2', logoVersion: 'l2' }])
  })

  it('keeps the last few files each section drew, each once', () => {
    const { hero, binge } = HOME_PICTURE_SECTIONS
    const sources = ['/a', '/b', '/b', '/c', '/d', '']
    sources.forEach((src) => memory().notePainted({ section: hero, src }))
    memory().notePainted({ section: binge, src: '/e' })
    expect(memory().painted).toEqual({
      hero: ['/d', '/c', '/b'],
      binge: ['/e'],
      continueWatching: [],
    })
  })

  it('changes nothing for a note it already has', () => {
    const note = { src: '/logo', tone: LOGO_TONES.dark }
    memory().noteTone(note)
    const before = memory()
    memory().noteTone(note)
    expect(memory()).toBe(before)
  })

  it('empties itself for another server, and not for the one it is of', () => {
    memory().followServer({ serverId: OTHER_SERVER })
    memory().noteArt({ id: 4, backdropVersion: 'b1', logoVersion: null })
    memory().followServer({ serverId: OTHER_SERVER })
    expect(memory().art).toHaveLength(1)
    memory().forget()
    memory().noteArt({ id: 5, backdropVersion: 'b1', logoVersion: null })
    memory().followServer({ serverId: null })
    expect(memory().art).toEqual([])
  })

  it('starts empty from anything else found in its place', async () => {
    window.localStorage.setItem(
      STORE_KEYS.pictureMemory,
      JSON.stringify({ state: { art: 'none' }, version: 0 }),
    )
    await usePictureMemory.persist.rehydrate()
    expect(memory().art).toEqual([])
    expect(memory().painted.hero).toEqual([])
  })
})
