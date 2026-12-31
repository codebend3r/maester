import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render } from '@testing-library/react-native'
import { PixelRatio, StyleSheet } from 'react-native'

import { AreaTitleArt } from '@/layouts/AreaTitleArt'
import { LogoPicture, Photo } from '@/layouts/Artwork'
import { TitleArt } from '@/layouts/TitleArt'
import { useLogoShapes } from '@/stores/logoShapes'
import { drawnImage } from '@/test/drawnImage'
import { NATIVE_EVENTS } from '@/test/nativeEvents'

const LOGO = { uri: 'https://nas.example/api/pictures/items/4/logo/abc', headers: { a: 'b' } }
const BACKDROP = { ...LOGO, uri: 'https://nas.example/api/pictures/items/4/backdrop/abc' }

// The Rings of Power's art as TMDB serves it 500 wide: nearly seven times as wide as it is tall.
const WIDE_ART = { width: 500, height: 73 }

const NAME = 'The Rings of Power'

const load = (source: typeof WIDE_ART) =>
  fireEvent(drawnImage(), NATIVE_EVENTS.load, {
    nativeEvent: { source: { ...source, uri: LOGO.uri } },
  })

beforeEach(() => {
  jest.spyOn(PixelRatio, 'get').mockReturnValue(2)
  useLogoShapes.setState({ ratios: {} })
})

describe('Photo', () => {
  it('asks for the pixels it is drawn on, and never lets Android enlarge what it decoded', async () => {
    await render(<Photo drawnWidth={912} picture={BACKDROP} />)
    expect(drawnImage().props.source).toEqual({ ...BACKDROP, uri: `${BACKDROP.uri}?w=1920` })
    expect(drawnImage().props).toMatchObject({ resizeMethod: 'resize', resizeMultiplier: 2 })
  })
})

describe('a server that refuses the width', () => {
  it('is asked for the picture as it comes, and only then has the picture failed', async () => {
    const onError = jest.fn()
    await render(<Photo drawnWidth={912} onError={onError} picture={BACKDROP} />)
    await fireEvent(drawnImage(), NATIVE_EVENTS.error, { nativeEvent: { error: '400' } })
    expect(drawnImage().props.source).toEqual(BACKDROP)
    expect(onError).not.toHaveBeenCalled()

    await fireEvent(drawnImage(), NATIVE_EVENTS.error, { nativeEvent: { error: '404' } })
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('is asked for the width again once an unlock changes the cookie', async () => {
    const { rerender } = await render(<Photo drawnWidth={912} picture={BACKDROP} />)
    await fireEvent(drawnImage(), NATIVE_EVENTS.error, { nativeEvent: { error: '423' } })
    await rerender(<Photo drawnWidth={912} picture={{ ...BACKDROP, headers: { a: 'c' } }} />)
    expect(drawnImage().props.source.uri).toBe(`${BACKDROP.uri}?w=1920`)
  })
})

describe('LogoPicture', () => {
  it('is decoded whole, since Android samples a PNG by skipping its pixels', async () => {
    await render(<LogoPicture drawnWidth={300} picture={LOGO} />)
    expect(drawnImage().props.source).toEqual({ ...LOGO, uri: `${LOGO.uri}?w=780` })
    expect(drawnImage().props.resizeMethod).toBe('scale')
  })
})

describe('title art', () => {
  const titleArt = <TitleArt height={75} logo={LOGO} maxWidth={520} name={NAME} textStyle={{}} />

  it('is kept unseen until its shape is read, then drawn at that shape and sharp', async () => {
    await render(titleArt)
    expect(StyleSheet.flatten(drawnImage().props.style).opacity).toBe(0)
    expect(drawnImage().props.source.uri).toBe(LOGO.uri)

    await load(WIDE_ART)
    const style = StyleSheet.flatten(drawnImage().props.style)
    expect(style.opacity ?? 1).toBe(1)
    expect(style.width).toBeCloseTo((75 * 500) / 73)
    expect(drawnImage().props.source.uri).toBe(`${LOGO.uri}?w=1280`)
  })

  it('keeps the shape it first read, so the sharper copy never sizes it again', async () => {
    await render(titleArt)
    await load(WIDE_ART)
    const first = StyleSheet.flatten(drawnImage().props.style).width
    await load({ width: 1280, height: 186 })
    expect(StyleSheet.flatten(drawnImage().props.style).width).toBe(first)
  })

  it('knows the shape of art drawn before, as a panel opens or closes', async () => {
    useLogoShapes.getState().note({ uri: LOGO.uri, ratio: 4 })
    await render(
      <AreaTitleArt area={10_000} logo={LOGO} maxWidth={1000} name={NAME} textStyle={{}} />,
    )
    expect(StyleSheet.flatten(drawnImage().props.style)).toMatchObject({ width: 200, height: 50 })
    expect(StyleSheet.flatten(drawnImage().props.style).opacity ?? 1).toBe(1)
  })
})
