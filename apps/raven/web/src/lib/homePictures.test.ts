import { afterEach, describe, expect, it } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { clearAccountState } from '@/lib/clearAccountState'
import { fetchHomePictures } from '@/lib/homePictures'
import { HOME_PICTURE_SECTIONS, usePictureMemory } from '@/stores/pictureMemory'

const { hero, binge } = HOME_PICTURE_SECTIONS

describe('fetchHomePictures', () => {
  afterEach(() => usePictureMemory.getState().forget())

  it('asks for the files Home drew last time, Binge first', () => {
    usePictureMemory.getState().notePainted({ section: hero, src: '/hero.jpg' })
    usePictureMemory.getState().notePainted({ section: binge, src: '/binge.jpg' })
    expect(fetchHomePictures().map((image) => image.getAttribute('src'))).toEqual([
      '/binge.jpg',
      '/hero.jpg',
    ])
  })

  it('has nothing to ask for once the account signed out', async () => {
    usePictureMemory.getState().notePainted({ section: hero, src: '/hero.jpg' })
    await clearAccountState({ queryClient: new QueryClient() })
    expect(fetchHomePictures()).toEqual([])
  })
})
