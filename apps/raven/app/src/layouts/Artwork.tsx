import { pictureUrlForWidth } from '@raven/core'
import { useState } from 'react'
import { Image, type ImageErrorEvent, type ImageProps, PixelRatio } from 'react-native'

import type { LogoSize } from '@/layouts/titleArtSize'
import type { Picture } from '@/queries/cards'
import { useLogoShapes } from '@/stores/logoShapes'

/**
 * How much larger than it is drawn Android decodes a photograph, at the least. Asked to resize to
 * the size it is drawn, it stops as far as a quarter short and stretches the rest; at twice that
 * size nothing is stretched, and drawing it halves it by averaging its pixels.
 */
const PHOTO_DETAIL = 2

type DrawnAtProps = Pick<ArtworkProps, 'picture' | 'drawnWidth' | 'onError'>

type DrawnAt = { source: Picture; onError: (event: ImageErrorEvent) => void }

/**
 * `picture` at the width the server keeps that covers the screen's own pixels, or as it comes from
 * a server that refuses that width, being too old to keep it; only then has the picture failed.
 * New headers, as after an unlock, ask for the width again.
 */
const useDrawnAt = ({ picture, drawnWidth, onError }: DrawnAtProps): DrawnAt => {
  const [refused, setRefused] = useState<string | null>(null)
  const uri = pictureUrlForWidth({ url: picture.uri, width: drawnWidth * PixelRatio.get() })
  const sized = { ...picture, uri }
  const key = JSON.stringify(sized)
  const isAsItComes = uri === picture.uri || key === refused
  return {
    source: isAsItComes ? picture : sized,
    onError: (event) => {
      if (isAsItComes) onError?.(event)
      else setRefused(key)
    },
  }
}

type ArtworkProps = Omit<ImageProps, 'source' | 'src' | 'resizeMethod' | 'resizeMultiplier'> & {
  picture: Picture
  // How wide the picture itself is drawn, in points: past its box's width where it is cut to cover one.
  drawnWidth: number
}

// A poster, a backdrop, a still or a cover, sharp at the size it is drawn.
export const Photo = ({ picture, drawnWidth, onError, ...image }: ArtworkProps) => (
  <Image
    resizeMode="cover"
    {...image}
    resizeMethod="resize"
    resizeMultiplier={PHOTO_DETAIL}
    {...useDrawnAt({ picture, drawnWidth, onError })}
  />
)

/**
 * A logo, sharp at the size it is drawn and whole in its box. Android would shrink a PNG as it
 * decodes it by leaving pixels out, which cuts a logo's edges into steps, so it decodes it whole.
 */
export const LogoPicture = ({ picture, drawnWidth, onError, ...image }: ArtworkProps) => (
  <Image
    resizeMode="contain"
    {...image}
    resizeMethod="scale"
    {...useDrawnAt({ picture, drawnWidth, onError })}
  />
)

// The shape title art is taken to have until it is read: title art runs wide.
const LOGO_RATIO = 3

type ShapedLogoProps = {
  logo: Picture
  // The size art of this shape, its width over its height, is drawn at.
  sizeOf: (ratio: number) => LogoSize
  // One colour to draw every visible pixel of the art in; null keeps its own colours.
  tint?: string | null
  onFailed: (uri: string) => void
}

/**
 * Title art sized by its own shape. Until that is read its room is kept and the art is not seen,
 * so it never shows small at a guessed shape and then jumps to its own.
 */
export const ShapedLogo = ({ logo, sizeOf, tint = null, onFailed }: ShapedLogoProps) => {
  const ratio = useLogoShapes((state) => state.ratios[logo.uri])
  const note = useLogoShapes((state) => state.note)
  const size = sizeOf(ratio ?? LOGO_RATIO)
  return (
    <LogoPicture
      drawnWidth={size.width}
      onError={() => onFailed(logo.uri)}
      onLoad={({ nativeEvent }) => {
        const { width, height } = nativeEvent.source
        note({ uri: logo.uri, ratio: width > 0 && height > 0 ? width / height : LOGO_RATIO })
      }}
      picture={logo}
      style={{
        ...size,
        opacity: ratio === undefined ? 0 : 1,
        ...(tint === null ? {} : { tintColor: tint }),
      }}
    />
  )
}
