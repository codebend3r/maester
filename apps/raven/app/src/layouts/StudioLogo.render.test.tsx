import { expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { PixelRatio } from 'react-native'

import { StudioLogo } from '@/layouts/StudioLogo'
import { drawnImage } from '@/test/drawnImage'
import { NATIVE_EVENTS } from '@/test/nativeEvents'

const LOGO = 'https://nas.example/api/pictures/studios/prime-video/abc'
const STUDIO = {
  name: 'Prime Video',
  tint: '#0f3554',
  logo: { picture: { uri: LOGO, headers: {} }, aspect: 2 },
}

it('asks for a logo near the size it is drawn, then as it comes, then says the name', async () => {
  jest.spyOn(PixelRatio, 'get').mockReturnValue(2)
  await render(<StudioLogo box={{ width: 60, height: 20 }} studio={STUDIO} />)
  expect(drawnImage().props).toMatchObject({
    source: { uri: `${LOGO}?w=92` },
    resizeMethod: 'scale',
  })

  await fireEvent(drawnImage(), NATIVE_EVENTS.error, { nativeEvent: { error: '400' } })
  expect(drawnImage().props.source).toEqual({ uri: LOGO, headers: {} })

  await fireEvent(drawnImage(), NATIVE_EVENTS.error, { nativeEvent: { error: '404' } })
  expect(screen.getByText('Prime Video')).toBeTruthy()
})
