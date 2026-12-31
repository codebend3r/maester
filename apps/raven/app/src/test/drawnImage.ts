import { screen } from '@testing-library/react-native'

// The host component React Native draws every picture as.
const IMAGE_HOST = 'Image'

// The first picture on the screen, which no role or label finds while it is decorative.
export const drawnImage = () => {
  const [image] = screen.container.queryAll((node) => node.type === IMAGE_HOST)
  if (image === undefined) throw new Error('No picture')
  return image
}
